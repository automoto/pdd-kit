Status: draft

# `progressTitle` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Names the focused plan and its percentage or provides a title for quick work or setup.
- **Entrypoints:**
  - `progressTitle`: Names the focused plan and its percentage or provides a title for quick work or setup.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-title.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-title.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The title uses the supplied plan name and activity fields. It is not a check that the plan file exists or that the active entry is authentic.

**Boundary case:** Given plans pricing and refunds appear in that order, pricing last moved at 12:01 UTC and the active refunds plan reached approved at 12:00 UTC, progressTitle names the work. The required outcome: the title is 'refunds (2 of 2) · 63%'.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressTitle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L236)

- **Description:** Names the focused plan and its percentage or provides a title for quick work or setup.

### Invariants

<details>
<summary>With multiple plans and an active plan, the title uses that plan's one-based position in record order, even if another plan has a later history entry.</summary>

```mermaid
flowchart LR
    before["plans pricing and refunds appear in that order, pricing last moved at 12:01 UTC and the active refunds plan reached approved at 12:00 UTC"] --> call["progressTitle names the work"] --> result["the title is &#x27;refunds (2 of 2) · 63%&#x27;"]
```

**Caption:** With multiple plans and an active plan, the title uses that plan's one-based position in record order, even if another plan has a later history entry.

**Tests**

<details>
<summary>Scenario: the title is 'refunds (2 of 2) · 63%'</summary>

```gherkin
@integration @planned
Scenario: the title is 'refunds (2 of 2) · 63%'
  Given plans pricing and refunds appear in that order, pricing last moved at 12:01 UTC and the active refunds plan reached approved at 12:00 UTC
  When progressTitle names the work
  Then the title is 'refunds (2 of 2) · 63%'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
