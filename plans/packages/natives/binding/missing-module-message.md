Status: draft

# `missingModuleMessage` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Explains why a native module could not load and recommends a fix for the installation type.
- **Entrypoints:**
  - `missingModuleMessage`: Explains why a native module could not load and recommends a fix for the installation type.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/missing-module-message.md) · [Proof strategy](../../../../research/packages/natives/binding/missing-module-message.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The function inserts supplied platform and code strings as given. A checkout message also includes the checkout path; only the version field has a restricted format.

**Boundary case:** Given a release holds only pdd-kit-natives.darwin-arm64.node and has no Cargo.toml, missingModuleMessage is called for linux-x64-gnu with code ERR_DLOPEN_FAILED. The required outcome: the message names both platforms and the code, recommends the installer and omits npm run build:native.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`missingModuleMessage`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L138)

- **Description:** Explains why a native module could not load and recommends a fix for the installation type.

### Invariants

<details>
<summary>Without Cargo.toml, a directory containing only another platform's build gets reinstall advice, not a source build command.</summary>

```mermaid
flowchart LR
    before["a release holds only pdd-kit-natives.darwin-arm64.node and has no Cargo.toml"] --> call["missingModuleMessage is called for linux-x64-gnu with code ERR_DLOPEN_FAILED"] --> result["the message names both platforms and the code, recommends the installer and omits npm run build:native"]
```

**Caption:** Without Cargo.toml, a directory containing only another platform's build gets reinstall advice, not a source build command.

**Tests**

<details>
<summary>Scenario: the message names both platforms and the code, recommends the installer and omits npm run build:native</summary>

```gherkin
@integration @planned
Scenario: the message names both platforms and the code, recommends the installer and omits npm run build:native
  Given a release holds only pdd-kit-natives.darwin-arm64.node and has no Cargo.toml
  When missingModuleMessage is called for linux-x64-gnu with code ERR_DLOPEN_FAILED
  Then the message names both platforms and the code, recommends the installer and omits npm run build:native
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
