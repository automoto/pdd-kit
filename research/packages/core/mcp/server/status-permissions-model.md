# McpProgress: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../packages/core/src/mcp/McpProgress.model/McpProgress.tla) · [Properties](../../../../../packages/core/src/mcp/McpProgress.model/McpProgressSpec.tla)

A request withdraws the old grant. The read compares the settled roots before returning a line. The last comparison is not a lock on future changes. The model assumes stable paths.

## Trace evidence

[The replay harness](../../../../../packages/core/src/mcp/McpProgress.model/crosscheck/replay.mjs) compared implementation behavior with the model on 15 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions. The isolated run copied the pinned Java runtime into the harness’s temporary tools directory rather than downloading it.

## Operations

- [`pdd_status`](pdd-status.md#proof-strategy)
- [`resources/read`](resources-read.md#proof-strategy)
