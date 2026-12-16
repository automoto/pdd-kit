Status: draft

# `notifications/cancelled` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Signals cancellation to a running search identified by its MCP request ID.
- **Entrypoints:**
  - `notifications/cancelled` → `handle`: Signals cancellation to a running search identified by its MCP request ID.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/notifications-cancelled.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/notifications-cancelled.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[McpRoots correspondence](../../../../../research/packages/core/mcp/server/root-grants-model.md)

**Conditions and security:** Only a matching ID in the running search map is signalled. The notification cannot retract a reply already sent or cancel every kind of request.

**Boundary case:** Given a valid ast_grep call with integer ID 7 is waiting for the first roots/list reply, the client sends notifications/cancelled with integer requestId 7, returns zero roots and sends ping with ID 8. The required outcome: the server answers ping 8 but sends neither a result nor an error for 7.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `notifications/cancelled` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Signals cancellation to a running search identified by its MCP request ID.

### Invariants

<details>
<summary>A search cancelled while waiting for roots sends no reply for that request, even if the roots reply would have caused a refusal.</summary>

```mermaid
flowchart LR
    before["a valid ast_grep call with integer ID 7 is waiting for the first roots/list reply"] --> call["the client sends notifications/cancelled with integer requestId 7, returns zero roots and sends ping with ID 8"] --> result["the server answers ping 8 but sends neither a result nor an error for 7"]
```

**Caption:** A search cancelled while waiting for roots sends no reply for that request, even if the roots reply would have caused a refusal.

**Tests**

<details>
<summary>Scenario: the server answers ping 8 but sends neither a result nor an error for 7</summary>

```gherkin
@integration @planned
Scenario: the server answers ping 8 but sends neither a result nor an error for 7
  Given a valid ast_grep call with integer ID 7 is waiting for the first roots/list reply
  When the client sends notifications/cancelled with integer requestId 7, returns zero roots and sends ping with ID 8
  Then the server answers ping 8 but sends neither a result nor an error for 7
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
