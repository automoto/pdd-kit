Status: draft

# `pdd-kit-mcp` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `claude-code-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Starts the packaged MCP launcher with Node.
- **Entrypoints:**
  - `pdd-kit-mcp`: Starts the packaged MCP launcher with Node.

[Module](__plan__.md) · [Research](../../../../research/apps/claude-code-plugin/scripts/pdd-kit-mcp.md) · [Proof strategy](../../../../research/apps/claude-code-plugin/scripts/pdd-kit-mcp.md#proof-strategy) · [Source](../../../../apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp)

**Conditions and security:** The shell must not execute a local program from a relative path.

**Boundary case:** Given PATH contains only . and bin, the launcher looks for Node. The required outcome: it reports the missing runtime and exits 127.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit-atomic`](../../atomic-extension/pdd-kit.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`pdd-kit-mcp`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp#L3)

- **Description:** Starts the packaged MCP launcher with Node.

### Invariants

<details>
<summary>The Unix launcher ignores relative PATH entries.</summary>

```mermaid
flowchart LR
    before["PATH contains only . and bin"] --> call["the launcher looks for Node"] --> result["it reports the missing runtime and exits 127"]
```

**Caption:** The Unix launcher ignores relative PATH entries.

**Tests**

<details>
<summary>Scenario: it reports the missing runtime and exits 127</summary>

```gherkin
@integration @planned
Scenario: it reports the missing runtime and exits 127
  Given PATH contains only . and bin
  When the launcher looks for Node
  Then it reports the missing runtime and exits 127
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
