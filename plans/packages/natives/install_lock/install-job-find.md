Status: draft

# `installJobFind` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Looks up an existing Windows install job without creating one and returns null elsewhere.
- **Entrypoints:**
  - `installJobFind` → `install_job_find`: Looks up an existing Windows install job without creating one and returns null elsewhere.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-job-find.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-job-find.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** The lookup requests query access only. A successful lookup holds a handle that the caller must close.

**Boundary case:** Given Windows has no job named build7 and denies query access to build8, the caller looks up build7 and build8 separately with installJobFind. The required outcome: build7 yields null and build8 throws an open error.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installJobFind` → [`install_job_find`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L388)

- **Description:** Looks up an existing Windows install job without creating one and returns null elsewhere.

### Invariants

<details>
<summary>On Windows a missing named job returns null, but access denied throws rather than implying the job is gone.</summary>

```mermaid
flowchart LR
    before["Windows has no job named build7 and denies query access to build8"] --> call["the caller looks up build7 and build8 separately with installJobFind"] --> result["build7 yields null and build8 throws an open error"]
```

**Caption:** On Windows a missing named job returns null, but access denied throws rather than implying the job is gone.

**Tests**

<details>
<summary>Scenario: build7 yields null and build8 throws an open error</summary>

```gherkin
@integration @planned
Scenario: build7 yields null and build8 throws an open error
  Given Windows has no job named build7 and denies query access to build8
  When the caller looks up build7 and build8 separately with installJobFind
  Then build7 yields null and build8 throws an open error
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
