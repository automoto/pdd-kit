# `findChatPlace`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/chat-find/find-chat-place.md) · [Invariants](../../../../../plans/packages/core/progress/chat-find/find-chat-place.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/chat-find.ts) · [`findChatPlace` at the reference revision](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-find.ts#L46-L60)

## Evidence

Finds the first excerpt a reader reports for a recorded chat place. TLC checked a finite model, not the TypeScript.

## Proof strategy

Run each reader on the same marker in tool output and quoted prose. Cancel between claims and during a pending read. Compare the first success or first failure and the calls actually started.

Compare each [model property](../../../../../plans/packages/core/progress/chat-find/find-chat-place.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Use ordered session claims. Do not accept a marker merely because it appears in a user message.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [ChatLookup correspondence](lookup-order-model.md)[Definitions and assumptions](../../../../../plans/packages/core/progress/chat-find/find-chat-place.md#glossary)
