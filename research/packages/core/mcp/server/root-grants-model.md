# McpRoots: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../models/tla/McpRoots/McpRoots.tla) · [Properties](../../../../../models/tla/McpRoots/McpRootsSpec.tla)

Initialization selects client capabilities. A roots reply may authorize a search only while its request is current. The path comparison assumes stable directories during traversal.

## Trace evidence

[The replay harness](../../../../../models/tla/McpRoots/crosscheck/replay.mjs) compared implementation behavior with the model on 27 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`pdd-kit mcp`](mcp.md#proof-strategy)
- [`initialize`](initialize.md#proof-strategy)
- [`notifications/initialized`](notifications-initialized.md#proof-strategy)
- [`notifications/roots/list_changed`](notifications-roots-list-changed.md#proof-strategy)
- [`notifications/cancelled`](notifications-cancelled.md#proof-strategy)
