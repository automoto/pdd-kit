Status: draft

# `notifications/roots/list_changed` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Withdraws the previous set of shared folders and asks a roots-capable client for a new list.
- **Entrypoints:**
  - `notifications/roots/list_changed` → `refreshRoots`: Withdraws the previous set of shared folders and asks a roots-capable client for a new list.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/mcp/server/notifications-roots-list-changed.md) · [Proof strategy](../../../../../research/packages/core/mcp/server/notifications-roots-list-changed.md#proof-strategy) · [Source](../../../../../packages/core/src/mcp/server.ts)

[McpRoots correspondence](../../../../../research/packages/core/mcp/server/root-grants-model.md)

**Conditions and security:** Only usable local file roots from the latest reply count. A refresh does not promise to stop a search already running in the native tool.

**Boundary case:** Given the client advertised roots and has not answered roots/list request pdd-kit-1, the client sends notifications/roots/list_changed, answers pdd-kit-2 with no folders, then answers pdd-kit-1 with /work/a as a local file URI. The required outcome: a new search of /work/a still reports that no folder is shared.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `notifications/roots/list_changed` → [`refreshRoots`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/mcp/server.ts#L193)

- **Description:** Withdraws the previous set of shared folders and asks a roots-capable client for a new list.

### Invariants

<details>
<summary>A late reply to an older roots/list request cannot restore a folder left out by the latest reply.</summary>

```mermaid
flowchart LR
    before["the client advertised roots and has not answered roots/list request pdd-kit-1"] --> call["the client sends notifications/roots/list_changed, answers pdd-kit-2 with no folders, then answers pdd-kit-1 with /work/a as a local file URI"] --> result["a new search of /work/a still reports that no folder is shared"]
```

**Caption:** A late reply to an older roots/list request cannot restore a folder left out by the latest reply.

**Tests**

<details>
<summary>Scenario: a new search of /work/a still reports that no folder is shared</summary>

```gherkin
@integration @planned
Scenario: a new search of /work/a still reports that no folder is shared
  Given the client advertised roots and has not answered roots/list request pdd-kit-1
  When the client sends notifications/roots/list_changed, answers pdd-kit-2 with no folders, then answers pdd-kit-1 with /work/a as a local file URI
  Then a new search of /work/a still reports that no folder is shared
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
