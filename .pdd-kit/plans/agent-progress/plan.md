# Agent Progress Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere (source designs) | `progress`, `status-line`, `hooks`, `chat` |

# Summary

- **What it does:** Status lines refresh on every call. Hooks compare the visible message, not a step name or a chat marker. TLC checked a finite model, not the TypeScript itself. Two overlapping hooks with working storage announce one new green note per agent and session.
- **Entrypoints:**
  - `pdd-kit tool progress status-line` → `runAgentProgress`, `statusLine`: Shows the agent's own output before the current project line, even on a repeat.
  - `pdd-kit tool progress hook` → `runAgentProgress`, `progressHook`: Reports a change after saving the message for this agent and session, using the last readable message for comparison.

# Entrypoints

## 1. `pdd-kit tool progress status-line` → [`runAgentProgress`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69), [`statusLine`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L133-L148)

- **Description:** Shows the agent's own output before the current project line, even on a repeat.

### Formal Model

<details>
<summary>Formal model</summary>

[`AgentProgressSpec.tla:6-23`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L6-L23)

```tla
Footer(r) == CASE r = "absent" -> <<>>
               [] r = "invalid" -> <<"warning">>
               [] r = "check" -> <<"checkingBar">>
               [] r \in {"quick1", "quick2"} -> <<"blue">>
               [] r = "green" -> <<"green">>
               [] OTHER -> <<"writingBar">>

StatusResult(j) ==
    LET pdd == Footer(j.record) IN
    /\ shown = j.before
    /\ j.out = CASE j.call.own = "original" -> <<"original">> \o pdd
                 [] j.call.own = "" /\ j.record = "absent" /\ j.call.agent = "droid" -> <<"idle">>
                 [] OTHER -> pdd

\* TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.
StatusRefresh ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "status-line" => StatusResult(j))
```

</details>

### Invariants

<details>
<summary>TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.</summary>

```mermaid
flowchart LR
    A["Claude: original and Writing"] --> B["original, then Writing with bar"]
    B -->|"new chat marker only"| C["original, then Writing with bar"]
    C -->|"step changes"| D["original, then Checking with bar"]
```

**Caption:** Claude shows both lines again after a marker change. The next step changes the wording even though both steps show 19%.

**Formal model**

[`AgentProgressSpec.tla:6-23`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L6-L23)

```tla
Footer(r) == CASE r = "absent" -> <<>>
               [] r = "invalid" -> <<"warning">>
               [] r = "check" -> <<"checkingBar">>
               [] r \in {"quick1", "quick2"} -> <<"blue">>
               [] r = "green" -> <<"green">>
               [] OTHER -> <<"writingBar">>

StatusResult(j) ==
    LET pdd == Footer(j.record) IN
    /\ shown = j.before
    /\ j.out = CASE j.call.own = "original" -> <<"original">> \o pdd
                 [] j.call.own = "" /\ j.record = "absent" /\ j.call.agent = "droid" -> <<"idle">>
                 [] OTHER -> pdd

\* TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.
StatusRefresh ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "status-line" => StatusResult(j))
```

**Tests**

<details>
<summary>Scenario: Claude prints both lines in order</summary>

```gherkin
@test @checked @SpotAgentOriginalFirst
Scenario: Claude prints both lines in order
  Given Claude has original output and refunds is writing contracts with the second marker
  When the status call returns
  Then the original comes before Writing with its bar
  And the specification rejects a change to Gemini memory for session s
```

</details>

<details>
<summary>Scenario: the progress line cannot come first</summary>

```gherkin
@test @refuted @RefutedAgentOriginalLast
Scenario: the progress line cannot come first
  Given Claude has original output and refunds is writing contracts with the second marker
  When the claim puts Writing before the original
  Then TLC finds the opposite order
```

</details>

<details>
<summary>Scenario: Droid has neither line</summary>

```gherkin
@test @checked @SpotAgentIdle
Scenario: Droid has neither line
  Given Droid has no original output and the project has no record
  When the status call returns
  Then Droid gets only the idle line
  And the specification rejects a change to Gemini memory for session s
```

</details>

<details>
<summary>Scenario: an idle Droid cannot stay silent</summary>

```gherkin
@test @refuted @RefutedAgentIdleSilent
Scenario: an idle Droid cannot stay silent
  Given Droid has no original output and no record
  When the claim predicts no output
  Then TLC finds the idle line
```

</details>

<details>
<summary>Scenario: the project comes from the agent's input</summary>

