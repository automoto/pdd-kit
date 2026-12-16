Status: draft

# `loadErrorCodes` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Collects distinct load error codes from the local addon and its platform package.
- **Entrypoints:**
  - `loadErrorCodes`: Collects distinct load error codes from the local addon and its platform package.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/load-error-codes.md) · [Proof strategy](../../../../research/packages/natives/binding/load-error-codes.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** Both candidates can execute code in the caller's process. Restricting returned codes does not isolate the loaded modules.

**Boundary case:** Given the local linux-x64-gnu addon is absent and its platform package throws an Error with code BAD_BUILD, loadErrorCodes probes both candidates from the package directory. The required outcome: the result is ["OTHER_CODE", "MODULE_NOT_FOUND"] even though the missing addon was tried first.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`loadErrorCodes`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L94)

- **Description:** Collects distinct load error codes from the local addon and its platform package.

### Invariants

<details>
<summary>The result lists each recognized error once in fixed code order, with unknown or absent codes grouped as OTHER_CODE.</summary>

```mermaid
flowchart LR
    before["the local linux-x64-gnu addon is absent and its platform package throws an Error with code BAD_BUILD"] --> call["loadErrorCodes probes both candidates from the package directory"] --> result["the result is [&quot;OTHER_CODE&quot;, &quot;MODULE_NOT_FOUND&quot;] even though the missing addon was tried first"]
```

**Caption:** The result lists each recognized error once in fixed code order, with unknown or absent codes grouped as OTHER_CODE.

**Tests**

<details>
<summary>Scenario: the result is ["OTHER_CODE", "MODULE_NOT_FOUND"] even though the missing addon was tried first</summary>

```gherkin
@integration @planned
Scenario: the result is ["OTHER_CODE", "MODULE_NOT_FOUND"] even though the missing addon was tried first
  Given the local linux-x64-gnu addon is absent and its platform package throws an Error with code BAD_BUILD
  When loadErrorCodes probes both candidates from the package directory
  Then the result is ["OTHER_CODE", "MODULE_NOT_FOUND"] even though the missing addon was tried first
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
