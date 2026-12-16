Status: draft

# `containedRemove` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Removes a file, a link or a directory tree below a bound folder.
- **Entrypoints:**
  - `containedRemove` → `contained_remove`: Removes a file, a link or a directory tree below a bound folder.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-remove.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-remove.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** Recursive removal may already have removed some entries if a later operation fails. It is not a transaction.

**Boundary case:** Given folder 7 contains out, a symbolic link to an outside directory holding keep.txt, the caller removes out/keep.txt, then out, then out again. The required outcome: the first call rejects, the next returns true, the last returns false and the outside keep.txt remains.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedRemove` → [`contained_remove`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L853)

- **Description:** Removes a file, a link or a directory tree below a bound folder.

### Invariants

<details>
<summary>Removing a symbolic link as the last part removes the link itself, while a link in an earlier part blocks removal.</summary>

```mermaid
flowchart LR
    before["folder 7 contains out, a symbolic link to an outside directory holding keep.txt"] --> call["the caller removes out/keep.txt, then out, then out again"] --> result["the first call rejects, the next returns true, the last returns false and the outside keep.txt remains"]
```

**Caption:** Removing a symbolic link as the last part removes the link itself, while a link in an earlier part blocks removal.

**Tests**

<details>
<summary>Scenario: the first call rejects, the next returns true, the last returns false and the outside keep.txt remains</summary>

```gherkin
@integration @planned
Scenario: the first call rejects, the next returns true, the last returns false and the outside keep.txt remains
  Given folder 7 contains out, a symbolic link to an outside directory holding keep.txt
  When the caller removes out/keep.txt, then out, then out again
  Then the first call rejects, the next returns true, the last returns false and the outside keep.txt remains
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
