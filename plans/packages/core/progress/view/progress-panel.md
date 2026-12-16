Status: draft

# `progressPanel` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `selection`, `preview`, `chat` |

# Summary

- **What it does:** The panel lets you choose a row, open its preview, go back or paste its link.
- **Entrypoints:**
  - `progressPanel(cwd, host)` → `progressPanel`: The panel lets you choose a row, open its preview, go back or paste its link.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/progress-panel.md) · [Proof strategy](../../../../../research/packages/core/progress/view/progress-panel.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[Status Panel scope and limits](../../../../../research/panel-selection.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [StatusPanel correspondence](../../../../../research/preview-ownership-model.md)

**Conditions and security:** Keep a surviving selection. A stale read must not replace a newer preview.

Related operations: [`Atomic /pdd-status`](../../../../apps/atomic-extension/pdd-status.md), [`OpenCode /pdd-status`](../../../../apps/opencode-plugin/tui-plugin/status-dialog.md).

## Decisions

[Review: Status Panel](../../../../../research/panel-selection.md#intent-review).

# Entrypoints

## 1. `progressPanel(cwd, host)` → [`progressPanel`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L250-L352)

- **Description:** The panel lets you choose a row, open its preview, go back or paste its link.

### Formal Model

<details>
<summary>Formal model</summary>

[`StatusPanelSpec.tla:4-7`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L4-L7)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer"}
```

[`StatusPanelSpec.tla:9-23`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L9-L23)

```tla
\* Arrows stop at list ends and reloads keep a surviving key or select the last step, then the first answer if no step remains.
Selection(p, e, q) ==
    /\ q.rows = (IF e[1] = "load" THEN e[2] ELSE p.rows)
    /\ IF q.rows = <<>> THEN q.selected = ""
       ELSE LET i == Point(q.rows, q.selected)
                old == At(q.rows, p.selected)
            IN /\ At(q.rows, q.selected) # {}
               /\ IF old = {} THEN
                      IF q.rows = <<"answer">> THEN i = 1
                      ELSE q.rows[i] # "answer" /\ (\A j \in DOMAIN q.rows : j > i => q.rows[j] = "answer")
                  ELSE IF p.target = "" /\ e[1] \in {"up", "down"} THEN
                      LET j == Point(p.rows, p.selected)
                          next == IF e[1] = "up" THEN j - 1 ELSE j + 1
                      IN i = (IF next \in DOMAIN p.rows THEN next ELSE j)
                  ELSE q.selected = p.selected
```

[`StatusPanelSpec.tla:25-39`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L25-L39)

```tla
\* Enter opens the selected recording even on a reused key, and only that preview's read can change its chat before Escape returns to the list.
Preview(p, e, q) ==
    /\ q.visible.card = q.target
    /\ IF p.target = "" /\ p.selected # "" /\ e[1] = "enter" THEN
           LET t == p.rows[Point(p.rows, p.selected)]
           IN /\ q.target = t
              /\ IF t \notin Places THEN q.visible.chat = "unreachable"
                 ELSE IF p.cache[t].chat \in {"none", "loading"} THEN
                     q.visible.chat = "loading" /\ q.visible.ticket = Len(p.jobs) + 1
                 ELSE q.visible = p.cache[t]
       ELSE IF e[1] = "esc" THEN q.target = ""
       ELSE /\ q.target = p.target
            /\ IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ e[2] = p.visible.ticket THEN
                   q.visible.chat = e[1] /\ q.visible.ticket = 0
               ELSE q.visible = p.visible
```

[`StatusPanelSpec.tla:41-46`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L41-L46)

```tla
\* Only p in a linked preview pastes its link on close, and callbacks after disposal leave the display and cache unchanged.
Exit(p, e, q) ==
    LET paste == e[1] = "p" /\ p.target \in Places
    IN /\ q.pasted = (IF paste THEN p.target ELSE p.pasted)
       /\ (q.closed <=> p.closed \/ paste \/ e[1] = "dispose" \/ (e[1] = "esc" /\ p.target = ""))
       /\ (p.closed => <<q.rows, q.selected, q.visible, q.cache>> = <<p.rows, p.selected, p.visible, p.cache>>)
```

[`StatusPanelSpec.tla:48-59`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L48-L59)

```tla
Latest(p, t, i) ==
    /\ p.jobs[i].target = t
    /\ \A j \in DOMAIN p.jobs : j > i => p.jobs[j].target # t

\* Only the latest opening that starts a search for a recording can save its result, even while another recording is open.
Cache(p, e, q) ==
    /\ (e[1] = "import" => (q.jobs[e[2]].stage = "root" <=> ~p.closed /\ p.visible.ticket = e[2]))
    /\ \A t \in Places :
        IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ Latest(p, t, e[2]) THEN
            q.cache[t] = [card |-> t, chat |-> e[1], ticket |-> 0]
        ELSE IF Len(q.jobs) > Len(p.jobs) /\ q.target = t THEN q.cache[t] = q.visible
        ELSE q.cache[t] = p.cache[t]
```

[`MCStatusPanel.tla:5-15`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/MCStatusPanel.tla#L5-L15)

```tla
TypeOK ==
    /\ s.rows \in Lists /\ s.closed \in BOOLEAN /\ s.pasted \in Linked \cup {""}
    /\ s.visible.chat \in {"none", "loading", "found", "unreachable"}
    /\ s.visible.ticket \in 0..Len(s.jobs) /\ Len(s.jobs) <= MaxReads
    /\ \A t \in Linked : s.cache[t] = Empty \/ s.cache[t].card = t
    /\ \A i \in DOMAIN s.jobs : s.jobs[i].stage \in {"import", "root", "read", "done"}

PanelSelection == \A e \in Events(s) : Intent!Selection(s, e, Step(s, e))
PanelPreview == \A e \in Events(s) : Intent!Preview(s, e, Step(s, e))
PanelExit == \A e \in Events(s) : Intent!Exit(s, e, Step(s, e))
PanelCache == \A e \in Events(s) : Intent!Cache(s, e, Step(s, e))
```

</details>

### Invariants

<details>
<summary>Arrows stop at list ends and reloads keep a surviving key or select the last step, then the first answer if no step remains.</summary>

```mermaid
flowchart LR
  A["plan, answer: plan selected"] -->|Down| B["answer selected"]
  B -->|insert old before plan| C["answer still selected"]
  C -->|Down| C
  C -->|remove answer| D["plan selected"]
  D -->|empty list| E["no selection"]
```

**Caption:** Inserting a step changes the answer's position but keeps its key. Removing the answer selects the last step.

**Formal model**

[`StatusPanelSpec.tla:4-7`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L4-L7)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer"}
```

[`StatusPanelSpec.tla:9-23`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L9-L23)

```tla
\* Arrows stop at list ends and reloads keep a surviving key or select the last step, then the first answer if no step remains.
Selection(p, e, q) ==
    /\ q.rows = (IF e[1] = "load" THEN e[2] ELSE p.rows)
    /\ IF q.rows = <<>> THEN q.selected = ""
       ELSE LET i == Point(q.rows, q.selected)
                old == At(q.rows, p.selected)
            IN /\ At(q.rows, q.selected) # {}
               /\ IF old = {} THEN
                      IF q.rows = <<"answer">> THEN i = 1
                      ELSE q.rows[i] # "answer" /\ (\A j \in DOMAIN q.rows : j > i => q.rows[j] = "answer")
                  ELSE IF p.target = "" /\ e[1] \in {"up", "down"} THEN
                      LET j == Point(p.rows, p.selected)
                          next == IF e[1] = "up" THEN j - 1 ELSE j + 1
                      IN i = (IF next \in DOMAIN p.rows THEN next ELSE j)
                  ELSE q.selected = p.selected
```

**Tests**

<details>
<summary>Scenario: A step appears above the selected answer</summary>

```gherkin
@test @checked @SpotPanelPointer
Scenario: A step appears above the selected answer
  Given the list contains plan and answer with plan selected
  When  Down selects answer and a reload inserts old before plan
  Then  answer stays selected even after another Down
  And   removing answer selects plan
  And   two Up keys stop at old and an empty reload removes the selection
```

</details>

<details>
<summary>Scenario: The answer does not keep its old position</summary>

```gherkin
@test @refuted @RefutedPanelIndex
Scenario: The answer does not keep its old position
  Given answer is second in the list and selected
  When  a claim keeps the pointer on the second row after old appears first
  Then  TLC rejects the claim because the second row now names plan
```

</details>

<details>
<summary>Scenario: An answer is the only row</summary>

```gherkin
@test @checked @PanelSelection
Scenario: An answer is the only row
  Given one panel with at most three fresh chat reads and eight possible lists
  When  a reload replaces first with answer alone
  Then  the pointer selects answer
```

</details>

<details>
<summary>Scenario: An earlier answer changes the key of Mode</summary>

```gherkin
@integration @passed
Scenario: An earlier answer changes the key of Mode
  Given the running panel selects Mode at answer index 0 in demo
  When  Size precedes Mode in the plan’s Decisions section and the progress record changes
  Then  the pointer selects Contracts written and checked although Mode remains in the list
```

</details>

</details>

<details>
<summary>Enter opens the selected recording even on a reused key, and only that preview's read can change its chat before Escape returns to the list.</summary>

```mermaid
sequenceDiagram
    participant You
    participant Panel
    participant Reader
    You->>Panel: Enter on first
    Panel->>Reader: Read 1
    You->>Panel: Escape and Enter on first again
    Panel->>Reader: Read 2
    Reader-->>Panel: Read 2 found the chat
    Reader-->>Panel: Read 1 missed it
    Panel-->>You: Still found
    You->>Panel: Escape and Enter again
    Panel-->>You: Cached success
```

**Caption:** Read 1 cannot replace the open card. Reopening still shows the result of read 2.

**Formal model**

[`StatusPanelSpec.tla:4-7`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L4-L7)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer"}
```

[`StatusPanelSpec.tla:25-39`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L25-L39)

```tla
\* Enter opens the selected recording even on a reused key, and only that preview's read can change its chat before Escape returns to the list.
Preview(p, e, q) ==
    /\ q.visible.card = q.target
    /\ IF p.target = "" /\ p.selected # "" /\ e[1] = "enter" THEN
           LET t == p.rows[Point(p.rows, p.selected)]
           IN /\ q.target = t
              /\ IF t \notin Places THEN q.visible.chat = "unreachable"
                 ELSE IF p.cache[t].chat \in {"none", "loading"} THEN
                     q.visible.chat = "loading" /\ q.visible.ticket = Len(p.jobs) + 1
                 ELSE q.visible = p.cache[t]
       ELSE IF e[1] = "esc" THEN q.target = ""
       ELSE /\ q.target = p.target
            /\ IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ e[2] = p.visible.ticket THEN
                   q.visible.chat = e[1] /\ q.visible.ticket = 0
               ELSE q.visible = p.visible
```

**Tests**

<details>
<summary>Scenario: Escape beats the import</summary>

```gherkin
@test @checked @SpotPanelEarlyBack
Scenario: Escape beats the import
  Given first is loading
  When  Escape precedes the import completion
  Then  the list keeps quick selected without a paste or cached result
  And   the job ends and the next Escape closes the panel
```

</details>

<details>
<summary>Scenario: A late reply belongs to a different recording</summary>

```gherkin
@test @checked @SpotPanelLate
Scenario: A late reply belongs to a different recording
  Given first is reading and Escape returns to the list
  When  second opens before first returns a result
  Then  second stays loading and reopening first uses its cached result without a third read
```

</details>

<details>
<summary>Scenario: Two reads of first finish in creation order</summary>

```gherkin
@test @checked @SpotPanelSame
Scenario: Two reads of first finish in creation order
  Given two openings of first started separate reads
  When  read 1 misses the chat before read 2 finds it
  Then  the preview stays loading until read 2 shows the chat
```

</details>

<details>
<summary>Scenario: A matching row does not identify the active read</summary>

```gherkin
@test @refuted @RefutedPanelOldReply
Scenario: A matching row does not identify the active read
  Given the second opening of first is loading
  When  a claim lets read 1 show its miss in that opening
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: An exceptional rejection leaves the loading card alone</summary>

```gherkin
@test @checked @PanelPreview
Scenario: An exceptional rejection leaves the loading card alone
  Given first has an open loading card and a pending search
  When  that search rejects instead of returning a result
  Then  the same card stays loading
```

</details>

<details>
<summary>Scenario: The specification rejects seven incorrect transitions</summary>

```gherkin
@test @checked @RejectWrongSteps
Scenario: The specification rejects seven incorrect transitions
  Given the pointer, replacement, change and repeated opening examples
  When  a step skips a reload, picks a wrong row, changes the card, shows or saves a stale result or pastes the wrong link
  Then  its selection, preview, cache or exit rule rejects that step
```

</details>

<details>
<summary>Scenario: Immediate Escape leaves no preview or unhandled rejection</summary>

```gherkin
@integration @passed
Scenario: Immediate Escape leaves no preview or unhandled rejection
  Given the running panel shows a linked plan step
  When  Enter and Escape arrive in the same turn
  Then  the list remains open with no late preview or observed unhandled rejection
```

</details>

</details>

<details>
<summary>Only the latest opening that starts a search for a recording can save its result, even while another recording is open.</summary>

```mermaid
flowchart LR
  A["Reply 1 for first"] --> B{"A later search for first?"}
  B -->|Yes| C["Discard reply 1"]
  B -->|No, only second opened| D["Save reply 1 for first"]
```

**Caption:** A newer search for first takes its place. A search for second leaves first's place alone.

**Formal model**

[`StatusPanelSpec.tla:48-59`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L48-L59)

```tla
Latest(p, t, i) ==
    /\ p.jobs[i].target = t
    /\ \A j \in DOMAIN p.jobs : j > i => p.jobs[j].target # t

\* Only the latest opening that starts a search for a recording can save its result, even while another recording is open.
Cache(p, e, q) ==
    /\ (e[1] = "import" => (q.jobs[e[2]].stage = "root" <=> ~p.closed /\ p.visible.ticket = e[2]))
    /\ \A t \in Places :
        IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ Latest(p, t, e[2]) THEN
            q.cache[t] = [card |-> t, chat |-> e[1], ticket |-> 0]
        ELSE IF Len(q.jobs) > Len(p.jobs) /\ q.target = t THEN q.cache[t] = q.visible
        ELSE q.cache[t] = p.cache[t]
```

**Tests**

<details>
<summary>Scenario: The first read finishes last</summary>

```gherkin
@test @checked @SpotPanelCache
Scenario: The first read finishes last
  Given read 2 of first showed the chat
  When  read 1 misses the chat after read 2 finishes
  Then  the card still shows the chat and reopening first shows the chat again
```

</details>

<details>
<summary>Scenario: An old miss cannot replace a newer success</summary>

```gherkin
@test @refuted @RefutedPanelNewestRead
Scenario: An old miss cannot replace a newer success
  Given the first read misses after the second read succeeds for first
  When  a claim says reopening shows the late miss
  Then  TLC rejects the claim at event 12
```

</details>

<details>
<summary>Scenario: Reopen during the import</summary>

```gherkin
@test @checked @SpotPanelReopen
Scenario: Reopen during the import
  Given two openings of first precede the first import completion
  When  each import finishes
  Then  the first job stops and the second reads and shows the chat
```

</details>

<details>
<summary>Scenario: Another target does not cancel the first read</summary>

```gherkin
@test @checked @PanelCache
Scenario: Another target does not cancel the first read
  Given first started reading and second now has its own read
  When  the first read succeeds
  Then  the cache saves the result for first without replacing the entry for second
```

</details>

<details>
<summary>Scenario: The running panel reuses the second result</summary>

```gherkin
@integration @passed
Scenario: The running panel reuses the second result
  Given the contracts step in refunds has two pending reads
  When  read 2 succeeds before read 1 reports a missing marker
  Then  the open and reopened previews both show newer result
```

</details>

<details>
<summary>Scenario: Immediate reopening calls the host reader once</summary>

```gherkin
@integration @passed
Scenario: Immediate reopening calls the host reader once
  Given the contracts step in refunds has a chat link
  When  Enter, Escape and Enter arrive before the reader loads
  Then  one host read supplies the reopened preview
```

</details>

<details>
<summary>Scenario: The other row keeps its own result</summary>

```gherkin
@integration @passed
Scenario: The other row keeps its own result
  Given the contracts step is reading when the first plan step opens
  When  the contracts chat arrives and the first step stays loading
  Then  reopening the contracts step shows contracts chat before and after the first step's miss
```

</details>

</details>

<details>
<summary>Only p in a linked preview pastes its link on close, and callbacks after disposal leave the display and cache unchanged.</summary>

```mermaid
flowchart LR
  A["Open first"] --> B["List changes to second"]
  B -->|p| C["Paste first and close"]
  B -->|Escape| D["List with second selected"]
  D -->|Enter then p| E["Paste second and close"]
```

**Caption:** The link belongs to the open card. A reload changes the list, not the card.

**Formal model**

[`StatusPanelSpec.tla:4-7`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L4-L7)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer"}
```

[`StatusPanelSpec.tla:41-46`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/models/tla/StatusPanel/StatusPanelSpec.tla#L41-L46)

```tla
\* Only p in a linked preview pastes its link on close, and callbacks after disposal leave the display and cache unchanged.
Exit(p, e, q) ==
    LET paste == e[1] = "p" /\ p.target \in Places
    IN /\ q.pasted = (IF paste THEN p.target ELSE p.pasted)
       /\ (q.closed <=> p.closed \/ paste \/ e[1] = "dispose" \/ (e[1] = "esc" /\ p.target = ""))
       /\ (p.closed => <<q.rows, q.selected, q.visible, q.cache>> = <<p.rows, p.selected, p.visible, p.cache>>)
```

**Tests**

<details>
<summary>Scenario: Reopening quick after replacement pastes the second link</summary>

```gherkin
@test @checked @SpotPanelReplacement
Scenario: Reopening quick after replacement pastes the second link
  Given first finished loading and Escape returned to the list
  When  a reload replaces first with second and Enter opens quick
  Then  the second card starts loading and p pastes second and closes
```

</details>

<details>
<summary>Scenario: Reusing quick does not reuse the old link</summary>

```gherkin
@test @refuted @RefutedPanelQuickKey
Scenario: Reusing quick does not reuse the old link
  Given second replaces first and the user opens second
  When  a claim says p pastes first because the key is still quick
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: Reloading while first stays open does not switch its link</summary>

```gherkin
@test @checked @SpotPanelPinnedLink
Scenario: Reloading while first stays open does not switch its link
  Given first is reading
  When  second replaces first in the list and p precedes the reply
  Then  the panel pastes first and closes without caching that reply
```

</details>

<details>
<summary>Scenario: An older step has no link</summary>

```gherkin
@test @checked @SpotPanelLegacy
Scenario: An older step has no link
  Given plan has no place in the chat
  When  Enter opens plan and the user presses p
  Then  the panel stays open without a paste or read
  And   two Escapes close it
```

</details>

<details>
<summary>Scenario: A late reply arrives after disposal</summary>

```gherkin
@test @checked @PanelExit
Scenario: A late reply arrives after disposal
  Given the host disposed of the panel during read 1
  When  read 1 finds the chat
  Then  the card, selection, list and cache stay unchanged
```

</details>

<details>
<summary>Scenario: The real quick row changes before reopening</summary>

```gherkin
@integration @passed
Scenario: The real quick row changes before reopening
  Given the running panel opened first and returned to the list
  When  the list shows second and Enter reopens quick
  Then  the preview shows Checking: second and p pastes the new marker
```

</details>

</details>

# Glossary

[Glossary](../../../../panel-glossary.md)
