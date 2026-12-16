# `parseRecord`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-record/parse-record.md) · [Invariants](../../../../../plans/packages/core/progress/progress-record/parse-record.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-record.ts) · [`parseRecord` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-record.ts#L88)

## Evidence

Chat validation applies to retained entries, not earlier values replaced by a quick step.

## Proof strategy

Serialize an accepted event, change a retained marker, and compare parsing with a deleted event.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The reader must not convert a malformed record into an empty one.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [ChatLinks correspondence](../reference-order-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`applyClaim`](apply-claim.md).
