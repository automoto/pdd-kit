Status: draft

# `installJobActive` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Returns the Windows process count for an install job or zero on other systems.
- **Entrypoints:**
  - `installJobActive` → `install_job_active`: Returns the Windows process count for an install job or zero on other systems.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-job-active.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-job-active.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** The count comes from Windows job accounting. It is not a lock or a guarantee that no process can join later.

**Boundary case:** Given on Windows, install job 3 was closed and job 4 is open with no processes, the caller queries installJobActive for 3 and 4 separately. The required outcome: the first call throws an error saying there is no install job 3 and the second returns 0.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installJobActive` → [`install_job_active`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L401)

- **Description:** Returns the Windows process count for an install job or zero on other systems.

### Invariants

<details>
<summary>On Windows, an unknown or closed install job number throws instead of reporting an empty job.</summary>

```mermaid
flowchart LR
    before["on Windows, install job 3 was closed and job 4 is open with no processes"] --> call["the caller queries installJobActive for 3 and 4 separately"] --> result["the first call throws an error saying there is no install job 3 and the second returns 0"]
```

**Caption:** On Windows, an unknown or closed install job number throws instead of reporting an empty job.

**Tests**

<details>
<summary>Scenario: the first call throws an error saying there is no install job 3 and the second returns 0</summary>

```gherkin
@integration @planned
Scenario: the first call throws an error saying there is no install job 3 and the second returns 0
  Given on Windows, install job 3 was closed and job 4 is open with no processes
  When the caller queries installJobActive for 3 and 4 separately
  Then the first call throws an error saying there is no install job 3 and the second returns 0
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
