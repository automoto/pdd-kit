# `placeTime`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-place/place-time.md) · [Invariants](../../../../../plans/packages/core/progress/chat-place/place-time.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-place.ts) · [`placeTime` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-place.ts#L121)

## Evidence

The function uses UTC date fields and a fixed list of English month names. Omitting the year and seconds makes the label unsuitable as a unique identifier.

## Proof strategy

Compare equivalent offset and UTC timestamps across month and year changes under several host time zones. Local date fields would give 1 Jan in Tokyo for this instant.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller must supply a valid timestamp. Date parsing and formatting do not establish when an event actually happened.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
