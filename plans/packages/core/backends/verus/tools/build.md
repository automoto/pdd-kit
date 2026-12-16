Status: draft

# `pdd-kit tool verus build` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Lists environment settings, Cargo configuration and dependency targets that can change what Verus builds.
- **Entrypoints:**
  - `pdd-kit tool verus build` → `build`: Lists environment settings, Cargo configuration and dependency targets that can change what Verus builds.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/verus/tools/build.md) · [Proof strategy](../../../../../../research/packages/core/backends/verus/tools/build.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/verus/tools.ts)

**Conditions and security:** This is a diagnostic list, not a safe-build verdict. Its output includes the values of selected environment variables and Cargo settings.

**Boundary case:** Given the ledger crate depends on codec, whose Cargo metadata lists a custom-build target but no Verus verify flag, I run pdd-kit tool verus build --crate ledger. The required outcome: the package list shows codec with verify=false and build script.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool verus build` → [`build`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L215)

- **Description:** Lists environment settings, Cargo configuration and dependency targets that can change what Verus builds.

### Invariants

<details>
<summary>A dependency with a custom-build target is marked as having a build script even if it does not opt into Verus verification.</summary>

```mermaid
flowchart LR
    before["the ledger crate depends on codec, whose Cargo metadata lists a custom-build target but no Verus verify flag"] --> call["I run pdd-kit tool verus build --crate ledger"] --> result["the package list shows codec with verify=false and build script"]
```

**Caption:** A dependency with a custom-build target is marked as having a build script even if it does not opt into Verus verification.

**Tests**

<details>
<summary>Scenario: the package list shows codec with verify=false and build script</summary>

```gherkin
@integration @planned
Scenario: the package list shows codec with verify=false and build script
  Given the ledger crate depends on codec, whose Cargo metadata lists a custom-build target but no Verus verify flag
  When I run pdd-kit tool verus build --crate ledger
  Then the package list shows codec with verify=false and build script
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
