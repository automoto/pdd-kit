Status: draft

# `@githubnext/pdd-kit-opencode/tui` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `opencode-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Displays project progress near the session prompt and on the home screen in OpenCode 1 and 2.
- **Entrypoints:**
  - `@githubnext/pdd-kit-opencode/tui` → `pddKitTui`: Displays project progress near the session prompt and on the home screen in OpenCode 1 and 2.

[Module](__plan__.md) · [Research](../../../../research/apps/opencode-plugin/tui/tui.md) · [Proof strategy](../../../../research/apps/opencode-plugin/tui/tui.md#proof-strategy) · [Source](../../../../apps/opencode-plugin/tui.tsx)

**Conditions and security:** The host reports the width and project directory. Hiding the line is a display choice and does not erase the local record.

**Boundary case:** Given OpenCode 2 has an active plan.review step and a 120-column terminal showing progress for session ses_1 and on the home screen, the terminal shrinks to 80 columns. The required outcome: the session prompt hides progress in its 15 free columns while the home footer still shows it in 50 columns.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `@githubnext/pdd-kit-opencode/tui` → [`pddKitTui`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/tui-plugin.ts#L310)

- **Description:** Displays project progress near the session prompt and on the home screen in OpenCode 1 and 2.

### Invariants

<details>
<summary>A display location with fewer than 20 columns available hides its progress line without hiding a wider location's line.</summary>

```mermaid
flowchart LR
    before["OpenCode 2 has an active plan.review step and a 120-column terminal showing progress for session ses_1 and on the home screen"] --> call["the terminal shrinks to 80 columns"] --> result["the session prompt hides progress in its 15 free columns while the home footer still shows it in 50 columns"]
```

**Caption:** A display location with fewer than 20 columns available hides its progress line without hiding a wider location's line.

**Tests**

<details>
<summary>Scenario: the session prompt hides progress in its 15 free columns while the home footer still shows it in 50 columns</summary>

```gherkin
@integration @planned
Scenario: the session prompt hides progress in its 15 free columns while the home footer still shows it in 50 columns
  Given OpenCode 2 has an active plan.review step and a 120-column terminal showing progress for session ses_1 and on the home screen
  When the terminal shrinks to 80 columns
  Then the session prompt hides progress in its 15 free columns while the home footer still shows it in 50 columns
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
