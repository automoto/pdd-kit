# `previewFound`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-preview/preview-found.md) · [Invariants](../../../../../plans/packages/core/progress/chat-preview/preview-found.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-preview.ts) · [`previewFound` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L74)

## Evidence

The lookup may return only the first failure. knownOf instead walks the original place and asks each reader how to resume its session.

## Proof strategy

Vary the failed claim while keeping a multi-agent place fixed and compare the known lines. Deriving them from the reported failure alone would lose the Pi session.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Reopen commands are text from reader callbacks, not commands run by this function. The displayed claims need not identify a chat that holds the marker.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
