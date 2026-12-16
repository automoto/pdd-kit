Status: draft

# `parseRecord` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Checks a stored progress record before exposing its history.
- **Entrypoints:**
  - `parseRecord`: Checks a stored progress record before exposing its history.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-record/parse-record.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-record/parse-record.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-record.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** The reader must not convert a malformed record into an empty one.

**Boundary case:** Given an otherwise valid record with marker X, the reader parses the retained entry. The required outcome: it reports an unreadable record.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`applyClaim`](apply-claim.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`parseRecord`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-record.ts#L88)

- **Description:** Checks a stored progress record before exposing its history.

### Invariants

<details>
<summary>A bad chat marker on a retained history entry makes the record unreadable.</summary>

```mermaid
flowchart LR
    before["an otherwise valid record with marker X"] --> call["the reader parses the retained entry"] --> result["it reports an unreadable record"]
```

**Caption:** A bad chat marker on a retained history entry makes the record unreadable.

**Tests**

<details>
<summary>Scenario: it reports an unreadable record</summary>

```gherkin
@integration @planned
Scenario: it reports an unreadable record
  Given an otherwise valid record with marker X
  When the reader parses the retained entry
  Then it reports an unreadable record
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