```gherkin
@integration @passed
Scenario: the project comes from the agent's input
  Given only the refunds project has a record and NO_COLOR is set
  When Claude supplies project_dir, Copilot supplies current_dir or Droid supplies cwd
  Then each prints the plain Writing line from that project
  And invalid JSON uses the command folder
```

</details>

<details>
<summary>Scenario: status adapts to the terminal</summary>

```gherkin
@integration @passed
Scenario: status adapts to the terminal
  Given refunds is ready for approval in a UTF-8 terminal
  When Droid draws the status
  Then Waiting for you has colour
  And writing contracts uses ASCII on a dumb terminal or with the C locale
  And Claude with COLUMNS set to 50 drops the bar and next step
  And the word wide sets no width
```

</details>

<details>
<summary>Scenario: empty project output differs by agent</summary>

```gherkin
@integration @passed
Scenario: empty project output differs by agent
  Given no record and no original
  When each status command runs
  Then Claude and Copilot print nothing
  And Droid prints No verification in progress
```

</details>

<details>
<summary>Scenario: the setup line names Verus</summary>

```gherkin
@integration @passed
Scenario: the setup line names Verus
  Given setup.install names verus
  When Claude and Gemini read the record
  Then the status and hook name Verus and say installing it
  And setup.ready gives a view saying Verus is set up and a Set up group naming Verus
```

</details>

<details>
<summary>Scenario: the original receives the agent's input</summary>

```gherkin
@integration @passed
Scenario: the original receives the agent's input
  Given Claude's saved command copies stdin and prints coloured red text with trailing spaces
  When the project differs from the command folder
  Then the copy in the project equals the input
  And the trimmed original precedes the Writing line
  And Droid with no record shows just its original when present
```

</details>

<details>
<summary>Scenario: a failed original contributes no partial output</summary>

```gherkin
@integration @passed
Scenario: a failed original contributes no partial output
  Given Copilot has a Writing line
  When the command exits 3, sleeps for 30 seconds or is not a string
  Then Copilot gets only the Writing line
```

</details>

<details>
<summary>Scenario: the command reads a pipe</summary>

```gherkin
@integration @passed
Scenario: the command reads a pipe
  Given Copilot names the refunds project on stdin
  When the checkout command reads the pipe
  Then it exits 0 with the Writing line and no error output
  And hook help exits 0 and lists Gemini and Copilot
```

</details>

<details>
<summary>Scenario: the second marker leaves both status lines intact</summary>

```gherkin
@differential @passed
Scenario: the second marker leaves both status lines intact
  Given Claude has an original and refunds is writing contracts
  When the marker changes from pk00000001 to pk00000002
  Then each call returns the original and the same Writing line
  And the saved hook messages do not change
```

</details>

</details>

## 2. `pdd-kit tool progress hook` → [`runAgentProgress`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69), [`progressHook`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L205-L213)

- **Description:** Reports a change after saving the message for this agent and session, using the last readable message for comparison.

### Formal Model

<details>
<summary>Formal model</summary>

[`AgentProgressSpec.tla:25-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L25-L56)

```tla
Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

\* TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.
HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

\* TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.
OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
```

</details>

### Invariants

<details>
<summary>TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.</summary>

```mermaid
sequenceDiagram
    participant G as Gemini session s
    participant M as Saved message
    G->>M: Save blue
    M-->>G: Send blue
    G->>M: Same blue, different marker
    M-->>G: Empty object, no save
    G->>M: Save green at the same step
    M-->>G: Send green
```

**Caption:** A second marker does not change the blue message. The new note green changes it without changing the step.

**Formal model**

[`AgentProgressSpec.tla:25-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L25-L56)

```tla
Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

\* TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.
HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
```

**Tests**

<details>
<summary>Scenario: the same blue note needs no save</summary>

```gherkin
@test @checked @SpotAgentSameNote
Scenario: the same blue note needs no save
  Given Gemini session s has blue saved and storage works
  When the second quick record also says blue
  Then the hook returns an empty object and saves nothing
```

</details>

<details>
<summary>Scenario: a new marker alone cannot require another message</summary>

```gherkin
@test @refuted @RefutedAgentNewMarkerSends
Scenario: a new marker alone cannot require another message
  Given Gemini session s has blue saved and storage works
  When the claim requires a blue message for the second marker
  Then TLC finds an empty object instead
```

</details>

<details>
<summary>Scenario: a new note at the same step changes the message</summary>

