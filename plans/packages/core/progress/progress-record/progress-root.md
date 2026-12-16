Status: draft

# `progressRoot` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Locates the Git worktree root used for progress or falls back to the resolved working directory.
- **Entrypoints:**
  - `progressRoot`: Locates the Git worktree root used for progress or falls back to the resolved working directory.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-record/progress-root.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-record/progress-root.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-record.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The lookup relies on Git resolved from the process environment. It does not authorize a directory for reading, and a failed lookup with an aborted signal is rethrown.

**Boundary case:** Given the process runs in /work, the folder shop/ui exists outside Git and /work/shop contains an unrelated progress record, progressRoot resolves shop/ui/../ui and Git reports no repository. The required outcome: the result is /work/shop/ui rather than /work/shop.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressRoot`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-record.ts#L48)

- **Description:** Locates the Git worktree root used for progress or falls back to the resolved working directory.

### Invariants

<details>
<summary>If the Git lookup fails without cancellation, the result is the absolute resolved working directory, not a guessed ancestor.</summary>

```mermaid
flowchart LR
    before["the process runs in /work, the folder shop/ui exists outside Git and /work/shop contains an unrelated progress record"] --> call["progressRoot resolves shop/ui/../ui and Git reports no repository"] --> result["the result is /work/shop/ui rather than /work/shop"]
```

**Caption:** If the Git lookup fails without cancellation, the result is the absolute resolved working directory, not a guessed ancestor.

**Tests**

<details>
<summary>Scenario: the result is /work/shop/ui rather than /work/shop</summary>

```gherkin
@integration @planned
Scenario: the result is /work/shop/ui rather than /work/shop
  Given the process runs in /work, the folder shop/ui exists outside Git and /work/shop contains an unrelated progress record
  When progressRoot resolves shop/ui/../ui and Git reports no repository
  Then the result is /work/shop/ui rather than /work/shop
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
