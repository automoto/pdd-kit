Status: draft

# `processJobStart` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Puts a running Windows command in a new job and looks for children it started before assignment.
- **Entrypoints:**
  - `processJobStart` → `process_job_start`: Puts a running Windows command in a new job and looks for children it started before assignment.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/process_job/process-job-start.md) · [Proof strategy](../../../../research/packages/natives/process_job/process-job-start.md#proof-strategy) · [Source](../../../../packages/natives/src/process_job.rs)

**Conditions and security:** The caller supplies the process ID. Earlier descendants may be missed if inaccessible or not found within 32 rounds of checks. Other systems return zero without starting a job.

**Boundary case:** Given process 4200 is running on Windows in a job that forbids the new assignment, the caller invokes processJobStart(4200). The required outcome: the call throws an assignment error naming 4200 instead of returning a job id.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `processJobStart` → [`process_job_start`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L318)

- **Description:** Puts a running Windows command in a new job and looks for children it started before assignment.

### Invariants

<details>
<summary>On Windows, failure to assign the command to its new job throws and returns no usable job number.</summary>

```mermaid
flowchart LR
    before["process 4200 is running on Windows in a job that forbids the new assignment"] --> call["the caller invokes processJobStart(4200)"] --> result["the call throws an assignment error naming 4200 instead of returning a job id"]
```

**Caption:** On Windows, failure to assign the command to its new job throws and returns no usable job number.

**Tests**

<details>
<summary>Scenario: the call throws an assignment error naming 4200 instead of returning a job id</summary>

```gherkin
@integration @planned
Scenario: the call throws an assignment error naming 4200 instead of returning a job id
  Given process 4200 is running on Windows in a job that forbids the new assignment
  When the caller invokes processJobStart(4200)
  Then the call throws an assignment error naming 4200 instead of returning a job id
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
