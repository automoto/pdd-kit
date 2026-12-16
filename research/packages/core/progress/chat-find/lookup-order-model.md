# ChatLookup: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../models/tla/ChatLookup/ChatLookup.tla) · [Properties](../../../../../models/tla/ChatLookup/ChatLookupSpec.tla)

Readers advance through claims until a hit or cancellation. A pending reader may finish during cancellation. The model assumes that readers classify the transcript correctly.

## Trace evidence

[The replay harness](../../../../../models/tla/ChatLookup/crosscheck/replay.mjs) compared implementation behavior with the model on 32 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`findChatPlace`](find-chat-place.md#proof-strategy)
