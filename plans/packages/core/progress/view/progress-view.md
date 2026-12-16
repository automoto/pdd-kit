Status: draft

# `progressView` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Finds the project containing a working directory and returns its progress view if there is one.
- **Entrypoints:**
  - `progressView`: Finds the project containing a working directory and returns its progress view if there is one.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/progress-view.md) · [Proof strategy](../../../../../research/packages/core/progress/view/progress-view.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Root selection depends on Git and the process environment. A failed Git lookup can fall back to the working directory, not a verified checkout.

**Boundary case:** Given Git reports /work/shop as the root, its active plan is refunds, and /work/shop/ui has a separate local record for pricing, progressView reads /work/shop/ui at width 80. The required outcome: the view has root /work/shop and plan refunds, not pricing.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressView`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L32)

- **Description:** Finds the project containing a working directory and returns its progress view if there is one.

### Invariants

<details>
<summary>When Git reports a worktree root, the view uses that root's record rather than a separate record under the requested subdirectory.</summary>

```mermaid
flowchart LR
    before["Git reports /work/shop as the root, its active plan is refunds, and /work/shop/ui has a separate local record for pricing"] --> call["progressView reads /work/shop/ui at width 80"] --> result["the view has root /work/shop and plan refunds, not pricing"]
```

**Caption:** When Git reports a worktree root, the view uses that root's record rather than a separate record under the requested subdirectory.

**Tests**

<details>
<summary>Scenario: the view has root /work/shop and plan refunds, not pricing</summary>

```gherkin
@integration @planned
Scenario: the view has root /work/shop and plan refunds, not pricing
  Given Git reports /work/shop as the root, its active plan is refunds, and /work/shop/ui has a separate local record for pricing
  When progressView reads /work/shop/ui at width 80
  Then the view has root /work/shop and plan refunds, not pricing
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
