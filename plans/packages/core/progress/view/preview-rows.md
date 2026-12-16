Status: draft

# `previewRows` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Shows a scrollable slice of a preview between the title and key hints of a box.
- **Entrypoints:**
  - `previewRows`: Shows a scrollable slice of a preview between the title and key hints of a box.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/preview-rows.md) · [Proof strategy](../../../../../research/packages/core/progress/view/preview-rows.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The prompt cue requires a defined place and a defined putInPrompt value. Rendering checks neither callability nor the place itself.

**Boundary case:** Given a loading preview titled t with 30 card lines numbered 0 through 29 on a plain 40-column screen, previewRows draws a height of 10 with scroll 999. The required outcome: the 10 rows include lines 24 through 29, a blank line and 'Reading the chat…' between the borders.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`previewRows`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L279)

- **Description:** Shows a scrollable slice of a preview between the title and key hints of a box.

### Invariants

<details>
<summary>For a height of at least three rows, scrolling past the end shows the last available page with two rows reserved for the borders.</summary>

```mermaid
flowchart LR
    before["a loading preview titled t with 30 card lines numbered 0 through 29 on a plain 40-column screen"] --> call["previewRows draws a height of 10 with scroll 999"] --> result["the 10 rows include lines 24 through 29, a blank line and &#x27;Reading the chat…&#x27; between the borders"]
```

**Caption:** For a height of at least three rows, scrolling past the end shows the last available page with two rows reserved for the borders.

**Tests**

<details>
<summary>Scenario: the 10 rows include lines 24 through 29, a blank line and 'Reading the chat…' between the borders</summary>

```gherkin
@integration @planned
Scenario: the 10 rows include lines 24 through 29, a blank line and 'Reading the chat…' between the borders
  Given a loading preview titled t with 30 card lines numbered 0 through 29 on a plain 40-column screen
  When previewRows draws a height of 10 with scroll 999
  Then the 10 rows include lines 24 through 29, a blank line and 'Reading the chat…' between the borders
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
