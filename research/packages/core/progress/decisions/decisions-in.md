# `decisionsIn`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/decisions/decisions-in.md) · [Invariants](../../../../../plans/packages/core/progress/decisions/decisions-in.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/decisions.ts) · [`decisionsIn` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/decisions.ts#L49-L58)

## Evidence

The original plan singles out this case: the third marker is invalid.

## Proof strategy

Compare the displayed answer and selected place for zero, one and two links. A malformed final link tests why the last token is not necessarily the last valid link.

Compare each [model property](../../../../../plans/packages/core/progress/decisions/decisions-in.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Accept a list item with an answer or a valid chat place. Invalid links must not displace an earlier valid place.

[Progress chat links scope and limits](../chat-references.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [ChatLinks correspondence](../reference-order-model.md) · [Progress chat links terms](../../../../../plans/packages/core/progress/chat-glossary.md)

Related operations: [`chatReference`](../chat-place/chat-reference.md), [`parseChatReference`](../chat-place/parse-chat-reference.md), [`chatLinkSpans`](../chat-place/chat-link-spans.md), [`applyClaim`](../progress-record/apply-claim.md).
