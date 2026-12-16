Status: draft

# `pdd-kit tool pulse-csharp report` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs palcs and F* on C# files and reports translator diagnostics, source markers and generated module results.
- **Entrypoints:**
  - `pdd-kit tool pulse-csharp report` → `report`: Runs palcs and F* on C# files and reports translator diagnostics, source markers and generated module results.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-csharp/tools/report.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-csharp/tools/report.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts)

**Conditions and security:** Warnings can represent assumptions such as an admitted method. The report is diagnostic and does not decide whether the Release build matches the verified code.

**Boundary case:** Given palcs exits 0 and diagnostics.json contains a PALCS0900 warning for src/Ledger.cs with range.start.line equal to 0, I run pdd-kit tool pulse-csharp report src/Ledger.cs. The required outcome: the diagnostics include WARNING PALCS0900 and point to line 1 of Ledger.cs.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-csharp report` → [`report`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L41)

- **Description:** Runs palcs and F* on C# files and reports translator diagnostics, source markers and generated module results.

### Invariants

<details>
<summary>A palcs warning is printed with a one-based source line even when palcs exits 0.</summary>

```mermaid
flowchart LR
    before["palcs exits 0 and diagnostics.json contains a PALCS0900 warning for src/Ledger.cs with range.start.line equal to 0"] --> call["I run pdd-kit tool pulse-csharp report src/Ledger.cs"] --> result["the diagnostics include WARNING PALCS0900 and point to line 1 of Ledger.cs"]
```

**Caption:** A palcs warning is printed with a one-based source line even when palcs exits 0.

**Tests**

<details>
<summary>Scenario: the diagnostics include WARNING PALCS0900 and point to line 1 of Ledger.cs</summary>

```gherkin
@integration @planned
Scenario: the diagnostics include WARNING PALCS0900 and point to line 1 of Ledger.cs
  Given palcs exits 0 and diagnostics.json contains a PALCS0900 warning for src/Ledger.cs with range.start.line equal to 0
  When I run pdd-kit tool pulse-csharp report src/Ledger.cs
  Then the diagnostics include WARNING PALCS0900 and point to line 1 of Ledger.cs
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
