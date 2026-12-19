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

Related /pdd-graph operations: [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md), [`Pi /pdd-graph`](../../../../apps/pi-extension/pdd-graph.md), [`graphPanelRows`](graph-panel-rows.md).

## Decisions

[Review: Status Panel](../../../../../research/panel-selection.md#intent-review).

### Status panel and its graph view, from the former status-panel plan

#### Intent review: the question for you

- **Does this plan match what you meant?** Not answered yet.

It covers the panel's selection, modelled in TLA+ and checked by TLC on bounded runs:

- **Behavior:** g switches view and keeps the selected item; moves back and +N earlier folds are selectable; Enter on a fold opens or folds it and keeps the selection; a reload keeps a surviving selection, else selects the last step.
- **Conditions:** at most five moves back, two folds in a smaller configuration, no liveness, and the MaxReads3 stress configuration not run.
- **Scope:** the model of `progressPanel`; a replay of the real Atomic and Pi handlers agreed on 126 traces. Your earlier answer for #648 stands for the preview cache.
- **Trust limits:** the model's fidelity to view.ts rests on the replay.

Answer with one of:

- **Matches my intent**
- **Change the intent**: name the promise to change.
- **Explain or simplify**: another example or a diagram, with the same promises.
- **Review the formal spec**

You chose to give one intent review, on these restructured plans. Start with the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan: it lists the seven entrypoints, says for each what is proven, modelled, tested only and trusted, and names the unit plans below it. Your answer goes in this Decisions section; the plan stays a draft until then.

#### Intent review for #648


**Matches my intent.** The maintainer confirmed the following scope for [#648](https://github.com/githubnext/pdd-kit/pull/648).

Only the latest read for a recording can update its cached preview. A read for another recording keeps its own cache entry.

##### Limits

Keep the selection when its exact row key remains. Moving an answer to another index can change its key. Model checks use bounded interactions and synthetic transcripts.

#### Assumed decisions for /pdd-graph

These calls cover the graph view, moves back and folds. Nobody has reviewed them yet. Each one is an assumption you can override.

- **One linked move back:** jump5 has a place in the chat and the other moves back have none. Enter on jump5 reads its chat, and p pastes its link. The contracts step holds jump5's entry, so it links to the same place. Only lists with five moves have a linked row, which keeps the check to about two million states.
- **Tab is an event:** while the list shows one of several plans, Tab chooses the plan after the one chosen last, or after the one shown, and starts a load. While a quick check or a preview is shown, Tab does nothing. The panel keys each plan's rows by its plan, but the model names them alike in every plan, so it claims nothing about the selection or the open folds after a load of another plan. The replay checks two rapid Tabs and wraparound on both hosts. It compares the plan in the heading with the model after each load. MCStatusPanelTabs checks three plans with five records.
- **Only the newest load shows what it read:** a load reads the open folds and the chosen plan before its last await, and shows them only while no newer load has been requested. A load that read before the latest Enter on the fold or the latest Tab shows nothing. Any number of loads can be in flight. Before Copilot's review of [#684](https://github.com/githubnext/pdd-kit/pull/684), such a stale load showed what it read.
- **Five moves back:** the panel shows a milestone's three most recent moves back. A fold needs a fourth, and a selected move back that a newer one folds needs a fifth.
- **Default selection skips moves back:** when the selected key is gone after a reload, the panel selects the last step that is neither an answer nor a move back. A fold counts as a move back. Without a step, it selects the first row.
- **The graph names every selection:** a selected setup or quick check row shows the checklist's pointer at the top of the graph. A selected plan item or answered question gets a pointer row under the drawing, named as the checklist names it.

#### In the restructure

- status-panel is the TLA+ model under the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan's entrypoints 1, 2 and 3. Its model didn't change. Its own plan still lists those three host entrypoints; the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan adds each one's chain to the proven units and the gaps.

# Entrypoints

## 1. `progressPanel(cwd, host)` → [`progressPanel`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L250-L352)

- **Description:** The panel lets you choose a row, open its preview, go back or paste its link.

### Formal Model

<details>
<summary>Formal model</summary>

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:21-36`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L21-L36)

```tla
\* Arrows stop at list ends and reloads keep a surviving key or select the last step that isn't a move back, then the first answer if no step remains.
Selection(p, e, q) ==
    /\ q.rows = (IF ~p.closed /\ e[1] = "load" THEN Shows(e[2], p.expanded) ELSE p.rows)
    /\ IF p.closed THEN q.selected = p.selected
       ELSE IF q.rows = <<>> THEN q.selected = ""
       ELSE LET i == Point(q.rows, q.selected)
                old == At(q.rows, p.selected)
            IN /\ At(q.rows, q.selected) # {}
               /\ IF old = {} THEN
                      IF \A j \in DOMAIN q.rows : q.rows[j] \in Answers \cup Moves THEN i = 1
                      ELSE q.rows[i] \notin Answers \cup Moves /\ (\A j \in DOMAIN q.rows : j > i => q.rows[j] \in Answers \cup Moves)
                  ELSE IF p.target = "" /\ e[1] \in {"up", "down"} THEN
                      LET j == Point(p.rows, p.selected)
                          next == IF e[1] = "up" THEN j - 1 ELSE j + 1
                      IN i = (IF next \in DOMAIN p.rows THEN next ELSE j)
                  ELSE q.selected = p.selected
```

[`StatusPanelSpec.tla:38-52`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L38-L52)

```tla
\* Enter opens the selected recording even on a reused key, and only that preview's read can change its chat before Escape returns to the list.
Preview(p, e, q) ==
    /\ q.visible.card = q.target
    /\ IF p.target = "" /\ p.selected # "" /\ p.selected \notin Folds /\ e[1] = "enter" THEN
           LET t == p.rows[Point(p.rows, p.selected)]
           IN /\ q.target = t
              /\ IF t \notin Places THEN q.visible.chat = "unreachable" /\ q.visible.ticket = 0
                 ELSE IF p.cache[t].chat \in {"none", "loading"} THEN
                     q.visible.chat = "loading" /\ q.visible.ticket = Len(p.jobs) + 1
                 ELSE q.visible = p.cache[t]
       ELSE IF e[1] = "esc" THEN q.target = "" /\ q.visible.chat = "none" /\ q.visible.ticket = 0
       ELSE /\ q.target = p.target
            /\ IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ e[2] = p.visible.ticket THEN
                   q.visible.chat = e[1] /\ q.visible.ticket = 0
               ELSE q.visible = p.visible
```

[`StatusPanelSpec.tla:54-59`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L54-L59)

```tla
\* Only p in a linked preview pastes its link on close, and callbacks after disposal leave the display and cache unchanged.
Exit(p, e, q) ==
    LET paste == e[1] = "p" /\ p.target \in Places
    IN /\ q.pasted = (IF paste THEN p.target ELSE p.pasted)
       /\ (q.closed <=> p.closed \/ paste \/ e[1] = "dispose" \/ (e[1] = "esc" /\ p.target = ""))
       /\ (p.closed => <<q.rows, q.selected, q.visible, q.cache, q.view, q.expanded, q.plan, q.chosen>> = <<p.rows, p.selected, p.visible, p.cache, p.view, p.expanded, p.plan, p.chosen>>)
```

[`StatusPanelSpec.tla:61-73`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L61-L73)

```tla
Latest(p, t, i) ==
    /\ p.jobs[i].target = t
    /\ \A j \in DOMAIN p.jobs : j > i => p.jobs[j].target # t

\* Only the latest opening that starts a search for a recording can save its result, even while another recording is open.
Cache(p, e, q) ==
    /\ (e[1] = "import" => (q.jobs[e[2]].stage = "root" <=> ~p.closed /\ p.visible.ticket = e[2]))
    /\ (e[1] = "root" => q.jobs[e[2]].stage = "read")
    /\ \A t \in Places :
        IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ Latest(p, t, e[2]) THEN
            q.cache[t] = [card |-> t, chat |-> e[1], ticket |-> 0]
        ELSE IF Len(q.jobs) > Len(p.jobs) /\ q.target = t THEN q.cache[t] = q.visible
        ELSE q.cache[t] = p.cache[t]
```

[`StatusPanelSpec.tla:75-78`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L75-L78)

```tla
\* Switching view with g, either way, keeps the same item selected and changes nothing else.
View(p, e, q) ==
    IF e[1] = "g" THEN q = (IF p.target = "" THEN [p EXCEPT !.view = Other(p.view)] ELSE p)
    ELSE q.view = p.view
```

[`StatusPanelSpec.tla:80-85`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L80-L85)

```tla
\* Enter on a +N earlier row opens or folds its earlier moves back, opens no preview and keeps the selection on that row.
Fold(p, e, q) ==
    IF p.target = "" /\ p.selected \in Folds /\ e[1] = "enter" THEN
        /\ q.expanded = (IF p.selected \in p.expanded THEN p.expanded \ {p.selected} ELSE p.expanded \cup {p.selected})
        /\ q.selected = p.selected /\ q.target = "" /\ q.visible = p.visible /\ q.jobs = p.jobs
    ELSE q.expanded = p.expanded
```

[`StatusPanelSpec.tla:87-92`](https://github.com/githubnext/pdd-kit/blob/b3ab5619aebd8ee213b815dd5ca5b558caa0e4e3/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L87-L92)

```tla
\* The newest load shows a +N earlier row's earlier moves exactly when the fold is open, and a load that a newer one superseded shows nothing.
Reload(p, e, q) ==
    /\ q.opened = p.opened \cup (q.expanded \cap {"fold"})
    /\ (e[1] = "stale" => e[3] \subseteq p.opened /\ q = p)
    /\ (e[1] = "load" /\ ~p.closed =>
          \A f \in Folds \cap Range(q.rows) : Folded(f)[1] \in Range(q.rows) <=> f \in q.expanded)
```

[`StatusPanelSpec.tla:94-96`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L94-L96)

```tla
\* Enter on one +N earlier row leaves every other fold open or folded as it was.
OtherFolds(p, e, q) ==
    \A f \in Folds : (f \in q.expanded <=> f \in p.expanded) \/ (p.target = "" /\ p.selected = f /\ e[1] = "enter")
```

[`MCStatusPanel.tla:6-25`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/MCStatusPanel.tla#L6-L25)

```tla
TypeOK ==
    /\ s.rows \in Lists /\ s.closed \in BOOLEAN /\ s.pasted \in Linked \cup {""}
    /\ s.visible.chat \in {"none", "loading", "found", "unreachable"}
    /\ s.visible.ticket \in 0..Len(s.jobs) /\ Len(s.jobs) <= MaxReads
    /\ \A t \in Linked : s.cache[t] = Empty \/ s.cache[t].card = t
    /\ \A i \in DOMAIN s.jobs : s.jobs[i].stage \in {"import", "root", "read", "done"}
    /\ s.view \in Views /\ s.expanded \subseteq Folds
    /\ s.opened \subseteq {"fold"} /\ s.expanded \cap {"fold"} \subseteq s.opened
    /\ s.plan \in Intent!Range(Plans) \cup {""} /\ s.chosen \in Intent!Range(Plans) \cup {""}
    /\ s.asked \subseteq Intent!Range(Plans) /\ Current(s) \in s.asked

PanelSelection == \A e \in Events(s) : Intent!Selection(s, e, Step(s, e))
PanelPreview == \A e \in Events(s) : Intent!Preview(s, e, Step(s, e))
PanelExit == \A e \in Events(s) : Intent!Exit(s, e, Step(s, e))
PanelCache == \A e \in Events(s) : Intent!Cache(s, e, Step(s, e))
PanelView == \A e \in Events(s) : Intent!View(s, e, Step(s, e))
PanelFold == \A e \in Events(s) : Intent!Fold(s, e, Step(s, e))
PanelReload == \A e \in Events(s) : Intent!Reload(s, e, Step(s, e))
PanelOtherFolds == \A e \in Events(s) : Intent!OtherFolds(s, e, Step(s, e))
PanelTabs == \A e \in Events(s) : Intent!Tabs(s, e, Step(s, e))
```

[`MCStatusPanelFolds.tla:3-3`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/MCStatusPanelFolds.tla#L3-L3)

```tla
FoldRecords == {<<>>, <<"answer">>, Folded4, Two}
```

[`StatusPanelSpec.tla:98-101`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L98-L101)

```tla
\* Tab in the list chooses the plan after the one chosen last, or after the one shown, and only the newest load shows a plan: the one chosen, or the active one before any Tab.
Tabs(p, e, q) ==
    /\ q.chosen = (IF e[1] = "tab" /\ p.target = "" /\ p.plan # "" /\ Len(Plans) > 1 THEN After(IF p.chosen = "" THEN p.plan ELSE p.chosen) ELSE p.chosen)
    /\ q.plan = (IF p.closed \/ e[1] # "load" THEN p.plan ELSE IF ~Planned(e[2]) THEN "" ELSE IF p.chosen = "" THEN Plans[1] ELSE p.chosen)
```

[`MCStatusPanelTabs.tla:3-4`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/MCStatusPanelTabs.tla#L3-L4)

```tla
TabRecords == {<<>>, <<"first">>, <<"plan">>, <<"old", "plan">>, Folded4}
KeepsSuperseded == FALSE
```

</details>

### Invariants

<details>
<summary>Arrows stop at list ends and reloads keep a surviving key or select the last step that isn't a move back, then the first answer if no step remains.</summary>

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

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:21-36`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L21-L36)

```tla
\* Arrows stop at list ends and reloads keep a surviving key or select the last step that isn't a move back, then the first answer if no step remains.
Selection(p, e, q) ==
    /\ q.rows = (IF ~p.closed /\ e[1] = "load" THEN Shows(e[2], p.expanded) ELSE p.rows)
    /\ IF p.closed THEN q.selected = p.selected
       ELSE IF q.rows = <<>> THEN q.selected = ""
       ELSE LET i == Point(q.rows, q.selected)
                old == At(q.rows, p.selected)
            IN /\ At(q.rows, q.selected) # {}
               /\ IF old = {} THEN
                      IF \A j \in DOMAIN q.rows : q.rows[j] \in Answers \cup Moves THEN i = 1
                      ELSE q.rows[i] \notin Answers \cup Moves /\ (\A j \in DOMAIN q.rows : j > i => q.rows[j] \in Answers \cup Moves)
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
  Given one panel with at most two fresh chat reads and thirteen possible lists
  When  a reload replaces first with answer alone
  Then  the pointer selects answer
```

</details>

<details>
<summary>Scenario: A new move back folds the selected one</summary>

```gherkin
@test @checked @SpotPanelDroppedJump
Scenario: A new move back folds the selected one
  Given the list shows plan, review, the fold and the moves back jump2, jump3 and jump4
  When  Down twice selects jump2 and a fifth move back folds jump2 into the fold
  Then  the reload selects review, the last step that isn't a move back
```

</details>

<details>
<summary>Scenario: The last row is not the default after a reload</summary>

```gherkin
@test @refuted @RefutedPanelLastMove
Scenario: The last row is not the default after a reload
  Given jump2 is selected when a fifth move back folds it
  When  a claim says the reload selects jump5, the last row
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: Without a step, the first of two answers is selected</summary>

```gherkin
@test @checked @SpotPanelFirstAnswer
Scenario: Without a step, the first of two answers is selected
  Given plan is selected
  When  a reload shows only the answers Mode and Size
  Then  Mode, the first row, is selected
  And   Down selects Size
```

</details>

<details>
<summary>Scenario: The last answer is not the default</summary>

```gherkin
@test @refuted @RefutedPanelLastAnswer
Scenario: The last answer is not the default
  Given a reload shows only the answers Mode and Size
  When  a claim says the reload selects Size, the last row
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: An earlier answer changes the key of Mode</summary>

```gherkin
@integration @passed
Scenario: An earlier answer changes the key of Mode
  Given the running panel selects Mode at answer index 0 in demo
  When  Size precedes Mode in decisions.md and the progress record changes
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

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:38-52`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L38-L52)

```tla
\* Enter opens the selected recording even on a reused key, and only that preview's read can change its chat before Escape returns to the list.
Preview(p, e, q) ==
    /\ q.visible.card = q.target
    /\ IF p.target = "" /\ p.selected # "" /\ p.selected \notin Folds /\ e[1] = "enter" THEN
           LET t == p.rows[Point(p.rows, p.selected)]
           IN /\ q.target = t
              /\ IF t \notin Places THEN q.visible.chat = "unreachable" /\ q.visible.ticket = 0
                 ELSE IF p.cache[t].chat \in {"none", "loading"} THEN
                     q.visible.chat = "loading" /\ q.visible.ticket = Len(p.jobs) + 1
                 ELSE q.visible = p.cache[t]
       ELSE IF e[1] = "esc" THEN q.target = "" /\ q.visible.chat = "none" /\ q.visible.ticket = 0
       ELSE /\ q.target = p.target
            /\ IF ~p.closed /\ e[1] \in {"found", "unreachable"} /\ e[2] = p.visible.ticket THEN
                   q.visible.chat = e[1] /\ q.visible.ticket = 0
               ELSE q.visible = p.visible
```

**Tests**

<details>
<summary>Scenario: A move back with a place opens its chat</summary>

```gherkin
@test @checked @SpotPanelLinkedJump
Scenario: A move back with a place opens its chat
  Given the panel opens on the graph with contracts, review, the fold and jump3, jump4 and jump5
  When  Down four times selects jump5 and Enter opens it
  Then  its card starts loading as read 1, and the read shows the chat and saves it for jump5
  And   p pastes jump5's link and closes the panel
```

</details>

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
<summary>Scenario: The specification rejects twenty-three incorrect transitions</summary>

```gherkin
@test @checked @RejectWrongSteps
Scenario: The specification rejects twenty-three incorrect transitions
  Given the pointer, replacement, change, repeated opening, view, fold, new move back, older load, linked move back, two folds, two answers, closed panel, unlinked step and repeated opening examples
  When  a step skips a reload, picks a wrong row, changes the card, shows or saves a stale result or pastes the wrong link
  And   a step moves the selection on g, ignores g, switches view in a preview, opens a fold's preview, ignores a fold or picks a move back
  And   a load after Enter on the fold hides jump1, an older load shows the new folds, an Enter forgets that fold was open, or p on jump5 pastes nothing
  And   Enter on fold closes fold2, a reload with only answers selects the last one, or a load changes a closed panel
  And   an unlinked preview carries a ticket, or a read stops at its root step
  Then  its selection, preview, cache, exit, view, fold, reload or other folds rule rejects that step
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

[`StatusPanelSpec.tla:61-73`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L61-L73)

```tla
Latest(p, t, i) ==
    /\ p.jobs[i].target = t
    /\ \A j \in DOMAIN p.jobs : j > i => p.jobs[j].target # t

\* Only the latest opening that starts a search for a recording can save its result, even while another recording is open.
Cache(p, e, q) ==
    /\ (e[1] = "import" => (q.jobs[e[2]].stage = "root" <=> ~p.closed /\ p.visible.ticket = e[2]))
    /\ (e[1] = "root" => q.jobs[e[2]].stage = "read")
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

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:54-59`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L54-L59)

```tla
\* Only p in a linked preview pastes its link on close, and callbacks after disposal leave the display and cache unchanged.
Exit(p, e, q) ==
    LET paste == e[1] = "p" /\ p.target \in Places
    IN /\ q.pasted = (IF paste THEN p.target ELSE p.pasted)
       /\ (q.closed <=> p.closed \/ paste \/ e[1] = "dispose" \/ (e[1] = "esc" /\ p.target = ""))
       /\ (p.closed => <<q.rows, q.selected, q.visible, q.cache, q.view, q.expanded, q.plan, q.chosen>> = <<p.rows, p.selected, p.visible, p.cache, p.view, p.expanded, p.plan, p.chosen>>)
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
<summary>Scenario: A move back with a place pastes its link</summary>

```gherkin
@test @checked @SpotPanelLinkedJump
Scenario: A move back with a place pastes its link
  Given jump5's card shows its chat
  When  the user presses p
  Then  the panel pastes jump5's link and closes
```

</details>

<details>
<summary>Scenario: p on a move back with a place pastes it</summary>

```gherkin
@test @refuted @RefutedPanelJumpUnlinked
Scenario: p on a move back with a place pastes it
  Given jump5's card shows its chat
  When  a claim says p pastes nothing because jump5 is a move back
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: A load that finishes after the panel closed changes nothing</summary>

```gherkin
@test @checked @SpotPanelLoadAfterClose
Scenario: A load that finishes after the panel closed changes nothing
  Given the list shows plan, selected, and Escape closes the panel
  When  a load of old and plan finishes
  Then  the list still shows plan alone with plan selected, and the panel stays closed
```

</details>

<details>
<summary>Scenario: A late load does not change a closed panel</summary>

```gherkin
@test @refuted @RefutedPanelLoadAfterClose
Scenario: A late load does not change a closed panel
  Given the panel closed while it showed plan
  When  a claim says a later load shows old and plan
  Then  TLC rejects the claim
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

<details>
<summary>Switching view with g, either way, keeps the same item selected and changes nothing else.</summary>

```mermaid
flowchart LR
  A["graph, answer selected"] -->|g| B["checklist, answer selected"]
  B -->|g| C["graph, answer selected"]
  C -->|Enter| D["answer's preview"]
  D -->|g| D
  D -->|Escape| C
```

**Caption:** The panel opens on the graph, as /pdd-graph opens it. g flips the view at the list and changes nothing in a preview.

**Formal model**

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:75-78`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L75-L78)

```tla
\* Switching view with g, either way, keeps the same item selected and changes nothing else.
View(p, e, q) ==
    IF e[1] = "g" THEN q = (IF p.target = "" THEN [p EXCEPT !.view = Other(p.view)] ELSE p)
    ELSE q.view = p.view
```

**Tests**

<details>
<summary>Scenario: g keeps the answer selected both ways</summary>

```gherkin
@test @checked @SpotPanelView
Scenario: g keeps the answer selected both ways
  Given the panel opens on the graph with plan and answer, and Down selects answer
  When  g switches to the checklist and g switches back
  Then  answer stays selected in both views
  And   in the answer's preview g leaves the graph view and the preview as they are
```

</details>

<details>
<summary>Scenario: g does not reset the selection</summary>

```gherkin
@test @refuted @RefutedPanelViewSelection
Scenario: g does not reset the selection
  Given answer is selected in the graph
  When  a claim says g selects plan, the default row
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: g changes only the view in every reachable state</summary>

```gherkin
@test @checked @PanelView
Scenario: g changes only the view in every reachable state
  Given one panel with at most two fresh chat reads and thirteen possible lists, opened on either view
  When  g arrives at the list or in a preview
  Then  at the list only the view changes, to the other one
  And   in a preview nothing changes
```

</details>

</details>

<details>
<summary>Enter on a +N earlier row opens or folds its earlier moves back, opens no preview and keeps the selection on that row.</summary>

```mermaid
flowchart LR
  A["fold selected, jump1 folded"] -->|Enter| B["fold selected, jump1 shown"]
  B -->|Down| C["jump1 selected"]
  C -->|Up| B
  B -->|Enter| A
```

**Caption:** Enter on the fold row shows or hides jump1 and opens no preview. The reload keeps the fold row selected.

**Formal model**

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:80-85`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L80-L85)

```tla
\* Enter on a +N earlier row opens or folds its earlier moves back, opens no preview and keeps the selection on that row.
Fold(p, e, q) ==
    IF p.target = "" /\ p.selected \in Folds /\ e[1] = "enter" THEN
        /\ q.expanded = (IF p.selected \in p.expanded THEN p.expanded \ {p.selected} ELSE p.expanded \cup {p.selected})
        /\ q.selected = p.selected /\ q.target = "" /\ q.visible = p.visible /\ q.jobs = p.jobs
    ELSE q.expanded = p.expanded
```

**Tests**

<details>
<summary>Scenario: The fold row stays selected while it opens and folds</summary>

```gherkin
@test @checked @SpotPanelFold
Scenario: The fold row stays selected while it opens and folds
  Given the list shows plan, review, the fold and jump2, jump3 and jump4, and Down selects the fold
  When  Enter opens the fold and the reload adds jump1 after it
  Then  the fold stays selected with no preview or read, and Down selects jump1
  And   Up and Enter fold jump1 again and the reload keeps the fold selected
```

</details>

<details>
<summary>Scenario: Enter on the fold opens no preview</summary>

```gherkin
@test @refuted @RefutedPanelFoldPreview
Scenario: Enter on the fold opens no preview
  Given the fold is selected
  When  a claim says Enter opens the fold's preview
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: Enter on the fold changes only the open folds in every reachable state</summary>

```gherkin
@test @checked @PanelFold
Scenario: Enter on the fold changes only the open folds in every reachable state
  Given one panel with at most two fresh chat reads and thirteen possible lists
  When  Enter arrives on the fold at the list
  Then  the fold is added to the open folds or removed from them
  And   the selection, preview and reads stay the same, and no other event changes the open folds
```

</details>

<details>
<summary>Scenario: An open fold of one move names it in the singular</summary>

```gherkin
@unit @passed
Scenario: An open fold of one move names it in the singular
  Given a plan whose reviewers sent the contracts back four times, then five times
  When  the checklist shows the fold closed and open
  Then  it reads 1 earlier move back and fold the earlier move back
  And   with five moves it reads 2 earlier moves back and fold the 2 earlier moves back
```

</details>

</details>

<details>
<summary>The newest load shows a +N earlier row's earlier moves exactly when the fold is open, and a load that a newer one superseded shows nothing.</summary>

```mermaid
sequenceDiagram
    participant You
    participant Panel
    participant Record
    Panel->>Record: Load A reads, the fold is closed
    You->>Panel: Enter on the fold opens it and starts load B
    Panel->>Record: Load B reads, the fold is open
    Record-->>Panel: Load B finishes: jump1 shown
    Record-->>Panel: Load A finishes: dropped
```

**Caption:** Load B started after the Enter, so it shows jump1. Load A read before the Enter and finishes after load B was requested, so it shows nothing.

**Formal model**

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/b3ab5619aebd8ee213b815dd5ca5b558caa0e4e3/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:87-92`](https://github.com/githubnext/pdd-kit/blob/b3ab5619aebd8ee213b815dd5ca5b558caa0e4e3/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L87-L92)

```tla
\* The newest load shows a +N earlier row's earlier moves exactly when the fold is open, and a load that a newer one superseded shows nothing.
Reload(p, e, q) ==
    /\ q.opened = p.opened \cup (q.expanded \cap {"fold"})
    /\ (e[1] = "stale" => e[3] \subseteq p.opened /\ q = p)
    /\ (e[1] = "load" /\ ~p.closed =>
          \A f \in Folds \cap Range(q.rows) : Folded(f)[1] \in Range(q.rows) <=> f \in q.expanded)
```

**Tests**

<details>
<summary>Scenario: The load after Enter opens the fold, and an older load that finishes later changes nothing</summary>

```gherkin
@test @checked @SpotPanelStaleLoad
Scenario: The load after Enter opens the fold, and an older load that finishes later changes nothing
  Given the list shows plan, review, the fold and jump2, jump3 and jump4, and Down selects the fold
  When  Enter opens the fold and the load it starts finishes
  Then  the list shows jump1 after the fold, and the fold stays selected and open
  And   a load that read before the Enter and finishes now leaves jump1 shown
```

</details>

<details>
<summary>Scenario: The load after Enter on the fold shows the older move</summary>

```gherkin
@test @refuted @RefutedPanelFoldHidden
Scenario: The load after Enter on the fold shows the older move
  Given the list shows plan, review, the fold and jump2, jump3 and jump4, and Down selects the fold
  When  a claim says the load after Enter on the fold still shows the folded list
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: Only the newest load shows the folds in every reachable state</summary>

```gherkin
@test @checked @PanelReload
Scenario: Only the newest load shows the folds in every reachable state
  Given one panel with at most two fresh chat reads, eleven records and thirteen possible lists
  When  the newest load finishes
  Then  jump1 shows exactly when the fold is open
  And   a load that read before the latest Enter on the fold changes nothing when it finishes
```

</details>

</details>

<details>
<summary>Enter on one +N earlier row leaves every other fold open or folded as it was.</summary>

```mermaid
flowchart LR
  A["both folded"] -->|Enter on fold2| B["fold2 open"]
  B -->|Up to fold, Enter| C["fold and fold2 open"]
  C -->|Down to back1| D["back1 selected"]
```

**Caption:** The list Two has two milestones with folded moves back. Opening fold leaves fold2 open, so back1 still shows.

**Formal models**

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:94-96`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L94-L96)

```tla
\* Enter on one +N earlier row leaves every other fold open or folded as it was.
OtherFolds(p, e, q) ==
    \A f \in Folds : (f \in q.expanded <=> f \in p.expanded) \/ (p.target = "" /\ p.selected = f /\ e[1] = "enter")
```

[`MCStatusPanelFolds.tla:3-3`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/MCStatusPanelFolds.tla#L3-L3)

```tla
FoldRecords == {<<>>, <<"answer">>, Folded4, Two}
```

**Tests**

<details>
<summary>Scenario: Opening the second fold leaves the first one open</summary>

```gherkin
@test @checked @SpotPanelTwoFolds
Scenario: Opening the second fold leaves the first one open
  Given Two shows plan, review, fold, jump2 to jump4, write, ready, fold2 and back3 to back5, and Down selects fold2
  When  Enter opens fold2, a load shows back1 and back2, six Up keys select fold and Enter opens it
  Then  fold2 stays open and the open folds are fold and fold2
  And   the next load shows jump1, back1 and back2
```

</details>

<details>
<summary>Scenario: Opening one fold does not close the other</summary>

```gherkin
@test @refuted @RefutedPanelOneFold
Scenario: Opening one fold does not close the other
  Given fold2 is open and fold is selected
  When  a claim says Enter on fold leaves only fold open
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: Enter on a fold changes no other fold in every reachable state</summary>

```gherkin
@test @checked @PanelOtherFolds
Scenario: Enter on a fold changes no other fold in every reachable state
  Given one panel with at most two fresh chat reads that loads the empty list, the answer, four moves back and Two
  When  any event happens
  Then  a fold opens or folds only when Enter arrives on it at the list
```

</details>

<details>
<summary>Scenario: The real panels keep both folds open</summary>

```gherkin
@differential @passed
Scenario: The real panels keep both folds open
  Given seed 648 and the two fixed examples that open fold2, then fold, in Atomic's checklist and Pi's graph
  When  Down keys move from fold to the first row after fold2
  Then  that row is back1, which only an open fold2 shows, and TLC agrees at every observation
```

</details>

</details>

<details>
<summary>Tab in the list chooses the plan after the one chosen last, or after the one shown, and only the newest load shows a plan: the one chosen, or the active one before any Tab.</summary>

```mermaid
sequenceDiagram
    participant You
    participant Panel
    participant Record
    Note over Panel: shows a, the first of a, b and c
    You->>Panel: Tab chooses b and starts load B
    You->>Panel: Tab chooses c and starts load C
    Record-->>Panel: Load C finishes: c shown
    Record-->>Panel: Load B finishes: dropped, c still shown
    You->>Panel: Tab chooses a, the plan after c
```

**Caption:** Load B finishes after load C was requested, so it shows nothing. The panel stays on c, the plan the last Tab chose, and the next Tab moves on from c.

**Formal model**

[`StatusPanelSpec.tla:5-19`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L5-L19)

```tla
Row(t) == IF t = "first" \/ t = "second" THEN "quick" ELSE IF t = "contracts" THEN "plan" ELSE t
At(ls, k) == {i \in DOMAIN ls : Row(ls[i]) = k}
Point(ls, k) == CHOOSE i \in At(ls, k) : TRUE
Places == {"first", "second", "answer", "contracts", "jump5"}
Answers == {"answer", "answer2"}
Moves == {"fold", "jump1", "jump2", "jump3", "jump4", "jump5", "fold2", "back1", "back2", "back3", "back4", "back5"}
Folds == {"fold", "fold2"}
Other(v) == IF v = "checklist" THEN "graph" ELSE "checklist"
Folded(f) == IF f = "fold" THEN <<"jump1", "jump2", "jump3", "jump4", "jump5">> ELSE <<"back1", "back2", "back3", "back4", "back5">>
Range(ls) == {ls[i] : i \in DOMAIN ls}
Planned(r) == r # <<>> /\ r[1] \notin {"first", "second"}
After(pl) == Plans[((CHOOSE i \in DOMAIN Plans : Plans[i] = pl) % Len(Plans)) + 1]
Earlier(f, m) == SubSeq(Folded(f), 1, (CHOOSE i \in DOMAIN Folded(f) : Folded(f)[i] = m) - 1)
RECURSIVE Shows(_, _)
Shows(r, x) == IF Len(r) < 2 THEN r ELSE <<r[1]>> \o (IF r[1] \in x THEN Earlier(r[1], r[2]) ELSE <<>>) \o Shows(Tail(r), x)
```

[`StatusPanelSpec.tla:98-101`](https://github.com/githubnext/pdd-kit/blob/0113f7f1b34a5b3eeaf977e0243cf9eb723fa330/packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla#L98-L101)

```tla
\* Tab in the list chooses the plan after the one chosen last, or after the one shown, and only the newest load shows a plan: the one chosen, or the active one before any Tab.
Tabs(p, e, q) ==
    /\ q.chosen = (IF e[1] = "tab" /\ p.target = "" /\ p.plan # "" /\ Len(Plans) > 1 THEN After(IF p.chosen = "" THEN p.plan ELSE p.chosen) ELSE p.chosen)
    /\ q.plan = (IF p.closed \/ e[1] # "load" THEN p.plan ELSE IF ~Planned(e[2]) THEN "" ELSE IF p.chosen = "" THEN Plans[1] ELSE p.chosen)
```

**Tests**

<details>
<summary>Scenario: A Tab's load that finishes after a newer Tab's changes nothing</summary>

```gherkin
@test @checked @SpotPanelTabs
Scenario: A Tab's load that finishes after a newer Tab's changes nothing
  Given the list shows plan a of a, b and c
  When  Tab chooses b, Tab chooses c, the load of c finishes and then the load of b finishes
  Then  the panel shows c
  And   the next Tab chooses a and its load shows a
```

</details>

<details>
<summary>Scenario: The superseded load of b does not show b</summary>

```gherkin
@test @refuted @RefutedPanelOldTab
Scenario: The superseded load of b does not show b
  Given Tab chose b and then c, and the load of c showed c
  When  a claim says the load of b, finishing last, shows b
  Then  TLC rejects the claim
```

</details>

<details>
<summary>Scenario: Tab and the loads it starts keep to the rule in every reachable state</summary>

```gherkin
@test @checked @PanelTabs
Scenario: Tab and the loads it starts keep to the rule in every reachable state
  Given one panel with three plans, at most two fresh chat reads and five records
  When  any key, load or chat read happens
  Then  Tab chooses the plan after the one chosen last, or after the one shown, and only the newest load shows a plan
  And   with the request check turned off, as negative/RefutedPanelSupersededLoad.cfg does, TLC finds a load of b shown after Tab chose c
```

</details>

<details>
<summary>Scenario: The real panel stays on the plan the last Tab chose</summary>

```gherkin
@integration @passed
Scenario: The real panel stays on the plan the last Tab chose
  Given the running panel shows alpha of alpha, beta and gamma, and each plan's answered questions are read only when the test lets them finish
  When  Tab chooses beta, Tab chooses gamma, gamma's read finishes and then beta's
  Then  the panel shows gamma
  And   the next Tab shows alpha
```

</details>

</details>

# Glossary

[Glossary](../../../../panel-glossary.md)
