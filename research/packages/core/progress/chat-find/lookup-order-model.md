# ChatLookup: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../packages/core/src/progress/ChatLookup.model/ChatLookup.tla) · [Properties](../../../../../packages/core/src/progress/ChatLookup.model/ChatLookupSpec.tla)

Readers advance through claims until a hit or cancellation. A pending reader may finish during cancellation. The model assumes that readers classify the transcript correctly.

## Trace evidence

[The replay harness](../../../../../packages/core/src/progress/ChatLookup.model/crosscheck/replay.mjs) compared implementation behavior with the model on 32 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`findChatPlace`](find-chat-place.md#proof-strategy)
