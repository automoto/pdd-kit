Status: draft

# `ToolError` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Creates an Error that callers can recognize as a tool failure and inspect for an optional reason.
- **Entrypoints:**
  - `ToolError`: Creates an Error that callers can recognize as a tool failure and inspect for an optional reason.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/tools/ast-grep/tool-error.md) · [Proof strategy](../../../../../research/packages/core/tools/ast-grep/tool-error.md#proof-strategy) · [Source](../../../../../packages/core/src/tools/ast-grep.ts)

**Conditions and security:** The constructor copies the supplied text without redaction. The MCP server can send the message to the caller.

**Boundary case:** Given the message 'empty pattern' and an explicitly empty reason string, the caller constructs a ToolError and catches it after throwing it. The required outcome: it is both a ToolError and an Error named ToolError with message 'empty pattern' and reason ''.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`ToolError`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/tools/ast-grep.ts#L182)

- **Description:** Creates an Error that callers can recognize as a tool failure and inspect for an optional reason.

### Invariants

<details>
<summary>A new ToolError has name ToolError and preserves the message and reason separately, with undefined for an omitted reason.</summary>

```mermaid
flowchart LR
    before["the message &#x27;empty pattern&#x27; and an explicitly empty reason string"] --> call["the caller constructs a ToolError and catches it after throwing it"] --> result["it is both a ToolError and an Error named ToolError with message &#x27;empty pattern&#x27; and reason &#x27;&#x27;"]
```

**Caption:** A new ToolError has name ToolError and preserves the message and reason separately, with undefined for an omitted reason.

**Tests**

<details>
<summary>Scenario: it is both a ToolError and an Error named ToolError with message 'empty pattern' and reason ''</summary>

```gherkin
@integration @planned
Scenario: it is both a ToolError and an Error named ToolError with message 'empty pattern' and reason ''
  Given the message 'empty pattern' and an explicitly empty reason string
  When the caller constructs a ToolError and catches it after throwing it
  Then it is both a ToolError and an Error named ToolError with message 'empty pattern' and reason ''
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
