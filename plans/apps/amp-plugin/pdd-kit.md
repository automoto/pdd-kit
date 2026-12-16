Status: draft

# `Amp plugin` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `amp-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Registers PDD Kit with the Amp host.
- **Entrypoints:**
  - `Amp plugin` → `pddKit`: Registers PDD Kit with the Amp host.

[Module](__plan__.md) · [Research](../../../research/apps/amp-plugin/pdd-kit.md) · [Proof strategy](../../../research/apps/amp-plugin/pdd-kit.md#proof-strategy) · [Source](../../../apps/amp-plugin/.plugin-root/index.ts)

**Conditions and security:** The host provides the working directory for a tool call.

**Boundary case:** Given a fresh Amp host with no tools, the host loads the plugin. The required outcome: the registered tools include ast_grep.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit-atomic`](../atomic-extension/pdd-kit.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `Amp plugin` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/amp-plugin/.plugin-root/index.ts#L67)

- **Description:** Registers PDD Kit with the Amp host.

### Invariants

<details>
<summary>The Amp host receives the structural search tool.</summary>

```mermaid
flowchart LR
    before["a fresh Amp host with no tools"] --> call["the host loads the plugin"] --> result["the registered tools include ast_grep"]
```

**Caption:** The Amp host receives the structural search tool.

**Tests**

<details>
<summary>Scenario: the registered tools include ast_grep</summary>

```gherkin
@integration @planned
Scenario: the registered tools include ast_grep
  Given a fresh Amp host with no tools
  When the host loads the plugin
  Then the registered tools include ast_grep
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
