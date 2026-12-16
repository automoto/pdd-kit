Status: draft

# `pdd-kit tool lemmascript trust-gate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Writes or checks the shared CI trust script, Lean audit program and LemmaScript lockfile.
- **Entrypoints:**
  - `pdd-kit tool lemmascript trust-gate` → `lemmascriptTools`: Writes or checks the shared CI trust script, Lean audit program and LemmaScript lockfile.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/lemmascript/tools/trust-gate.md) · [Proof strategy](../../../../../../research/packages/core/backends/lemmascript/tools/trust-gate.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/lemmascript/tools.ts)

**Conditions and security:** This checks the committed inputs for CI, not whether CI installed the dependencies or ran Lean.

**Boundary case:** Given a current LemmaScript gate in .github/pdd-kit has lost only lemmascript-lock.json, I run pdd-kit tool lemmascript trust-gate --check. The required outcome: the command names the missing lockfile, exits 1 and does not recreate it.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool lemmascript trust-gate` → [`lemmascriptTools`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/lemmascript/tools.ts#L202)

- **Description:** Writes or checks the shared CI trust script, Lean audit program and LemmaScript lockfile.

### Invariants

<details>
<summary>A missing lemmascript-lock.json makes --check exit 1 even if trust-gate.mjs and PddKitAudit.lean are current.</summary>

```mermaid
flowchart LR
    before["a current LemmaScript gate in .github/pdd-kit has lost only lemmascript-lock.json"] --> call["I run pdd-kit tool lemmascript trust-gate --check"] --> result["the command names the missing lockfile, exits 1 and does not recreate it"]
```

**Caption:** A missing lemmascript-lock.json makes --check exit 1 even if trust-gate.mjs and PddKitAudit.lean are current.

**Tests**

<details>
<summary>Scenario: the command names the missing lockfile, exits 1 and does not recreate it</summary>

```gherkin
@integration @planned
Scenario: the command names the missing lockfile, exits 1 and does not recreate it
  Given a current LemmaScript gate in .github/pdd-kit has lost only lemmascript-lock.json
  When I run pdd-kit tool lemmascript trust-gate --check
  Then the command names the missing lockfile, exits 1 and does not recreate it
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
