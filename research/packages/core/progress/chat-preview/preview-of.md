# `previewOf`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-preview/preview-of.md) · [Invariants](../../../../../plans/packages/core/progress/chat-preview/preview-of.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-preview.ts) · [`previewOf` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L49)

## Evidence

Step cards map every entry through entryWords, while stepPlace searches backward for a chat. A gate can record a later step without printing a chat marker.

## Proof strategy

Append unlinked entries to histories with two distinct places. The card should grow without changing the selected place. Taking the final entry unconditionally would lose the earlier link.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Loading means a place was recorded, not that any session was verified. Step notes and decision text pass through printedText, but the step label comes from the caller.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
