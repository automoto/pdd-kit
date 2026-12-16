Status: draft

# `notifications/initialized` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Starts a roots query when a client that advertised roots signals it is ready.
- **Entrypoints:**
  - `notifications/initialized` → `handle`: Starts a roots query when a client that advertised roots signals it is ready.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/notifications-initialized.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/notifications-initialized.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[McpRoots correspondence](../../../../../research/packages/core/mcp/server/root-grants-model.md)

**Conditions and security:** Advertising roots does not grant the starting directory. The server starts with no shared folders while it waits for a usable reply.

**Boundary case:** Given initialize request 1 declared roots with listChanged set to false and no other request has followed, the client sends notifications/initialized without an ID. The required outcome: the server sends one roots/list request with ID pdd-kit-1 and no reply to the notification.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `notifications/initialized` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Starts a roots query when a client that advertised roots signals it is ready.

### Invariants

<details>
<summary>An ID-less initialized notification sends a separate roots/list request only for a client that advertised roots and gets no direct reply.</summary>

```mermaid
flowchart LR
    before["initialize request 1 declared roots with listChanged set to false and no other request has followed"] --> call["the client sends notifications/initialized without an ID"] --> result["the server sends one roots/list request with ID pdd-kit-1 and no reply to the notification"]
```

**Caption:** An ID-less initialized notification sends a separate roots/list request only for a client that advertised roots and gets no direct reply.

**Tests**

<details>
<summary>Scenario: the server sends one roots/list request with ID pdd-kit-1 and no reply to the notification</summary>

```gherkin
@integration @planned
Scenario: the server sends one roots/list request with ID pdd-kit-1 and no reply to the notification
  Given initialize request 1 declared roots with listChanged set to false and no other request has followed
  When the client sends notifications/initialized without an ID
  Then the server sends one roots/list request with ID pdd-kit-1 and no reply to the notification
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
