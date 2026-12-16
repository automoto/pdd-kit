Status: draft

# `previewOf` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Builds the initial card for a recorded step or an answered question before any chat search.
- **Entrypoints:**
  - `previewOf`: Builds the initial card for a recorded step or an answered question before any chat search.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-preview/preview-of.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-preview/preview-of.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-preview.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Loading means a place was recorded, not that any session was verified. Step notes and decision text pass through printedText, but the step label comes from the caller.

**Boundary case:** Given the contracts item has plan.spec at 12:00 UTC with marker pk00000001, plan.check at 12:01 with pk00000002 and plan.check at 12:02 without a chat, previewOf opens that step. The required outcome: the card lists all three entries in order and the chat is loading at pk00000002.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`previewOf`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L49)

- **Description:** Builds the initial card for a recorded step or an answered question before any chat search.

### Invariants

<details>
<summary>A step card keeps every entry in order and shows a loading state for the last entry that has a chat place, even if later entries lack one.</summary>

```mermaid
flowchart LR
    before["the contracts item has plan.spec at 12:00 UTC with marker pk00000001, plan.check at 12:01 with pk00000002 and plan.check at 12:02 without a chat"] --> call["previewOf opens that step"] --> result["the card lists all three entries in order and the chat is loading at pk00000002"]
```

**Caption:** A step card keeps every entry in order and shows a loading state for the last entry that has a chat place, even if later entries lack one.

**Tests**

<details>
<summary>Scenario: the card lists all three entries in order and the chat is loading at pk00000002</summary>

```gherkin
@integration @planned
Scenario: the card lists all three entries in order and the chat is loading at pk00000002
  Given the contracts item has plan.spec at 12:00 UTC with marker pk00000001, plan.check at 12:01 with pk00000002 and plan.check at 12:02 without a chat
  When previewOf opens that step
  Then the card lists all three entries in order and the chat is loading at pk00000002
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
