# `runProcess`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/workflows/lib/processes/run-process.md) · [Invariants](../../../../../../plans/packages/core/workflows/lib/processes/run-process.md#invariants)

[Current implementation](../../../../../../packages/core/src/workflows/lib/processes.ts) · [`started` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/processes.ts#L115-L348)

## Evidence

The original plan singles out this case: a started job kills on close and holds the command.

## Proof strategy

Record a command and a child on Windows. Compare natural exit, timeout and abort with the job counts and handle closures. The kernel rules assume the OS reports the job state accurately.

Check the [quoted contracts](../../../../../../plans/packages/core/workflows/lib/processes/run-process.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Distinguish normal exit from timeout and cancellation. Track the job that belongs to this command.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

## Source revisions

- [`started`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/processes.ts#L115-L348) in `packages/core/src/workflows/lib/processes.ts`
- [`start_command_job`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L325-L369) in `packages/natives/kernel/src/process_job.rs`
- [`end_command_job`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L372-L405) in `packages/natives/kernel/src/process_job.rs`
- [`command_job_active`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L408-L441) in `packages/natives/kernel/src/process_job.rs`
- [`close_command_job`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L447-L486) in `packages/natives/kernel/src/process_job.rs`
