# `processJobActive`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/process_job/process-job-active.md) · [Invariants](../../../../plans/packages/natives/process_job/process-job-active.md#invariants)

[Current implementation](../../../../packages/natives/src/process_job.rs) · [`process_job_active` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L342)

## Evidence

command_job_active starts with ActiveProcesses and checks each retained handle with a zero-time wait. Only WAIT_TIMEOUT counts as running.

## Proof strategy

Generate counts near zero and the maximum with mixed running states and compare with a capped integer sum. Counting job members alone would miss the live helper.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The count covers only the job and retained handles. A missing job or failed accounting query throws on Windows; other systems return zero.

[PDD Kit terms](../../../../plans/glossary.md)
