# `installJobAssign`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-job-assign.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-job-assign.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_job_assign` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L414)

## Evidence

assign_to_job opens the process, calls assign and closes that process handle on either assignment result. The binding maps JobFail::Assign to an error.

## Proof strategy

Model process-open and assignment failures separately and compare the thrown errors and handle closes. Opening process 4200 successfully is not evidence of assignment.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller must hold the command at startup and release it only after success. This function does not pause the process itself.

[PDD Kit terms](../../../../plans/glossary.md)
