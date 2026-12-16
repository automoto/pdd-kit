# `processJobClose`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/process_job/process-job-close.md) · [Invariants](../../../../plans/packages/natives/process_job/process-job-close.md#invariants)

[Current implementation](../../../../packages/natives/src/process_job.rs) · [`process_job_close` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L355)

## Evidence

close_command_job calls set_limits before taking the table entry on the keep path. A failed change returns CommandFail::Release immediately.

## Proof strategy

Model both keep values and both outcomes of clearing limits. Check the job table and end requests after each case. Removing the job before clearing limits would lose the retry on failure.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Without keep, closing retains the last-handle kill limit and requests an end for separately held processes. The call does not wait for exit and does nothing off Windows.

[PDD Kit terms](../../../../plans/glossary.md)
