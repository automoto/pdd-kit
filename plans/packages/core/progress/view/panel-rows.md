Status: draft

# `panelRows` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Draws a boxed checklist with a pointer for the selected item and cues for the available keys.
- **Entrypoints:**
  - `panelRows`: Draws a boxed checklist with a pointer for the selected item and cues for the available keys.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/panel-rows.md) · [Proof strategy](../../../../../research/packages/core/progress/view/panel-rows.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The host supplies text measurement, clipping and optional painting. The pointer selects a row for display; rendering does not open a session.

**Boundary case:** Given a nonempty checklist with two decisions titled Rounding and an unpainted ASCII host 90 columns wide, panelRows renders the selection decision:1:Rounding. The required outcome: only the second Rounding row starts with the pointer '>' inside the box.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`panelRows`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L267)

- **Description:** Draws a boxed checklist with a pointer for the selected item and cues for the available keys.

### Invariants

<details>
<summary>Only openable rows whose key equals the selected key receive a pointer, even when several rows have the same visible title.</summary>

```mermaid
flowchart LR
    before["a nonempty checklist with two decisions titled Rounding and an unpainted ASCII host 90 columns wide"] --> call["panelRows renders the selection decision:1:Rounding"] --> result["only the second Rounding row starts with the pointer &#x27;&gt;&#x27; inside the box"]
```

**Caption:** Only openable rows whose key equals the selected key receive a pointer, even when several rows have the same visible title.

**Tests**

<details>
<summary>Scenario: only the second Rounding row starts with the pointer 'greater than ' inside the box</summary>

```gherkin
@integration @planned
Scenario: only the second Rounding row starts with the pointer 'greater than ' inside the box
  Given a nonempty checklist with two decisions titled Rounding and an unpainted ASCII host 90 columns wide
  When panelRows renders the selection decision:1:Rounding
  Then only the second Rounding row starts with the pointer '>' inside the box
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
