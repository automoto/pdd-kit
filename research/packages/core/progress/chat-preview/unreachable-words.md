# `unreachableWords`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-preview/unreachable-words.md) · [Invariants](../../../../../plans/packages/core/progress/chat-preview/unreachable-words.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-preview.ts) · [`unreachableWords` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L8)

## Evidence

The switch separates missing history from a marker mismatch. A quoted marker is not enough to conclude the session was deleted.

## Proof strategy

Compare all six failure kinds against a table of distinct explanations. Holding Pi and p1 fixed while switching to history-not-found catches a generic missing-chat message.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The explanation reflects the reader's report. For read-refused it includes the supplied reason verbatim, so callers must account for sensitive or unsafe text.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
