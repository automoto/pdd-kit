# SetupProtocol: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../packages/setup/src/SetupProtocol.model/SetupProtocol.tla) · [Properties](../../../packages/setup/src/SetupProtocol.model/SetupProtocolSpec.tla)

Setup and removal update an agent and its ownership record in distinct steps. A stopped run can leave only one of those updates complete. The model abstracts each agent’s file format.

## Trace evidence

[The replay harness](../../../packages/setup/src/SetupProtocol.model/crosscheck/replay.mjs) compared implementation behavior with the model on 9 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`pdd-kit setup`](setup.md#proof-strategy)
- [`pdd-kit uninstall`](uninstall/uninstall.md#proof-strategy)
