# `installJobOpen`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-job-open.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-job-open.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_job_open` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L372)

## Evidence

open_job distinguishes creation from ERROR_ALREADY_EXISTS before adding a handle to JobTable. Off Windows the binding returns id 0 and existed false.

## Proof strategy

Model successful creation, error 183 with a handle and failure to set limits. Check that only a new job gets limits and that a failed setup returns no id. Always resetting limits would change another holder's job.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only a newly created job gets the kill-on-last-close limit. A pre-existing job retains its own limits and should not be assumed to belong to this install.

[PDD Kit terms](../../../../plans/glossary.md)
