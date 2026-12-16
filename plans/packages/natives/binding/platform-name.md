Status: draft

# `platformName` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Forms the platform label used in native addon filenames and package names.
- **Entrypoints:**
  - `platformName`: Forms the platform label used in native addon filenames and package names.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/platform-name.md) · [Proof strategy](../../../../research/packages/natives/binding/platform-name.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** A label is not a support check. If Linux report inspection throws, automatic detection defaults to gnu.

**Boundary case:** Given two Linux hosts have arch arm64 and different musl flags, false and true, platformName formats the two host records. The required outcome: the labels are linux-arm64-gnu and linux-arm64-musl respectively.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`platformName`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L58)

- **Description:** Forms the platform label used in native addon filenames and package names.

### Invariants

<details>
<summary>For Linux, changing only musl from false to true changes the suffix from gnu to musl without changing the architecture.</summary>

```mermaid
flowchart LR
    before["two Linux hosts have arch arm64 and different musl flags, false and true"] --> call["platformName formats the two host records"] --> result["the labels are linux-arm64-gnu and linux-arm64-musl respectively"]
```

**Caption:** For Linux, changing only musl from false to true changes the suffix from gnu to musl without changing the architecture.

**Tests**

<details>
<summary>Scenario: the labels are linux-arm64-gnu and linux-arm64-musl respectively</summary>

```gherkin
@integration @planned
Scenario: the labels are linux-arm64-gnu and linux-arm64-musl respectively
  Given two Linux hosts have arch arm64 and different musl flags, false and true
  When platformName formats the two host records
  Then the labels are linux-arm64-gnu and linux-arm64-musl respectively
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
