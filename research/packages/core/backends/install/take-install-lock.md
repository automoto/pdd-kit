# `takeInstallLock`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/install/take-install-lock.md) · [Invariants](../../../../../plans/packages/core/backends/install/take-install-lock.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/install.ts) · [`takeInstallLock` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L559-L833)

## Evidence

The original plan singles out this case: spotEmptyNamesNone.

## Proof strategy

Interrupt a lock holder while a child still runs. Compare two writers’ start and stop events. A released file handle alone may not imply that all writers stopped on Windows.

Check the [quoted contracts](../../../../../plans/packages/core/backends/install/take-install-lock.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

Compare each [model property](../../../../../plans/packages/core/backends/install/take-install-lock.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Serialize installers for the same tool and version. Treat an unreadable owner record as unknown, not as permission to proceed.

[PDD Kit scope and limits](../../../../verification-scope.md) · [InstallLock correspondence](installer-exclusion-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Source revisions

- [`takeInstallLock`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L559-L833) in `packages/core/src/backends/install.ts`
- [`jobRecordOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L141-L156) in `packages/core/src/backends/install-lock-rules.ts`
- [`takeover`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L166-L176) in `packages/core/src/backends/install-lock-rules.ts`
- [`took_lock`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L50-L64) in `packages/natives/kernel/src/install_lock.rs`
- [`created`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L289-L301) in `packages/natives/kernel/src/install_lock.rs`
- [`opened`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L304-L316) in `packages/natives/kernel/src/install_lock.rs`
- [`live`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L319-L328) in `packages/natives/kernel/src/install_lock.rs`
- [`ends`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L331-L340) in `packages/natives/kernel/src/install_lock.rs`
- [`list_step`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L472-L501) in `packages/natives/kernel/src/install_lock.rs`
- [`add`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L224-L244) in `packages/natives/kernel/src/install_lock.rs`
- [`take`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L261-L273) in `packages/natives/kernel/src/install_lock.rs`
- [`open_job`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L345-L377) in `packages/natives/kernel/src/install_lock.rs`
- [`end_each`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L522-L545) in `packages/natives/kernel/src/install_lock.rs`
