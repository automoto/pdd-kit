Status: draft

# `pdd-kit tool progress plans` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Records the plans for a request in order and prints the project status line.
- **Entrypoints:**
  - `pdd-kit tool progress plans` → `plans`: Records the plans for a request in order and prints the project status line.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/plans.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/plans.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The command checks the keys before opening the record for writing. Declaring a plan does not check its contents or approve it.

**Boundary case:** Given the project has no progress record, I run pdd-kit tool progress plans ../outside accounts/charge. The required outcome: the command exits 2, names ../outside on stderr and creates no progress record.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool progress plans` → [`plans`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L258)

- **Description:** Records the plans for a request in order and prints the project status line.

### Invariants

<details>
<summary>A rejected plan key makes the whole command exit 2 without adding any plans.</summary>

```mermaid
flowchart LR
    before["the project has no progress record"] --> call["I run pdd-kit tool progress plans ../outside accounts/charge"] --> result["the command exits 2, names ../outside on stderr and creates no progress record"]
```

**Caption:** A rejected plan key makes the whole command exit 2 without adding any plans.

**Tests**

<details>
<summary>Scenario: the command exits 2, names ../outside on stderr and creates no progress record</summary>

```gherkin
@integration @planned
Scenario: the command exits 2, names ../outside on stderr and creates no progress record
  Given the project has no progress record
  When I run pdd-kit tool progress plans ../outside accounts/charge
  Then the command exits 2, names ../outside on stderr and creates no progress record
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
