Status: draft

# `loadNativeBinding` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Imports the package's generated loader and returns the module without building it.
- **Entrypoints:**
  - `loadNativeBinding`: Imports the package's generated loader and returns the module without building it.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/load-native-binding.md) · [Proof strategy](../../../../research/packages/natives/binding/load-native-binding.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The import and diagnostic loads run in the caller's process. Discarding the original error does not suppress output a module writes itself.

**Boundary case:** Given an isolated package has neither addon candidate and its index.js throws an error saying private-note-42, the caller awaits loadNativeBinding(). The required outcome: the rejection names MODULE_NOT_FOUND, omits private-note-42 and has no cause.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`loadNativeBinding`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L169)

- **Description:** Imports the package's generated loader and returns the module without building it.

### Invariants

<details>
<summary>If importing the loader fails and code collection succeeds, the rejection is a new diagnostic error without the loader error as its cause.</summary>

```mermaid
flowchart LR
    before["an isolated package has neither addon candidate and its index.js throws an error saying private-note-42"] --> call["the caller awaits loadNativeBinding()"] --> result["the rejection names MODULE_NOT_FOUND, omits private-note-42 and has no cause"]
```

**Caption:** If importing the loader fails and code collection succeeds, the rejection is a new diagnostic error without the loader error as its cause.

**Tests**

<details>
<summary>Scenario: the rejection names MODULE_NOT_FOUND, omits private-note-42 and has no cause</summary>

```gherkin
@integration @planned
Scenario: the rejection names MODULE_NOT_FOUND, omits private-note-42 and has no cause
  Given an isolated package has neither addon candidate and its index.js throws an error saying private-note-42
  When the caller awaits loadNativeBinding()
  Then the rejection names MODULE_NOT_FOUND, omits private-note-42 and has no cause
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
