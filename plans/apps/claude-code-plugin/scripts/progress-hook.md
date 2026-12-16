Status: draft

# `progress-hook.mjs` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `claude-code-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Forwards successful after-tool notifications to the host.
- **Entrypoints:**
  - `progress-hook.mjs` → `runPddKit`: Forwards successful after-tool notifications to the host.

[Module](__plan__.md) · [Research](../../../../research/apps/claude-code-plugin/scripts/progress-hook.md) · [Proof strategy](../../../../research/apps/claude-code-plugin/scripts/progress-hook.md#proof-strategy) · [Source](../../../../apps/claude-code-plugin/.plugin-root/scripts/progress-hook.mjs)

**Conditions and security:** A missing installation or a failed child must not expose diagnostics as progress.

**Boundary case:** Given the hook command writes a partial line and exits 1, the adapter examines its status. The required outcome: the adapter prints none of that line.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool progress hook`](../../../packages/core/progress/agent-cli/hook.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `progress-hook.mjs` → [`runPddKit`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/scripts/progress-hook.mjs#L2)

- **Description:** Forwards successful after-tool notifications to the host.

### Invariants

<details>
<summary>A failed hook call writes no announcement.</summary>

```mermaid
flowchart LR
    before["the hook command writes a partial line and exits 1"] --> call["the adapter examines its status"] --> result["the adapter prints none of that line"]
```

**Caption:** A failed hook call writes no announcement.

**Tests**

<details>
<summary>Scenario: the adapter prints none of that line</summary>

```gherkin
@integration @planned
Scenario: the adapter prints none of that line
  Given the hook command writes a partial line and exits 1
  When the adapter examines its status
  Then the adapter prints none of that line
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
