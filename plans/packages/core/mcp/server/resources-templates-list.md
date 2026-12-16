Status: draft

# `resources/templates/list` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Answers a client's request for resource URI templates.
- **Entrypoints:**
  - `resources/templates/list` → `handle`: Answers a client's request for resource URI templates.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/resources-templates-list.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/resources-templates-list.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

**Conditions and security:** The response advertises no template that accepts a caller's folder or file name. This does not establish what other methods may read.

**Boundary case:** Given resources/list has returned the one statusline resource, the client sends resources/templates/list with ID 6 and cursor page-2. The required outcome: reply 6 contains an empty resourceTemplates array and no nextCursor or error.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `resources/templates/list` → [`handle`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L297)

- **Description:** Answers a client's request for resource URI templates.

### Invariants

<details>
<summary>The server returns a successful result with an empty resourceTemplates array and no nextCursor.</summary>

```mermaid
flowchart LR
    before["resources/list has returned the one statusline resource"] --> call["the client sends resources/templates/list with ID 6 and cursor page-2"] --> result["reply 6 contains an empty resourceTemplates array and no nextCursor or error"]
```

**Caption:** The server returns a successful result with an empty resourceTemplates array and no nextCursor.

**Tests**

<details>
<summary>Scenario: reply 6 contains an empty resourceTemplates array and no nextCursor or error</summary>

```gherkin
@integration @planned
Scenario: reply 6 contains an empty resourceTemplates array and no nextCursor or error
  Given resources/list has returned the one statusline resource
  When the client sends resources/templates/list with ID 6 and cursor page-2
  Then reply 6 contains an empty resourceTemplates array and no nextCursor or error
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
