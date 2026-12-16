Status: draft

# `codesStatus` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Encodes known loader error codes in a single child process exit status.
- **Entrypoints:**
  - `codesStatus`: Encodes known loader error codes in a single child process exit status.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/codes-status.md) · [Proof strategy](../../../../research/packages/natives/binding/codes-status.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The status carries only five membership bits. An unrelated child exit in the same range cannot be distinguished from an encoded result.

**Boundary case:** Given the input codes are EACCES, MODULE_NOT_FOUND, EACCES and BAD_BUILD, codesStatus encodes the list. The required outcome: the result is 218, the same as for MODULE_NOT_FOUND and EACCES alone.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`codesStatus`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L109)

- **Description:** Encodes known loader error codes in a single child process exit status.

### Invariants

<details>
<summary>The status is in 200 through 231 and is unchanged by duplicates, order or unrecognized strings.</summary>

```mermaid
flowchart LR
    before["the input codes are EACCES, MODULE_NOT_FOUND, EACCES and BAD_BUILD"] --> call["codesStatus encodes the list"] --> result["the result is 218, the same as for MODULE_NOT_FOUND and EACCES alone"]
```

**Caption:** The status is in 200 through 231 and is unchanged by duplicates, order or unrecognized strings.

**Tests**

<details>
<summary>Scenario: the result is 218, the same as for MODULE_NOT_FOUND and EACCES alone</summary>

```gherkin
@integration @planned
Scenario: the result is 218, the same as for MODULE_NOT_FOUND and EACCES alone
  Given the input codes are EACCES, MODULE_NOT_FOUND, EACCES and BAD_BUILD
  When codesStatus encodes the list
  Then the result is 218, the same as for MODULE_NOT_FOUND and EACCES alone
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
