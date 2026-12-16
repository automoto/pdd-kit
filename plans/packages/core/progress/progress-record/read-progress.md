Status: draft

# `readProgress` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Reads and validates the local progress record for a project root without updating it.
- **Entrypoints:**
  - `readProgress`: Reads and validates the local progress record for a project root without updating it.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-record/read-progress.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-record/read-progress.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-record.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The project-file reader rejects a linked progress file and the parser checks backend names used for receipt paths. A well-formed record is still local data, not proof evidence.

**Boundary case:** Given a version 1 progress.json with empty setup and plans and an active setup entry whose backend is '../other', readProgress reads the project root. The required outcome: the promise rejects with RecordUnreadable and the invalid file remains unchanged.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`readProgress`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-record.ts#L104)

- **Description:** Reads and validates the local progress record for a project root without updating it.

### Invariants

<details>
<summary>A missing progress file returns a version 1 record with empty setup and plans, but invalid JSON or an invalid record shape rejects with RecordUnreadable.</summary>

```mermaid
flowchart LR
    before["a version 1 progress.json with empty setup and plans and an active setup entry whose backend is &#x27;../other&#x27;"] --> call["readProgress reads the project root"] --> result["the promise rejects with RecordUnreadable and the invalid file remains unchanged"]
```

**Caption:** A missing progress file returns a version 1 record with empty setup and plans, but invalid JSON or an invalid record shape rejects with RecordUnreadable.

**Tests**

<details>
<summary>Scenario: the promise rejects with RecordUnreadable and the invalid file remains unchanged</summary>

```gherkin
@integration @planned
Scenario: the promise rejects with RecordUnreadable and the invalid file remains unchanged
  Given a version 1 progress.json with empty setup and plans and an active setup entry whose backend is '../other'
  When readProgress reads the project root
  Then the promise rejects with RecordUnreadable and the invalid file remains unchanged
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
