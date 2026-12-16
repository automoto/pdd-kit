Status: draft

# `pdd_status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `MCP`, `progress`, `roots`, `TLA+` |

# Summary

- **What it does:** Returns workspace progress as text, using the same roots checks as the footer resource.
- **Entrypoints:**
  - `pdd_status` → `runMcpServer`: Returns workspace progress as text, using the same roots checks as the footer resource.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/pdd-status.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/pdd-status.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[McpProgress correspondence](../../../../../research/packages/core/mcp/server/status-permissions-model.md)

**Conditions and security:** After initialization, use the current roots and the requested workspace. Do not return a result based on withdrawn grants.

Related operations: [`resources/read`](resources-read.md).

## Decisions

### Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#639](https://github.com/githubnext/pdd-kit/pull/639).

Retry a read when the list of project roots changes before the final comparison. A change after that comparison does not retract the reply.

### Limits

The model assumes stable filesystem paths. It does not promise that a withdrawal cancels pending file access.

# Entrypoints

## 1. `pdd_status` → [`runMcpServer`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/server.ts#L141-L387)

- **Description:** Returns workspace progress as text, using the same roots checks as the footer resource.

### Formal Model

<details>
<summary>Formal model</summary>

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

\* Only the latest completed list grants folders, and a new request withdraws those grants while the client answers
CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

\* The reader checks the folder before project lookup and the project file before reading, even on a retry with a cached project
CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

\* A status result uses the latest settled roots at the final check, not necessarily at the later write
LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

\* Each retry checks both permissions before a read and reuses any settled project lookup for that folder
ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

\* The tool returns workspace text, the footer prefers the absolute thread, and another URI returns no contents
CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

\* With at most two roots requests and progress on timers, I/O and continuations, a read eventually gets one reply
Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

</details>

### Invariants

<details>
<summary>Only the latest completed list grants folders, and a new request withdraws those grants while the client answers</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    S->>C: Request 1
    C-->>S: A, still resolving
    S->>C: Request 2, withdraw grants
    C-->>S: B
    S->>S: Ignore the older resolution of A
```

**Caption:** The replacement grants B even if the first answer finishes last.

**Formal models**

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

\* Only the latest completed list grants folders, and a new request withdraws those grants while the client answers
CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

**Tests**

<details>
<summary>Scenario: only the newest list can grant B</summary>

```gherkin
@test @checked @CurrentGrants
Scenario: only the newest list can grant B
  Given a client that declares roots and starts in A
  When  TLC checks up to two lists, including an older reply that finishes last
  Then  the grants match the latest request and the first usable root selects the workspace
```

</details>

<details>
<summary>Scenario: the first answer finishes last</summary>

```gherkin
@test @checked @SpotStaleResolution
Scenario: the first answer finishes last
  Given a footer read without a thread and an answer naming A still resolving
  When  the next answer grants B before the lookup of A finishes
  Then  the footer shows B
```

</details>

<details>
<summary>Scenario: reject the claim that the older reply restores A</summary>

```gherkin
@test @refuted @RefutedStaleWins
Scenario: reject the claim that the older reply restores A
  Given a footer read without a thread and an answer naming A still resolving
  When  the next answer grants B before the lookup of A finishes and a test claims that the older reply restores A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the answer arrives after expiry</summary>

```gherkin
@test @checked @SpotTimeout
Scenario: the answer arrives after expiry
  Given a footer read for A with roots enabled
  When  the wait expires before the client grants A
  Then  the footer shows the neutral line
```

</details>

<details>
<summary>Scenario: reject the claim that a late answer grants A</summary>

```gherkin
@test @refuted @RefutedLateWins
Scenario: reject the claim that a late answer grants A
  Given a footer read for A with roots enabled
  When  the wait expires before the client grants A and a test claims that a late answer grants A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: withdrawal affects later reads</summary>

```gherkin
@integration @passed
Scenario: withdrawal affects later reads
  Given a client sharing a project with a record
  When  the next list withdraws the project
  Then  later footer and tool reads show no verification in progress
