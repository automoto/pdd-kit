# `installJobClose`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-job-close.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-job-close.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_job_close` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L440)

## Evidence

close_job takes one table entry and calls CloseHandle only if that entry existed. It does not issue a termination request.

## Proof strategy

Generate open, find and repeated close sequences and compare live numbers with a reference set. Closing by job name would invalidate number 4 too.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Windows ends members on the last handle close only for a job with that limit. Another holder can keep a job open.

[PDD Kit terms](../../../../plans/glossary.md)
