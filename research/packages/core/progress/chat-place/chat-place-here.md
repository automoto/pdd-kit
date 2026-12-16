# `chatPlaceHere`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-place/chat-place-here.md) · [Invariants](../../../../../plans/packages/core/progress/chat-place/chat-place-here.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-place.ts) · [`chatPlaceHere` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-place.ts#L64)

## Evidence

sessionClaims accounts for Atomic also setting the Pi variable. Without an explicit marker the function uses four random bytes rendered as eight lowercase hex digits after pk.

## Proof strategy

Vary equal, distinct and invalid IDs with the date and marker fixed. Compare ordered claims to a table for nested agents. Recording every set variable would count Atomic twice.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Environment values are claims, not proof of session ownership. ID checks exclude path separators; an explicitly supplied marker is accepted as given.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