```gherkin
@test @checked @SpotAgentNewNote
Scenario: a new note at the same step changes the message
  Given Gemini session s has blue saved and storage works
  When quick.checking now says green
  Then the hook returns a systemMessage with green
```

</details>

<details>
<summary>Scenario: the step name alone cannot suppress a new note</summary>

```gherkin
@test @refuted @RefutedAgentSameStepSilent
Scenario: the step name alone cannot suppress a new note
  Given Gemini session s has blue saved and storage works
  When the claim expects an empty object for green at quick.checking
  Then TLC finds the green message
```

</details>

<details>
<summary>Scenario: Copilot has its own memory</summary>

```gherkin
@test @checked @SpotAgentSeparateKeys
Scenario: Copilot has its own memory
  Given Gemini session s has Writing saved and Copilot session s has nothing saved
  When Copilot reads Writing with the first marker and storage works
  Then Copilot gets the progress message for Writing
```

</details>

<details>
<summary>Scenario: Gemini cannot suppress Copilot's first message</summary>

```gherkin
@test @refuted @RefutedAgentSharedKeys
Scenario: Gemini cannot suppress Copilot's first message
  Given only Gemini session s has saved Writing and storage works
  When the claim predicts silence from Copilot session s on the first Writing marker
  Then TLC finds a Copilot progress message
```

</details>

<details>
<summary>Scenario: malformed JSON changes Writing to a warning</summary>

```gherkin
@test @checked @SpotAgentBadRecord
Scenario: malformed JSON changes Writing to a warning
  Given Gemini session s has saved Writing and storage works
  When the record is a single opening brace
  Then Gemini gets the unreadable record warning as a systemMessage
```

</details>

<details>
<summary>Scenario: an invalid record is not an absent record</summary>

```gherkin
@test @refuted @RefutedAgentBadRecordIgnored
Scenario: an invalid record is not an absent record
  Given Gemini session s has saved Writing and storage works
  When the claim predicts an empty object for malformed JSON
  Then TLC finds a warning instead
```

</details>

<details>
<summary>Scenario: the change cannot be saved</summary>

```gherkin
@test @checked @SpotAgentNoSave
Scenario: the change cannot be saved
  Given Gemini session s has saved Writing
  When saving Checking fails before replacement
  Then Gemini gets an empty object and the saved messages stay unchanged
```

</details>

<details>
<summary>Scenario: a failed save cannot announce Checking</summary>

```gherkin
@test @refuted @RefutedAgentSendBeforeSave
Scenario: a failed save cannot announce Checking
  Given Gemini session s has saved Writing
  When the claim predicts Checking despite a failed replacement
  Then TLC finds an empty object
```

</details>

<details>
<summary>Scenario: an unreadable saved message stays untouched</summary>

```gherkin
@test @checked @SpotAgentReadError
Scenario: an unreadable saved message stays untouched
  Given Gemini session s has saved Writing and the legacy record still says Writing
  When reading the saved message fails
  Then Gemini gets an empty object and storage stays unchanged
```

</details>

<details>
<summary>Scenario: a failed read cannot count as a missing file</summary>

```gherkin
@test @refuted @RefutedAgentReadErrorAnnounces
Scenario: a failed read cannot count as a missing file
  Given Gemini session s has saved Writing and the legacy record still says Writing
  When the claim predicts another message because the read fails
  Then TLC finds an empty object
```

</details>

<details>
<summary>Scenario: Gemini remembers each session</summary>

```gherkin
@integration @passed
Scenario: Gemini remembers each session
  Given Gemini has no project record and gets an empty object
  When one session reads Writing twice and another reads it once
  Then only the repeated call gets an empty object
  And changing to Checking produces a new message at the same 19 percent
  And invalid JSON in the empty hook folder gives an empty object
```

</details>

<details>
<summary>Scenario: Copilot accepts both forms of the session name</summary>

```gherkin
@integration @passed
Scenario: Copilot accepts both forms of the session name
  Given no record gives no output
  When Copilot uses sessionId with cwd or session_id with COPILOT_PROJECT_DIR
  Then the first call per session sends Writing and each repeat prints nothing
```

</details>

<details>
<summary>Scenario: an old file for another session expires</summary>

```gherkin
@integration @passed
Scenario: an old file for another session expires
  Given another file is eight days old and a recent file says recent
  When Gemini saves Writing for session s
  Then it removes the old file and leaves recent unchanged
```

