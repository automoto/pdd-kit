# `processJobEnd`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/process_job/process-job-end.md) · [Invariants](../../../../plans/packages/natives/process_job/process-job-end.md#invariants)

[Current implementation](../../../../packages/natives/src/process_job.rs) · [`process_job_end` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L330)

## Evidence

end_command_job iterates the retained handles before end_all invokes TerminateJobObject. It looks up the job without removing it.

## Proof strategy

Compare the recorded end requests for zero, one and two held helpers under a forced job failure. Ending the job first and returning on error would skip both helpers.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Individual termination results are ignored. The job remains open for a count or close, and the call does nothing off Windows.

[PDD Kit terms](../../../../plans/glossary.md)