```

</details>

<details>
<summary>Scenario: the server returns neutral status before initialization</summary>

```gherkin
@integration @passed
Scenario: the server returns neutral status before initialization
  Given a workspace under review and a thread waiting for approval
  When  a client calls the tool and reads the thread before initialize
  Then  both replies show the neutral line
  And   repeating the requests after initialize without a roots capability shows the review and the approval request
```

</details>

<details>
<summary>Scenario: an empty list denies the startup project</summary>

```gherkin
@integration @passed
Scenario: an empty list denies the startup project
  Given a server started in the tracked project
  When  the client lists no roots
  Then  the footer with or without the thread and the tool all show the neutral line
```

</details>

</details>

<details>
<summary>The reader checks the folder before project lookup and the project file before reading, even on a retry with a cached project</summary>

```mermaid
flowchart LR
    F{"A/sub shared?"} -- Yes --> P["Find project A"]
    F -- No --> N["Neutral line"]
    P --> R{"Record at A shared?"}
    R -- No --> N
    R -- Yes --> V["Read the view"]
```

**Caption:** Sharing A/sub alone lets the reader find A but not read the record at A.

**Formal models**

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

\* The reader checks the folder before project lookup and the project file before reading, even on a retry with a cached project
CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

**Tests**

<details>
<summary>Scenario: sharing A/sub alone does not share the record in A</summary>

```gherkin
@test @checked @CheckedReads
Scenario: sharing A/sub alone does not share the record in A
  Given projects A and B and a folder A/sub that belongs to A
  When  TLC checks every modeled lookup and view against the list for its attempt
  Then  each lookup has permission for its folder and each view has permission for its project file
```

</details>

<details>
<summary>Scenario: the requested thread is outside the shared root</summary>

```gherkin
@test @checked @SpotSiblingDenied
Scenario: the requested thread is outside the shared root
  Given a workspace in A and a thread in B
  When  the client shares only A
  Then  the footer shows the neutral line
```

</details>

<details>
<summary>Scenario: reject the claim that a refused thread falls back to A</summary>

```gherkin
@test @refuted @RefutedSiblingFallback
Scenario: reject the claim that a refused thread falls back to A
  Given a workspace in A and a thread in B
  When  the client shares only A and a test claims that a refused thread falls back to A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the record lies above A/sub</summary>

```gherkin
@test @checked @SpotAboveDenied
Scenario: the record lies above A/sub
  Given a thread in A/sub and a record at A
  When  the client shares only A/sub
  Then  the footer shows the neutral line
```

</details>

<details>
<summary>Scenario: reject the claim that sharing A/sub permits the record at A</summary>

```gherkin
@test @refuted @RefutedAboveShown
Scenario: reject the claim that sharing A/sub permits the record at A
  Given a thread in A/sub and a record at A
  When  the client shares only A/sub and a test claims that sharing A/sub permits the record at A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: an outside sibling cannot replace a shared project</summary>

```gherkin
@integration @passed
Scenario: an outside sibling cannot replace a shared project
  Given a shared project under review and a sibling waiting for approval
  When  the caller reads each thread
  Then  the shared review appears but the sibling returns the neutral line
```

</details>

<details>
<summary>Scenario: brackets are part of the project name</summary>

```gherkin
@integration @passed
Scenario: brackets are part of the project name
  Given projects with brackets in their names under one shared folder
  When  a thread folder or just its record resolves through a link outside that folder
  Then  the footer shows the neutral line
  And   sharing the literal project [active] lets both the footer and the tool show its review
```

</details>

<details>
<summary>Scenario: a Git root ends in whitespace</summary>

```gherkin
@integration @passed
Scenario: a Git root ends in whitespace
  Given two folders whose names differ by a final nonbreaking space
  When  the client shares the Git checkout with the space in its name
  Then  both the footer and the tool show that checkout's review
