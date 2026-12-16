# `installJobFind`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-job-find.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-job-find.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_job_find` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L388)

## Evidence

The Windows adapter calls OpenJobObjectW with JOB_OBJECT_QUERY. The kernel maps only ERROR_FILE_NOT_FOUND on a failed open to Missing.

## Proof strategy

Compare failed opens with error codes 2 and 5, then create the missing name and require existed to be false. A create-or-open lookup could leave a new job behind.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The lookup requests query access only. A successful lookup holds a handle that the caller must close.

[PDD Kit terms](../../../../plans/glossary.md)
