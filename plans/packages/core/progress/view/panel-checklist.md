Status: draft

# `panelChecklist` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Builds the panel rows that describe verification stages and identify which steps and answers can open.
- **Entrypoints:**
  - `panelChecklist`: Builds the panel rows that describe verification stages and identify which steps and answers can open.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/panel-checklist.md) · [Proof strategy](../../../../../research/packages/core/progress/view/panel-checklist.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Unrecorded steps also get rows. A row opens only with a key and defined entries. A chat label indicates a stored place, not a verified marker.

**Boundary case:** Given a Plan group with key plan:refunds:1 on the contracts item and one plan.check entry at 2026-12-11T19:13:00Z without a chat place, panelChecklist builds the rows for that group. The required outcome: the contracts row opens step plan:refunds:1 and has no link field.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`panelChecklist`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L245)

- **Description:** Builds the panel rows that describe verification stages and identify which steps and answers can open.

### Invariants

<details>
<summary>A step with a key and recorded entries can open even if none of its entries has a chat place; in that case it has no chat label.</summary>

```mermaid
flowchart LR
    before["a Plan group with key plan:refunds:1 on the contracts item and one plan.check entry at 2026-12-11T19:13:00Z without a chat place"] --> call["panelChecklist builds the rows for that group"] --> result["the contracts row opens step plan:refunds:1 and has no link field"]
```

**Caption:** A step with a key and recorded entries can open even if none of its entries has a chat place; in that case it has no chat label.

**Tests**

<details>
<summary>Scenario: the contracts row opens step plan:refunds:1 and has no link field</summary>

```gherkin
@integration @planned
Scenario: the contracts row opens step plan:refunds:1 and has no link field
  Given a Plan group with key plan:refunds:1 on the contracts item and one plan.check entry at 2026-12-11T19:13:00Z without a chat place
  When panelChecklist builds the rows for that group
  Then the contracts row opens step plan:refunds:1 and has no link field
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