```

</details>

<details>
<summary>Scenario: a real Git checkout has a record above its subfolder</summary>

```gherkin
@integration @passed
Scenario: a real Git checkout has a record above its subfolder
  Given a checkout and its subfolder sub
  When  one client shares the checkout and another shares only sub
  Then  only the first footer shows the checkout record and the second tool returns neutral text
```

</details>

</details>

<details>
<summary>Each retry checks both permissions before a read and reuses any settled project lookup for that folder</summary>

```mermaid
flowchart LR
    A["Read A for A/sub"] --> B["Only A/sub remains shared"]
    B --> C["Check A/sub again"] --> D["Reuse the project A"]
    D --> E["Refuse the record at A"]
```

**Caption:** The reader reuses the project name, not the permission.

**Formal models**

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

\* Each retry checks both permissions before a read and reuses any settled project lookup for that folder
ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

**Tests**

<details>
<summary>Scenario: a lookup does not replace either permission check</summary>

```gherkin
@test @checked @ReaderOrder
Scenario: a lookup does not replace either permission check
  Given a reader that can retry after one roots change
  When  TLC checks each step, including a retry on A/sub
  Then  each read follows the file check and a settled lookup stays in the cache
```

</details>

<details>
<summary>Scenario: a narrower list replaces A after the reader obtains a view</summary>

```gherkin
@test @checked @SpotCachedRetry
Scenario: a narrower list replaces A after the reader obtains a view
  Given a read for A/sub with a cached project A from the first attempt
  When  the client narrows A to A/sub before the final check
  Then  the cache still names A but the footer shows the neutral line
```

</details>

<details>
<summary>Scenario: reject the claim that a cached lookup grants A</summary>

```gherkin
@test @refuted @RefutedCacheGrants
Scenario: reject the claim that a cached lookup grants A
  Given a read for A/sub with a cached project A from the first attempt
  When  the client narrows A to A/sub before the final check and a test claims that a cached lookup grants A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the warm reader consults both permissions and observes a changed record</summary>

```gherkin
@integration @passed
Scenario: the warm reader consults both permissions and observes a changed record
  Given one reader and a malformed record in a temporary folder
  When  successive requests allow both paths, deny the folder, deny the file, then allow an empty record
  Then  only the first returns a diagnostic
  And   the admission callback sees both paths unless it denies the folder
  And   a later callback exception logs one failure and returns no view
```

</details>

</details>

<details>
<summary>A status result uses the latest settled roots at the final check, not necessarily at the later write</summary>

```mermaid
flowchart LR
   a["Read A"] --> b["Withdraw A"] --> c["Check: retry"] --> d["Write neutral line"]
   e["Read A"] --> f["Check: accept"] --> g["Withdraw A"] --> h["Write A’s line"]
   classDef check fill:#e5eef9,color:#222,stroke:#294f77
   class a,b,c,d,e,f,g,h check
```

**Caption:** Blue boxes show modeled events. A withdrawal before the check triggers a retry. A withdrawal after it does not change the accepted line.

**Formal models**

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

\* A status result uses the latest settled roots at the final check, not necessarily at the later write
LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

**Tests**

<details>
<summary>Scenario: the final check rejects a result from a replaced list</summary>

```gherkin
@test @checked @LatestAtReturn
Scenario: the final check rejects a result from a replaced list
  Given one status call and a possible replacement during any wait
  When  TLC checks every transition into the return step
  Then  the attempt uses the current request number and a settled list when roots apply
```

</details>

<details>
<summary>Scenario: a replacement grants the same folder</summary>

```gherkin
@test @checked @SpotRepeatedRoots
Scenario: a replacement grants the same folder
  Given a tool call that read a line from A under the first list
  When  a second list also grants A before the final check and the record is now absent
  Then  the tool retries under the second request number and returns the neutral line
```

</details>

<details>
<summary>Scenario: reject a stale attempt even when the lists match</summary>

