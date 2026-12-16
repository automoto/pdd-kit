Status: draft

# `Copilot CLI /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `copilot`, `interface`, `behavior` |

# Summary

- **What it does:** Prints a checklist and offers the steps and decisions that open.
- **Entrypoints:**
  - `Copilot CLI /pdd-status` → `pddStatus`: Prints a checklist and offers the steps and decisions that open.

[Module](__plan__.md) · [Research](../../../../../../research/apps/copilot/com.github.copilot/extensions/pdd-status/pdd-status.md) · [Proof strategy](../../../../../../research/apps/copilot/com.github.copilot/extensions/pdd-status/pdd-status.md#proof-strategy) · [Source](../../../../../../apps/copilot/.plugin-root/com.github.copilot/extensions/pdd-status/status.mjs)

**Conditions and security:** The digest protects selections from the picker. A direct number opens the current row.

**Boundary case:** Given the picker lists Rounding as row 2 with a digest, the user selects Rounding after row 2 changes. The required outcome: the extension passes the original digest to open and reports the refusal.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-status`](../../../../skills/.agent-only/pdd-status/pdd-status.md), [`pdd-kit tool progress open`](../../../../../packages/core/progress/progress-cli/open.md), [`pdd-kit tool progress show`](../../../../../packages/core/progress/progress-cli/show.md).

## Decisions

When no picker is available, stop after showing the checklist.

# Entrypoints

## 1. `Copilot CLI /pdd-status` → [`pddStatus`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/copilot/.plugin-root/com.github.copilot/extensions/pdd-status/status.mjs#L42)

- **Description:** Prints a checklist and offers the steps and decisions that open.

### Invariants

<details>
<summary>When a selected row carries a digest, the picker forwards it so a changed row cannot silently replace the selected answer.</summary>

```mermaid
flowchart LR
    before["the picker lists Rounding as row 2 with a digest"] --> call["the user selects Rounding after row 2 changes"] --> result["the extension passes the original digest to open and reports the refusal"]
```

**Caption:** When a selected row carries a digest, the picker forwards it so a changed row cannot silently replace the selected answer.

**Tests**

<details>
<summary>Scenario: the extension passes the original digest to open and reports the refusal</summary>

```gherkin
@integration @passed
Scenario: the extension passes the original digest to open and reports the refusal
  Given the picker lists Rounding as row 2 with a digest
  When the user selects Rounding after row 2 changes
  Then the extension passes the original digest to open and reports the refusal
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
