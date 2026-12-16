Status: draft

# `pdd-kit tool verus trust-gate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Adds Verus to the project's shared CI trust script or checks that the committed gate is current.
- **Entrypoints:**
  - `pdd-kit tool verus trust-gate` → `verusTools`: Adds Verus to the project's shared CI trust script or checks that the committed gate is current.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/verus/tools/trust-gate.md) · [Proof strategy](../../../../../../research/packages/core/backends/verus/tools/trust-gate.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/verus/tools.ts)

**Conditions and security:** The legacy file is recognized by its opening and final call. The command cannot tell whether the project added checks or still invokes that file in CI.

**Boundary case:** Given the .github/pdd-kit folder holds a current Verus trust-gate.mjs and an older generated trust-check.mjs with a local check added in the middle, I run pdd-kit tool verus trust-gate --check. The required outcome: the CLI exits 1, names trust-check.mjs for manual retirement and leaves both scripts unchanged.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool verus trust-gate` → [`verusTools`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L279)

- **Description:** Adds Verus to the project's shared CI trust script or checks that the committed gate is current.

### Invariants

<details>
<summary>A recognized legacy trust-check.mjs beside an otherwise current Verus gate makes --check exit 1 without deleting the old file.</summary>

```mermaid
flowchart LR
    before["the .github/pdd-kit folder holds a current Verus trust-gate.mjs and an older generated trust-check.mjs with a local check added in the middle"] --> call["I run pdd-kit tool verus trust-gate --check"] --> result["the CLI exits 1, names trust-check.mjs for manual retirement and leaves both scripts unchanged"]
```

**Caption:** A recognized legacy trust-check.mjs beside an otherwise current Verus gate makes --check exit 1 without deleting the old file.

**Tests**

<details>
<summary>Scenario: the CLI exits 1, names trust-check.mjs for manual retirement and leaves both scripts unchanged</summary>

```gherkin
@integration @planned
Scenario: the CLI exits 1, names trust-check.mjs for manual retirement and leaves both scripts unchanged
  Given the .github/pdd-kit folder holds a current Verus trust-gate.mjs and an older generated trust-check.mjs with a local check added in the middle
  When I run pdd-kit tool verus trust-gate --check
  Then the CLI exits 1, names trust-check.mjs for manual retirement and leaves both scripts unchanged
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
