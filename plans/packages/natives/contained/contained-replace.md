Status: draft

# `containedReplace` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Writes bytes to a new file and moves it over the requested name through its parent folder handle.
- **Entrypoints:**
  - `containedReplace` → `contained_replace`: Writes bytes to a new file and moves it over the requested name through its parent folder handle.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-replace.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-replace.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** The move is not conditional on the old identity. A concurrent replacement can be overwritten, and Windows can report a mismatch after the new file is in place.

**Boundary case:** Given in writable folder 7, report and backup are hard links to the caller's file containing old, containedReplace publishes the bytes for new at report and resolves. The required outcome: report reads new and backup still reads old.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedReplace` → [`contained_replace`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L1042)

- **Description:** Writes bytes to a new file and moves it over the requested name through its parent folder handle.

### Invariants

<details>
<summary>Replacing one name of a hard-linked file publishes the new bytes at that name without changing the bytes at the other name.</summary>

```mermaid
flowchart LR
    before["in writable folder 7, report and backup are hard links to the caller&#x27;s file containing old"] --> call["containedReplace publishes the bytes for new at report and resolves"] --> result["report reads new and backup still reads old"]
```

**Caption:** Replacing one name of a hard-linked file publishes the new bytes at that name without changing the bytes at the other name.

**Tests**

<details>
<summary>Scenario: report reads new and backup still reads old</summary>

```gherkin
@integration @planned
Scenario: report reads new and backup still reads old
  Given in writable folder 7, report and backup are hard links to the caller's file containing old
  When containedReplace publishes the bytes for new at report and resolves
  Then report reads new and backup still reads old
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
