Status: draft

# `OpenCode plugin` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `opencode-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Adds shared skills and the paper server to OpenCode configuration.
- **Entrypoints:**
  - `OpenCode plugin` → `pddKit`: Adds shared skills and the paper server to OpenCode configuration.

[Module](__plan__.md) · [Research](../../../research/apps/opencode-plugin/pdd-kit.md) · [Proof strategy](../../../research/apps/opencode-plugin/pdd-kit.md#proof-strategy) · [Source](../../../apps/opencode-plugin/index.ts)

**Conditions and security:** A configured pldb server takes precedence over the default.

**Boundary case:** Given a configuration already naming the skill directory, the host applies the plugin again. The required outcome: the path still occurs once.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit-atomic`](../atomic-extension/pdd-kit.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `OpenCode plugin` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/index.ts#L18)

- **Description:** Adds shared skills and the paper server to OpenCode configuration.

### Invariants

<details>
<summary>Applying the plugin twice does not add its skills path twice.</summary>

```mermaid
flowchart LR
    before["a configuration already naming the skill directory"] --> call["the host applies the plugin again"] --> result["the path still occurs once"]
```

**Caption:** Applying the plugin twice does not add its skills path twice.

**Tests**

<details>
<summary>Scenario: the path still occurs once</summary>

```gherkin
@integration @planned
Scenario: the path still occurs once
  Given a configuration already naming the skill directory
  When the host applies the plugin again
  Then the path still occurs once
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
