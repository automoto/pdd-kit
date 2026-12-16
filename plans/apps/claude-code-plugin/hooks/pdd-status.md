Status: draft

# `Claude Code /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `claude-code-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Shows the checklist in a pane or returns display-only text.
- **Entrypoints:**
  - `Claude Code /pdd-status` → `register`: Shows the checklist in a pane or returns display-only text.

[Module](__plan__.md) · [Research](../../../../research/apps/claude-code-plugin/hooks/pdd-status.md) · [Proof strategy](../../../../research/apps/claude-code-plugin/hooks/pdd-status.md#proof-strategy) · [Source](../../../../apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js)

**Conditions and security:** Only the first argument selects a view. The host passes it as an argument, not as shell text.

**Boundary case:** Given the host reports isPlaced false, the user runs /pdd-status links. The required outcome: the result contains the status text and isTextDisplayOnly is true.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool progress show`](../../../packages/core/progress/progress-cli/show.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `Claude Code /pdd-status` → [`register`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js#L17)

- **Description:** Shows the checklist in a pane or returns display-only text.

### Invariants

<details>
<summary>If a pane cannot be placed, the status stays visible as text for the person.</summary>

```mermaid
flowchart LR
    before["the host reports isPlaced false"] --> call["the user runs /pdd-status links"] --> result["the result contains the status text and isTextDisplayOnly is true"]
```

**Caption:** If a pane cannot be placed, the status stays visible as text for the person.

**Tests**

<details>
<summary>Scenario: the result contains the status text and isTextDisplayOnly is true</summary>

```gherkin
@integration @planned
Scenario: the result contains the status text and isTextDisplayOnly is true
  Given the host reports isPlaced false
  When the user runs /pdd-status links
  Then the result contains the status text and isTextDisplayOnly is true
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
