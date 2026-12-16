Status: draft

# `installJobAssign` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Adds a process to an open install job on Windows and does nothing elsewhere.
- **Entrypoints:**
  - `installJobAssign` → `install_job_assign`: Adds a process to an open install job on Windows and does nothing elsewhere.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-job-assign.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-job-assign.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** The caller must hold the command at startup and release it only after success. This function does not pause the process itself.

**Boundary case:** Given install job 3 is open on Windows and a paused helper has process ID 4200, Windows refuses the assignment in installJobAssign(3, 4200) with error 5. The required outcome: the call throws an assignment error naming process 4200.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installJobAssign` → [`install_job_assign`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L414)

- **Description:** Adds a process to an open install job on Windows and does nothing elsewhere.

### Invariants

<details>
<summary>On Windows, a failed assignment throws rather than returning as if the process had joined the job.</summary>

```mermaid
flowchart LR
    before["install job 3 is open on Windows and a paused helper has process ID 4200"] --> call["Windows refuses the assignment in installJobAssign(3, 4200) with error 5"] --> result["the call throws an assignment error naming process 4200"]
```

**Caption:** On Windows, a failed assignment throws rather than returning as if the process had joined the job.

**Tests**

<details>
<summary>Scenario: the call throws an assignment error naming process 4200</summary>

```gherkin
@integration @planned
Scenario: the call throws an assignment error naming process 4200
  Given install job 3 is open on Windows and a paused helper has process ID 4200
  When Windows refuses the assignment in installJobAssign(3, 4200) with error 5
  Then the call throws an assignment error naming process 4200
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
