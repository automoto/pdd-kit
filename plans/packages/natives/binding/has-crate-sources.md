Status: draft

# `hasCrateSources` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Checks for the Cargo manifest used to distinguish a checkout from a release.
- **Entrypoints:**
  - `hasCrateSources`: Checks for the Cargo manifest used to distinguish a checkout from a release.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/has-crate-sources.md) · [Proof strategy](../../../../research/packages/natives/binding/has-crate-sources.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The check does not validate the manifest, the build scripts or the directory's origin. It is not permission to run untrusted code.

**Boundary case:** Given directory A contains only an empty Cargo.toml and directory B contains only src/lib.rs, the caller checks A and B with hasCrateSources. The required outcome: the result is true for A and false for B.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`hasCrateSources`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L65)

- **Description:** Checks for the Cargo manifest used to distinguish a checkout from a release.

### Invariants

<details>
<summary>An existing Cargo.toml directly inside the supplied directory gives true even if the directory contains no Rust files.</summary>

```mermaid
flowchart LR
    before["directory A contains only an empty Cargo.toml and directory B contains only src/lib.rs"] --> call["the caller checks A and B with hasCrateSources"] --> result["the result is true for A and false for B"]
```

**Caption:** An existing Cargo.toml directly inside the supplied directory gives true even if the directory contains no Rust files.

**Tests**

<details>
<summary>Scenario: the result is true for A and false for B</summary>

```gherkin
@integration @planned
Scenario: the result is true for A and false for B
  Given directory A contains only an empty Cargo.toml and directory B contains only src/lib.rs
  When the caller checks A and B with hasCrateSources
  Then the result is true for A and false for B
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
