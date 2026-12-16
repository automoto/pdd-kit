Status: draft

# `pdd-kit tool pulse-c toolchain` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Checks the hashes of F*, KaRaMeL, its library tree and bundled Z3 against the platform's pins.
- **Entrypoints:**
  - `pdd-kit tool pulse-c toolchain` → `toolchain`: Checks the hashes of F*, KaRaMeL, its library tree and bundled Z3 against the platform's pins.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-c/tools/toolchain.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-c/tools/toolchain.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-c/tools.ts)

**Conditions and security:** The command runs the selected F* executable for its version before comparing hashes. It is not a pre-execution integrity gate.

**Boundary case:** Given on a supported Linux release the selected installation matches its pins except for one changed byte in bin/krml, I run pdd-kit tool pulse-c toolchain. The required outcome: the CLI prints DIFFERENT for bin/krml with its actual and pinned SHA-256 values and exits 0.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-c toolchain` → [`toolchain`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L151)

- **Description:** Checks the hashes of F*, KaRaMeL, its library tree and bundled Z3 against the platform's pins.

### Invariants

<details>
<summary>A readable bin/krml with the wrong hash is reported as DIFFERENT, not MISSING, and the completed diagnostic still exits 0.</summary>

```mermaid
flowchart LR
    before["on a supported Linux release the selected installation matches its pins except for one changed byte in bin/krml"] --> call["I run pdd-kit tool pulse-c toolchain"] --> result["the CLI prints DIFFERENT for bin/krml with its actual and pinned SHA-256 values and exits 0"]
```

**Caption:** A readable bin/krml with the wrong hash is reported as DIFFERENT, not MISSING, and the completed diagnostic still exits 0.

**Tests**

<details>
<summary>Scenario: the CLI prints DIFFERENT for bin/krml with its actual and pinned SHA-256 values and exits 0</summary>

```gherkin
@integration @planned
Scenario: the CLI prints DIFFERENT for bin/krml with its actual and pinned SHA-256 values and exits 0
  Given on a supported Linux release the selected installation matches its pins except for one changed byte in bin/krml
  When I run pdd-kit tool pulse-c toolchain
  Then the CLI prints DIFFERENT for bin/krml with its actual and pinned SHA-256 values and exits 0
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