</details>

<details>
<summary>Scenario: the command rejects invalid agent choices</summary>

```gherkin
@integration @passed
Scenario: the command rejects invalid agent choices
  Given a valid Copilot hook payload for Writing
  When the command reads it from stdin
  Then it exits 0 with the progress message and no error output
  And missing, unsupported or extra agent names and the project option each give exit 2
```

</details>

<details>
<summary>Scenario: the message drops only a plan bar</summary>

```gherkin
@unit @passed
Scenario: the message drops only a plan bar
  Given a 19 percent plan, a 31 percent multi-plan review and an 81 percent blocked plan
  When chatLine removes their bars
  Then the percentages, plan count and stopped mark remain
  And the quick, setup and idle examples stay unchanged
```

</details>

<details>
<summary>Scenario: real replies and saved messages match the model on replay</summary>

```gherkin
@differential @passed
Scenario: real replies and saved messages match the model on replay
  Given 100 generated traces and six fixed serial traces with seed 639648
  When the command handles 628 serial calls in temporary projects
  Then TLC matches every reply and all four message slots after each call
  And a failed first save gives an empty object before a successful retry
```

</details>

</details>

<details>
<summary>TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.</summary>

```mermaid
sequenceDiagram
    participant A as First Gemini hook
    participant L as Project lock
    participant B as Second hook for session s
    A->>L: Acquire for session s
    B->>L: Wait
    A->>L: Save green and release
    L-->>B: Acquire after save
    B->>L: Read green and release
```

**Caption:** One hook saves green. The other reads the saved message. The lock does not order the replies after release.

**Formal model**

