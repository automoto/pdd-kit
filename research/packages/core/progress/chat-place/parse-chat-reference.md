# `parseChatReference`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-place/parse-chat-reference.md) · [Invariants](../../../../../plans/packages/core/progress/chat-place/parse-chat-reference.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-place.ts) · [`parseChatReference` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L96-L116)

## Evidence

The original plan singles out this case: a call skips over Pi.

## Proof strategy

Move a call past another agent’s claim. Compare the parsed claim list with an ordered reference decoder, including repeated calls.

Compare each [model property](../../../../../plans/packages/core/progress/chat-place/parse-chat-reference.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Read the fixed header and ordered query fields. A malformed claim cannot justify a chat lookup.

[Progress chat links scope and limits](../chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [ChatLinks correspondence](../reference-order-model.md) · [Progress chat links terms](../../../../../plans/packages/core/progress/chat-glossary.md)

Related operations: [`chatReference`](chat-reference.md), [`chatLinkSpans`](chat-link-spans.md), [`decisionsIn`](../decisions/decisions-in.md), [`applyClaim`](../progress-record/apply-claim.md).
