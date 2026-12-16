Status: draft

# `pdd-kit tool pulse-csharp trust-gate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Writes the shared CI trust script for pulse-csharp or checks its contents and backend list.
- **Entrypoints:**
  - `pdd-kit tool pulse-csharp trust-gate` → `pulseCsharpTools`: Writes the shared CI trust script for pulse-csharp or checks its contents and backend list.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-csharp/tools/trust-gate.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-csharp/tools/trust-gate.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts)

**Conditions and security:** The check compares the files in the selected folder. A current script elsewhere does not establish that the project's CI uses it.

**Boundary case:** Given ci/gates/trust-gate.mjs is current for pulse-c but does not list pulse-csharp, I run pdd-kit tool pulse-csharp trust-gate --dir ci/gates --check. The required outcome: the command exits 1, says the gate does not serve pulse-csharp and leaves the file unchanged.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-csharp trust-gate` → [`pulseCsharpTools`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L145)

- **Description:** Writes the shared CI trust script for pulse-csharp or checks its contents and backend list.

### Invariants

<details>
<summary>Checking a current gate that serves only pulse-c exits 1 for pulse-csharp and does not add it to the script.</summary>

```mermaid
flowchart LR
    before["ci/gates/trust-gate.mjs is current for pulse-c but does not list pulse-csharp"] --> call["I run pdd-kit tool pulse-csharp trust-gate --dir ci/gates --check"] --> result["the command exits 1, says the gate does not serve pulse-csharp and leaves the file unchanged"]
```

**Caption:** Checking a current gate that serves only pulse-c exits 1 for pulse-csharp and does not add it to the script.

**Tests**

<details>
<summary>Scenario: the command exits 1, says the gate does not serve pulse-csharp and leaves the file unchanged</summary>

```gherkin
@integration @planned
Scenario: the command exits 1, says the gate does not serve pulse-csharp and leaves the file unchanged
  Given ci/gates/trust-gate.mjs is current for pulse-c but does not list pulse-csharp
  When I run pdd-kit tool pulse-csharp trust-gate --dir ci/gates --check
  Then the command exits 1, says the gate does not serve pulse-csharp and leaves the file unchanged
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
