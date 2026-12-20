Status: draft

# `pdd-kit tool gobra trust` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Audits Go and `.gobra` files against Gobra's soundness rules, `// TRUSTED:` comments, `stats.json` member verification, stock Go build parity, and positive and refuted SPOTs, and prints a ledger-backed trust account.
- **Entrypoints:**
  - `pdd-kit tool gobra trust` → `trust`: Runs Gobra's trust gate and ends with `trust account: justified` only when every obligation has verified evidence and no refusal, stray marker, or unread output occurred.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/gobra/tools/trust.md) · [Proof strategy](../../../../../../research/packages/core/backends/gobra/tools/trust.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/gobra/tools.ts)

**Conditions and security:** Unconditional hazards (`##(...)`, `outline(...)`, `backend[...]`, `float32`/`float64`, `import "C"`, `import "unsafe"`, `assume`, `inhale`) fail regardless of any `// TRUSTED:` comment.

**Boundary case:** Given a verified Go file declares a `//@ trusted` function without a `// TRUSTED:` comment directly above it, I run `pdd-kit tool gobra trust pkg/clamp.go`. The required outcome: the command exits 1 with a `MISSING` line and does not print `trust account: justified`.

**Formal coverage:** The scenarios specify observable behavior. Ledger verdict rules are proven separately in `packages/core/src/trust/ledger-rules.ts`.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool gobra trust` → `trust`

- **Description:** Verifies Go and `.gobra` files with Gobra and checks soundness hazards, `// TRUSTED:` justifications, `stats.json` member parity, stock Go compilation, and positive and refuted SPOTs through `TrustLedger`.

### Invariants

<details>
<summary>Every declared function, trust site, and refuted SPOT is accounted for before `trust account: justified` is printed.</summary>

```mermaid
flowchart LR
    before["a Go file contains a //@ trusted function with no // TRUSTED: comment directly above it"] --> call["I run pdd-kit tool gobra trust pkg/clamp.go"] --> result["the command exits 1 with MISSING and refuses to justify the account"]
```

**Caption:** Every declared function, trust site, and refuted SPOT is accounted for before `trust account: justified` is printed.

**Tests**

<details>
<summary>Scenario: the command exits 1 with MISSING and refuses to justify the account</summary>

```gherkin
@integration @planned
Scenario: the command exits 1 with MISSING and refuses to justify the account
  Given a Go file contains a //@ trusted function with no // TRUSTED: comment directly above it
  When I run pdd-kit tool gobra trust pkg/clamp.go
  Then the command exits 1 with MISSING and refuses to justify the account
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
