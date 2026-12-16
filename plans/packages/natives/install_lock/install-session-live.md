Status: draft

# `installSessionLive` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Reports whether a Windows session may still exist and returns false elsewhere.
- **Entrypoints:**
  - `installSessionLive` → `install_session_live`: Reports whether a Windows session may still exist and returns false elsewhere.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-session-live.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-session-live.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** True includes uncertainty. It does not prove that a user is connected or that an install is active.

**Boundary case:** Given Windows denies access to session 9 with error 5 and reports session 10 missing with error 7022, the caller queries installSessionLive(9) and installSessionLive(10). The required outcome: the results are true for 9 and false for 10.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installSessionLive` → [`install_session_live`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L351)

- **Description:** Reports whether a Windows session may still exist and returns false elsewhere.

### Invariants

<details>
<summary>On Windows, only session query error 7022 reports a session gone; success and other errors return true.</summary>

```mermaid
flowchart LR
    before["Windows denies access to session 9 with error 5 and reports session 10 missing with error 7022"] --> call["the caller queries installSessionLive(9) and installSessionLive(10)"] --> result["the results are true for 9 and false for 10"]
```

**Caption:** On Windows, only session query error 7022 reports a session gone; success and other errors return true.

**Tests**

<details>
<summary>Scenario: the results are true for 9 and false for 10</summary>

```gherkin
@integration @planned
Scenario: the results are true for 9 and false for 10
  Given Windows denies access to session 9 with error 5 and reports session 10 missing with error 7022
  When the caller queries installSessionLive(9) and installSessionLive(10)
  Then the results are true for 9 and false for 10
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
