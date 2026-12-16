Status: draft

# `chatLink` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Formats a chat place as a Markdown link with a readable UTC time and a machine-readable destination.
- **Entrypoints:**
  - `chatLink`: Formats a chat place as a Markdown link with a readable UTC time and a machine-readable destination.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-place/chat-link.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-place/chat-link.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-place.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The destination exposes session and call IDs to readers of the document. Formatting a place does not validate its marker or prove that the chat exists.

**Boundary case:** Given marker pk3c91e07a at 2026-12-12T01:34:59.123Z with Codex session t1, call c2 and a Gemini claim without a session, chatLink formats the place. The required outcome: the label reads 'chat, 12 Dec 01:34 UTC' and the destination preserves second 59, millisecond 123, call c2 and the empty Gemini session after Codex.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`chatLink`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-place.ts#L128)

- **Description:** Formats a chat place as a Markdown link with a readable UTC time and a machine-readable destination.

### Invariants

<details>
<summary>For a valid place the label shows the UTC minute while the destination retains the marker, full timestamp and ordered session claims.</summary>

```mermaid
flowchart LR
    before["marker pk3c91e07a at 2026-12-12T01:34:59.123Z with Codex session t1, call c2 and a Gemini claim without a session"] --> call["chatLink formats the place"] --> result["the label reads &#x27;chat, 12 Dec 01:34 UTC&#x27; and the destination preserves second 59, millisecond 123, call c2 and the empty Gemini session after Codex"]
```

**Caption:** For a valid place the label shows the UTC minute while the destination retains the marker, full timestamp and ordered session claims.

**Tests**

<details>
<summary>Scenario: the label reads 'chat, 12 Dec 01:34 UTC' and the destination preserves second 59, millisecond 123, call c2 and the empty Gemini session after Codex</summary>

```gherkin
@integration @planned
Scenario: the label reads 'chat, 12 Dec 01:34 UTC' and the destination preserves second 59, millisecond 123, call c2 and the empty Gemini session after Codex
  Given marker pk3c91e07a at 2026-12-12T01:34:59.123Z with Codex session t1, call c2 and a Gemini claim without a session
  When chatLink formats the place
  Then the label reads 'chat, 12 Dec 01:34 UTC' and the destination preserves second 59, millisecond 123, call c2 and the empty Gemini session after Codex
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