[`AgentProgressSpec.tla:25-56`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpec.tla#L25-L56)

```tla
Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

\* TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.
OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
```

**Tests**

<details>
<summary>Scenario: two calls for one Gemini session</summary>

```gherkin
@test @checked @SpotAgentOverlap
Scenario: two calls for one Gemini session
  Given fresh session s, note green and working storage
  When two Gemini hooks both finish
  Then one returns green as a systemMessage and the other returns an empty object
```

</details>

<details>
<summary>Scenario: the two hooks cannot both announce green</summary>

```gherkin
@test @refuted @RefutedAgentBothAnnounce
Scenario: the two hooks cannot both announce green
  Given two Gemini calls for fresh session s, note green and working storage
  When the claim predicts two announcements
  Then TLC finds one empty object and one announcement
```

</details>

<details>
<summary>Scenario: both Copilot sessions see their first green note</summary>

```gherkin
@test @checked @SpotAgentOtherSession
Scenario: both Copilot sessions see their first green note
  Given fresh Copilot sessions s and t, note green and working storage
  When both hooks finish
  Then both return green progress messages
```

</details>

<details>
<summary>Scenario: sharing a project does not silence another session</summary>

```gherkin
@test @refuted @RefutedAgentLostSession
Scenario: sharing a project does not silence another session
  Given fresh Copilot sessions s and t, note green and working storage
  When the claim predicts silence for at least one session
  Then TLC finds two announcements
```

</details>

<details>
<summary>Scenario: simultaneous hooks in the same and separate processes</summary>

```gherkin
@integration @passed
Scenario: simultaneous hooks in the same and separate processes
  Given refunds is writing contracts
  When four Gemini calls run together for s and then four for t
  Then one in each group announces Writing
  And four Copilot processes for s announce Writing once
  And four more announce Checking once after the step changes
```

</details>

<details>
<summary>Scenario: three pairs of real hooks match the model</summary>

```gherkin
@differential @passed
Scenario: three pairs of real hooks match the model
  Given fresh projects with the quick note green
  When Gemini and Copilot each run a pair for s and Copilot runs a pair for s and t
  Then TLC matches the two replies and final saved messages for each pair
  And only calls with identical inputs may exchange replies in this comparison
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Calls and records

**Serial calls**:
One command finishes before another begins. The model starts with no saved messages in one project.

**Workers**:
The main check uses one caller, three status agents, two hook agents and two session names, s and t. The [configuration](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/MCAgentProgress.cfg#L1-L10) fixes nine snapshots and three storage outcomes.

**jobs**:
Each caller's current command, input, phase and observations. The condition pc = done limits each rule to completed calls.

**Record**:
A snapshot for this call, absent when there is no record. A legacy record says Writing without a chat place.

**Invalid**:
A malformed JSON record. A single opening brace makes the record unreadable.

**Chat place**:
A marker, timestamp and session claims. Writing has two valid examples, link1 and link2, as does blue with quick1 and quick2.

**Footer**:
The status output for the snapshot. Writing and Checking stand for the two 19% refunds steps with their bars.

**Quick notes**:
The quick.checking step can display blue or green in this model.

**Message**:
The same progress without a plan bar. A warning reports that the record cannot be read.

**Idle**:
Droid's fallback line says No verification in progress.

**shown**:
The last saved message per agent and session. The model records before at status start or when the hook gets the lock.

**StatusResult**:
The ordered output and unchanged saved messages required of one status call. An empty sequence represents no bytes.

**HookResult**:
The output, save flag and resulting message slots required of one hook call. Gemini uses systemMessage or an empty object, and Copilot uses a progress object or no bytes.

## Checking

**Invariant**:
A rule checked at every reachable state of the configured model.

**StatusRefresh**:
The invariant that checks completed status calls.

**HookChange**:
The invariant that checks completed hook calls.

**OneEach**:
The rule for two finished hooks reading the same new green note. Peers groups those with the same agent and session.

**Green**:
The agent's announcement of the green note.

**Quiet**:
The empty object for Gemini or no bytes for Copilot.

**Test**:
One concrete example checked against the model or running code. A refuted claim states a wrong answer that TLC contradicts with an example.

**Formal model**:
A description of command behavior in TLA+. TLC explored 566,785 distinct serial states, 8,953 [example states](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpots.cfg#L1-L18) and 489 [two-caller states](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressOverlap.cfg#L1-L11).

**Replay**:
The [test harness](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/crosscheck/replay.mjs#L59-L163) runs the real command handler and compares observed results with model steps. This tests examples, not equivalence for all inputs.

## Relationships

- One record produces a status view or no line. Its visible text determines the hook message, not the identity of its chat place.
- One successful save updates one slot before output. The [comparison and save](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L179-L196) share the project lock.
- The [serial examples](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressSpots.tla#L4-L52) and [overlap examples](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgressOverlap.tla#L1-L17) include wrong claims.
- The [running tests](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/test/progress-agents.test.ts#L82-L267) also cover terminal formats, setup, expiry, argument errors and original command failures. Those cases are not general model guarantees.

## Flagged ambiguities

- “Changed” means the visible message changed. A different marker alone does not count. The same step with a different visible note does count.
- “Once” includes simultaneous calls for the same project, agent and session. It does not promise delivery after a crash, timeout or expired memory.
- The model checks one stable message during overlap, not a concurrent record change or output order. Mutation checks still have survivors.
- “Checked” means the model passed for the stated bounds. LemmaScript refused the TypeScript. The check does not prove that the code implements every model step.

## Trusted Computing Base

**Input and routing** *(assumed)*:
The CLI supplies a valid call after resolving the folder, agent and session. The model does not check parsing, stream limits, exit codes or delivery. → [runAgentProgress](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69)

**Original command** *(assumed)*:
The saved command gives one trimmed line or none. The model excludes other effects, multiline output, timing and shell or platform behavior. → [originalCommand and originalLine](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L90-L117)

**Record validation** *(assumed)*:
[Validation](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/progress-record.ts#L52-L105) accepts the sample records with or without valid markers. Malformed JSON yields a warning. → [progressViewAt](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/view.ts#L32-L51)

**Rendering** *(assumed)*:
The renderer supplies the model's lines in UTF-8 without colour or a width limit. No chat search or live agent is included. → [progressLine](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/render.ts#L141-L168)

**Keys** *(assumed)*:
The keys remain distinct and fresh. No collision, expiry or external edit occurs. → [shownName and remember](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L150-L166)

**Project lock** *(assumed)*:
Only one caller holds the operating system lock at a time. The two-call check assumes both obtain it before timeout and release it before output. → [holdingProgressLock](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/progress-record.ts#L203-L249)

**Storage** *(assumed)*:
A replacement succeeds completely or fails before changing that key. The model excludes crashes and combined read and write failures. → [writeState](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/progress-record.ts#L311-L322)

**Translation** *(assumed)*:
The [state machine](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/AgentProgress.tla#L1-L90) and [serial comparison](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/crosscheck/TraceAgentProgress.tla#L1-L27) represent the observations faithfully. No fairness or completion guarantee applies. → [pair comparison](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/models/tla/AgentProgress/crosscheck/TracePairs.tla#L1-L23)

</details>
