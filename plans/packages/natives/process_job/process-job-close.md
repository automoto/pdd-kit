Status: draft

# `processJobClose` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Closes a Windows command job and uses keep to decide whether its processes should continue.
- **Entrypoints:**
  - `processJobClose` → `process_job_close`: Closes a Windows command job and uses keep to decide whether its processes should continue.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/process_job/process-job-close.md) · [Proof strategy](../../../../research/packages/natives/process_job/process-job-close.md#proof-strategy) · [Source](../../../../packages/natives/src/process_job.rs)

**Conditions and security:** Without keep, closing retains the last-handle kill limit and requests an end for separately held processes. The call does not wait for exit and does nothing off Windows.

**Boundary case:** Given command job 6 holds a running helper and Windows refuses the limit change with error 5, the caller invokes processJobClose(6, true). The required outcome: the call throws and processJobActive(6) can still report the running helper.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `processJobClose` → [`process_job_close`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L355)

- **Description:** Closes a Windows command job and uses keep to decide whether its processes should continue.

### Invariants

<details>
<summary>If Windows refuses to clear kill-on-close with keep true, the call throws and leaves the job open without requesting any process exit.</summary>

```mermaid
flowchart LR
    before["command job 6 holds a running helper and Windows refuses the limit change with error 5"] --> call["the caller invokes processJobClose(6, true)"] --> result["the call throws and processJobActive(6) can still report the running helper"]
```

**Caption:** If Windows refuses to clear kill-on-close with keep true, the call throws and leaves the job open without requesting any process exit.

**Tests**

<details>
<summary>Scenario: the call throws and processJobActive(6) can still report the running helper</summary>

```gherkin
@integration @planned
Scenario: the call throws and processJobActive(6) can still report the running helper
  Given command job 6 holds a running helper and Windows refuses the limit change with error 5
  When the caller invokes processJobClose(6, true)
  Then the call throws and processJobActive(6) can still report the running helper
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
