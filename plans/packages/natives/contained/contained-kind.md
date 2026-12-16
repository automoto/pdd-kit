Status: draft

# `containedKind` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Classifies a name below an open folder as file, folder, other or missing.
- **Entrypoints:**
  - `containedKind` → `contained_kind`: Classifies a name below an open folder as file, folder, other or missing.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-kind.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-kind.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** The walk refuses links in parent positions too. A result does not reserve the name against later changes.

**Boundary case:** Given folder 7 contains a dangling symbolic link named current pointing to gone.txt, the caller awaits containedKind(7, ["current"]). The required outcome: the promise rejects with a symbolic link error instead of resolving to missing.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedKind` → [`contained_kind`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L729)

- **Description:** Classifies a name below an open folder as file, folder, other or missing.

### Invariants

<details>
<summary>A symbolic link at the requested name rejects the lookup even if its target is missing.</summary>

```mermaid
flowchart LR
    before["folder 7 contains a dangling symbolic link named current pointing to gone.txt"] --> call["the caller awaits containedKind(7, [&quot;current&quot;])"] --> result["the promise rejects with a symbolic link error instead of resolving to missing"]
```

**Caption:** A symbolic link at the requested name rejects the lookup even if its target is missing.

**Tests**

<details>
<summary>Scenario: the promise rejects with a symbolic link error instead of resolving to missing</summary>

```gherkin
@integration @planned
Scenario: the promise rejects with a symbolic link error instead of resolving to missing
  Given folder 7 contains a dangling symbolic link named current pointing to gone.txt
  When the caller awaits containedKind(7, ["current"])
  Then the promise rejects with a symbolic link error instead of resolving to missing
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
