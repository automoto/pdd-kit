Status: draft

# `resources/read` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Returns the status footer for the requested resource.
- **Entrypoints:**
  - `resources/read` → `readResource`: Returns the status footer for the requested resource.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/resources-read.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/resources-read.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[McpProgress correspondence](../../../../../research/packages/core/mcp/server/status-permissions-model.md)

**Conditions and security:** Use the thread location only under the active project permissions.

**Boundary case:** Given an initialized client, it requests an unlisted URI file:///outside. The required outcome: the server returns success with an empty contents array.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd_status`](pdd-status.md).

## Decisions

The recorded integration test already covers another URI and an absent URI. Both requests produce empty contents. [Shared cases](pdd-status.md#invariants).

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `resources/read` → [`readResource`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L255)

- **Description:** Returns the status footer for the requested resource.

### Invariants

<details>
<summary>Another resource URI returns empty contents, not an error or a project footer.</summary>

```mermaid
flowchart LR
    before["an initialized client"] --> call["it requests an unlisted URI file:///outside"] --> result["the server returns success with an empty contents array"]
```

**Caption:** Another resource URI returns empty contents, not an error or a project footer.

**Tests**

<details>
<summary>Scenario: the server returns success with an empty contents array</summary>

```gherkin
@integration @planned
Scenario: the server returns success with an empty contents array
  Given an initialized client
  When it requests an unlisted URI file:///outside
  Then the server returns success with an empty contents array
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
