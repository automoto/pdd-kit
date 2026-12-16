Status: draft

# `Atomic /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `selection`, `preview`, `chat` |

# Summary

- **What it does:** Opens the panel over an Atomic chat when the session has a terminal interface.
- **Entrypoints:**
  - `Atomic /pdd-status` → `pddKit`: Opens the panel over an Atomic chat when the session has a terminal interface.

[Module](__plan__.md) · [Research](../../../research/apps/atomic-extension/pdd-status.md) · [Proof strategy](../../../research/apps/atomic-extension/pdd-status.md#proof-strategy) · [Source](../../../apps/atomic-extension/index.ts)

[Status Panel scope and limits](../../../research/panel-selection.md) · [StatusPanel correspondence](../../../research/preview-ownership-model.md)

**Conditions and security:** Only a terminal interface can host the overlay. Print mode opens nothing.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`Pi /pdd-status`](../pi-extension/pdd-status.md), [`progressPanel`](../../packages/core/progress/view/progress-panel.md), [`OpenCode /pdd-status`](../opencode-plugin/tui-plugin/status-dialog.md).

## Decisions

[Review: Status Panel](../../../research/panel-selection.md#intent-review).

# Entrypoints

## 1. `Atomic /pdd-status` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/apps/atomic-extension/index.ts#L79-L96)

- **Description:** Opens the panel over an Atomic chat when the session has a terminal interface.

### Invariants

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
  Given seed 648 with 100 generated key sequences and eleven fixed examples across both handlers
  When  TLC compares each observed selection, card, chat state, close and paste with the model
  Then  all 111 traces agree at the recorded observations
```

</details>

</details>

# Glossary

[Glossary](../../panel-glossary.md)
