Status: draft

# `buildNative` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Runs the package's npm build script synchronously and returns the child process result.
- **Entrypoints:**
  - `buildNative`: Runs the package's npm build script synchronously and returns the child process result.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/build-native.md) · [Proof strategy](../../../../research/packages/natives/binding/build-native.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The directory selects executable npm scripts and the environment selects npm. The Windows shell receives fixed arguments, but the package and tool still need to be trusted.

**Boundary case:** Given a temporary package in a folder named build space has a build script that writes bad-input to stderr and exits 7, buildNative runs there with default stdio. The required outcome: the returned status is 7 and the captured stderr contains bad-input.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`buildNative`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L218)

- **Description:** Runs the package's npm build script synchronously and returns the child process result.

### Invariants

<details>
<summary>With default output capture, a build that exits 7 returns status 7 and its stderr text instead of throwing for the nonzero exit.</summary>

```mermaid
flowchart LR
    before["a temporary package in a folder named build space has a build script that writes bad-input to stderr and exits 7"] --> call["buildNative runs there with default stdio"] --> result["the returned status is 7 and the captured stderr contains bad-input"]
```

**Caption:** With default output capture, a build that exits 7 returns status 7 and its stderr text instead of throwing for the nonzero exit.

**Tests**

<details>
<summary>Scenario: the returned status is 7 and the captured stderr contains bad-input</summary>

```gherkin
@integration @planned
Scenario: the returned status is 7 and the captured stderr contains bad-input
  Given a temporary package in a folder named build space has a build script that writes bad-input to stderr and exits 7
  When buildNative runs there with default stdio
  Then the returned status is 7 and the captured stderr contains bad-input
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
