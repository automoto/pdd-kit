Status: draft

# `pdd-kit tool gobra report` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs the pinned Gobra verifier on Go files with overflow, injectivity, and consistency checks and prints diagnostics, `stats.json` member statuses, soundness hazards, and trust markers.
- **Entrypoints:**
  - `pdd-kit tool gobra report` → `report`: Runs Gobra on Go and `.gobra` files and summarizes errors, `stats.json` statuses, soundness hazards, trust markers, and JVM or Z3 override variables.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/gobra/tools/report.md) · [Proof strategy](../../../../../../research/packages/core/backends/gobra/tools/report.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/gobra/tools.ts)

**Conditions and security:** The report is diagnostic and does not replace `pdd-kit tool gobra trust` for checking `// TRUSTED:` comments, Go build parity, or refuted SPOTs.

**Boundary case:** Given a Go file contains a `//@ trusted` function and Gobra writes a `stats.json` member with `trusted: true`, I run `pdd-kit tool gobra report pkg/clamp.go`. The required outcome: the report lists the `trusted` marker and shows `TRUSTED` for that member instead of `VERIFIED`.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool gobra report` → `report`

- **Description:** Runs Gobra with `--overflow`, `--noassumeInjectivityOnInhale`, and `--checkConsistency` on Go files and prints diagnostics, `stats.json` statuses, soundness hazards, and trust markers.

### Invariants

<details>
<summary>Empty or skipped callable members in `stats.json` are printed as `UNVERIFIED`, never `VERIFIED`.</summary>

```mermaid
flowchart LR
    before["Gobra writes stats.json with a FunctionDeclaration whose viperMembers list is empty"] --> call["I run pdd-kit tool gobra report pkg/clamp.go"] --> result["the summary prints UNVERIFIED for that function instead of VERIFIED"]
```

**Caption:** Empty or skipped callable members in `stats.json` are printed as `UNVERIFIED`, never `VERIFIED`.

**Tests**

<details>
<summary>Scenario: the summary prints UNVERIFIED for that function instead of VERIFIED</summary>

```gherkin
@integration @planned
Scenario: the summary prints UNVERIFIED for that function instead of VERIFIED
  Given Gobra writes stats.json with a FunctionDeclaration whose viperMembers list is empty
  When I run pdd-kit tool gobra report pkg/clamp.go
  Then the summary prints UNVERIFIED for that function instead of VERIFIED
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
