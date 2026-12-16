Status: draft

# `pdd-kit tool pulse-c trust-gate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Adds pulse-c to the shared CI trust script or checks that it already serves pulse-c.
- **Entrypoints:**
  - `pdd-kit tool pulse-c trust-gate` → `pulseCTools`: Adds pulse-c to the shared CI trust script or checks that it already serves pulse-c.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-c/tools/trust-gate.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-c/tools/trust-gate.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-c/tools.ts)

**Conditions and security:** The writer rebuilds the script from the recognized backend list. It does not promise to preserve hand edits to the generated script or verify the C project.

**Boundary case:** Given the current .github/pdd-kit/trust-gate.mjs serves verus only, I run pdd-kit tool pulse-c trust-gate. The required outcome: the command exits 0 and the same script now lists pulse-c and verus, each once.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-c trust-gate` → [`pulseCTools`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L212)

- **Description:** Adds pulse-c to the shared CI trust script or checks that it already serves pulse-c.

### Invariants

<details>
<summary>Writing the pulse-c gate preserves the backends already named by a recognized shared gate.</summary>

```mermaid
flowchart LR
    before["the current .github/pdd-kit/trust-gate.mjs serves verus only"] --> call["I run pdd-kit tool pulse-c trust-gate"] --> result["the command exits 0 and the same script now lists pulse-c and verus, each once"]
```

**Caption:** Writing the pulse-c gate preserves the backends already named by a recognized shared gate.

**Tests**

<details>
<summary>Scenario: the command exits 0 and the same script now lists pulse-c and verus, each once</summary>

```gherkin
@integration @planned
Scenario: the command exits 0 and the same script now lists pulse-c and verus, each once
  Given the current .github/pdd-kit/trust-gate.mjs serves verus only
  When I run pdd-kit tool pulse-c trust-gate
  Then the command exits 0 and the same script now lists pulse-c and verus, each once
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
