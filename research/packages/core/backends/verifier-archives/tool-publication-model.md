# VerifierInstall: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../packages/core/src/backends/VerifierInstall.model/VerifierInstall.tla) · [Properties](../../../../../packages/core/src/backends/VerifierInstall.model/VerifierInstallSpec.tla)

The installer passes through download, verification and publication. A failed verification must not publish the tool. A digest match assumes a trusted pin.

## Trace evidence

[The replay harness](../../../../../packages/core/src/backends/VerifierInstall.model/crosscheck/replay.mjs) compared implementation behavior with the model on 26 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions.

## Operations

- [`pdd-kit tool <backend> install`](install.md#proof-strategy)
