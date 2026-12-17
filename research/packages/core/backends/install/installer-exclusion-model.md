# InstallLock: implementation correspondence

[Module](__research__.md) · [Executable transitions](../../../../../packages/core/src/backends/InstallLock.model/InstallLock.tla) · [Properties](../../../../../packages/core/src/backends/InstallLock.model/InstallLockSpec.tla)

A holder, its job and competing installers share a lock. Takeover waits for prior writers to stop. A recorded process identifier is not itself evidence of a live job.

## Trace evidence

[The replay harness](../../../../../packages/core/src/backends/InstallLock.model/crosscheck/replay.mjs) compared implementation behavior with the model on 6 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions. The isolated run copied the pinned Java runtime into the harness’s temporary tools directory rather than downloading it.

## Operations

- [`takeInstallLock`](take-install-lock.md#proof-strategy)
