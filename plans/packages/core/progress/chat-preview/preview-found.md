Status: draft

# `previewFound` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Updates a preview with a chat excerpt or the reason it could not be shown.
- **Entrypoints:**
  - `previewFound`: Updates a preview with a chat excerpt or the reason it could not be shown.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-preview/preview-found.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-preview/preview-found.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-preview.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Reopen commands are text from reader callbacks, not commands run by this function. The displayed claims need not identify a chat that holds the marker.

**Boundary case:** Given a Rounding card with a place at 2026-12-11T19:13:29Z claiming Amp T-1 followed by Pi p1, previewFound receives an online result for Amp and the core readers. The required outcome: the Rounding card remains, the chat is unreachable and the known lines list 'Time: 11 Dec 19:13 UTC', Amp T-1 and Pi p1 with their reopen commands in order.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`previewFound`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L74)

- **Description:** Updates a preview with a chat excerpt or the reason it could not be shown.

### Invariants

<details>
<summary>An unsuccessful lookup with a place keeps the card and lists the place's UTC time followed by every claimed session in claim order.</summary>

```mermaid
flowchart LR
    before["a Rounding card with a place at 2026-12-11T19:13:29Z claiming Amp T-1 followed by Pi p1"] --> call["previewFound receives an online result for Amp and the core readers"] --> result["the Rounding card remains, the chat is unreachable and the known lines list &#x27;Time: 11 Dec 19:13 UTC&#x27;, Amp T-1 and Pi p1 with their reopen commands in order"]
```

**Caption:** An unsuccessful lookup with a place keeps the card and lists the place's UTC time followed by every claimed session in claim order.

**Tests**

<details>
<summary>Scenario: the Rounding card remains, the chat is unreachable and the known lines list 'Time: 11 Dec 19:13 UTC', Amp T-1 and Pi p1 with their reopen commands in order</summary>

```gherkin
@integration @planned
Scenario: the Rounding card remains, the chat is unreachable and the known lines list 'Time: 11 Dec 19:13 UTC', Amp T-1 and Pi p1 with their reopen commands in order
  Given a Rounding card with a place at 2026-12-11T19:13:29Z claiming Amp T-1 followed by Pi p1
  When previewFound receives an online result for Amp and the core readers
  Then the Rounding card remains, the chat is unreachable and the known lines list 'Time: 11 Dec 19:13 UTC', Amp T-1 and Pi p1 with their reopen commands in order
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
