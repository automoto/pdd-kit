Status: draft

# `installJobTerminate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Requests termination of verified members of a Windows install job without waiting for exit.
- **Entrypoints:**
  - `installJobTerminate` → `install_job_terminate`: Requests termination of verified members of a Windows install job without waiting for exit.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-job-terminate.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-job-terminate.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** An unreadable membership result skips that process. Success does not prove every member exited; the caller must check the count. Off Windows the call does nothing.

**Boundary case:** Given Windows listed process 4200 for install job 3 but the number now identifies a helper outside the job, installJobTerminate(3) opens process 4200 and Windows reports it is not a member. The required outcome: the outside helper keeps running and receives no termination request.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installJobTerminate` → [`install_job_terminate`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L427)

- **Description:** Requests termination of verified members of a Windows install job without waiting for exit.

### Invariants

<details>
<summary>A listed process ID now belonging to a process outside the install job does not cause that process to be terminated.</summary>

```mermaid
flowchart LR
    before["Windows listed process 4200 for install job 3 but the number now identifies a helper outside the job"] --> call["installJobTerminate(3) opens process 4200 and Windows reports it is not a member"] --> result["the outside helper keeps running and receives no termination request"]
```

**Caption:** A listed process ID now belonging to a process outside the install job does not cause that process to be terminated.

**Tests**

<details>
<summary>Scenario: the outside helper keeps running and receives no termination request</summary>

```gherkin
@integration @planned
Scenario: the outside helper keeps running and receives no termination request
  Given Windows listed process 4200 for install job 3 but the number now identifies a helper outside the job
  When installJobTerminate(3) opens process 4200 and Windows reports it is not a member
  Then the outside helper keeps running and receives no termination request
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
