Status: draft

# `containedList` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Lists usable entry names and kinds in sorted order below a bound folder.
- **Entrypoints:**
  - `containedList` → `contained_list`: Lists usable entry names and kinds in sorted order below a bound folder.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-list.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-list.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** Names that cannot be decoded as Unicode or used as one name on this host are omitted. An empty result need not mean the directory is empty.

**Boundary case:** Given folder 7 contains box with file z and symbolic link a to a directory containing secret, the caller lists box and then tries to list box/a. The required outcome: the first result is a:link followed by z:file and the second call rejects.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedList` → [`contained_list`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L815)

- **Description:** Lists usable entry names and kinds in sorted order below a bound folder.

### Invariants

<details>
<summary>A link inside the listed folder appears as link in name order, but asking to list the link itself fails.</summary>

```mermaid
flowchart LR
    before["folder 7 contains box with file z and symbolic link a to a directory containing secret"] --> call["the caller lists box and then tries to list box/a"] --> result["the first result is a:link followed by z:file and the second call rejects"]
```

**Caption:** A link inside the listed folder appears as link in name order, but asking to list the link itself fails.

**Tests**

<details>
<summary>Scenario: the first result is a:link followed by z:file and the second call rejects</summary>

```gherkin
@integration @planned
Scenario: the first result is a:link followed by z:file and the second call rejects
  Given folder 7 contains box with file z and symbolic link a to a directory containing secret
  When the caller lists box and then tries to list box/a
  Then the first result is a:link followed by z:file and the second call rejects
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
