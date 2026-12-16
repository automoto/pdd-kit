Status: draft

# `initialize` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Chooses an MCP protocol version and records the client capabilities for this session.
- **Entrypoints:**
  - `initialize` → `handle`: Chooses an MCP protocol version and records the client capabilities for this session.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/initialize.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/initialize.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[McpRoots correspondence](../../../../../research/packages/core/mcp/server/root-grants-model.md)

**Conditions and security:** The client declares its own capabilities. A client that never declares roots does not get the same folder restriction as one that declares roots and lists none.

**Boundary case:** Given request 1 negotiated version 2025-06-18 with roots enabled and the client has shared no folders, request 2 sends initialize again with an empty capabilities object. The required outcome: request 2 gets error -32600 and the session still requires a shared root for searches.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `initialize` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Chooses an MCP protocol version and records the client capabilities for this session.

### Invariants

<details>
<summary>A second initialize request on the same connection returns JSON-RPC error -32600 without replacing the first client's capabilities.</summary>

```mermaid
flowchart LR
    before["request 1 negotiated version 2025-06-18 with roots enabled and the client has shared no folders"] --> call["request 2 sends initialize again with an empty capabilities object"] --> result["request 2 gets error -32600 and the session still requires a shared root for searches"]
```

**Caption:** A second initialize request on the same connection returns JSON-RPC error -32600 without replacing the first client's capabilities.

**Tests**

<details>
<summary>Scenario: request 2 gets error -32600 and the session still requires a shared root for searches</summary>

```gherkin
@integration @planned
Scenario: request 2 gets error -32600 and the session still requires a shared root for searches
  Given request 1 negotiated version 2025-06-18 with roots enabled and the client has shared no folders
  When request 2 sends initialize again with an empty capabilities object
  Then request 2 gets error -32600 and the session still requires a shared root for searches
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
