Status: draft

# `installJobOpen` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Opens or creates a named Windows install job and reports whether it already existed.
- **Entrypoints:**
  - `installJobOpen` → `install_job_open`: Opens or creates a named Windows install job and reports whether it already existed.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-job-open.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-job-open.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** Only a newly created job gets the kill-on-last-close limit. A pre-existing job retains its own limits and should not be assumed to belong to this install.

**Boundary case:** Given build7 is an unused job name in the current Windows session, the caller opens build7 twice without closing the first handle. The required outcome: the first result has existed false and the second has existed true with a different id.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installJobOpen` → [`install_job_open`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L372)

- **Description:** Opens or creates a named Windows install job and reports whether it already existed.

### Invariants

<details>
<summary>Two successful opens of the same initially unused Windows job name, with the first still held, return different numbers and existed values false then true.</summary>

```mermaid
flowchart LR
    before["build7 is an unused job name in the current Windows session"] --> call["the caller opens build7 twice without closing the first handle"] --> result["the first result has existed false and the second has existed true with a different id"]
```

**Caption:** Two successful opens of the same initially unused Windows job name, with the first still held, return different numbers and existed values false then true.

**Tests**

<details>
<summary>Scenario: the first result has existed false and the second has existed true with a different id</summary>

```gherkin
@integration @planned
Scenario: the first result has existed false and the second has existed true with a different id
  Given build7 is an unused job name in the current Windows session
  When the caller opens build7 twice without closing the first handle
  Then the first result has existed false and the second has existed true with a different id
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
