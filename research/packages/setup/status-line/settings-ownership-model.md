# StatusLine: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../packages/setup/src/StatusLine.model/StatusLine.tla) · [Properties](../../../../packages/setup/src/StatusLine.model/StatusLineSpec.tla)

An offer saves the previous command and binds the record to a profile. Renewal and restoration reuse that binding. The finite model cannot represent every filesystem race.

## Trace evidence

[The replay harness](../../../../packages/setup/src/StatusLine.model/crosscheck/replay.mjs) compared implementation behavior with the model on 48 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`offerStatusLine`](offer-status-line.md#proof-strategy)
- [`restoreStatusLine`](restore-status-line.md#proof-strategy)
