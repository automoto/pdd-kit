Status: draft

# `bindingLoads` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Checks whether a child Node process can load the package's index file and exit successfully.
- **Entrypoints:**
  - `bindingLoads`: Checks whether a child Node process can load the package's index file and exit successfully.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/binding-loads.md) · [Proof strategy](../../../../research/packages/natives/binding/binding-loads.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The child executes package code with inherited privileges. A zero exit does not establish that any particular export exists or works.

**Boundary case:** Given a Linux x64 GNU package contains pdd-kit-natives.linux-x64-gnu.node and an index.js that exits with status 139, the caller runs bindingLoads on that directory. The required outcome: the caller remains running and receives false.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`bindingLoads`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L209)

- **Description:** Checks whether a child Node process can load the package's index file and exit successfully.

### Invariants

<details>
<summary>A present addon filename cannot make the result true if the loader child exits with a nonzero status.</summary>

```mermaid
flowchart LR
    before["a Linux x64 GNU package contains pdd-kit-natives.linux-x64-gnu.node and an index.js that exits with status 139"] --> call["the caller runs bindingLoads on that directory"] --> result["the caller remains running and receives false"]
```

**Caption:** A present addon filename cannot make the result true if the loader child exits with a nonzero status.

**Tests**

<details>
<summary>Scenario: the caller remains running and receives false</summary>

```gherkin
@integration @planned
Scenario: the caller remains running and receives false
  Given a Linux x64 GNU package contains pdd-kit-natives.linux-x64-gnu.node and an index.js that exits with status 139
  When the caller runs bindingLoads on that directory
  Then the caller remains running and receives false
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
