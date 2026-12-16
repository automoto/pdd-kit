# `chatLink`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-place/chat-link.md) · [Invariants](../../../../../plans/packages/core/progress/chat-place/chat-link.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-place.ts) · [`chatLink` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-place.ts#L128)

## Evidence

chatLink combines placeTime with chatReference rather than rebuilding the destination from the label. The marker reader compares an output line with this exact rendering.

## Proof strategy

Round-trip destinations for canonical places through parseChatReference and compare labels separately. Two different seconds in one minute must share a label but not a destination.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The destination exposes session and call IDs to readers of the document. Formatting a place does not validate its marker or prove that the chat exists.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