```gherkin
@test @refuted @RefutedSpecAcceptsStaleReturn
Scenario: reject a stale attempt even when the lists match
  Given two settled lists that both grant A
  When  a broken server returns the first attempt instead of retrying
  Then  TLC finds a counterexample to LatestAtReturn with request number 2 and attempt number 1
```

</details>

<details>
<summary>Scenario: a grant replaces an empty list</summary>

```gherkin
@test @checked @SpotRetryDenial
Scenario: a grant replaces an empty list
  Given a tool call whose first attempt found no usable roots
  When  a new list grants B before the final check
  Then  the tool returns the text for B
```

</details>

<details>
<summary>Scenario: reject the claim that the old denial still applies</summary>

```gherkin
@test @refuted @RefutedKeepDenial
Scenario: reject the claim that the old denial still applies
  Given a tool call whose first attempt found no usable roots
  When  a new list grants B before the final check and a test claims that the old denial still applies
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: a withdrawal follows the final check</summary>

```gherkin
@test @checked @SpotAfterCheck
Scenario: a withdrawal follows the final check
  Given a completed check for A and a pending write
  When  a new empty list takes effect before the modeled write
  Then  the fence is empty but the footer still receives the line for A
```

</details>

<details>
<summary>Scenario: reject the claim that the write rechecks the empty list</summary>

```gherkin
@test @refuted @RefutedCheckAtWrite
Scenario: reject the claim that the write rechecks the empty list
  Given a completed check for A and a pending write
  When  a new empty list takes effect before the modeled write and a test claims that the write rechecks the empty list
  Then  TLC finds a counterexample to that claim
```

</details>

</details>

<details>
<summary>The tool returns workspace text, the footer prefers the absolute thread, and another URI returns no contents</summary>

```mermaid
flowchart TD
    A["Roots B then A"] --> T["pdd_status"] --> B["Plain text for B"]
    A --> R["Footer for thread A"] --> V["Tree for A"]
    A --> O["Another URI"] --> N["Empty contents"]
```

**Caption:** With both records present, the tool follows the list order and the footer follows the thread.

**Formal models**

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

\* The tool returns workspace text, the footer prefers the absolute thread, and another URI returns no contents
CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

**Tests**

<details>
<summary>Scenario: the caller receives the selected line in the requested form</summary>

```gherkin
@test @checked @CallerResult
Scenario: the caller receives the selected line in the requested form
  Given one tool call, one footer read or one read of a different URI per session
  When  TLC checks replies for the six request classes and four possible view outcomes
  Then  each reply matches the selected project or the corresponding neutral, diagnostic or empty result
```

</details>

<details>
<summary>Scenario: the client puts B first</summary>

```gherkin
@test @checked @SpotToolFirst
Scenario: the client puts B first
  Given a tool call and usable roots B then A
  When  the record supplies a progress line
  Then  the tool returns text for B
```

</details>

<details>
<summary>Scenario: reject the claim that the tool uses the second root A</summary>

```gherkin
@test @refuted @RefutedToolSecond
Scenario: reject the claim that the tool uses the second root A
  Given a tool call and usable roots B then A
  When  the record supplies a progress line and a test claims that the tool uses the second root A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the thread overrides the first root</summary>

```gherkin
@test @checked @SpotThreadOverrides
Scenario: the thread overrides the first root
  Given an absolute thread folder A and roots B then A
  When  the record supplies a progress line
  Then  the footer shows A
```

</details>

<details>
<summary>Scenario: reject the claim that the first root B overrides the thread</summary>

```gherkin
@test @refuted @RefutedThreadUsesWorkspace
Scenario: reject the claim that the first root B overrides the thread
  Given an absolute thread folder A and roots B then A
  When  the record supplies a progress line and a test claims that the first root B overrides the thread
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: a client declares no roots</summary>

```gherkin
@test @checked @SpotNoCapability
Scenario: a client declares no roots
  Given a server in A without the roots capability
  When  the caller reads the footer for B
  Then  the footer shows B
