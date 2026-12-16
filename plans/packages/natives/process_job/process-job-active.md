Status: draft

# `processJobActive` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Counts the Windows job's active processes and any still-running processes tracked separately.
- **Entrypoints:**
  - `processJobActive` → `process_job_active`: Counts the Windows job's active processes and any still-running processes tracked separately.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/process_job/process-job-active.md) · [Proof strategy](../../../../research/packages/natives/process_job/process-job-active.md#proof-strategy) · [Source](../../../../packages/natives/src/process_job.rs)

**Conditions and security:** The count covers only the job and retained handles. A missing job or failed accounting query throws on Windows; other systems return zero.

**Boundary case:** Given Windows reports 0 active processes in command job 6 and two separately tracked helpers, one running and one exited, the caller asks for processJobActive(6). The required outcome: the result is 1 rather than 0 or 2.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `processJobActive` → [`process_job_active`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L342)

- **Description:** Counts the Windows job's active processes and any still-running processes tracked separately.

### Invariants

<details>
<summary>On Windows, the result adds one for each separately tracked process still running, up to 4294967295.</summary>

```mermaid
flowchart LR
    before["Windows reports 0 active processes in command job 6 and two separately tracked helpers, one running and one exited"] --> call["the caller asks for processJobActive(6)"] --> result["the result is 1 rather than 0 or 2"]
```

**Caption:** On Windows, the result adds one for each separately tracked process still running, up to 4294967295.

**Tests**

<details>
<summary>Scenario: the result is 1 rather than 0 or 2</summary>

```gherkin
@integration @planned
Scenario: the result is 1 rather than 0 or 2
  Given Windows reports 0 active processes in command job 6 and two separately tracked helpers, one running and one exited
  When the caller asks for processJobActive(6)
  Then the result is 1 rather than 0 or 2
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
