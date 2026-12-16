Status: draft

# `Amp pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `amp-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Shows the workspace checklist in a dialog or states that there is no progress record.
- **Entrypoints:**
  - `Amp pdd-status` → `statusMessage`: Shows the workspace checklist in a dialog or states that there is no progress record.

[Module](__plan__.md) · [Research](../../../research/apps/amp-plugin/pdd-status.md) · [Proof strategy](../../../research/apps/amp-plugin/pdd-status.md#proof-strategy) · [Source](../../../apps/amp-plugin/.plugin-root/index.ts)

**Conditions and security:** Treat the note as display text, not Markdown instructions.

**Boundary case:** Given a blocked plan with a note containing three consecutive backticks, the user opens PDD Kit: pdd-status. The required outcome: the dialog uses at least four backticks for each fence.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool progress show`](../../packages/core/progress/progress-cli/show.md).

## Decisions

Keep columns aligned without letting a note break out of the code block.

# Entrypoints

## 1. `Amp pdd-status` → [`statusMessage`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/amp-plugin/.plugin-root/index.ts#L53)

- **Description:** Shows the workspace checklist in a dialog or states that there is no progress record.

### Invariants

<details>
<summary>Backticks in a progress note cannot close the dialog’s Markdown fence.</summary>

```mermaid
flowchart LR
    before["a blocked plan with a note containing three consecutive backticks"] --> call["the user opens PDD Kit: pdd-status"] --> result["the dialog uses at least four backticks for each fence"]
```

**Caption:** Backticks in a progress note cannot close the dialog’s Markdown fence.

**Tests**

<details>
<summary>Scenario: the dialog uses at least four backticks for each fence</summary>

```gherkin
@integration @passed
Scenario: the dialog uses at least four backticks for each fence
  Given a blocked plan with a note containing three consecutive backticks
  When the user opens PDD Kit: pdd-status
  Then the dialog uses at least four backticks for each fence
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
