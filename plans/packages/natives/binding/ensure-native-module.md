Status: draft

# `ensureNativeModule` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Checks the native loader and attempts one build for a checkout that cannot load it unless the check is skipped.
- **Entrypoints:**
  - `ensureNativeModule`: Checks the native loader and attempts one build for a checkout that cannot load it unless the check is skipped.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/ensure-native-module.md) · [Proof strategy](../../../../research/packages/natives/binding/ensure-native-module.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The checkout must be trusted to run npm scripts. The env option controls the skip check, not the child environment, and a build failure can print build output.

**Boundary case:** Given a checkout has Cargo.toml, a throwing index.js and a build script that increments a counter and exits 0 without fixing the loader, ensureNativeModule runs with an empty environment option and recording write and exit callbacks. The required outcome: the counter reaches 1, the output says the build produced no module this host can load and exit receives 1.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`ensureNativeModule`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L266)

- **Description:** Checks the native loader and attempts one build for a checkout that cannot load it unless the check is skipped.

### Invariants

<details>
<summary>After a failed checkout probe, a build that exits zero still leads to exit code 1 if the loader fails the next probe.</summary>

```mermaid
flowchart LR
    before["a checkout has Cargo.toml, a throwing index.js and a build script that increments a counter and exits 0 without fixing the loader"] --> call["ensureNativeModule runs with an empty environment option and recording write and exit callbacks"] --> result["the counter reaches 1, the output says the build produced no module this host can load and exit receives 1"]
```

**Caption:** After a failed checkout probe, a build that exits zero still leads to exit code 1 if the loader fails the next probe.

**Tests**

<details>
<summary>Scenario: the counter reaches 1, the output says the build produced no module this host can load and exit receives 1</summary>

```gherkin
@integration @planned
Scenario: the counter reaches 1, the output says the build produced no module this host can load and exit receives 1
  Given a checkout has Cargo.toml, a throwing index.js and a build script that increments a counter and exits 0 without fixing the loader
  When ensureNativeModule runs with an empty environment option and recording write and exit callbacks
  Then the counter reaches 1, the output says the build produced no module this host can load and exit receives 1
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
