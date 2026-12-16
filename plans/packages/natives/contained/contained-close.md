Status: draft

# `containedClose` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Releases the stored handle for a bound folder.
- **Entrypoints:**
  - `containedClose` → `contained_close`: Releases the stored handle for a bound folder.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-close.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-close.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** Closing the binding does not cancel work that already copied its directory handle.

**Boundary case:** Given folder 7 is bound to a directory containing note.txt, the caller closes 7 twice and then calls containedIdentity(7). The required outcome: both closes return normally and the identity call throws a closed-folder error.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedClose` → [`contained_close`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L896)

- **Description:** Releases the stored handle for a bound folder.

### Invariants

<details>
<summary>Closing an already closed folder is harmless, and a new lookup using its closed number fails.</summary>

```mermaid
flowchart LR
    before["folder 7 is bound to a directory containing note.txt"] --> call["the caller closes 7 twice and then calls containedIdentity(7)"] --> result["both closes return normally and the identity call throws a closed-folder error"]
```

**Caption:** Closing an already closed folder is harmless, and a new lookup using its closed number fails.

**Tests**

<details>
<summary>Scenario: both closes return normally and the identity call throws a closed-folder error</summary>

```gherkin
@integration @planned
Scenario: both closes return normally and the identity call throws a closed-folder error
  Given folder 7 is bound to a directory containing note.txt
  When the caller closes 7 twice and then calls containedIdentity(7)
  Then both closes return normally and the identity call throws a closed-folder error
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
