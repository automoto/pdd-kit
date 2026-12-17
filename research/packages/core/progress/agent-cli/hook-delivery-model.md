# AgentProgress: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../packages/core/src/progress/AgentProgress.model/AgentProgress.tla) · [Properties](../../../../../packages/core/src/progress/AgentProgress.model/AgentProgressSpec.tla)

Agent and session identify the last visible line. A hook reads, compares, saves and announces while the status command only reads. Stable input and working storage bound the overlap claim.

## Trace evidence

[The replay harness](../../../../../packages/core/src/progress/AgentProgress.model/crosscheck/replay.mjs) compared implementation behavior with the model on 9 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions. The isolated run copied the pinned Java runtime into the harness’s temporary tools directory rather than downloading it.

## Operations

- [`pdd-kit tool progress status-line`](status-line.md#proof-strategy)
- [`pdd-kit tool progress hook`](hook.md#proof-strategy)
