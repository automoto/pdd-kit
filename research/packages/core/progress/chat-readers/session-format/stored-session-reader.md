# `storedSessionReader`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/progress/chat-readers/session-format/stored-session-reader.md) · [Invariants](../../../../../../plans/packages/core/progress/chat-readers/session-format/stored-session-reader.md#invariants)

[Current implementation](../../../../../../packages/core/src/progress/chat-readers/session-format.ts) · [`storedSessionReader` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-readers/session-format.ts#L119)

## Evidence

The initial JSON text search only filters candidates. sessionEntryMessages separates displayed words from tool output, and excerptOf checks the marker against the claimed call.

## Proof strategy

Replay the same line as a user quote, command input, failed result, unnamed result and successful c2 output. Only the last should anchor the excerpt. A substring search would accept all five.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The host loader controls which entries are returned. Matching output and a call ID is not authentication, and this adapter does not impose the file reader's byte budget on the loader.

[PDD Kit: show where verification stands, in every agent's terminal](../../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../status-chat-links.md) · [Chat sources by agent](../../agent-observations.md) · [PDD Kit terms](../../../../../../plans/glossary.md)
