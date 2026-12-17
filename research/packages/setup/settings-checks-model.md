# StatusLineEligibility: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../packages/setup/src/StatusLineEligibility.model/StatusLineEligibility.tla) · [Properties](../../../packages/setup/src/StatusLineEligibility.model/StatusLineEligibilitySpec.tla)

The model separates link existence, target existence and readable settings. Validation precedes any edit. It assumes stable paths and successful writes after validation.

## Trace evidence

[The replay harness](../../../packages/setup/src/StatusLineEligibility.model/crosscheck/replay.mjs) compared implementation behavior with the model on 26 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`offerStatusLine`](status-line/offer-status-line.md#proof-strategy)
- [`OpenCode.install`](agents/install-opencode.md#proof-strategy)
- [`OpenCode.uninstall`](agents/open-code-uninstall.md#proof-strategy)
