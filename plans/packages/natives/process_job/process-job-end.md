Status: draft

# `processJobEnd` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Requests that a Windows command job and its separately tracked processes end without waiting.
- **Entrypoints:**
  - `processJobEnd` → `process_job_end`: Requests that a Windows command job and its separately tracked processes end without waiting.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/process_job/process-job-end.md) · [Proof strategy](../../../../research/packages/natives/process_job/process-job-end.md#proof-strategy) · [Source](../../../../packages/natives/src/process_job.rs)

**Conditions and security:** Individual termination results are ignored. The job remains open for a count or close, and the call does nothing off Windows.

**Boundary case:** Given Windows command job 6 has two separately held helpers and the job termination call will fail with error 5, the caller invokes processJobEnd(6). The required outcome: both helpers receive termination requests and the caller gets a job termination error.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `processJobEnd` → [`process_job_end`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L330)

- **Description:** Requests that a Windows command job and its separately tracked processes end without waiting.

### Invariants

<details>
<summary>Even if Windows refuses to end the job, the call requests termination of every separately held process before throwing.</summary>

```mermaid
flowchart LR
    before["Windows command job 6 has two separately held helpers and the job termination call will fail with error 5"] --> call["the caller invokes processJobEnd(6)"] --> result["both helpers receive termination requests and the caller gets a job termination error"]
```

**Caption:** Even if Windows refuses to end the job, the call requests termination of every separately held process before throwing.

**Tests**

<details>
<summary>Scenario: both helpers receive termination requests and the caller gets a job termination error</summary>

```gherkin
@integration @planned
Scenario: both helpers receive termination requests and the caller gets a job termination error
  Given Windows command job 6 has two separately held helpers and the job termination call will fail with error 5
  When the caller invokes processJobEnd(6)
  Then both helpers receive termination requests and the caller gets a job termination error
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
