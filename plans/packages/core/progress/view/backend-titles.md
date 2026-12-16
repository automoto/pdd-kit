Status: draft

# `backendTitles` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Maps each proof backend ID to the short title used in progress displays.
- **Entrypoints:**
  - `backendTitles`: Maps each proof backend ID to the short title used in progress displays.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/backend-titles.md) · [Proof strategy](../../../../../research/packages/core/progress/view/backend-titles.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Titles come from the supplied backends. Trimming spaces does not remove embedded terminal controls or check backend identity.

**Boundary case:** Given backend pulse-c with title 'Pulse through PAL, verifying the C in place, or extracted with KaRaMeL', backendTitles builds the display names. The required outcome: the value for pulse-c is 'Pulse through PAL'.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`backendTitles`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L13)

- **Description:** Maps each proof backend ID to the short title used in progress displays.

### Invariants

<details>
<summary>For each distinct ID the displayed title is the trimmed text before the first comma, or the whole trimmed title if there is no comma.</summary>

```mermaid
flowchart LR
    before["backend pulse-c with title &#x27;Pulse through PAL, verifying the C in place, or extracted with KaRaMeL&#x27;"] --> call["backendTitles builds the display names"] --> result["the value for pulse-c is &#x27;Pulse through PAL&#x27;"]
```

**Caption:** For each distinct ID the displayed title is the trimmed text before the first comma, or the whole trimmed title if there is no comma.

**Tests**

<details>
<summary>Scenario: the value for pulse-c is 'Pulse through PAL'</summary>

```gherkin
@integration @planned
Scenario: the value for pulse-c is 'Pulse through PAL'
  Given backend pulse-c with title 'Pulse through PAL, verifying the C in place, or extracted with KaRaMeL'
  When backendTitles builds the display names
  Then the value for pulse-c is 'Pulse through PAL'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
