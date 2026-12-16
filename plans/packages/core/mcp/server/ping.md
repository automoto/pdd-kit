Status: draft

# `ping` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Lets an MCP client check whether the server can answer requests.
- **Entrypoints:**
  - `ping` → `handle`: Lets an MCP client check whether the server can answer requests.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/ping.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/ping.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

**Conditions and security:** A ping reply confirms responsiveness only. It does not confirm access to a workspace or readiness of a tool.

**Boundary case:** Given a new connection has received no initialize request, the client sends ping with the integer ID 0. The required outcome: the server replies once with integer ID 0 and an empty result object.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `ping` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Lets an MCP client check whether the server can answer requests.

### Invariants

<details>
<summary>A JSON-RPC 2.0 ping request with a string or integer ID returns the same ID and an empty result object, even before initialize.</summary>

```mermaid
flowchart LR
    before["a new connection has received no initialize request"] --> call["the client sends ping with the integer ID 0"] --> result["the server replies once with integer ID 0 and an empty result object"]
```

**Caption:** A JSON-RPC 2.0 ping request with a string or integer ID returns the same ID and an empty result object, even before initialize.

**Tests**

<details>
<summary>Scenario: the server replies once with integer ID 0 and an empty result object</summary>

```gherkin
@integration @planned
Scenario: the server replies once with integer ID 0 and an empty result object
  Given a new connection has received no initialize request
  When the client sends ping with the integer ID 0
  Then the server replies once with integer ID 0 and an empty result object
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