```

</details>

<details>
<summary>Scenario: reject the claim that no roots capability denies B</summary>

```gherkin
@test @refuted @RefutedNoCapabilityDenies
Scenario: reject the claim that no roots capability denies B
  Given a server in A without the roots capability
  When  the caller reads the footer for B and a test claims that no roots capability denies B
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the working folder is a plugin</summary>

```gherkin
@test @checked @SpotPlugin
Scenario: the working folder is a plugin
  Given a server in its plugin folder A and no roots capability
  When  the caller requests workspace text
  Then  the tool returns the neutral line
```

</details>

<details>
<summary>Scenario: reject the claim that the plugin supplies the progress of A</summary>

```gherkin
@test @refuted @RefutedPluginShown
Scenario: reject the claim that the plugin supplies the progress of A
  Given a server in its plugin folder A and no roots capability
  When  the caller requests workspace text and a test claims that the plugin supplies the progress of A
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the view reports an unreadable record</summary>

```gherkin
@test @checked @SpotUnreadable
Scenario: the view reports an unreadable record
  Given a default footer read in A without the roots capability
  When  the view returns the diagnostic for an unreadable record
  Then  the footer shows the diagnostic
```

</details>

<details>
<summary>Scenario: reject the claim that the diagnostic becomes a neutral line</summary>

```gherkin
@test @refuted @RefutedUnreadableHidden
Scenario: reject the claim that the diagnostic becomes a neutral line
  Given a default footer read in A without the roots capability
  When  the view returns the diagnostic for an unreadable record and a test claims that the diagnostic becomes a neutral line
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the view throws an exception</summary>

```gherkin
@test @checked @SpotException
Scenario: the view throws an exception
  Given a tool call in A without the roots capability
  When  the view throws instead of returning a diagnostic
  Then  the tool returns the neutral line
```

</details>

<details>
<summary>Scenario: reject the claim that an exception becomes the unreadable diagnostic</summary>

```gherkin
@test @refuted @RefutedExceptionShown
Scenario: reject the claim that an exception becomes the unreadable diagnostic
  Given a tool call in A without the roots capability
  When  the view throws instead of returning a diagnostic and a test claims that an exception becomes the unreadable diagnostic
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the client requests another resource</summary>

```gherkin
@test @checked @SpotOtherUri
Scenario: the client requests another resource
  Given a client with the roots capability
  When  the request names ui://pdd-kit/other
  Then  the server asks for no roots and returns no contents
```

</details>

<details>
<summary>Scenario: reject the claim that a different URI gets a neutral tree</summary>

```gherkin
@test @refuted @RefutedOtherUriReads
Scenario: reject the claim that a different URI gets a neutral tree
  Given a client with the roots capability
  When  the request names ui://pdd-kit/other and a test claims that a different URI gets a neutral tree
  Then  TLC finds a counterexample to that claim
```

</details>

<details>
<summary>Scenario: the picker and resource use the same URI</summary>

```gherkin
@integration @passed
Scenario: the picker and resource use the same URI
  Given an initialized SDK client
  When  it lists the tools and resources
  Then  the PDD Kit progress entry names ui://pdd-kit/statusline and the resource uses application/json
```

</details>

<details>
<summary>Scenario: a real footer read names a project under review</summary>

```gherkin
@integration @passed
Scenario: a real footer read names a project under review
  Given a recorded review of refunds at try 2
  When  the client names its absolute folder
  Then  the JSON tree contains one text line with the review and maxLines set to 1
```

</details>

<details>
<summary>Scenario: a relative thread uses the workspace</summary>

```gherkin
@integration @passed
Scenario: a relative thread uses the workspace
  Given a workspace waiting for approval
  When  the client omits the thread or sends a relative path
  Then  the waiting phrase appears and the first tree marks it bold yellow
