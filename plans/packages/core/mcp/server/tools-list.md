Status: draft

# `tools/list` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Lists the two MCP tools with their input schemas and client display hints.
- **Entrypoints:**
  - `tools/list` → `handle`: Lists the two MCP tools with their input schemas and client display hints.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/tools-list.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/tools-list.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

**Conditions and security:** Visibility and read-only hints guide clients. They do not authorize a call or prevent a client from sending one.

**Boundary case:** Given a roots-capable client has shared zero folders, the client sends tools/list with ID 3. The required outcome: reply 3 lists ast_grep and pdd_status in that order and the second tool's UI visibility contains only app.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `tools/list` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Lists the two MCP tools with their input schemas and client display hints.

### Invariants

<details>
<summary>The tools array contains ast_grep followed by pdd_status, with app as the only visibility value for pdd_status.</summary>

```mermaid
flowchart LR
    before["a roots-capable client has shared zero folders"] --> call["the client sends tools/list with ID 3"] --> result["reply 3 lists ast_grep and pdd_status in that order and the second tool&#x27;s UI visibility contains only app"]
```

**Caption:** The tools array contains ast_grep followed by pdd_status, with app as the only visibility value for pdd_status.

**Tests**

<details>
<summary>Scenario: reply 3 lists ast_grep and pdd_status in that order and the second tool's UI visibility contains only app</summary>

```gherkin
@integration @planned
Scenario: reply 3 lists ast_grep and pdd_status in that order and the second tool's UI visibility contains only app
  Given a roots-capable client has shared zero folders
  When the client sends tools/list with ID 3
  Then reply 3 lists ast_grep and pdd_status in that order and the second tool's UI visibility contains only app
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
