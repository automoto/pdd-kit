Status: draft

# `OpenCode /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `selection`, `preview`, `chat` |

# Summary

- **What it does:** The command lists recorded steps and answers, shows the selected card and returns to the list on confirmation.
- **Entrypoints:**
  - `OpenCode 1 /pdd-status` → `registerStatusDialog`: The command lists recorded steps and answers, shows the selected card and returns to the list on confirmation.

[Module](__plan__.md) · [Research](../../../../research/apps/opencode-plugin/tui-plugin/status-dialog.md) · [Proof strategy](../../../../research/apps/opencode-plugin/tui-plugin/status-dialog.md#proof-strategy) · [Source](../../../../apps/opencode-plugin/tui-plugin.ts)

[Status Panel scope and limits](../../../../research/panel-selection.md) · [StatusPanel correspondence](../../../../research/preview-ownership-model.md)

**Conditions and security:** Only the current card may display a chat reply. Closing the dialog must stop later reads from reopening it.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`progressPanel`](../../../packages/core/progress/view/progress-panel.md), [`Atomic /pdd-status`](../../atomic-extension/pdd-status.md).

[The seven /pdd-graph entrypoints](../../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md).

## Decisions

[Review: Status Panel](../../../../research/panel-selection.md#intent-review).

### /pdd-graph

OpenCode has no /pdd-graph. The status panel's decisions are with [`progressPanel`](../../../packages/core/progress/view/progress-panel.md#decisions), and /pdd-graph's with [`Atomic /pdd-graph`](../../atomic-extension/pdd-graph.md#decisions).

# Entrypoints

## 1. `OpenCode 1 /pdd-status` → [`registerStatusDialog`](https://github.com/githubnext/pdd-kit/blob/228bfb7f25b4eb5d916f45c5f01527d947b6c390/apps/opencode-plugin/tui-plugin.ts#L61-L119)

- **Description:** The command lists recorded steps and answers, shows the selected card and returns to the list on confirmation.

### Invariants

<details>
<summary>Only the current card can show a chat reply, and neither a dismissed dialog nor a disposed plugin can reopen it.</summary>

```mermaid
sequenceDiagram
    participant You
    participant Dialog
    participant Reader
    You->>Dialog: Open contracts
    Dialog->>Reader: Read 1
    You->>Dialog: Confirm, then select the same or another step
    Dialog->>Reader: Read 2
    Reader-->>Dialog: Read 2 finds the chat
    Reader-->>Dialog: Read 1 misses it
    Dialog-->>You: Still showing read 2
```

**Caption:** Each opening owns its reply, even when the row is the same. OpenCode uses separate dialogs, not the panel's cache. The [integration tests](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/opencode-plugin/test/status-dialog.test.ts#L60-L148) exercise the registered command with a synthetic host and a reader that can finish after cancellation. TLC does not check this adapter.

**Tests**

<details>
<summary>Scenario: Confirm a card to return to the list</summary>

```gherkin
@integration @passed
Scenario: Confirm a card to return to the list
  Given a refunds plan with two steps and the Rounding answer
  When  the person opens the contracts card and confirms it
  Then  the list opens again even though OpenCode clears the old card after confirmation
```

</details>

<details>
<summary>Scenario: An older miss arrives after a newer success</summary>

```gherkin
@integration @passed
Scenario: An older miss arrives after a newer success
  Given a pending read for contracts
  When  the person confirms and opens contracts again or opens the first step
  And   the second read finds the chat before the first reports a missing marker
  Then  the second card still shows the newer result in both cases
```

</details>

<details>
<summary>Scenario: A read completes after dismissal or disposal</summary>

```gherkin
@integration @passed
Scenario: A read completes after dismissal or disposal
  Given the contracts card is reading its chat
  When  the host dismisses the card or disposes of the command before the reply arrives
  Then  the reply opens no dialog
```

</details>

<details>
<summary>Scenario: A selection arrives after list dismissal</summary>

```gherkin
@integration @passed
Scenario: A selection arrives after list dismissal
  Given a list of recorded steps
  When  the host closes the list before delivering a selection
  Then  no card opens
```

</details>

</details>

<details>
<summary>OpenCode's dialog lists each recorded step under its stage and each answered question, from the checklist's groups</summary>

```mermaid
flowchart TB
  oc["OpenCode dialog: tested"] --> pc["panelChecklist: tested"] --> groups["progressGroups: tested adapter"] --> pgo["progressGroupsOf: proven"]
  oc --> card["card and chat reads: modelled in TLA+"]
```

**Caption:** OpenCode draws no graph. Its list comes from the same proven groups; the dialog's cards are modelled in the status-panel plan.

**Tests**

<details>
<summary>Scenario: OpenCode 1's /pdd-status lists each recorded step under its stage and each answered question, and opens one's card</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1's /pdd-status lists each recorded step under its stage and each answered question, and opens one's card
  Given a synthetic OpenCode 1 host and a refunds plan
  When  /pdd-status opens
  Then  the list shows each step under its stage and each answer, and a choice opens its card
```

</details>

<details>
<summary>Scenario: OpenCode 2's /pdd-status, in its slash list and palette, shows the same list in a large dialog, and Back on a card returns to it</summary>

```gherkin
@integration @passed
Scenario: OpenCode 2's /pdd-status, in its slash list and palette, shows the same list in a large dialog, and Back on a card returns to it
  Given a synthetic OpenCode 2 host
  When  /pdd-status opens
  Then  the same list shows, and Back returns to it
```

</details>

Still open: should OpenCode, Amp and Copilot's experimental extension get /pdd-graph (spec §9)? Their dialogs must be checked against each release first. Until someone answers, the plan assumes they don't, and OpenCode shows the checklist only

</details>

# Glossary

[Glossary](../../../panel-glossary.md)
[Glossary](../../../graph-glossary.md)
