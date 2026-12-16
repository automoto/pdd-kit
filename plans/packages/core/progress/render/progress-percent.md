Status: draft

# `progressPercent` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Estimates how far a plan has progressed through eight equally weighted milestones.
- **Entrypoints:**
  - `progressPercent`: Estimates how far a plan has progressed through eight equally weighted milestones.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-percent.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-percent.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** Only the current step is considered. The percentage does not prove approval, count attempts or validate the order of earlier steps.

**Boundary case:** Given a plan moves from plan.ready to approved without moving past the fifth milestone, progressPercent evaluates both steps. The required outcome: the values are 56 and 63 respectively, with the exact 62.5 percent at approval rounded up.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressPercent`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L214)

- **Description:** Estimates how far a plan has progressed through eight equally weighted milestones.

### Invariants

<details>
<summary>An absent step gives 0. Otherwise the nearest whole percent counts the current milestone as half, or full at approved, proved or ship.done, rounding ties up.</summary>

```mermaid
flowchart LR
    before["a plan moves from plan.ready to approved without moving past the fifth milestone"] --> call["progressPercent evaluates both steps"] --> result["the values are 56 and 63 respectively, with the exact 62.5 percent at approval rounded up"]
```

**Caption:** An absent step gives 0. Otherwise the nearest whole percent counts the current milestone as half, or full at approved, proved or ship.done, rounding ties up.

**Tests**

<details>
<summary>Scenario: the values are 56 and 63 respectively, with the exact 62.5 percent at approval rounded up</summary>

```gherkin
@integration @planned
Scenario: the values are 56 and 63 respectively, with the exact 62.5 percent at approval rounded up
  Given a plan moves from plan.ready to approved without moving past the fifth milestone
  When progressPercent evaluates both steps
  Then the values are 56 and 63 respectively, with the exact 62.5 percent at approval rounded up
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
