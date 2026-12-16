Status: draft

# `installSession` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Returns the caller's Windows session number or zero on other systems.
- **Entrypoints:**
  - `installSession` → `install_session`: Returns the caller's Windows session number or zero on other systems.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-session.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-session.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** A session number scopes named jobs. It is neither an account identity nor proof that a particular job still exists.

**Boundary case:** Given the Windows installer runs as process 4200 and its session lookup fails with error 5, the installer calls installSession(). The required outcome: the call throws a session read error instead of returning 0 or 4200.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installSession` → [`install_session`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L341)

- **Description:** Returns the caller's Windows session number or zero on other systems.

### Invariants

<details>
<summary>On Windows a failed session lookup throws rather than substituting zero for an unknown session.</summary>

```mermaid
flowchart LR
    before["the Windows installer runs as process 4200 and its session lookup fails with error 5"] --> call["the installer calls installSession()"] --> result["the call throws a session read error instead of returning 0 or 4200"]
```

**Caption:** On Windows a failed session lookup throws rather than substituting zero for an unknown session.

**Tests**

<details>
<summary>Scenario: the call throws a session read error instead of returning 0 or 4200</summary>

```gherkin
@integration @planned
Scenario: the call throws a session read error instead of returning 0 or 4200
  Given the Windows installer runs as process 4200 and its session lookup fails with error 5
  When the installer calls installSession()
  Then the call throws a session read error instead of returning 0 or 4200
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