```

</details>

<details>
<summary>Scenario: the tool returns plain text</summary>

```gherkin
@integration @passed
Scenario: the tool returns plain text
  Given a project under review and a project without a record
  When  the SDK calls pdd_status in each project
  Then  the first response contains review text and the second contains the neutral line
```

</details>

<details>
<summary>Scenario: a stopped run has a bounded footer in the tested fixture</summary>

```gherkin
@integration @passed
Scenario: a stopped run has a bounded footer in the tested fixture
  Given a blocked run and a second note with 20000 pairs of a supplementary character and a control character
  When  the client reads both footers
  Then  the short stopped phrase is red and the long note shows the control character as visible text
  And   the long example fits 16 KiB of leaf text and 64 KiB of JSON
```

</details>

<details>
<summary>Scenario: unrecognized URIs and malformed state differ</summary>

```gherkin
@integration @passed
Scenario: unrecognized URIs and malformed state differ
  Given a server started in the tracked project
  When  the client sends another URI, no URI and then the correct URI with numeric cwd 7
  Then  the first two results contain no contents and the last shows the tracked review
```

</details>

<details>
<summary>Scenario: a plugin launch does not supply a workspace</summary>

```gherkin
@integration @passed
Scenario: a plugin launch does not supply a workspace
  Given a server in its plugin folder with no roots capability
  When  the client asks for an absolute thread, a default footer and tool text
  Then  only the absolute thread shows the waiting project
```

</details>

<details>
<summary>Scenario: the model can reproduce the recorded exchanges</summary>

```gherkin
@differential @passed
Scenario: the model can reproduce the recorded exchanges
  Given 15 fixed and 100 generated synthetic sessions with seed 639
  When  TLC tries to match each request, roots exchange and abstract response in order
  Then  all 115 recordings have a matching execution with no disagreements
```

</details>

</details>

<details>
<summary>With at most two roots requests and progress on timers, I/O and continuations, a read eventually gets one reply</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: pdd_status
    S->>C: roots/list
    S->>S: Wait expires
    S-->>C: One neutral line
```

**Caption:** With no replacement, expiry lets the waiting tool call finish without a client answer.

**Formal models**

