# `processJobStart`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/process_job/process-job-start.md) · [Invariants](../../../../plans/packages/natives/process_job/process-job-start.md#invariants)

[Current implementation](../../../../packages/natives/src/process_job.rs) · [`process_job_start` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/process_job.rs#L318)

## Evidence

start_command_job sets kill-on-close and assigns the command before registering the job. The adopted helper rechecks parent links and start times before tracking early children.

## Proof strategy

Model creation, limit, process-open and assignment failures and check that none leaves a new job number. Publishing an id at creation would report success for an empty job.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller supplies the process ID. Earlier descendants may be missed if inaccessible or not found within 32 rounds of checks. Other systems return zero without starting a job.

[PDD Kit terms](../../../../plans/glossary.md)
