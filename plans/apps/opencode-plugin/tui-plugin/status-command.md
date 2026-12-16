Status: draft

# `OpenCode 2 /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `opencode-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Opens a list of recorded steps and answered questions from the OpenCode 2 slash menu or command palette.
- **Entrypoints:**
  - `OpenCode 2 /pdd-status` → `registerStatusCommand`: Opens a list of recorded steps and answered questions from the OpenCode 2 slash menu or command palette.

[Module](__plan__.md) · [Research](../../../../research/apps/opencode-plugin/tui-plugin/status-command.md) · [Proof strategy](../../../../research/apps/opencode-plugin/tui-plugin/status-command.md#proof-strategy) · [Source](../../../../apps/opencode-plugin/tui-plugin.ts)

**Conditions and security:** The lookup may read local chat text. Closing the card prevents a late display update, not necessarily completion of the underlying read.

**Boundary case:** Given I selected the second row, Contracts written and checked, and its preview says Reading the chat, I press Esc and the pending lookup later returns the text late result. The required outcome: the preview stays closed and no dialog displays late result.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `OpenCode 2 /pdd-status` → [`registerStatusCommand`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/tui-plugin.ts#L163)

- **Description:** Opens a list of recorded steps and answered questions from the OpenCode 2 slash menu or command palette.

### Invariants

<details>
<summary>After a preview closes, a late chat lookup for that preview cannot reopen it or replace a newer dialog.</summary>

```mermaid
flowchart LR
    before["I selected the second row, Contracts written and checked, and its preview says Reading the chat"] --> call["I press Esc and the pending lookup later returns the text late result"] --> result["the preview stays closed and no dialog displays late result"]
```

**Caption:** After a preview closes, a late chat lookup for that preview cannot reopen it or replace a newer dialog.

**Tests**

<details>
<summary>Scenario: the preview stays closed and no dialog displays late result</summary>

```gherkin
@integration @planned
Scenario: the preview stays closed and no dialog displays late result
  Given I selected the second row, Contracts written and checked, and its preview says Reading the chat
  When I press Esc and the pending lookup later returns the text late result
  Then the preview stays closed and no dialog displays late result
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
