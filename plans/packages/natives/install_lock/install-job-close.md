Status: draft

# `installJobClose` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Closes one local handle to a Windows install job and does nothing elsewhere.
- **Entrypoints:**
  - `installJobClose` → `install_job_close`: Closes one local handle to a Windows install job and does nothing elsewhere.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-job-close.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-job-close.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** Windows ends members on the last handle close only for a job with that limit. Another holder can keep a job open.

**Boundary case:** Given on Windows, job build7 has open numbers 3 and 4 and one running helper, the caller runs installJobClose(3) twice and queries installJobActive(4). The required outcome: both closes return normally and number 4 still reports 1.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installJobClose` → [`install_job_close`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L440)

- **Description:** Closes one local handle to a Windows install job and does nothing elsewhere.

### Invariants

<details>
<summary>Closing one install job number twice does not close a second number for the same named job.</summary>

```mermaid
flowchart LR
    before["on Windows, job build7 has open numbers 3 and 4 and one running helper"] --> call["the caller runs installJobClose(3) twice and queries installJobActive(4)"] --> result["both closes return normally and number 4 still reports 1"]
```

**Caption:** Closing one install job number twice does not close a second number for the same named job.

**Tests**

<details>
<summary>Scenario: both closes return normally and number 4 still reports 1</summary>

```gherkin
@integration @planned
Scenario: both closes return normally and number 4 still reports 1
  Given on Windows, job build7 has open numbers 3 and 4 and one running helper
  When the caller runs installJobClose(3) twice and queries installJobActive(4)
  Then both closes return normally and number 4 still reports 1
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
