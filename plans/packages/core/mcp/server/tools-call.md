Status: draft

# `tools/call` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Routes a named tool request to its handler and distinguishes dispatch errors from tool failures.
- **Entrypoints:**
  - `tools/call` → `callTool`: Routes a named tool request to its handler and distinguishes dispatch errors from tool failures.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/tools-call.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/tools-call.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

**Conditions and security:** The client supplies the name. Only exact matches for the two registered names select a handler, not arbitrary object properties.

**Boundary case:** Given tools/list advertises ast_grep and pdd_status only, request 4 calls the tool named constructor with an empty arguments object. The required outcome: reply 4 has error code -32602 and message Unknown tool: constructor, with no result field.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `tools/call` → [`callTool`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L262)

- **Description:** Routes a named tool request to its handler and distinguishes dispatch errors from tool failures.

### Invariants

<details>
<summary>An unknown string tool name returns JSON-RPC error -32602 rather than a successful result marked isError.</summary>

```mermaid
flowchart LR
    before["tools/list advertises ast_grep and pdd_status only"] --> call["request 4 calls the tool named constructor with an empty arguments object"] --> result["reply 4 has error code -32602 and message Unknown tool: constructor, with no result field"]
```

**Caption:** An unknown string tool name returns JSON-RPC error -32602 rather than a successful result marked isError.

**Tests**

<details>
<summary>Scenario: reply 4 has error code -32602 and message Unknown tool: constructor, with no result field</summary>

```gherkin
@integration @planned
Scenario: reply 4 has error code -32602 and message Unknown tool: constructor, with no result field
  Given tools/list advertises ast_grep and pdd_status only
  When request 4 calls the tool named constructor with an empty arguments object
  Then reply 4 has error code -32602 and message Unknown tool: constructor, with no result field
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
