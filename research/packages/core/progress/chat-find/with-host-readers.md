# `withHostReaders`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-find/with-host-readers.md) · [Invariants](../../../../../plans/packages/core/progress/chat-find/with-host-readers.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-find.ts) · [`withHostReaders` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-find.ts#L33)

## Evidence

The core Atomic reader refuses external reads. The host can instead supply storedSessionReader, so the order of the two object spreads affects whether a preview is available.

## Proof strategy

Generate subsets of overrides, compare each resulting reader by identity and recheck the original map. A reversed merge would keep the core Atomic refusal even inside its host.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A host override is trusted code that can read session data and return its own result. The merge does not validate it or retry a refusal with the base reader.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
