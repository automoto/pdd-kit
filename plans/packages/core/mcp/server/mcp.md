Status: draft

# `pdd-kit mcp` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Serves the ast_grep tool to a coding agent over the Model Context Protocol on stdin and stdout.
- **Entrypoints:**
  - `pdd-kit mcp` → `runMcpServer`, `negotiateVersion`, `insideFolder`: Serves the ast_grep tool to a coding agent over the Model Context Protocol on stdin and stdout.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/mcp.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/mcp.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md) · [McpRoots correspondence](../../../../../research/packages/core/mcp/server/root-grants-model.md)

**Conditions and security:** Use the negotiated protocol and current roots. A cancelled call must not publish a later result. Keep searches inside the roots the client granted.

Related operations: [`ast_grep`](../../tools/ast-grep/ast-grep.md).

## Decisions

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit mcp` → [`runMcpServer`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L139-L145), [`negotiateVersion`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L4-L9), `insideFolder`

- **Description:** Serves the ast_grep tool to a coding agent over the Model Context Protocol on stdin and stdout.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`protocol-rules.ts:4-9`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L4-L9)

```typescript
export function negotiateVersion(versions: readonly string[], requested: string): string {
  //@ requires versions.length > 0
  // The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise
  //@ ensures exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === requested
  //@ ensures !exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === versions[0]
  //@ ensures exists(i: nat, i < versions.length && versions[i] === \result)
```

[`protocol-rules.ts:19-22`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L19-L22)

```typescript
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
```

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

</details>

### Invariants

<details>
<summary>The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise</summary>

```mermaid
flowchart LR
    req["initialize, protocolVersion 2025-03-26"] --> known{"spoken by the server?"}
    known -- yes --> same["answers 2025-03-26"]
    known -- "1999-01-01: no" --> newest["answers 2025-11-25"]
```

**Caption:** A client asking for 2025-03-26 gets it; one asking for 1999-01-01 gets the newest, 2025-11-25. Value domain: The version and roots rules read only strings and a boolean; the proof holds in Node for every string both readings can hold, astral characters included, because the version rule compares whole strings and the roots rule compares a path's start only with .., / and \, while a string with a lone surrogate isn't a Lean string and the committed Node test pins each contract for it as Node runs it. The committed test: [`protocol-rules.test.ts:1-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/protocol-rules.test.ts#L1-L66).

**Formal spec**

[`protocol-rules.ts:4-9`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L4-L9)

```typescript
export function negotiateVersion(versions: readonly string[], requested: string): string {
  //@ requires versions.length > 0
  // The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise
  //@ ensures exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === requested
  //@ ensures !exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === versions[0]
  //@ ensures exists(i: nat, i < versions.length && versions[i] === \result)
```

**Tests**

<details>
<summary>Scenario: a client asking for a version the server speaks gets that version</summary>

```gherkin
@test @proved @spotSpokenVersion
Scenario: a client asking for a version the server speaks gets that version
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "2025-06-18"
  Then  the rule returns "2025-06-18"
```

</details>

<details>
<summary>Scenario: a client asking for a version the server doesn't speak gets the newest</summary>

```gherkin
@test @proved @spotUnknownVersion
Scenario: a client asking for a version the server doesn't speak gets the newest
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "1999-01-01"
  Then  the rule returns "2025-11-25"
```

</details>

<details>
<summary>Scenario: a server that speaks one version answers with it when the client asks for another</summary>

```gherkin
@test @proved @spotSingleVersion
Scenario: a server that speaks one version answers with it when the client asks for another
  Given the versions ["2025-11-25"]
  When  the client asks for "2024-11-05"
  Then  the rule returns "2025-11-25"
```

</details>

<details>
<summary>Scenario: refuted: an unknown version is echoed back</summary>

```gherkin
@test @refuted @refuteUnknownVersionEchoed
Scenario: refuted: an unknown version is echoed back
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "1999-01-01"
  Then  the rule returns "1999-01-01"
```

</details>

<details>
<summary>Scenario: refuted: a spoken version is replaced by the newest</summary>

```gherkin
@test @refuted @refuteSpokenVersionReplaced
Scenario: refuted: a spoken version is replaced by the newest
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "2025-06-18"
  Then  the rule returns "2025-11-25"
```

</details>

<details>
<summary>Scenario: lists its protocol versions newest first, none of them empty, so the first is the newest</summary>

```gherkin
@integration @passed
Scenario: lists its protocol versions newest first, none of them empty, so the first is the newest
  Given pdd-kit mcp's protocol versions
  When  the test reads them in order
  Then  each is a YYYY-MM-DD date, later than the one after it
```

</details>

<details>
<summary>Scenario: answers an initialize whose protocol version isn't a string with its newest version</summary>

```gherkin
@integration @passed
Scenario: answers an initialize whose protocol version isn't a string with its newest version
  Given a new pdd-kit mcp server for each input
  When  a client initializes with the protocol version 20251125, or with none
  Then  each answer names the server's newest version
```

</details>

</details>

<details>
<summary>The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..</summary>

```mermaid
flowchart LR
    p["/work/app/src relative to /work/app is src"] --> r{"empty, or relative with a first segment other than ..?"}
    r -- "src, ..cache: yes" --> in["inside"]
    r -- "../etc: no" --> out["outside"]
```

**Caption:** src and a folder named ..cache are inside the root; ../etc is outside. Value domain: The version and roots rules read only strings and a boolean; the proof holds in Node for every string both readings can hold, astral characters included, because the version rule compares whole strings and the roots rule compares a path's start only with .., / and \, while a string with a lone surrogate isn't a Lean string and the committed Node test pins each contract for it as Node runs it. The committed test: [`protocol-rules.test.ts:1-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/protocol-rules.test.ts#L1-L66).

**Formal spec**

[`protocol-rules.ts:19-22`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L19-L22)

```typescript
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
```

[`protocol-rules.spec.lean:57-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.spec.lean#L57-L59)

```lean
theorem indexOf_eq_zero_iff_slice (s t : String) (ht : t.toList.length = 3) :
    JSString.indexOf s t = 0 ↔ JSString.slice s 0 3 = t := by
  rw [indexOf_eq_zero_iff_isPrefixOf s t (fun e => by simp [e] at ht), slice_zero_eq_iff_isPrefixOf s t 3 (by decide) (by simp [ht])]
```

**Tests**

<details>
<summary>Scenario: the root folder itself, whose relative path is empty, counts as inside</summary>

```gherkin
@test @proved @spotRootItself
Scenario: the root folder itself, whose relative path is empty, counts as inside
  Given the relative path "" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a file below the root counts as inside</summary>

```gherkin
@test @proved @spotBelowRoot
Scenario: a file below the root counts as inside
  Given the relative path "src/cache.rs" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a folder whose name starts with one dot counts as inside</summary>

```gherkin
@test @proved @spotDotFolder
Scenario: a folder whose name starts with one dot counts as inside
  Given the relative path ".github/workflows" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a sibling of the root counts as outside</summary>

```gherkin
@test @proved @spotSibling
Scenario: a sibling of the root counts as outside
  Given the relative path "../other/src" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: the root's parent counts as outside</summary>

```gherkin
@test @proved @spotParent
Scenario: the root's parent counts as outside
  Given the relative path ".." that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: a folder named ..cache inside the root counts as inside: its first segment is ..cache, not ..</summary>

```gherkin
@test @proved @spotDotDotName
Scenario: a folder named ..cache inside the root counts as inside: its first segment is ..cache, not ..
  Given the relative path "..cache" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a file in a folder named ..cache inside the root counts as inside</summary>

```gherkin
@test @proved @spotDotDotNameChild
Scenario: a file in a folder named ..cache inside the root counts as inside
  Given the relative path "..cache/x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: the same file, as path.win32.relative writes it, counts as inside</summary>

```gherkin
@test @proved @spotDotDotNameWindowsChild
Scenario: the same file, as path.win32.relative writes it, counts as inside
  Given the relative path "..cache\\x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a file in the root's parent counts as outside</summary>

```gherkin
@test @proved @spotParentChild
Scenario: a file in the root's parent counts as outside
  Given the relative path "../x" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: the same file, as path.win32.relative writes it, counts as outside</summary>

```gherkin
@test @proved @spotParentWindowsChild
Scenario: the same file, as path.win32.relative writes it, counts as outside
  Given the relative path "..\\x" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: a folder on another Windows drive, whose relative path is absolute, counts as outside</summary>

```gherkin
@test @proved @spotOtherDrive
Scenario: a folder on another Windows drive, whose relative path is absolute, counts as outside
  Given the relative path "D:\\work\\src" that is absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: a sibling of the root counts as inside</summary>

```gherkin
@test @refuted @refuteSiblingInside
Scenario: refuted: a sibling of the root counts as inside
  Given the relative path "../other/src" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: a folder on another drive counts as inside</summary>

```gherkin
@test @refuted @refuteOtherDriveInside
Scenario: refuted: a folder on another drive counts as inside
  Given the relative path "D:\\work\\src" that is absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: the root folder itself counts as outside</summary>

```gherkin
@test @refuted @refuteRootItselfOutside
Scenario: refuted: the root folder itself counts as outside
  Given the relative path "" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: a folder named ..cache inside the root counts as outside</summary>

```gherkin
@test @refuted @refuteDotDotNameOutside
Scenario: refuted: a folder named ..cache inside the root counts as outside
  Given the relative path "..cache" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: a file in a folder named ..cache counts as outside</summary>

```gherkin
@test @refuted @refuteDotDotNameChildOutside
Scenario: refuted: a file in a folder named ..cache counts as outside
  Given the relative path "..cache/x" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: the root's parent counts as inside</summary>

```gherkin
@test @refuted @refuteParentInside
Scenario: refuted: the root's parent counts as inside
  Given the relative path ".." that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: a file in the root's parent counts as inside</summary>

```gherkin
@test @refuted @refuteParentChildInside
Scenario: refuted: a file in the root's parent counts as inside
  Given the relative path "../x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: that file, as path.win32.relative writes it, counts as inside</summary>

```gherkin
@test @refuted @refuteParentWindowsChildInside
Scenario: refuted: that file, as path.win32.relative writes it, counts as inside
  Given the relative path "..\\x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: resolves relative paths from the client's root, not the folder the agent started it in</summary>

```gherkin
@integration @passed
Scenario: resolves relative paths from the client's root, not the folder the agent started it in
  Given a client with one root
  When  it calls ast_grep with a relative path
  Then  the path resolves from the root
```

</details>

<details>
<summary>Scenario: a client with roots that lists no local folder may search nothing, not everything</summary>

```gherkin
@integration @passed
Scenario: a client with roots that lists no local folder may search nothing, not everything
  Given a client with roots that lists no local folder
  When  it calls ast_grep
  Then  the call is refused
```

</details>

<details>
<summary>Scenario: asks for absolute paths when the agent starts it in its plugin folder and names no project</summary>

```gherkin
@integration @passed
Scenario: asks for absolute paths when the agent starts it in its plugin folder and names no project
  Given pdd-kit mcp started in its plugin folder, with no roots
  When  a call names a relative path
  Then  the call asks for absolute paths
```

</details>

<details>
<summary>Scenario: searches a missing path inside a root reached through a link the same way as through the root itself</summary>

```gherkin
@integration @passed
Scenario: searches a missing path inside a root reached through a link the same way as through the root itself
  Given a client whose root is a link to the project
  When  it calls ast_grep on missing.rs, and on missing.rs with lib.rs
  Then  the first answers "ast_grep path does not exist: missing.rs", and the second searches lib.rs
```

</details>

<details>
<summary>Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`</summary>

```gherkin
@integration @passed
Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`
  Given a root holding out-link, a link to a folder outside it
  When  it calls ast_grep on out-link/missing.rs, and on out-link/../escape.rs
  Then  the first is refused as outside the roots, and the second never shows the outside file
```

</details>

<details>
<summary>Scenario: refuses a path through a link that loops</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link that loops
  Given a root holding loop, a link to itself
  When  it calls ast_grep on loop, and on loop/missing.rs
  Then  each is refused as outside the roots
```

</details>

<details>
<summary>Scenario: searches a folder inside a root whose name starts with `..`, such as `..cache`, and still refuses the root's parent</summary>

```gherkin
@integration @passed
Scenario: searches a folder inside a root whose name starts with `..`, such as `..cache`, and still refuses the root's parent
  Given a root holding the folder ..cache with kept.rs
  When  it calls ast_grep on ..cache, ..cache/kept.rs and its absolute path, then on .. and ../elsewhere/secret.rs
  Then  the first three search kept.rs, and the last two are refused as outside the roots
```

</details>

<details>
<summary>Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later
  Given a root holding dangling-out and dangling-in, links to missing targets outside and inside it
  When  it calls ast_grep on each, and on each with /sub.rs
  Then  each is refused as outside the roots
```

</details>

<details>
<summary>Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses</summary>

```gherkin
@integration @passed
Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses
  Given chains of two links ending inside the root, outside it, and at a missing target
  When  it calls ast_grep on the first link of each
  Then  the chain ending inside is searched, and the others are refused
```

</details>

</details>

<details>
<summary>With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as pdd-kit mcp
    S->>C: roots/list (request 2)
    C-->>S: roots [/work/app]
    C->>S: ast_grep in /work/app/src
    S-->>C: matches from /work/app/src
```

**Caption:** After the client lists /work/app, a call searches /work/app/src with that answer's roots.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks SearchStartsOnlyWithLatestAnswer over every behavior of the model</summary>

```gherkin
@test @checked @SearchStartsOnlyWithLatestAnswer
Scenario: TLC checks SearchStartsOnlyWithLatestAnswer over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  SearchStartsOnlyWithLatestAnswer holds in every behavior
```

</details>

<details>
<summary>Scenario: a call into the folder the client listed is searched</summary>

```gherkin
@test @checked @SpotListedFolderSearched
Scenario: a call into the folder the client listed is searched
  Given a client with roots that answered roots/list request 1 with f1
  When  it calls ast_grep on a file in f1
  Then  the call's search runs
```

</details>

<details>
<summary>Scenario: a call outside the listed folder is refused</summary>

```gherkin
@test @checked @SpotOutsidePathRefused
Scenario: a call outside the listed folder is refused
  Given a client with roots that answered request 1 with f1
  When  it calls ast_grep on a file in f2
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: a client that listed no folder may search nothing</summary>

```gherkin
@test @checked @SpotNoFolderRefused
Scenario: a client that listed no folder may search nothing
  Given a client with roots that answered request 1 with no folder
  When  it calls ast_grep on a file in f1
  Then  the call is refused: no folder it may search
```

</details>

<details>
<summary>Scenario: a call waiting for one answer searches with the answer to the request that replaced it</summary>

```gherkin
@test @checked @SpotCallWaitsForReplacingRequest
Scenario: a call waiting for one answer searches with the answer to the request that replaced it
  Given a call on f2 waiting for request 1, and request 2 sent after it
  When  the client answers request 1 with f2 and request 2 with f1
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: two calls waiting for the same answer each get their own decision</summary>

```gherkin
@test @checked @SpotTwoCallsEachAnswered
Scenario: two calls waiting for the same answer each get their own decision
  Given calls on f1 and f2 waiting for request 1
  When  the client answers request 1 with f1
  Then  the f1 call is searched and the f2 call is refused as outside
```

</details>

<details>
<summary>Scenario: a client without roots has no fence</summary>

```gherkin
@test @checked @SpotPlainClientUnfenced
Scenario: a client without roots has no fence
  Given a client that declared no roots
  When  it calls ast_grep on a file in no listed folder
  Then  the search runs, and the call is never refused for roots
```

</details>

<details>
<summary>Scenario: a second initialize keeps the roots the client listed</summary>

```gherkin
@test @checked @SpotReinitializeKeepsRoots
Scenario: a second initialize keeps the roots the client listed
  Given a client with roots that answered request 1 with f1 and got a search on f1
  When  it sends initialize again and calls on f1
  Then  the second call is searched too
```

</details>

<details>
<summary>Scenario: a second initialize without roots keeps the session's roots capability</summary>

```gherkin
@test @checked @SpotReinitializeKeepsCapabilities
Scenario: a second initialize without roots keeps the session's roots capability
  Given a client with roots whose request 1 is pending
  When  it sends initialize without roots, answers request 1 with no folder, and calls on f1
  Then  it still declares roots, and the call is refused: no folder
```

</details>

<details>
<summary>Scenario: a missing path inside the listed folder is searched</summary>

```gherkin
@test @checked @SpotMissingInsideSearched
Scenario: a missing path inside the listed folder is searched
  Given a client with roots that answered request 1 with f1
  When  it calls ast_grep on a path in f1 that doesn't exist, under an existing folder of f1
  Then  the call's search runs
```

</details>

<details>
<summary>Scenario: a path through a link whose target doesn't exist is refused, wherever the link points</summary>

```gherkin
@test @checked @SpotDanglingLinkRefused
Scenario: a path through a link whose target doesn't exist is refused, wherever the link points
  Given a client with roots that answered request 1 with f1 and f2
  When  it calls on a link in f1 to a missing target outside the folders, and on one to a missing target in f1
  Then  both calls are refused as outside its roots
```

</details>

<details>
<summary>Scenario: a path through a link that leaves the folders is refused, also when the rest of it is missing</summary>

```gherkin
@test @checked @SpotLinkOutRefused
Scenario: a path through a link that leaves the folders is refused, also when the rest of it is missing
  Given a client with roots that answered request 1 with f1
  When  it calls on a file through a link in f1 to a folder outside, and on a missing path under that link
  Then  both calls are refused as outside its roots
```

</details>

<details>
<summary>Scenario: a path through a link that loops is refused</summary>

```gherkin
@test @checked @SpotLoopRefused
Scenario: a path through a link that loops is refused
  Given a client with roots that answered request 1 with f1
  When  it calls on a link in f1 that loops
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: refuted: a path through a dangling link is searched</summary>

```gherkin
@test @refuted @RefutedDanglingSearched
Scenario: refuted: a path through a dangling link is searched
  Given a client with roots that answered request 1 with f1 and f2
  When  it calls on a link in f1 to a missing target outside the folders
  Then  TLC finds a behavior where it is never searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a missing path inside the listed folder is refused</summary>

```gherkin
@test @refuted @RefutedMissingInsideRefused
Scenario: refuted: a missing path inside the listed folder is refused
  Given a client with roots that answered request 1 with f1
  When  it calls on a missing path in f1
  Then  TLC finds a behavior where it is searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that falls back to the name of a path whose link points at nothing (the dangling-link bypass)</summary>

```gherkin
@test @refuted @RefutedSpecLexicalFallback
Scenario: refuted: a server that falls back to the name of a path whose link points at nothing (the dangling-link bypass)
  Given the latest answer lists f1, and a call's path in f1 goes through a link to a missing target outside the folders
  When  a broken server admits the call by the path's name in f1, as realpath(path).catch(() => path) did
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches through a link whose missing target would be in the folder</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsDanglingInside
Scenario: refuted: a server that searches through a link whose missing target would be in the folder
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as danglingToInside
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches through a link that loops</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsLoop
Scenario: refuted: a server that searches through a link that loops
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as loop
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches through a link that leaves the folders</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsLinkOut
Scenario: refuted: a server that searches through a link that leaves the folders
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as outside
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches a missing path under a link that leaves the folders</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsMissingUnderLink
Scenario: refuted: a server that searches a missing path under a link that leaves the folders
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as missingUnderOutsideLink
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a client that listed no folder gets a search</summary>

```gherkin
@test @refuted @RefutedNoFolderSearches
Scenario: refuted: a client that listed no folder gets a search
  Given a client with roots that answered request 1 with no folder
  When  it calls ast_grep on a file in f1
  Then  TLC finds a behavior where no search runs (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a second initialize withdraws the listed roots (the old behavior)</summary>

```gherkin
@test @refuted @RefutedReinitializeWithdrawsRoots
Scenario: refuted: a second initialize withdraws the listed roots (the old behavior)
  Given a client with roots that answered request 1 with f1
  When  it sends initialize again with roots and calls on f1
  Then  TLC finds a behavior where the call is never refused (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a second initialize without roots drops the roots capability (the old behavior)</summary>

```gherkin
@test @refuted @RefutedReinitializeDropsRoots
Scenario: refuted: a second initialize without roots drops the roots capability (the old behavior)
  Given a client with roots whose request 1 is pending
  When  it sends initialize without roots
  Then  TLC finds a behavior where it keeps declaring roots (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that starts a search on f2 while the answer lists only f1</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsOutside
Scenario: refuted: a server that starts a search on f2 while the answer lists only f1
  Given the latest answer lists f1
  When  a broken server admits a call on f2 with the fence {f1, f2}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches with the answer to a replaced request</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsReplaced
Scenario: refuted: a server that searches with the answer to a replaced request
  Given request 2 is pending and request 1 was answered with f1
  When  a broken server admits a call on f1 with request 1's folders
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches with the folders of an answer that came after its wait ended</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsLate
Scenario: refuted: a server that searches with the folders of an answer that came after its wait ended
  Given request 1 answered with f1 only after its 5 seconds
  When  a broken server admits a call on f1 with {f1}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that starts a search for a path outside the latest answer, with the right fence</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsOutsideFenced
Scenario: refuted: a server that starts a search for a path outside the latest answer, with the right fence
  Given the latest answer lists f1
  When  a broken server admits a call on f2 with the fence {f1}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches with other folders than the latest answer lists</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsNarrower
Scenario: refuted: a server that searches with other folders than the latest answer lists
  Given the latest answer lists f1 and f2
  When  a broken server admits a call on f1 with the fence {f1}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client whose root is the project
  When  it calls with an absolute, a parent, a linked and a glob path outside it
  Then  each is refused as outside its roots, and a link inside the root is skipped
```

</details>

<details>
<summary>Scenario: searches a missing path inside a root reached through a link the same way as through the root itself</summary>

```gherkin
@integration @passed
Scenario: searches a missing path inside a root reached through a link the same way as through the root itself
  Given a root reached through a link
  When  the client calls on a missing path under it
  Then  it is searched as through the root itself
```

</details>

<details>
<summary>Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`</summary>

```gherkin
@integration @passed
Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`
  Given a link in the root to a folder outside
  When  the client calls on a missing path under it, or through `..`
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later
  Given links in the root to a missing target outside it and to one inside it
  When  the client calls on each link and on a path under it
  Then  each call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses</summary>

```gherkin
@integration @passed
Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses
  Given chains of two links ending inside the root, outside it, and at a missing target
  When  the client calls on each, with and without a child path
  Then  the one inside is searched, and the others are refused
```

</details>

<details>
<summary>Scenario: refuses a path through a link that loops</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link that loops
  Given a link in the root that loops
  When  the client calls on it
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: a client with roots that lists no local folder may search nothing, not everything</summary>

```gherkin
@integration @passed
Scenario: a client with roots that lists no local folder may search nothing, not everything
  Given a client with roots that lists nothing, a remote share or an https URL
  When  it calls on a file in the project
  Then  the call is refused: no folder it may search
```

</details>

<details>
<summary>Scenario: leaves out a root whose folder doesn't exist, and grants nothing when that was the only one</summary>

```gherkin
@integration @passed
Scenario: leaves out a root whose folder doesn't exist, and grants nothing when that was the only one
  Given roots naming a missing folder, alone or beside the project
  When  the client calls on lib.rs
  Then  it is searched beside the project, and refused alone
```

</details>

<details>
<summary>Scenario: a call whose paths were checked against roots withdrawn meanwhile waits and checks them again</summary>

```gherkin
@integration @passed
Scenario: a call whose paths were checked against roots withdrawn meanwhile waits and checks them again
  Given a call checked against the project while roots/list_changed arrives
  When  the new answer lists only another folder
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: a call waiting for one roots answer searches with the answer to the request that replaced it</summary>

```gherkin
@integration @passed
Scenario: a call waiting for one roots answer searches with the answer to the request that replaced it
  Given a call waiting for request 1 while request 2 is sent
  When  request 1 lists the project and request 2 lists elsewhere
  Then  the call searches elsewhere
```

</details>

<details>
<summary>Scenario: refuses a second initialize and keeps the session's capabilities and roots</summary>

```gherkin
@integration @passed
Scenario: refuses a second initialize and keeps the session's capabilities and roots
  Given a client with roots, before and after its roots answer
  When  it sends initialize again
  Then  it gets -32600, and the roots it listed still apply
```

</details>

</details>

<details>
<summary>An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as pdd-kit mcp
    S->>C: roots/list (request 1)
    S->>C: roots/list (request 2)
    C-->>S: answer to 1: [/]
    C-->>S: answer to 2: [/work/app]
    Note over S: roots stay [/work/app]
```

**Caption:** A late answer to request 1, naming /, can't widen the roots that request 2 set to /work/app.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks StaleAnswerChangesNothing over every behavior of the model</summary>

```gherkin
@test @checked @StaleAnswerChangesNothing
Scenario: TLC checks StaleAnswerChangesNothing over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  StaleAnswerChangesNothing holds in every behavior
```

</details>

<details>
<summary>Scenario: an answer to a replaced request can't bring back its roots</summary>

```gherkin
@test @checked @SpotStaleAnswerIgnored
Scenario: an answer to a replaced request can't bring back its roots
  Given requests 1 and 2 sent, and request 2 answered with f1
  When  request 1's answer, f2, comes after it, and the client calls on f2
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: an answer after the 5-second wait grants nothing</summary>

```gherkin
@test @checked @SpotLateAnswerIgnored
Scenario: an answer after the 5-second wait grants nothing
  Given request 1's 5 seconds have passed with no answer
  When  the client answers it with f1 and calls on f1
  Then  the call is refused: no folder
```

</details>

<details>
<summary>Scenario: an error answer grants nothing</summary>

```gherkin
@test @checked @SpotErrorAnswerGrantsNothing
Scenario: an error answer grants nothing
  Given request 1 answered with a JSON-RPC error
  When  the client calls on f1
  Then  the call is refused: no folder
```

</details>

<details>
<summary>Scenario: a result sent after an error answer is not the latest answer, and grants nothing</summary>

```gherkin
@test @checked @SpotResultAfterErrorIgnored
Scenario: a result sent after an error answer is not the latest answer, and grants nothing
  Given request 1 answered with a JSON-RPC error
  When  the client then answers request 1 with f1 and calls on f1
  Then  the result never counts as the latest answer, and the call is refused: no folder
```

</details>

<details>
<summary>Scenario: refuted: an answer to a replaced request grants its folder</summary>

```gherkin
@test @refuted @RefutedStaleAnswerGrants
Scenario: refuted: an answer to a replaced request grants its folder
  Given requests 1 and 2, request 2 answered with f1, then request 1 with f2
  When  the client calls on f2
  Then  TLC finds a behavior where it is never searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: an answer after the 5-second wait grants its folder</summary>

```gherkin
@test @refuted @RefutedLateAnswerGrants
Scenario: refuted: an answer after the 5-second wait grants its folder
  Given request 1 answered with f1 after its wait ended
  When  the client calls on f1
  Then  TLC finds a behavior where it is never searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that sets the fence from a replaced request's answer</summary>

```gherkin
@test @refuted @RefutedSpecStaleSetsFence
Scenario: refuted: a server that sets the fence from a replaced request's answer
  Given request 2 is pending
  When  a broken server sets the fence to request 1's answer, f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that sets the fence from a late answer</summary>

```gherkin
@test @refuted @RefutedSpecLateSetsFence
Scenario: refuted: a server that sets the fence from a late answer
  Given request 1's wait ended before its answer, f1, came
  When  a broken server sets the fence to f1
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that moves the workspace to a replaced request's folder</summary>

```gherkin
@test @refuted @RefutedSpecStaleMovesWorkspace
Scenario: refuted: a server that moves the workspace to a replaced request's folder
  Given request 2 is pending and the workspace is f1
  When  a broken server moves it to request 1's folder, f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that moves the workspace when a replaced request settles after the latest one</summary>

```gherkin
@test @refuted @RefutedSpecStaleMovesSettledWorkspace
Scenario: refuted: a server that moves the workspace when a replaced request settles after the latest one
  Given request 2 settled with f1 and f2, fence {f1, f2}, workspace f1
  When  replaced request 1 settles and a broken server moves the workspace to f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server whose initialize moves the workspace</summary>

```gherkin
@test @refuted @RefutedSpecInitMovesWorkspace
Scenario: refuted: a server whose initialize moves the workspace
  Given a server before initialize, with its start folder as workspace
  When  a broken server handles initialize and moves the workspace to f1
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server whose latest answer sets the fence right but the workspace to a folder it doesn't list</summary>

```gherkin
@test @refuted @RefutedSpecAppliesOtherWorkspace
Scenario: refuted: a server whose latest answer sets the fence right but the workspace to a folder it doesn't list
  Given the latest answer, f1, is being applied
  When  a broken server sets the fence to {f1} and the workspace to f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that clears the fence with no new request</summary>

```gherkin
@test @refuted @RefutedSpecStaleClearsFence
Scenario: refuted: a server that clears the fence with no new request
  Given the fence is f1 from the latest answer
  When  a broken server sets it to nothing without asking again
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: a late answer to an earlier roots request can't bring back the roots that replaced it</summary>

```gherkin
@integration @passed
Scenario: a late answer to an earlier roots request can't bring back the roots that replaced it
  Given request 1 answered late with elsewhere after request 2 listed the project
  When  the client calls on elsewhere/secret.rs
  Then  the call is refused
```

</details>

<details>
<summary>Scenario: a client with roots that never answers may search nothing, and a late answer grants nothing</summary>

```gherkin
@integration @passed
Scenario: a client with roots that never answers may search nothing, and a late answer grants nothing
  Given a client that doesn't answer roots/list for 5 seconds
  When  it calls, then answers late and calls again
  Then  both calls are refused: no folder
```

</details>

</details>

<details>
<summary>The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none</summary>

```mermaid
stateDiagram-v2
    state "call 7 pending" as P
    state "answered once" as A
    state "cancelled, no answer" as X
    P --> A: search ends
    P --> X: notifications/cancelled
    A --> A: a second answer refused
```

**Caption:** Call 7 is answered once, or, cancelled before its answer, not at all.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks OneResponsePerCall over every behavior of the model</summary>

```gherkin
@test @checked @OneResponsePerCall
Scenario: TLC checks OneResponsePerCall over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  OneResponsePerCall holds in every behavior
```

</details>

<details>
<summary>Scenario: a call cancelled while it waits for the roots gets no response</summary>

```gherkin
@test @checked @SpotCancelledWhileWaitingDropped
Scenario: a call cancelled while it waits for the roots gets no response
  Given a call on f1 waiting for request 1
  When  the client cancels it, then answers request 1 with no folder
  Then  the call finishes with no response
```

</details>

<details>
<summary>Scenario: a call cancelled while it waits gets no refusal for a path outside the roots</summary>

```gherkin
@test @checked @SpotCancelledOutsideDropped
Scenario: a call cancelled while it waits gets no refusal for a path outside the roots
  Given a call on f2 waiting for request 1
  When  the client cancels it, then answers request 1 with f1
  Then  the call finishes with no response
```

</details>

<details>
<summary>Scenario: a call cancelled during its search gets no response</summary>

```gherkin
@test @checked @SpotCancelledWhileSearchingDropped
Scenario: a call cancelled during its search gets no response
  Given a call on f1 whose search is running
  When  the client cancels it
  Then  no response is written for it
```

</details>

<details>
<summary>Scenario: a cancellation after the response changes nothing</summary>

```gherkin
@test @checked @SpotCancelAfterResponseIgnored
Scenario: a cancellation after the response changes nothing
  Given a call on f1 that got its response
  When  the client cancels it
  Then  it has exactly one response
```

</details>

<details>
<summary>Scenario: a cancellation read after the call finished, before its write, changes nothing</summary>

```gherkin
@test @checked @SpotCancelAfterFinishWritten
Scenario: a cancellation read after the call finished, before its write, changes nothing
  Given a call on f1 whose handler has returned its result but not yet written it
  When  the server reads the client's cancellation
  Then  the call's one response is still written
```

</details>

<details>
<summary>Scenario: a call with invalid arguments is answered at once</summary>

```gherkin
@test @checked @SpotInvalidCallAnswered
Scenario: a call with invalid arguments is answered at once
  Given a client with roots
  When  it calls ast_grep with invalid arguments
  Then  the call gets one invalid-arguments response
```

</details>

<details>
<summary>Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the no-folder refusal</summary>

```gherkin
@test @refuted @RefutedCancelledWaitingRefused
Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the no-folder refusal
  Given a call on f1 waiting for request 1, which the client cancels
  When  the client answers request 1 with no folder
  Then  TLC finds a behavior with no refusal (counterexample); on the pre-fix model this claim held
```

</details>

<details>
<summary>Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the outside refusal</summary>

```gherkin
@test @refuted @RefutedCancelledOutsideRefused
Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the outside refusal
  Given a call on f2 waiting for request 1, which the client cancels
  When  the client answers request 1 with f1
  Then  TLC finds a behavior with no refusal (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a cancellation read after the call finished drops its response</summary>

```gherkin
@test @refuted @RefutedCancelAfterFinishDropped
Scenario: refuted: a cancellation read after the call finished drops its response
  Given a call on f1 whose handler has returned its result
  When  the server reads the client's cancellation
  Then  TLC finds the behavior where the response is written (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a cancellation never reaches a running search</summary>

```gherkin
@test @refuted @RefutedNoCancelDuringSearch
Scenario: refuted: a cancellation never reaches a running search
  Given a call on f1 whose search is running
  When  the client cancels it
  Then  TLC finds the behavior where it does (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that writes two responses for one call</summary>

```gherkin
@test @refuted @RefutedSpecWritesTwice
Scenario: refuted: a server that writes two responses for one call
  Given a call that finished with a result
  When  a broken server writes it twice
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that answers a call whose cancellation it read</summary>

```gherkin
@test @refuted @RefutedSpecAnswersCancelled
Scenario: refuted: a server that answers a call whose cancellation it read
  Given a waiting call whose cancellation the server read
  When  a broken server writes the no-folder refusal for it
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that never answers a call</summary>

```gherkin
@test @refuted @RefutedSpecNeverAnswers
Scenario: refuted: a server that never answers a call
  Given a call waiting for request 2
  When  a broken server never moves again
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: drops the answer to a call the client cancelled, and keeps serving</summary>

```gherkin
@integration @passed
Scenario: drops the answer to a call the client cancelled, and keeps serving
  Given a call searching a large file
  When  the client cancels it and sends ping
  Then  ping is answered and the call never is
```

</details>

<details>
<summary>Scenario: drops the answer to a call cancelled while it waits for the roots, whether the roots then grant nothing or leave its path outside</summary>

```gherkin
@integration @passed
Scenario: drops the answer to a call cancelled while it waits for the roots, whether the roots then grant nothing or leave its path outside
  Given a call cancelled while it waits for roots/list
  When  the answer lists no folder, or a folder its path is outside
  Then  the call gets no response
```

</details>

<details>
<summary>Scenario: returns bad arguments and refusals as tool errors the model can read</summary>

```gherkin
@integration @passed
Scenario: returns bad arguments and refusals as tool errors the model can read
  Given a client
  When  it calls with bad arguments, a URL, or an unknown tool
  Then  each gets one error response
```

</details>

</details>

<details>
<summary>After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as pdd-kit mcp
    C->>S: ast_grep (call 3)
    C->>S: stdin closes
    S-->>C: answer to call 3
    Note over S: then the server ends
```

**Caption:** Call 3, pending when stdin closed, is answered before the server ends. The model's property covers tool calls only: a roots/list resolution still pending may finish after the server returns.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks EndsOnlyWhenHandled over every behavior of the model</summary>

```gherkin
@test @checked @EndsOnlyWhenHandled
Scenario: TLC checks EndsOnlyWhenHandled over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  EndsOnlyWhenHandled holds in every behavior
```

</details>

<details>
<summary>Scenario: TLC checks StdinCloseLeadsToEnd over every behavior of the model</summary>

```gherkin
@test @checked @StdinCloseLeadsToEnd
Scenario: TLC checks StdinCloseLeadsToEnd over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  StdinCloseLeadsToEnd holds in every behavior
```

</details>

<details>
<summary>Scenario: closing stdin answers a call still waiting for the roots before the server ends</summary>

```gherkin
@test @checked @SpotCloseAnswersPendingCall
Scenario: closing stdin answers a call still waiting for the roots before the server ends
  Given a call on f1 waiting for request 1
  When  the client closes stdin
  Then  the call is refused (no folder) and the server ends after that
```

</details>

<details>
<summary>Scenario: refuted: the server ends before a pending call is answered</summary>

```gherkin
@test @refuted @RefutedEndsBeforePendingCall
Scenario: refuted: the server ends before a pending call is answered
  Given a call on f1 waiting for request 1
  When  the client closes stdin
  Then  TLC finds a behavior where the server ends with the call answered (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that ends while a call still waits</summary>

```gherkin
@test @refuted @RefutedSpecEndsWhileWaiting
Scenario: refuted: a server that ends while a call still waits
  Given stdin closed and a call waiting
  When  a broken server ends
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that ends before writing a finished call's response</summary>

```gherkin
@test @refuted @RefutedSpecEndsBeforeWrite
Scenario: refuted: a server that ends before writing a finished call's response
  Given stdin closed and a call finished with a result not yet written
  When  a broken server ends
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that finishes a call without writing its response, then ends</summary>

```gherkin
@test @refuted @RefutedSpecEndsAfterDroppingResponse
Scenario: refuted: a server that finishes a call without writing its response, then ends
  Given stdin closed and a call done with a result but no response written, and no cancellation read
  When  a broken server ends
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that never ends after stdin closes</summary>

```gherkin
@test @refuted @RefutedSpecNeverEnds
Scenario: refuted: a server that never ends after stdin closes
  Given stdin closed and no call pending
  When  a broken server never ends
  Then  the spec rejects StdinCloseLeadsToEnd (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: finishes the calls already made when the client closes stdin</summary>

```gherkin
@integration @passed
Scenario: finishes the calls already made when the client closes stdin
  Given a call sent just before stdin closes
  When  the server exits
  Then  the call's answer was written first
```

</details>

</details>

<details>
<summary>With a client that declares roots, pdd-kit mcp refuses or skips every path outside them, including through a link, while the folders don't change during the call</summary>

```mermaid
flowchart LR
    call["ast_grep paths: /etc, ../x, link-to-/etc"] --> fence["roots fence: /work/app"] --> out["each refused or skipped"]
```

**Caption:** Absolute, parent and linked paths outside /work/app are refused or skipped.

**Tests**

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client with the root /work/app
  When  it calls ast_grep on /etc, ../x and a link to /etc
  Then  each is refused or skipped
```

</details>

</details>

<details>
<summary>pdd-kit mcp writes nothing but JSON-RPC to stdout</summary>

```mermaid
flowchart LR
    s["pdd-kit mcp"] -- "JSON-RPC only" --> out["stdout"]
    s -- "diagnostics" --> err["stderr"]
```

**Caption:** Diagnostics go to stderr, so the client never reads a stray line.

**Tests**

<details>
<summary>Scenario: writes nothing but JSON-RPC to stdout, negotiates the version, and answers ping</summary>

```gherkin
@integration @passed
Scenario: writes nothing but JSON-RPC to stdout, negotiates the version, and answers ping
  Given a client connected over stdio
  When  it asks for 2025-06-18, then 1999-01-01
  Then  the answers name 2025-06-18, then 2025-11-25, and every stdout line is JSON-RPC
```

</details>

</details>

<details>
<summary>With a client that declares roots, no file outside its roots is searched, even through a link, while the folders searched don't change</summary>

```mermaid
flowchart LR
    roots["roots: /work/app"] --> server["latest roots answer"] --> paths["paths checked against roots"] --> native["each file's real path checked"] --> out["/etc via a link: skipped"]
```

**Caption:** Three checks in a row keep the search inside /work/app: the roots in force, the paths named, and each file's real path.

**Tests**

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client with the root /work/app
  When  it calls ast_grep on /etc, ../x and a link to /etc
  Then  each is refused or skipped
```

</details>

Still open: the roots in force are checked by the TLA+ model and the paths by LemmaScript, and each file's real path is tested, with realpath and canonicalize trusted between them; is a test that searches through a link swapped mid-search needed? Until someone answers, the plan assumes paths don't change during a search.

</details>

# Glossary

[Glossary](../../../../glossary.md)
