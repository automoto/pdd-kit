Status: draft

# `progressStrip` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Shows one mark per milestone followed by the current milestone number and the total.
- **Entrypoints:**
  - `progressStrip`: Shows one mark per milestone followed by the current milestone number and the total.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-strip.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-strip.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The marks describe the supplied step, not independently checked history. A stopped mark cannot explain why the plan stopped.

**Boundary case:** Given a plan is blocked during security testing before shipping, progressStrip renders blocked. The required outcome: the strip is '✓✓✓✓✓✓✗○ 7/8'.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressStrip`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L244)

- **Description:** Shows one mark per milestone followed by the current milestone number and the total.

### Invariants

<details>
<summary>The fraction identifies the current milestone, not the number completed, so a stopped seventh milestone still shows 7/8.</summary>

```mermaid
flowchart LR
    before["a plan is blocked during security testing before shipping"] --> call["progressStrip renders blocked"] --> result["the strip is &#x27;✓✓✓✓✓✓✗○ 7/8&#x27;"]
```

**Caption:** The fraction identifies the current milestone, not the number completed, so a stopped seventh milestone still shows 7/8.

**Tests**

<details>
<summary>Scenario: the strip is '✓✓✓✓✓✓✗○ 7/8'</summary>

```gherkin
@integration @planned
Scenario: the strip is '✓✓✓✓✓✓✗○ 7/8'
  Given a plan is blocked during security testing before shipping
  When progressStrip renders blocked
  Then the strip is '✓✓✓✓✓✓✗○ 7/8'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
