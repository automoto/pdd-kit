# `installJobTerminate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-job-terminate.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-job-terminate.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_job_terminate` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L427)

## Evidence

terminate_job starts with room for 64 IDs and retries incomplete lists. end_in_job checks IsProcessInJob on the opened handle before calling TerminateProcess.

## Proof strategy

Model a 65-member list that needs a second read and vary membership answers across true, false and unknown. Require requests only for confirmed members; trusting the first list risks acting on a reused ID.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** An unreadable membership result skips that process. Success does not prove every member exited; the caller must check the count. Off Windows the call does nothing.

[PDD Kit terms](../../../../plans/glossary.md)
