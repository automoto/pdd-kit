# `installJobActive`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-job-active.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-job-active.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_job_active` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L401)

## Evidence

job_active checks the job table before querying ActiveProcesses. The binding distinguishes a failed query from a missing table entry.

## Proof strategy

Compare counts of open jobs with Windows accounting, then close each number and query again. Returning zero for read errors would falsely signal that it is safe to proceed.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The count comes from Windows job accounting. It is not a lock or a guarantee that no process can join later.

[PDD Kit terms](../../../../plans/glossary.md)
