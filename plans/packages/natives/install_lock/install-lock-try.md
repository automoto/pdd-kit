Status: draft

# `installLockTry` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Tries to take an exclusive lock on a file already open in Node without waiting.
- **Entrypoints:**
  - `installLockTry` → `install_lock_try`: Tries to take an exclusive lock on a file already open in Node without waiting.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/install_lock/install-lock-try.md) · [Proof strategy](../../../../research/packages/natives/install_lock/install-lock-try.md#proof-strategy) · [Source](../../../../packages/natives/src/install_lock.rs)

**Conditions and security:** Node must keep the descriptor valid. The lock applies to the open file, not to a replacement at the same path.

**Boundary case:** Given two processes independently opened tool.lock and the first holds the exclusive lock, the second calls installLockTry on its descriptor while the first still holds the lock. The required outcome: the call returns false before the first process releases its lock.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `installLockTry` → [`install_lock_try`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L31)

- **Description:** Tries to take an exclusive lock on a file already open in Node without waiting.

### Invariants

<details>
<summary>A lock attempt blocked by another open file returns false without waiting, while an operating system lock error throws.</summary>

```mermaid
flowchart LR
    before["two processes independently opened tool.lock and the first holds the exclusive lock"] --> call["the second calls installLockTry on its descriptor while the first still holds the lock"] --> result["the call returns false before the first process releases its lock"]
```

**Caption:** A lock attempt blocked by another open file returns false without waiting, while an operating system lock error throws.

**Tests**

<details>
<summary>Scenario: the call returns false before the first process releases its lock</summary>

```gherkin
@integration @planned
Scenario: the call returns false before the first process releases its lock
  Given two processes independently opened tool.lock and the first holds the exclusive lock
  When the second calls installLockTry on its descriptor while the first still holds the lock
  Then the call returns false before the first process releases its lock
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
