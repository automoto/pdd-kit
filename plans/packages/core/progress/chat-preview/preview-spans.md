Status: draft

# `previewSpans` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Lays out a preview as styled text spans with a card, speaker labels and wrapped chat messages.
- **Entrypoints:**
  - `previewSpans`: Lays out a preview as styled text spans with a card, speaker labels and wrapped chat messages.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-preview/preview-spans.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-preview/preview-spans.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-preview.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Message text is escaped before wrapping. This does not sanitize every field of a caller-built preview, such as the title or a reader's refusal reason.

**Boundary case:** Given a marked tool message containing ESC followed by '[31mred', a line feed and 'done' with no timestamp, previewSpans renders it at 40 columns in the default style. The required outcome: the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`previewSpans`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L118)

- **Description:** Lays out a preview as styled text spans with a card, speaker labels and wrapped chat messages.

### Invariants

<details>
<summary>In a chat message body, line feeds split lines and other C0 and C1 controls appear as visible escape text rather than raw control characters.</summary>

```mermaid
flowchart LR
    before["a marked tool message containing ESC followed by &#x27;[31mred&#x27;, a line feed and &#x27;done&#x27; with no timestamp"] --> call["previewSpans renders it at 40 columns in the default style"] --> result["the heading reads &#x27;Tool · this step&#x27; and the indented body lines show the literal text &#x27;&#92;u{1b}[31mred&#x27; and &#x27;done&#x27; without a raw ESC"]
```

**Caption:** In a chat message body, line feeds split lines and other C0 and C1 controls appear as visible escape text rather than raw control characters.

**Tests**

<details>
<summary>Scenario: the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC</summary>

```gherkin
@integration @planned
Scenario: the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC
  Given a marked tool message containing ESC followed by '[31mred', a line feed and 'done' with no timestamp
  When previewSpans renders it at 40 columns in the default style
  Then the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
