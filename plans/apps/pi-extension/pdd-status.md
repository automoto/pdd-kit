Status: draft

# `Pi /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `pi-extension`, `interface`, `behavior` |

# Summary

- **What it does:** Opens the progress panel in an interactive Pi session.
- **Entrypoints:**
  - `Pi /pdd-status` → `pddKit`: Opens the progress panel in an interactive Pi session.

[Module](__plan__.md) · [Research](../../../research/apps/pi-extension/pdd-status.md) · [Proof strategy](../../../research/apps/pi-extension/pdd-status.md#proof-strategy) · [Source](../../../apps/pi-extension/index.ts)

[StatusPanel correspondence](../../../research/preview-ownership-model.md)

**Conditions and security:** Host capabilities determine whether the UI can open.

**Boundary case:** Given a Pi session in print mode, the user invokes /pdd-status. The required outcome: no overlay opens.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`Atomic /pdd-status`](../atomic-extension/pdd-status.md).

Related /pdd-graph operations: [`Pi /pdd-graph`](pdd-graph.md). [The seven /pdd-graph entrypoints](../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md).

## Decisions

The shared host tests passed for both Atomic and Pi, including print mode. The proposed example here is a separate test of Pi. [Shared cases](../atomic-extension/pdd-status.md#invariants).

This is a proposed acceptance rule, not a reviewed proof claim.

### /pdd-graph

The status panel's decisions are with [`progressPanel`](../../packages/core/progress/view/progress-panel.md#decisions), and /pdd-graph's with [`Atomic /pdd-graph`](../atomic-extension/pdd-graph.md#decisions).

# Entrypoints

## 1. `Pi /pdd-status` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L48)

- **Description:** Opens the progress panel in an interactive Pi session.

### Invariants

<details>
<summary>A session without a terminal interface opens no overlay.</summary>

```mermaid
flowchart LR
    before["a Pi session in print mode"] --> call["the user invokes /pdd-status"] --> result["no overlay opens"]
```

**Caption:** A session without a terminal interface opens no overlay.

**Tests**

<details>
<summary>Scenario: no overlay opens</summary>

```gherkin
@integration @planned
Scenario: no overlay opens
  Given a Pi session in print mode
  When the user invokes /pdd-status
  Then no overlay opens
```

</details>

</details>

<details>
<summary>Both commands show a selectable overlay with a terminal interface and return without opening one in print mode.</summary>

```mermaid
flowchart LR
  A["Atomic or Pi command"] --> B{"Terminal interface?"}
  B -->|No| C["Return"]
  B -->|Yes| D["Show list"]
  D -->|Enter| E["Show preview"]
  E -->|p on a linked card| F["Paste and close"]
```

**Caption:** The tests call both registered commands with synthetic hosts. They do not start either agent.

**Tests**

<details>
<summary>Scenario: No terminal interface</summary>

```gherkin
@integration @passed
Scenario: No terminal interface
  Given Atomic and Pi each register their command with a synthetic host
  When  each handler receives hasUI false
  Then  each returns without accessing the interface
```

</details>

<details>
<summary>Scenario: Each overlay shows the current step and closes from the list</summary>

```gherkin
@integration @passed
Scenario: Each overlay shows the current step and closes from the list
  Given a synthetic refunds plan at plan.spec
  When  each command opens with a terminal interface
  Then  the overlay marks Contracts written and checked and names its status in words
  And   Escape closes the list
```

</details>

<details>
<summary>Scenario: Real handlers replay synthetic keys, replies and record changes</summary>

```gherkin
@differential @passed
Scenario: Real handlers replay synthetic keys, replies and record changes
  Given seed 648 with 100 generated key sequences and twenty-four fixed examples across both handlers and both commands
  When  TLC compares each observed selection, view, card, chat state, close and paste with the model
  Then  all 126 traces agree at the recorded observations
```

</details>

</details>

<details>
<summary>The checklist lists the focused plan's groups and items, each status named in words beside its mark</summary>

```mermaid
flowchart TB
  host["Atomic or Pi command: tested"] --> panel["progressPanel: modelled in TLA+"] --> rows["checklistRows in render.ts: tested"]
  rows --> groups["progressGroups: tested adapter"] --> pgo["progressGroupsOf, focusIndex: proven"]
  rows --> marks["statusMarkOf, milestoneLabel: proven"]
```

**Caption:** The items, their statuses, counts, folds and moves back are proven in graph-rules.ts. render.ts reads the record into them and lays out the rows, and tests check that.

**Tests**

<details>
<summary>Scenario: /pdd-status opens the checklist over the chat in the theme's colours, each status also named in words, and Esc closes it</summary>

```gherkin
@integration @passed
Scenario: /pdd-status opens the checklist over the chat in the theme's colours, each status also named in words, and Esc closes it
  Given a synthetic refunds plan, in Atomic and in Pi
  When  /pdd-status opens with a terminal interface
  Then  each status is named in words beside its mark, and Esc closes the panel
```

</details>

<details>
<summary>Scenario: the checklist opens on what is happening now and next, then names each step's status in words beside its mark</summary>

```gherkin
@unit @passed
Scenario: the checklist opens on what is happening now and next, then names each step's status in words beside its mark
  Given a run on the reviewers
  When  the checklist is drawn
  Then  now, next and each step's status show in words
```

</details>

<details>
<summary>Scenario: an open fold says how many earlier moves back it folds again, in the singular for one</summary>

```gherkin
@unit @passed
Scenario: an open fold says how many earlier moves back it folds again, in the singular for one
  Given folds of one and of two moves back, open
  When  the checklist is drawn
  Then  each says how many it folds again
```

</details>

</details>

<details>
<summary>g switches between the checklist and the graph and keeps the selected item; moves back and folds are rows the person can select</summary>

```mermaid
stateDiagram-v2
  Checklist --> Graph: g, same item selected
  Graph --> Checklist: g, same item selected
```

**Caption:** The status-panel plan's TLA+ model checks the selection through view switches, folds and reloads in a bounded model; a replay of the real handlers agrees with it. Atomic and Pi decode the keys outside any proof, the Kitty forms of g and Tab included.

**Tests**

<details>
<summary>Scenario: /pdd-graph opens the same panel on the graph, g switches it to the checklist with the same step chosen, and Esc closes it</summary>

```gherkin
@integration @passed
Scenario: /pdd-graph opens the same panel on the graph, g switches it to the checklist with the same step chosen, and Esc closes it
  Given a synthetic refunds plan, in Atomic and in Pi
  When  g switches the view
  Then  the same step stays chosen
```

</details>

<details>
<summary>Scenario: a fold offers no chat, since Enter only opens it, and the graph names a selected move back's chat as the checklist does</summary>

```gherkin
@unit @passed
Scenario: a fold offers no chat, since Enter only opens it, and the graph names a selected move back's chat as the checklist does
  Given a plan with a fold and a linked move back
  When  each is selected in both views
  Then  the fold offers no chat, and the move back's chat cue matches
```

</details>

Still open: the TLA+ model is bounded: five moves back, two folds in a smaller configuration, no liveness, and the MaxReads3 stress configuration not run. Is that bound enough? Until someone answers, the plan assumes it is, as the status-panel plan says

</details>

# Glossary

[Glossary](../../glossary.md)
[Glossary](../../graph-glossary.md)
