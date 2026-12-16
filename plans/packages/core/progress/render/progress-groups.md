Status: draft

# `progressGroups` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Groups setup, plan milestones or a quick check into stages with status marks and recorded entries.
- **Entrypoints:**
  - `progressGroups`: Groups setup, plan milestones or a quick check into stages with status marks and recorded entries.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-groups.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-groups.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The caller supplies records and backend titles. Quick notes are escaped for display, but the entries behind a row can still contain original notes and chat claims.

**Boundary case:** Given a ready Verus setup, a refunds plan at approved and an active quick.checking entry with note 'sum', progressGroups builds the stages with title Verus for verus. The required outcome: only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressGroups`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L283)

- **Description:** Groups setup, plan milestones or a quick check into stages with status marks and recorded entries.

### Invariants

<details>
<summary>An active quick check with a quick record replaces the plan stages but keeps any setup group first; neither group carries milestone totals.</summary>

```mermaid
flowchart LR
    before["a ready Verus setup, a refunds plan at approved and an active quick.checking entry with note &#x27;sum&#x27;"] --> call["progressGroups builds the stages with title Verus for verus"] --> result["only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts"]
```

**Caption:** An active quick check with a quick record replaces the plan stages but keeps any setup group first; neither group carries milestone totals.

**Tests**

<details>
<summary>Scenario: only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts</summary>

```gherkin
@integration @planned
Scenario: only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts
  Given a ready Verus setup, a refunds plan at approved and an active quick.checking entry with note 'sum'
  When progressGroups builds the stages with title Verus for verus
  Then only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
