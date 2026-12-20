Status: draft

# `pdd-kit tool gobra trust-gate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Writes or checks `.github/pdd-kit/trust-gate.mjs` so CI runs Gobra's standalone trust gate with Node.js alone.
- **Entrypoints:**
  - `pdd-kit tool gobra trust-gate` → `trust-gate`: Writes `.github/pdd-kit/trust-gate.mjs` serving `gobra` (preserving any other backends already served), or verifies that the committed file matches with `--check`.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/gobra/tools/trust-gate.md) · [Proof strategy](../../../../../../research/packages/core/backends/gobra/tools/trust-gate.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/gobra/tools.ts)

**Conditions and security:** Writes go through a bound folder handle (`containedWrites`) so no symbolic link in a project can redirect `.github/pdd-kit/trust-gate.mjs`.

**Boundary case:** Given a repository already has `.github/pdd-kit/trust-gate.mjs` serving `verus`, I run `pdd-kit tool gobra trust-gate`. The required outcome: `.github/pdd-kit/trust-gate.mjs` serves both `gobra` and `verus`, and `--check` exits 0 for each.

**Formal coverage:** The scenarios specify observable behavior. Gate file merge rules are proven separately in `packages/core/src/backends/trust-kit/gate-file-rules.ts`.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool gobra trust-gate` → `trust-gate`

- **Description:** Writes or checks the committed `.github/pdd-kit/trust-gate.mjs` entry for the Gobra backend through `trustGateTool`.

### Invariants

<details>
<summary>Writing the Gobra trust gate preserves every other backend the committed file already serves.</summary>

```mermaid
flowchart LR
    before[".github/pdd-kit/trust-gate.mjs already serves verus"] --> call["I run pdd-kit tool gobra trust-gate"] --> result[".github/pdd-kit/trust-gate.mjs serves both gobra and verus and --check exits 0 for each"]
```

**Caption:** Writing the Gobra trust gate preserves every other backend the committed file already serves.

**Tests**

<details>
<summary>Scenario: .github/pdd-kit/trust-gate.mjs serves both gobra and verus and --check exits 0 for each</summary>

```gherkin
@integration @planned
Scenario: .github/pdd-kit/trust-gate.mjs serves both gobra and verus and --check exits 0 for each
  Given .github/pdd-kit/trust-gate.mjs already serves verus
  When I run pdd-kit tool gobra trust-gate
  Then .github/pdd-kit/trust-gate.mjs serves both gobra and verus and --check exits 0 for each
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
