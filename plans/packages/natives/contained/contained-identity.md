Status: draft

# `containedIdentity` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Returns the device and file number of the folder held open by a binding.
- **Entrypoints:**
  - `containedIdentity` → `contained_identity`: Returns the device and file number of the folder held open by a binding.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-identity.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-identity.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** The identity describes the open folder, not the current owner of its original path or the contents of its files.

**Boundary case:** Given on Linux, folder 7 holds repo with identity 8:41, repo moves to saved, a new repo has identity 8:52, and the caller asks for containedIdentity(7). The required outcome: the result is 8:41, the identity of saved.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedIdentity` → [`contained_identity`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L795)

- **Description:** Returns the device and file number of the folder held open by a binding.

### Invariants

<details>
<summary>Renaming a bound directory and placing a different one at its old path does not change the binding's device:number string.</summary>

```mermaid
flowchart LR
    before["on Linux, folder 7 holds repo with identity 8:41"] --> call["repo moves to saved, a new repo has identity 8:52, and the caller asks for containedIdentity(7)"] --> result["the result is 8:41, the identity of saved"]
```

**Caption:** Renaming a bound directory and placing a different one at its old path does not change the binding's device:number string.

**Tests**

<details>
<summary>Scenario: the result is 8:41, the identity of saved</summary>

```gherkin
@integration @planned
Scenario: the result is 8:41, the identity of saved
  Given on Linux, folder 7 holds repo with identity 8:41
  When repo moves to saved, a new repo has identity 8:52, and the caller asks for containedIdentity(7)
  Then the result is 8:41, the identity of saved
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
