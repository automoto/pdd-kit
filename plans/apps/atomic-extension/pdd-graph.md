Status: draft

# `Atomic /pdd-graph` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `graph`, `panel`, `atomic` |

# Summary

- **What it does:** Opens the panel on the graph in Atomic. The panel's selection is modelled in TLA+; the drawings rest on proven rules through tested adapters.
- **Entrypoints:**
  - `Atomic /pdd-graph` → `pddKit`: Opens the progress panel over the Atomic chat on the graph view, drawn as the metro map, the flow chart or the compact line by the room the panel has.

[Module](__plan__.md) · [Research](../../../research/apps/atomic-extension/pdd-graph.md) · [Proof strategy](../../../research/apps/atomic-extension/pdd-graph.md#proof-strategy) · [Source](../../../apps/atomic-extension/index.ts)

[The seven /pdd-graph entrypoints](../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md) · [`progressPanel`](../../packages/core/progress/view/progress-panel.md) · [`graphPanelRows`](../../packages/core/progress/view/graph-panel-rows.md) · [`Atomic /pdd-status`](pdd-status.md)

```mermaid
flowchart LR
  cmd["Atomic /pdd-graph: tested"] --> panel["progressPanel: modelled in TLA+"] --> gpr["graphPanelRows: tested"] --> rules["drawings and rules: proven, flow chart tested"]
```

**Caption:** The Atomic command opens the shared panel on the graph view.

## Decisions

### /pdd-graph and its seven entrypoints, from the former pdd-graph plan

#### Intent review: the question for you

- **Does this plan match what you meant?** Answered: **Matches my intent** ([chat, 18 Dec 20:31 UTC](pdd-chat:pkf4f827ed?at=2026-12-18T20%3A31%3A07.283Z&atomic=01a2672b-569d-7dc0-a639-1815b28947ec)). The answer covers this plan's layout and its seven entrypoints, with what each one has proven, modelled and only tested.

The plan stays `Status: draft`. A plan is ready to prove only when both reviewers approved it in the same round. Both approved watch-keys, metro-layout's rules and marks. For graph-rules, graph-renderers, metro-map, compact-layout, flow-layout and status-panel, the last round's findings are fixed and tested, but no later round reviewed them.

This is the top plan for /pdd-graph. It covers the seven entrypoints the hosts register and, for each, the chain from the host down to the proven units:

- **Behavior:** /pdd-graph and /pdd-status in Atomic and Pi open one panel on the graph or the checklist; OpenCode lists the same items; `show --format graph` prints the drawing; `show --format mermaid` prints the Mermaid chart; `watch` opens the panel in a terminal, and Claude Code's /pdd-graph shows the printed graph in a pane; the agents' skills relay `show`'s output.
- **What is proven:** the items, the focus and every move back (graph-rules); the marks and the Mermaid chart (graph-renderers); the metro map and its rules (metro-layout); the flow chart's rules (flow-layout); the compact line and the switch rule (compact-layout, closed); the keys watch reads (watch-keys).
- **What is modelled:** the panel's selection, view switch, folds and reloads, in TLA+ (status-panel).
- **What is only tested:** every adapter (render.ts's `progressGroups`, metro.ts, flow.ts, compact-drawing.ts and its row assembly, graph.ts), view.ts's sizes for the switch rule, the metro layout's largest fitting choice, the flow chart itself (which checks each number it hands a proven flow rule, as the class guard LF-3 asks), key decoding in Atomic and Pi, the skill files.
- **What is trusted:** the hosts' TUIs and dialogs, the terminal, the agent's model when it relays, and how a viewer draws Mermaid.
- **Honest gaps:** no clause says a drawing shows the checklist's items (spec §5.9 promise 1); the metro map's no-overlap is a run-time check, not a proof; the metro layout's largest fitting choice and metro.ts are tested only; the flow chart isn't proven; the switch rule's inputs are tested only.

Answer with one of:

- **Matches my intent**
- **Change the intent**: name the promise to change.
- **Explain or simplify**: another example or a diagram, with the same promises.
- **Review the formal spec**

You chose to give one intent review, on these restructured plans. An answer here covers the layout and the seven entrypoints; each unit's operation page asks the same question about its own contracts.

#### Your decisions

These are the calls you made; the plans follow them.

- **Seven entrypoints:** count the entrypoints the hosts register, not the 46 rule functions, with the rule functions as proven helpers under each.
- **One intent review, on the restructured plans:** the earlier five plans stayed drafts without an answer.
- **Prove the renderers:** rewrite them into LemmaScript's faithful subset and prove them; progressGroups first, then metro and flow; decide graphPanelRows after.
- **The compact line:** a bare metro line of marks, the current station labelled, moves back as hooks ↩×N above their station, stage names below; chosen by the room the panel has, and `--drawing compact` forces it. The compact box drops the record note; nothing more for a move's origin; the label stays on the run's station.
- **The flow chart ships tested:** its proof continues in a follow-up pull request.
- **Copilot rejects Gemini models:** the second reviewer became Grok 4.7 for the remaining rounds.
- **Use the impeccable skill** for every visual design of the panel.
- **Metro closes with its run-time overlap check and tests:** no proof that parts never overlap.
- **Make the remaining calls without asking:** each is listed under the assumed decisions, which you can override.

#### Assumed decisions

These calls were made while you couldn't answer. Each one is an assumption you can override.

- **The layout:** one top plan (this one) with the seven entrypoints, and seven unit plans beneath it: graph-rules, graph-renderers (marks.ts and mermaid.ts, under the slug the progress record already uses), metro-layout, flow-layout, compact-layout (the name the spec's §5.9 gives), watch-keys and status-panel. The five earlier plans were reused and extended, not duplicated.
- **The top plan cites, the unit plans prove:** the top plan shows no contract of its own, since its entrypoints have none. Each proven unit appears in its Trusted Computing Base as a piece another plan proves, with its gate's counts. A formal group here would make the plan check ask for every test of every unit again.
- **Claude Code's pane under watch, as you grouped it:** the pane actually runs `show --format graph`, so its chain is entrypoint 4's. The plan files it under entrypoint 6 and says so.
- **Every unit is closed:** metro-map.ts, compact-rules.ts and compact.ts finished their reviews, so no section carries a "may change" line.
- **Same items in every drawing (spec §5.9 promise 1):** tests check the adapters now. A proof that ties each drawing to `progressGroups`' items is a follow-up.
- **The switch rule's inputs:** view.ts's measures of the tallest box and its cuts stay tested. A proof is a follow-up.
- **`g` and Tab in `watch`:** watchAction's proofs and the panel's tests cover them separately. An end-to-end test that presses them is a follow-up.
- **OpenCode, Amp and Copilot's extension:** /pdd-graph waits until each agent's drawing surface is checked against its release (spec §9).
- **Assumptions the proofs rest on:** a model relays `show` unchanged, a viewer draws Mermaid as written, and the TLA+ model stops at five moves back and two folds, with no liveness property.
- **The comment in graph-rules.ts (11be7da5) stays:** `plan check` needs it to place allMoves's tests under an invariant.
- **Test runs for this restructure:** 373 Node tests of the progress drawings, panel and rules passed on 34953601, and 477 after the merge of 4aac2b35. The Atomic and Pi extension tests and OpenCode's dialog tests passed (28, 2 skipped for an unbuilt native module) once the worktree's own core was linked; run from the worktree without that link, they resolve the main checkout's core and fail. The three /pdd-graph plugin tests passed. No Lean gate and no TLC run was repeated: the gate counts come from the runs recorded during the work.

#### After merging origin/feat/pdd-graph at 4aac2b35

- **Metro, round 2's fixes:** the gate is at 251 proven and 65 refuted; the metro-layout plan shows the new contracts (rows, lines and columns in the map, every station drawn once, the selection exactly when picked, the note words, the turn tones, the shared tag words). Open: no overlap (two placement mutants survive the proof; tests kill them) and the largest fitting choice (tested, not proven, by your choice). Metro then went into review round 3.
- **Compact, closed:** one reviewer approved round 2 and the other's fixes are in; the gate is at 155 proven and 52 refuted. Open: row assembly in the adapter, tested.
- **Flow, LF-3:** flow-chart.ts checks each number before it calls a proven flow rule.
- **Test runs after the merge:** 477 Node tests of the progress drawings, panel and rules passed; the Atomic, Pi and OpenCode tests passed (28, 2 skipped for the unbuilt native module) with the worktree's own core linked; the three /pdd-graph plugin tests and the one-plan-per-slug test passed.

#### Metro round 3, closed

- **Metro is closed:** round 3's fixes are proven, and every round-3 mutant fails. The gate on metro-map.ts, metro-rules.ts, marks.ts and their tests is justified with 271 proven and 70 refuted (251 and 65 after round 2). The metro-layout plan has no "in review" lines.
- **What round 3 added:** the selected move's words and column are in the contract, and whatever is selected shows at least one character in the selected tone; every note's words, slot, cell and tone are pinned, so "may stop" can't be dropped; `metroMap` requires every move that isn't a fold to go back to a station, and every station to be one of the eight milestones, which metro.ts now ensures by leaving out the rest with their selection; each row's track lines are stated.
- **A trade-off you can overrule:** a note longer than its room is cut at the same point in both styles, beside the wider of its two symbols, so both styles keep the same words. At 100 columns the tenth security try reads "⟲ 10 of …" in Unicode and "try 10 of ." in ASCII: the words match, but neither shows the cap. The full "try 10 of 10" still shows in the Now line, the checklist and the selected row, and spec §5.5 says a note longer than its room is cut at the same point in both styles.
- **Still open, all tested:** no overlap (the cells hold each text only when no two parts overlap; metro.ts throws and the panel shows the checklist), the largest fitting choice (tested, not proven, as you chose), and the metro.ts adapter (its move source and target, the dropped items, the fold flag, the caps, the clock and U+FFFD).

### Status panel, from the former status-panel plan's /pdd-graph entrypoint

These decisions are with [`progressPanel`](../../packages/core/progress/view/progress-panel.md#decisions).

# Entrypoints

## 1. `Atomic /pdd-graph` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/b3cdfe0b29f64c51e2e80f15897191172929c7ca/apps/atomic-extension/index.ts#L104-L107)

- **Description:** Opens the progress panel over the Atomic chat on the graph view, drawn as the metro map, the flow chart or the compact line by the room the panel has.

### Invariants

<details>
<summary>Both commands open the panel on the graph, and g switches it to the checklist with the same step selected.</summary>

```mermaid
flowchart LR
  A["Atomic or Pi /pdd-graph"] --> B{"Terminal interface?"}
  B -->|No| C["Return"]
  B -->|Yes| D["Graph, step under way selected"]
  D -->|g| E["Checklist, same step selected"]
  E -->|Escape| F["Closed"]
```

**Caption:** The tests call both registered commands with synthetic hosts. They do not start either agent.

**Tests**

<details>
<summary>Scenario: Each /pdd-graph opens on the graph and g keeps the step</summary>

```gherkin
@integration @passed
Scenario: Each /pdd-graph opens on the graph and g keeps the step
  Given a synthetic refunds plan at plan.spec
  When  each /pdd-graph command opens with a terminal interface
  Then  the graph names intent, contracts and reviewers, and its bottom edge offers g checklist
  And   g shows the checklist with Contracts written and checked still selected, and Escape closes the panel
```

</details>

<details>
<summary>Scenario: Real handlers opened on the graph replay synthetic keys and record changes</summary>

```gherkin
@differential @passed
Scenario: Real handlers opened on the graph replay synthetic keys and record changes
  Given seed 648 with 100 generated key sequences and twenty-four fixed examples across both handlers and both commands
  When  TLC compares each observed selection, view, card, chat state, close and paste with the model
  Then  all 126 traces agree at the recorded observations
```

</details>

</details>

<details>
<summary>The graph names the selected item wherever it is: a setup or quick check row at the top, and a plan item or an answered question under the drawing.</summary>

```mermaid
flowchart TB
  A["Top: Now, Next, Set up, Quick check"] --> B["Drawing of Plan, Prove and Ship"]
  B --> C["Bottom: the selected plan item or answer"]
```

**Caption:** Exactly one row carries the pointer. It names the item as the checklist names it.

**Tests**

<details>
<summary>Scenario: The graph names a setup row, a plan item, an answer and a quick check</summary>

```gherkin
@unit @passed
Scenario: The graph names a setup row, a plan item, an answer and a quick check
  Given a refunds plan in review with Verus set up and the answered question Mode
  When  the graph shows Verus, the reviewers or Mode selected
  Then  one row reads ▸ ✓ Verus done, ▸ ● Reviewers agree with the contracts now, try 2 of 5 or ▸ Mode, as the checklist's pointer row reads
  And   a quick check of first shows ▸ ● first now
```

</details>

</details>

<details>
<summary>The graph view shows the checklist's items, each drawn once, in the checklist's order</summary>

```mermaid
flowchart TB
  host["Atomic or Pi command: tested"] --> panel["progressPanel in view.ts: selection modelled in TLA+, drawing tested"]
  panel --> groups["progressGroups in render.ts: tested adapter"] --> pgo["progressGroupsOf, focusIndex, marks: proven"]
  panel --> pick["graphViewRows: sizes tested"] --> pd["panelDrawing: proven"]
  panel --> metro["metro.ts: tested adapter"] --> mm["metroMap: proven; overlap checked at run time; largest fitting choice tested"] --> mr["metro rules: proven"]
  panel --> flow["flow.ts: tested adapter"] --> fc["flowChart: tested only; checks each number it hands a rule"] --> fr["flow rules: proven"]
  panel --> comp["compact-drawing.ts: tested adapter, rows assembled there"] --> cd["compactDrawing and compact rules: proven"]
```

**Caption:** From the command down to the proven rules. Each box names its evidence in words: proven by LemmaScript for every input, modelled in TLA+, or tested on fixed inputs. Proven boxes rest on the tested boxes above them for their inputs.

**Tests**

<details>
<summary>Scenario: each selectable item is drawn exactly once, and only the selected one has the selected tone</summary>

```gherkin
@unit @passed
Scenario: each selectable item is drawn exactly once, and only the selected one has the selected tone
  Given the metro fixture runs, each item selected in turn
  When  metroRows draws them
  Then  each item's key shows once
```

</details>

<details>
<summary>Scenario: each item that has a key is drawn exactly once, in the order progressGroups lists them</summary>

```gherkin
@unit @passed
Scenario: each item that has a key is drawn exactly once, in the order progressGroups lists them
  Given the flow fixture runs
  When  flowRows draws them
  Then  each keyed item shows once, in progressGroups' order
```

</details>

<details>
<summary>Scenario: a selected '+N earlier' fold whose moves went back to two steps brackets both hooks</summary>

```gherkin
@unit @passed
Scenario: a selected '+N earlier' fold whose moves went back to two steps brackets both hooks
  Given a fold over moves back to two stations, selected, no colour
  When  compactRows draws it
  Then  both hooks stand between brackets
```

</details>

<details>
<summary>Scenario: /pdd-graph opens the same panel on the graph, g switches it to the checklist with the same step chosen, and Esc closes it</summary>

```gherkin
@integration @passed
Scenario: /pdd-graph opens the same panel on the graph, g switches it to the checklist with the same step chosen, and Esc closes it
  Given a synthetic refunds plan, in Atomic and in Pi
  When  /pdd-graph opens with a terminal interface
  Then  the graph names its steps
  And   g shows the checklist with the same step chosen, and Esc closes the panel
```

</details>

Still open: should a proof tie each drawing to the checklist's items, the spec's first promise? Today no clause says a drawing shows progressGroups' items: the adapters metro.ts, flow.ts, compact-drawing.ts and graph.ts build each drawing's input, and tests alone check them. Until someone answers, the plan assumes the tests stand in for that proof

</details>

<details>
<summary>The graph view shows the person's drawing when its whole box fits, else the compact line from 24 columns, else the checklist</summary>

```mermaid
flowchart LR
  v["graphViewRows measures: tested"] --> r["panelDrawing: proven"]
  r --> d["metro or flow"]
  r --> c["compact"]
  r --> l["checklist"]
```

**Caption:** panelDrawing is proven to pick by its rule. The two numbers it reads, the tallest box any selection gives and whether the drawing cuts a text, come from view.ts and only tests check them.

**Tests**

<details>
<summary>Scenario: the panel shows the chosen drawing when its whole box fits, else compact, else the checklist below 24 columns (§5.7)</summary>

```gherkin
@unit @passed
Scenario: the panel shows the chosen drawing when its whole box fits, else compact, else the checklist below 24 columns (§5.7)
  Given the fixture runs at many panel sizes
  When  the panel draws the graph view
  Then  it shows the drawing the rule names
```

</details>

<details>
<summary>Scenario: the selection never switches the drawing: the fit test reads the tallest box any selection gives</summary>

```gherkin
@unit @passed
Scenario: the selection never switches the drawing: the fit test reads the tallest box any selection gives
  Given a run whose boxes differ in height with the selection
  When  the selection moves through every item
  Then  the drawing stays the same
```

</details>

<details>
<summary>Scenario: the switch rule measures the drawing in the style it is drawn in: a full drawing shows every move's time whole (§5.7)</summary>

```gherkin
@unit @passed
Scenario: the switch rule measures the drawing in the style it is drawn in: a full drawing shows every move's time whole (§5.7)
  Given a full drawing at 30 by 60 in ASCII
  When  the panel draws the graph view
  Then  no move's time is cut
```

</details>

Still open: should a proof cover the numbers view.ts measures for the switch rule? Until someone answers, the plan assumes the tests stand in for one

</details>

<details>
<summary>Each drawing marks every milestone with its status's mark and tone, and meaning never rests on colour</summary>

```mermaid
flowchart LR
  s["status: done, now, to do, stopped"] --> m["mark: ✓ ● ○ ✗, or ASCII"]
  s --> t["tone: green, orange, dim, red"]
  s --> w["the checklist's words"]
```

**Caption:** The marks are proven in marks.ts, metroMap and compactDrawing put each mark at its cell in its status's tone (metroMap only where nothing overlaps), and flowChart's marks are tested only. Without colour the marks and words say the same.

**Tests**

<details>
<summary>Scenario: colour goes on marks and travelled lines; labels are plain when done, bold when now and dim when to do</summary>

```gherkin
@unit @passed
Scenario: colour goes on marks and travelled lines; labels are plain when done, bold when now and dim when to do
  Given the metro fixture runs
  When  metroRows draws them with colour
  Then  each mark and label has its status's tone
```

</details>

<details>
<summary>Scenario: at every width, in both styles, each box keeps its mark and the selected item shows as selected</summary>

```gherkin
@unit @passed
Scenario: at every width, in both styles, each box keeps its mark and the selected item shows as selected
  Given the flow fixture runs at every width
  When  flowRows draws them
  Then  each box keeps its mark
```

</details>

<details>
<summary>Scenario: the compact line paints each part in its tone: done, now, to do, stopped, the dim line ahead and the bold label</summary>

```gherkin
@unit @passed
Scenario: the compact line paints each part in its tone: done, now, to do, stopped, the dim line ahead and the bold label
  Given the compact fixture states
  When  compactRows draws them
  Then  each part has its tone
```

</details>

Still open: when does the flow chart's proof land? flow-chart.ts is tested, not proven; its proof continues on feat/pdd-graph-flow-proof-wip, with about 28 functions left. It checks that each number it hands a proven flow rule is a safe integer, as the class guard LF-3 asks. Until someone answers, the plan assumes the flow chart ships tested only

</details>

<details>
<summary>No two parts of a drawing overlap, and no line of the panel runs past its width</summary>

```mermaid
flowchart LR
  m["metro: overlap reported at run time, then the checklist"]
  f["flow: tested only"]
  c["compact: proven"]
  w["every line fitted to the width: tested"]
```

**Caption:** Only the compact line's no-overlap is proven. The metro map detects an overlap and the panel then shows the checklist. The flow chart's is tested. The panel cuts every line to its width.

**Tests**

<details>
<summary>Scenario: no label, note, tag, stub or line is drawn over another, and no line runs into text, at any width in either style</summary>

```gherkin
@unit @passed
Scenario: no label, note, tag, stub or line is drawn over another, and no line runs into text, at any width in either style
  Given the metro fixture runs
  When  metroRows draws each at every width from 1 to 120, in both styles
  Then  no draw reports an overlap
```

</details>

<details>
<summary>Scenario: a long stage name is cut, never drawn over the return line into its box</summary>

```gherkin
@unit @passed
Scenario: a long stage name is cut, never drawn over the return line into its box
  Given a flow chart with a long stage name
  When  flowRows draws it
  Then  the name is cut before the return line
```

</details>

<details>
<summary>Scenario: no two of the core's pieces on one row overlap, whatever the width, style, colour or selection</summary>

```gherkin
@unit @passed
Scenario: no two of the core's pieces on one row overlap, whatever the width, style, colour or selection
  Given the compact fixture states
  When  compactDrawing draws each
  Then  no two pieces of a row share a column
```

</details>

<details>
<summary>Scenario: the panel's lines never run past the width, down to one column, in both views and both styles</summary>

```gherkin
@unit @passed
Scenario: the panel's lines never run past the width, down to one column, in both views and both styles
  Given the panel's fixtures
  When  the panel draws at every width down to 1
  Then  no line is wider than the width
```

</details>

<details>
<summary>Scenario: a drawing whose layout faults leaves the graph view showing the checklist, not an error in the agent's screen</summary>

```gherkin
@unit @passed
Scenario: a drawing whose layout faults leaves the graph view showing the checklist, not an error in the agent's screen
  Given a drawing that throws
  When  the graph view draws it
  Then  the checklist shows, with the graph's keys
```

</details>

Still open: should a proof rule out overlaps on the metro map, an estimated 20 to 30 hours? Today metroMap reports an overlap, metro.ts throws, and the panel shows the checklist. Until someone answers, the plan assumes the run-time check and the tests stand in for that proof

Still open: when does the flow chart's proof land? flow-chart.ts is tested, not proven; its proof continues on feat/pdd-graph-flow-proof-wip, with about 28 functions left. It checks that each number it hands a proven flow rule is a safe integer, as the class guard LF-3 asks. Until someone answers, the plan assumes the flow chart ships tested only

</details>

# Glossary

[Glossary](../../graph-glossary.md)
[Glossary](../../panel-glossary.md)
