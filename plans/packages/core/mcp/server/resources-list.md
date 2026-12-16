Status: draft

# `resources/list` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Advertises the fixed status line resource to MCP clients.
- **Entrypoints:**
  - `resources/list` → `handle`: Advertises the fixed status line resource to MCP clients.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/resources-list.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/resources-list.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

**Conditions and security:** The listing exposes resource metadata, not the contents of a project's progress record. Listing the resource does not grant access to a project.

**Boundary case:** Given the client has shared no folders and the server has no project progress to show, the client sends resources/list with ID 5. The required outcome: reply 5 still lists one statusline resource titled PDD Kit progress with MIME type application/json.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `resources/list` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Advertises the fixed status line resource to MCP clients.

### Invariants

<details>
<summary>The resources array contains exactly one entry named statusline, titled PDD Kit progress, with MIME type application/json.</summary>

```mermaid
flowchart LR
    before["the client has shared no folders and the server has no project progress to show"] --> call["the client sends resources/list with ID 5"] --> result["reply 5 still lists one statusline resource titled PDD Kit progress with MIME type application/json"]
```

**Caption:** The resources array contains exactly one entry named statusline, titled PDD Kit progress, with MIME type application/json.

**Tests**

<details>
<summary>Scenario: reply 5 still lists one statusline resource titled PDD Kit progress with MIME type application/json</summary>

```gherkin
@integration @planned
Scenario: reply 5 still lists one statusline resource titled PDD Kit progress with MIME type application/json
  Given the client has shared no folders and the server has no project progress to show
  When the client sends resources/list with ID 5
  Then reply 5 still lists one statusline resource titled PDD Kit progress with MIME type application/json
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
