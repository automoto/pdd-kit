Status: draft

# `Pi /pdd-graph` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `graph`, `panel`, `pi` |

# Summary

- **What it does:** Opens the panel on the graph in Pi. The panel's selection is modelled in TLA+; the drawings rest on proven rules through tested adapters.
- **Entrypoints:**
  - `Pi /pdd-graph` → `pddKit`: Opens the progress panel over the Pi chat on the graph view, drawn as the metro map, the flow chart or the compact line by the room the panel has.

[Module](__plan__.md) · [Research](../../../research/apps/pi-extension/pdd-graph.md) · [Proof strategy](../../../research/apps/pi-extension/pdd-graph.md#proof-strategy) · [Source](../../../apps/pi-extension/index.ts)

[The seven /pdd-graph entrypoints](../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md) · [`progressPanel`](../../packages/core/progress/view/progress-panel.md) · [`graphPanelRows`](../../packages/core/progress/view/graph-panel-rows.md) · [`Pi /pdd-status`](pdd-status.md)

```mermaid
flowchart LR
  cmd["Pi /pdd-graph: tested"] --> panel["progressPanel: modelled in TLA+"] --> gpr["graphPanelRows: tested"] --> rules["drawings and rules: proven, flow chart tested"]
```

**Caption:** The Pi command opens the shared panel on the graph view.

## Decisions

The decisions for /pdd-graph, Disa's intent answer and the seven entrypoints included, are with [`Atomic /pdd-graph`](../atomic-extension/pdd-graph.md#decisions). They cover this command too.

# Entrypoints

## 1. `Pi /pdd-graph` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/b3cdfe0b29f64c51e2e80f15897191172929c7ca/apps/pi-extension/index.ts#L105-L108)

- **Description:** Opens the progress panel over the Pi chat on the graph view, drawn as the metro map, the flow chart or the compact line by the room the panel has.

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
