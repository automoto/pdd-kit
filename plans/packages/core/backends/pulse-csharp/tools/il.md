Status: draft

# `pdd-kit tool pulse-csharp il` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Inspects a stock C# build for remaining PalLang calls and nearby projects for configurations that define PAL.
- **Entrypoints:**
  - `pdd-kit tool pulse-csharp il` → `il`: Inspects a stock C# build for remaining PalLang calls and nearby projects for configurations that define PAL.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-csharp/tools/il.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-csharp/tools/il.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts)

**Conditions and security:** The IL comes from a scratch library, not the project's deployed assembly. Nearby projects are evaluated separately by MSBuild with their selected SDKs.

**Boundary case:** Given src/Ledger.cs has no stock IL calls to PalLang outside [Spec] and [Lemma] and src/Ledger.csproj evaluates to TRACE;PAL for Release and TRACE;DEBUG for Debug, I run pdd-kit tool pulse-csharp il src/Ledger.cs. The required outcome: the stock build reports no PalLang callee and the project report marks Release but not Debug as DEFINES PAL.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-csharp il` → [`il`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L102)

- **Description:** Inspects a stock C# build for remaining PalLang calls and nearby projects for configurations that define PAL.

### Invariants

<details>
<summary>A nearby project that defines PAL in Release only is flagged for Release even if the stock build has no PalLang calls.</summary>

```mermaid
flowchart LR
    before["src/Ledger.cs has no stock IL calls to PalLang outside [Spec] and [Lemma] and src/Ledger.csproj evaluates to TRACE;PAL for Release and TRACE;DEBUG for Debug"] --> call["I run pdd-kit tool pulse-csharp il src/Ledger.cs"] --> result["the stock build reports no PalLang callee and the project report marks Release but not Debug as DEFINES PAL"]
```

**Caption:** A nearby project that defines PAL in Release only is flagged for Release even if the stock build has no PalLang calls.

**Tests**

<details>
<summary>Scenario: the stock build reports no PalLang callee and the project report marks Release but not Debug as DEFINES PAL</summary>

```gherkin
@integration @planned
Scenario: the stock build reports no PalLang callee and the project report marks Release but not Debug as DEFINES PAL
  Given src/Ledger.cs has no stock IL calls to PalLang outside [Spec] and [Lemma] and src/Ledger.csproj evaluates to TRACE;PAL for Release and TRACE;DEBUG for Debug
  When I run pdd-kit tool pulse-csharp il src/Ledger.cs
  Then the stock build reports no PalLang callee and the project report marks Release but not Debug as DEFINES PAL
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
