# ChatLinks: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../packages/core/src/progress/ChatLinks.model/ChatLinks.tla) · [Properties](../../../../packages/core/src/progress/ChatLinks.model/ChatLinksSpec.tla)

An ordered sequence represents the encoded fields. Appending a call updates the most recent claim. The scan model uses fragments, not arbitrary Markdown, dates or URLs.

## Trace evidence

[The replay harness](../../../../packages/core/src/progress/ChatLinks.model/crosscheck/replay.mjs) compared implementation behavior with the model on 14 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`chatReference`](chat-place/chat-reference.md#proof-strategy)
- [`parseChatReference`](chat-place/parse-chat-reference.md#proof-strategy)
- [`chatLinkSpans`](chat-place/chat-link-spans.md#proof-strategy)
- [`decisionsIn`](decisions/decisions-in.md#proof-strategy)
- [`applyClaim`](progress-record/apply-claim.md#proof-strategy)
- [`parseRecord`](progress-record/parse-record.md#proof-strategy)
- [`planDecisions`](decisions/plan-decisions.md#proof-strategy)
