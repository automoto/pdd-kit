Status: draft

# `placeTime` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Formats a timestamp as a short day, month and clock time in UTC.
- **Entrypoints:**
  - `placeTime`: Formats a timestamp as a short day, month and clock time in UTC.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-place/place-time.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-place/place-time.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-place.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The caller must supply a valid timestamp. Date parsing and formatting do not establish when an event actually happened.

**Boundary case:** Given the timestamp 2026-01-01T00:04:59+01:00, placeTime formats it on a machine set to Tokyo time. The required outcome: the label is '31 Dec 23:04 UTC'.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`placeTime`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-place.ts#L121)

- **Description:** Formats a timestamp as a short day, month and clock time in UTC.

### Invariants

<details>
<summary>For a valid timestamp with an explicit offset, the label uses the UTC calendar day and zero-padded hour and minute, dropping seconds without rounding.</summary>

```mermaid
flowchart LR
    before["the timestamp 2026-01-01T00:04:59+01:00"] --> call["placeTime formats it on a machine set to Tokyo time"] --> result["the label is &#x27;31 Dec 23:04 UTC&#x27;"]
```

**Caption:** For a valid timestamp with an explicit offset, the label uses the UTC calendar day and zero-padded hour and minute, dropping seconds without rounding.

**Tests**

<details>
<summary>Scenario: the label is '31 Dec 23:04 UTC'</summary>

```gherkin
@integration @planned
Scenario: the label is '31 Dec 23:04 UTC'
  Given the timestamp 2026-01-01T00:04:59+01:00
  When placeTime formats it on a machine set to Tokyo time
  Then the label is '31 Dec 23:04 UTC'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
