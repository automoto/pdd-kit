Status: draft

# `skipNativeBuild` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Reads the native build opt-out from the supplied environment or the current process.
- **Entrypoints:**
  - `skipNativeBuild`: Reads the native build opt-out from the supplied environment or the current process.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/skip-native-build.md) · [Proof strategy](../../../../research/packages/natives/binding/skip-native-build.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** A caller controlling this setting can skip the entire ensure step, not just compilation. It says nothing about whether a module is usable.

**Boundary case:** Given two environments set PDD_KIT_SKIP_NATIVE_BUILD to "YeS" and " yes " respectively, skipNativeBuild reads each environment. The required outcome: the first result is true and the second is false.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`skipNativeBuild`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L44)

- **Description:** Reads the native build opt-out from the supplied environment or the current process.

### Invariants

<details>
<summary>Only 1, true and yes match after lowercasing PDD_KIT_SKIP_NATIVE_BUILD, with no trimming.</summary>

```mermaid
flowchart LR
    before["two environments set PDD_KIT_SKIP_NATIVE_BUILD to &quot;YeS&quot; and &quot; yes &quot; respectively"] --> call["skipNativeBuild reads each environment"] --> result["the first result is true and the second is false"]
```

**Caption:** Only 1, true and yes match after lowercasing PDD_KIT_SKIP_NATIVE_BUILD, with no trimming.

**Tests**

<details>
<summary>Scenario: the first result is true and the second is false</summary>

```gherkin
@integration @planned
Scenario: the first result is true and the second is false
  Given two environments set PDD_KIT_SKIP_NATIVE_BUILD to "YeS" and " yes " respectively
  When skipNativeBuild reads each environment
  Then the first result is true and the second is false
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
