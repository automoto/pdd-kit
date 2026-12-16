# `applyClaim`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-record/apply-claim.md) · [Invariants](../../../../../plans/packages/core/progress/progress-record/apply-claim.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-record.ts) · [`applyClaim` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L167-L197)

## Evidence

The original plan singles out this case: setup loses its chat and quick work finishes.

## Proof strategy

Generate plan, setup and quick events, including a repeated target. Compare each serialized record with the event log and check rejection after altering one retained marker.

Compare each [model property](../../../../../plans/packages/core/progress/progress-record/apply-claim.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Update the targeted history. Parsing must reject a bad marker that survives the update.

[Progress chat links scope and limits](../chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [ChatLinks correspondence](../reference-order-model.md) · [Progress chat links terms](../../../../../plans/packages/core/progress/chat-glossary.md)

Related operations: [`parseRecord`](parse-record.md), [`chatReference`](../chat-place/chat-reference.md), [`parseChatReference`](../chat-place/parse-chat-reference.md), [`chatLinkSpans`](../chat-place/chat-link-spans.md), [`decisionsIn`](../decisions/decisions-in.md).

## Source revisions

- [`applyClaim`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L167-L197) in `packages/core/src/progress/progress-record.ts`
- [`parseRecord`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/progress-record.ts#L82-L95) in `packages/core/src/progress/progress-record.ts`