[`McpProgressSpec.tla:2-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressSpec.tla#L2-L56)

```tla
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
```

[`McpProgressClients.tla:2-14`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgressClients.tla#L2-L14)

```tla
EXTENDS McpProgressSpec

CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

\* With at most two roots requests and progress on timers, I/O and continuations, a read eventually gets one reply
Answered == (input # "none") ~> (Len(output) = 1)
```

[`MCMcpProgress.tla:2-9`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.tla#L2-L9)

```tla
EXTENDS McpProgress
Intent == INSTANCE McpProgressClients
CurrentGrants == Intent!CurrentGrants
CheckedReads == Intent!CheckedReads
LatestAtReturn == Intent!LatestAtReturn
ReaderOrder == Intent!ReaderOrder
CallerResult == Intent!CallerResult
Answered == Intent!Answered
```

[`MCMcpProgress.cfg:3-7`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/MCMcpProgress.cfg#L3-L7)

```tla
CONSTANT MaxAsks = 2
SPECIFICATION Spec
INVARIANTS CurrentGrants CheckedReads CallerResult
PROPERTIES LatestAtReturn ReaderOrder Answered
CHECK_DEADLOCK TRUE
```

[`McpProgress.tla:107-111`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/McpProgress.tla#L107-L111)

```tla
Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
```

**Tests**

<details>
<summary>Scenario: one submitted request gets one reply</summary>

```gherkin
@test @checked @Answered
Scenario: one submitted request gets one reply
  Given a client that can leave both roots requests unanswered
  When  timers, I/O and runnable server steps make progress in the bounded model
  Then  TLC finds no execution that leaves the submitted request without a reply forever
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Requests and folders

**MCP (Model Context Protocol)**:
The request and reply protocol between a client and `pdd-kit mcp`. A session starts with `initialize`.
_Avoid_: agent protocol

**Status read**:
One `tools/call` for `pdd_status`, or one `resources/read`. The status URI is `ui://pdd-kit/statusline`.
_Avoid_: search

**Roots capability**:
A client declaration that the server must ask which folders the client shares. An empty answer grants nothing. Only after `initialize` does no declaration mean no fence.
_Avoid_: permission to read all projects

**Fence**:
The usable local folders from one answer to `roots/list`. The first usable folder is the **workspace** when the list is not empty.
_Avoid_: project root

**Workspace**:
The folder the tool selects. Without roots, this is the startup folder A unless the server starts inside its plugin folder.
_Avoid_: thread

**Thread**:
The footer request's absolute workspace folder. A missing, relative or malformed folder leaves the choice to the **workspace**.
_Avoid_: session root

**Project**:
The folder holding `.pdd-kit/state/progress.json`. In this model A/sub belongs to project A. Project B is separate.
_Avoid_: shared root

**Attempt**:
One check of a read against a captured **fence**. The request number identifies its version. An attempt can finish after the client withdraws a root.
_Avoid_: transaction

**Final check**:
The comparison of request numbers after a read or refusal, before the server builds and writes its reply. A new number causes another **attempt**.
_Avoid_: write time

**Neutral line**:
The text `⊢ PDD · No verification in progress`. A denial, absent view or caught reader exception selects it. A defined unreadable-record diagnostic differs.
_Avoid_: error response

## Reading the model

**Listed**:
The usable ordered answer after resolution, or an empty list for an unfinished or failed request. **RootsAt** is its set of folders.

**Place**:
The first listed folder, or the startup choice when none is listed. **Target** prefers an absolute thread for the footer.

**Selected**:
The folder choices at a given request number. A failed refresh can leave an old workspace name, but its empty fence permits no view.

**MayUse**:
Permission under the captured list. Sharing A covers A/sub. Sharing A/sub does not cover the record at A.

**NeedsView**:
The condition for obtaining a view: permission for the folder, a successful project lookup and permission for the record.

**Expected**:
The line category for the selected project. A sample can give project text, an unreadable diagnostic, no record or an exception.

**CurrentGrants**:
The rule that the current grants equal the latest request's usable answer. A pending request has no grants.

**CheckedReads**:
The rule that an attempt uses the chosen folder and list. Only an admitted project file reaches the view.

**ReaderOrder**:
The order of folder admission, project lookup, file admission and reading. A settled lookup stays cached by folder, including a rejection.

**LatestAtReturn**:
The rule that the accepted attempt uses the latest settled request at the **final check**.

**CallerResult**:
The reply count and form allowed for each request. The model distinguishes text, a tree, and empty contents.

**Answered**:
The requirement that one submitted read eventually gets a reply. This needs progress on the server's own steps.

**Internal**:
A server step such as a timer firing, a lookup finishing or the server writing the response. The model assumes a continuously enabled step group makes progress.

**Spec**:
The initial session, possible steps and progress assumption. The model permits pauses and does not require a client answer.

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

**TLC**:
The checker that explores the reachable states of the TLA+ **formal model** for the given bounds. The check does not establish correctness of the TypeScript.

**Differential test**:
A comparison between a real exchange and a possible execution of the **formal model**. A match says nothing about other exchanges.

## Relationships

- One **status read** can have two **attempts** in the main check.
- Each **attempt** has one captured **fence** when the client declares roots.
- Two folders, A and A/sub, can name one **project**.

## Flagged ambiguities

- “Latest” means the latest request at the **final check**. It does not mean the latest at each disk operation or at delivery.
- “No progress” differs from a diagnostic about an unreadable record. Both differ from empty contents for another URI.
- A timeout limits the wait for one answer, not the entire read. A replaced promise can still delay a waiting call.

## Trusted Computing Base

**Translation to TLA+** *(assumed)*:
The hand translation covers one valid request after initialization and two roots exchanges. It starts with an empty cache. It permits changes between waits and before output. It omits concurrent reads, other tools, shutdown, batches, malformed messages and repeated initialization. Cancellation of status calls has no modeled effect. → [`McpProgress.tla:1-112`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/models/tla/McpProgress/McpProgress.tla#L1-L112)

**Independent check of the final comparison** *(assumed)*:
After two identical grants, the normal script retries. A negative example instead returns the old line. A separate TLC run uses `CONSTANT MaxAsks = 2`, `INIT RepeatedRoots`, `NEXT SkipRetry` and `PROPERTY RefutedSpecAcceptsStaleReturn`. It checks `LatestAtReturn` itself. With `NEXT Play` the same property holds. → [`McpProgressSpots.tla:85-92`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/models/tla/McpProgress/McpProgressSpots.tla#L85-L92)

**Local roots and paths** *(assumed)*:
The server converts root URLs to local folders. It checks the thread or workspace folder and the progress file as literal paths through links, not search patterns. The model assumes resolved paths stay fixed. Its six lists cover no roots, each single folder and both orders of A and B. Name parsing, aliases, link changes and file races lie outside TLC. → [`server.ts:70-104`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/server.ts#L70-L104), [`server.ts:221-243`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/server.ts#L221-L243)

**Project lookup and file access** *(assumed)*:
Git and the filesystem supply the stated project layout. The lookup removes Git's line ending, not whitespace in the folder name. The model merges each helper's internal waits. It does not check real Git metadata access or filesystem containment. → [`repository-root.ts:4-20`](https://github.com/githubnext/pdd-kit/blob/c3bb6b2259cff9c63fec13640e81a10701022eea/packages/core/src/plans/repository-root.ts#L4-L20), [`git-root.ts:1-4`](https://github.com/githubnext/pdd-kit/blob/c3bb6b2259cff9c63fec13640e81a10701022eea/packages/core/src/readers/git-root.ts#L1-L4), [`progress-record.ts:31-43`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/progress/progress-record.ts#L31-L43)

**Views** *(assumed)*:
The view supplies the modeled outcome. An unreadable record can produce a diagnostic instead of throwing. The model does not verify record validation or rendering. → [`view.ts:31-52`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/view.ts#L31-L52)

**Client data and presentation** *(assumed)*:
The server classifies the thread and URI correctly. The JSON tree preserves the selected line. Styling, character limits and the actual footer display are outside TLC. → [`status-line.ts:44-84`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/mcp/status-line.ts#L44-L84)

**Scheduling and transport** *(assumed)*:
Timers fire, operations settle, handlers run and output accepts the reply. Logging does not throw. No check bounds response time or proves delivery. → [`server.ts:148-185`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/src/mcp/server.ts#L148-L185)

**Replay** *(assumed)*:
The recorder preserves message order, maps synthetic records to the correct line categories and recognizes TLC's verdict. It observes neither private waits nor disk access. → [`replay.mjs:1-166`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/crosscheck/replay.mjs#L1-L166)

**Trace matching** *(assumed)*:
A violation of TraceUnfinished means the model completed the recorded exchange. The replay fixes view outcomes and excludes unobserved timeouts. → [`TraceMcpProgress.tla:1-24`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/crosscheck/TraceMcpProgress.tla#L1-L24)

**Examples in the implementation** *(assumed)*:
The SDK and raw JSON-RPC tests exercise the requests and replies in temporary projects, including requests before initialization. They do not run a real agent. → [`mcp.test.ts:122-341`](https://github.com/githubnext/pdd-kit/blob/98fdb02b04450f82a47665a634474e1e9c9094ea/packages/core/test/mcp.test.ts#L122-L341)

**Checks on the warm reader** *(assumed)*:
The synthetic admission callback reports the paths it receives. The test checks its order, not real path containment. → [`reader.test.mjs:1-27`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/McpProgress/crosscheck/reader.test.mjs#L1-L27)

</details>
