Status: draft

# `watchProgress` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Polls the project progress file for changes and returns a function that stops this subscription.
- **Entrypoints:**
  - `watchProgress`: Polls the project progress file for changes and returns a function that stops this subscription.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/watch-progress.md) · [Proof strategy](../../../../../research/packages/core/progress/view/watch-progress.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Polling reports file metadata changes, not trusted record contents. Several writes between polls may produce only one notification.

**Boundary case:** Given two subscriptions share one callback and poll the same existing progress.json every 50 milliseconds, the first subscription stops and the file grows by 20 bytes before the next poll. The required outcome: the remaining subscription still notifies the callback when it observes the change.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`watchProgress`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L89)

- **Description:** Polls the project progress file for changes and returns a function that stops this subscription.

### Invariants

<details>
<summary>Stopping one subscription leaves other subscriptions to the same file active, even when they use the same callback.</summary>

```mermaid
flowchart LR
    before["two subscriptions share one callback and poll the same existing progress.json every 50 milliseconds"] --> call["the first subscription stops and the file grows by 20 bytes before the next poll"] --> result["the remaining subscription still notifies the callback when it observes the change"]
```

**Caption:** Stopping one subscription leaves other subscriptions to the same file active, even when they use the same callback.

**Tests**

<details>
<summary>Scenario: the remaining subscription still notifies the callback when it observes the change</summary>

```gherkin
@integration @planned
Scenario: the remaining subscription still notifies the callback when it observes the change
  Given two subscriptions share one callback and poll the same existing progress.json every 50 milliseconds
  When the first subscription stops and the file grows by 20 bytes before the next poll
  Then the remaining subscription still notifies the callback when it observes the change
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
