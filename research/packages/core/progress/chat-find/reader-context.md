# `readerContext`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-find/reader-context.md) · [Invariants](../../../../../plans/packages/core/progress/chat-find/reader-context.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-find.ts) · [`readerContext` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-find.ts#L36)

## Evidence

readerContext copies defaultBudget but passes through process.env. File searches debit the supplied counters as they inspect candidates.

## Proof strategy

Mutate one context's counters and compare a second context with the default limits, including repeated calls for the same project. A single shared budget would starve later searches.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Readers receive the process environment and home directory. The context supplies limits and cancellation to readers but cannot force a host reader to obey them.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
