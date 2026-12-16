# `installLockTry`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-lock-try.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-lock-try.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_lock_try` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L31)

## Evidence

The binding borrows the descriptor without closing it. File::try_lock maps WouldBlock to Held, while took_lock leaves other failures for the binding to throw.

## Proof strategy

Coordinate two independent opens with a release signal and check that the loser can acquire the lock afterward. A duplicated descriptor may share a lock and is not an independent contender.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Node must keep the descriptor valid. The lock applies to the open file, not to a replacement at the same path.

[PDD Kit terms](../../../../plans/glossary.md)
