Status: draft

# `progressBar` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Draws a twelve-cell progress bar followed by a percentage and marks a stopped run.
- **Entrypoints:**
  - `progressBar`: Draws a twelve-cell progress bar followed by a percentage and marks a stopped run.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-bar.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-bar.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The bar relies on the supplied step. A percentage is a display estimate, not evidence that any particular check passed.

**Boundary case:** Given a failed plan in the seventh milestone, progressBar renders failed with ASCII enabled. The required outcome: the bar has ten filled cells, two empty cells and the suffix '[!] 81%'.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressBar`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L227)

- **Description:** Draws a twelve-cell progress bar followed by a percentage and marks a stopped run.

### Invariants

<details>
<summary>Blocked and failed plans show a stop mark between the twelve cells and the percentage, even in ASCII mode.</summary>

```mermaid
flowchart LR
    before["a failed plan in the seventh milestone"] --> call["progressBar renders failed with ASCII enabled"] --> result["the bar has ten filled cells, two empty cells and the suffix &#x27;[!] 81%&#x27;"]
```

**Caption:** Blocked and failed plans show a stop mark between the twelve cells and the percentage, even in ASCII mode.

**Tests**

<details>
<summary>Scenario: the bar has ten filled cells, two empty cells and the suffix '[!] 81%'</summary>

```gherkin
@integration @planned
Scenario: the bar has ten filled cells, two empty cells and the suffix '[!] 81%'
  Given a failed plan in the seventh milestone
  When progressBar renders failed with ASCII enabled
  Then the bar has ten filled cells, two empty cells and the suffix '[!] 81%'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
