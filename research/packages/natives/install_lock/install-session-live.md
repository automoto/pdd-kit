# `installSessionLive`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-session-live.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-session-live.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_session_live` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L351)

## Evidence

The adapter queries WTSConnectState and forwards the query outcome, not the state value. The kernel singles out ERROR_CTX_WINSTATION_NOT_FOUND.

## Proof strategy

Prove the result for success and every 32-bit query error using the live decision. A rule that maps all errors to false would discard session 9 on access denial.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** True includes uncertainty. It does not prove that a user is connected or that an install is active.

[PDD Kit terms](../../../../plans/glossary.md)
