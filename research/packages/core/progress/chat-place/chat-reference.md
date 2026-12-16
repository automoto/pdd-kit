# `chatReference`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-place/chat-reference.md) · [Invariants](../../../../../plans/packages/core/progress/chat-place/chat-reference.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-place.ts) · [`chatReference` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L86-L93)

## Evidence

The original plan singles out this case: two claims with one call.

## Proof strategy

Round-trip claims with and without call identifiers. Compare decoded fields rather than spellings. Vary escaped delimiters outside the model alphabet.

Compare each [model property](../../../../../plans/packages/core/progress/chat-place/chat-reference.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Encode the marker, time and ordered claims. A call belongs to its own claim.

[Progress chat links scope and limits](../chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [ChatLinks correspondence](../reference-order-model.md) · [Progress chat links terms](../../../../../plans/packages/core/progress/chat-glossary.md)

Related operations: [`parseChatReference`](parse-chat-reference.md), [`chatLinkSpans`](chat-link-spans.md), [`decisionsIn`](../decisions/decisions-in.md), [`applyClaim`](../progress-record/apply-claim.md).

## Source revisions

- [`chatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L86-L93) in `packages/core/src/progress/chat-place.ts`
- [`parseChatReference`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L96-L116) in `packages/core/src/progress/chat-place.ts`
