# `chatLinkSpans`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-place/chat-link-spans.md) · [Invariants](../../../../../plans/packages/core/progress/chat-place/chat-link-spans.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-place.ts) · [`chatLinkSpans` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/chat-place.ts#L140-L155)

## Evidence

The original plan singles out this case: two adjacent labels straddle the limit.

## Proof strategy

Generate adjacent destinations, stale openers and incomplete links. Check offsets against a scan with an explicit bracket window at distances 64 and 65.

Compare each [model property](../../../../../plans/packages/core/progress/chat-place/chat-link-spans.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Return disjoint spans in source order. An old bracket must not consume unrelated text.

[Progress chat links scope and limits](../chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [ChatLinks correspondence](../reference-order-model.md) · [Progress chat links terms](../../../../../plans/packages/core/progress/chat-glossary.md)

Related operations: [`chatReference`](chat-reference.md), [`parseChatReference`](parse-chat-reference.md), [`decisionsIn`](../decisions/decisions-in.md), [`applyClaim`](../progress-record/apply-claim.md).
