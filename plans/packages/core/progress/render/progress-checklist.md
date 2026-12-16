Status: draft

# `progressChecklist` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Renders the current work, next action and stage checklist as lines of text for a given width and style.
- **Entrypoints:**
  - `progressChecklist`: Renders the current work, next action and stage checklist as lines of text for a given width and style.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-checklist.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-checklist.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** A row number identifies a local choice for this rendering only. It does not establish that a chat exists or that the same number will identify the same row after a change.

**Boundary case:** Given refunds has one recorded plan.intent entry without a chat place and no answered questions, progressChecklist renders at width 100 with an empty decisions list and again without that option. The required outcome: the first rendering numbers the intent row #1 without the word chat and the second rendering has no #1.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressChecklist`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L468)

- **Description:** Renders the current work, next action and stage checklist as lines of text for a given width and style.

### Invariants

<details>
<summary>Supplying a decisions list, even an empty one, numbers recorded steps in display order; omitting the list leaves steps unnumbered.</summary>

```mermaid
flowchart LR
    before["refunds has one recorded plan.intent entry without a chat place and no answered questions"] --> call["progressChecklist renders at width 100 with an empty decisions list and again without that option"] --> result["the first rendering numbers the intent row #1 without the word chat and the second rendering has no #1"]
```

**Caption:** Supplying a decisions list, even an empty one, numbers recorded steps in display order; omitting the list leaves steps unnumbered.

**Tests**

<details>
<summary>Scenario: the first rendering numbers the intent row #1 without the word chat and the second rendering has no #1</summary>

```gherkin
@integration @planned
Scenario: the first rendering numbers the intent row #1 without the word chat and the second rendering has no #1
  Given refunds has one recorded plan.intent entry without a chat place and no answered questions
  When progressChecklist renders at width 100 with an empty decisions list and again without that option
  Then the first rendering numbers the intent row #1 without the word chat and the second rendering has no #1
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
