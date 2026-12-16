Status: draft

# `progressLine` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Fits the active work into a single status line for an agent or terminal.
- **Entrypoints:**
  - `progressLine`: Fits the active work into a single status line for an agent or terminal.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-line.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-line.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** Plan and quick notes escape C0 and C1 controls. The host controls painting, and character counts are not a guarantee of terminal cell width.

**Boundary case:** Given refunds is the sole plan at plan.review on try 2 of 5 with default styling, progressLine renders at widths 82 and 80. The required outcome: both lines keep 'Reviewers are checking the contracts (try 2 of 5)' and 31% without Next, but only the 82-character line retains the bar.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressLine`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L144)

- **Description:** Fits the active work into a single status line for an agent or terminal.

### Invariants

<details>
<summary>For a started plan, a narrower line drops the next action before the bar and drops the bar before cutting the current action.</summary>

```mermaid
flowchart LR
    before["refunds is the sole plan at plan.review on try 2 of 5 with default styling"] --> call["progressLine renders at widths 82 and 80"] --> result["both lines keep &#x27;Reviewers are checking the contracts (try 2 of 5)&#x27; and 31% without Next, but only the 82-character line retains the bar"]
```

**Caption:** For a started plan, a narrower line drops the next action before the bar and drops the bar before cutting the current action.

**Tests**

<details>
<summary>Scenario: both lines keep 'Reviewers are checking the contracts (try 2 of 5)' and 31% without Next, but only the 82-character line retains the bar</summary>

```gherkin
@integration @planned
Scenario: both lines keep 'Reviewers are checking the contracts (try 2 of 5)' and 31% without Next, but only the 82-character line retains the bar
  Given refunds is the sole plan at plan.review on try 2 of 5 with default styling
  When progressLine renders at widths 82 and 80
  Then both lines keep 'Reviewers are checking the contracts (try 2 of 5)' and 31% without Next, but only the 82-character line retains the bar
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
