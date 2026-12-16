# `installSession`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/natives/install_lock/install-session.md) · [Invariants](../../../../plans/packages/natives/install_lock/install-session.md#invariants)

[Current implementation](../../../../packages/natives/src/install_lock.rs) · [`install_session` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/install_lock.rs#L341)

## Evidence

session::current passes GetCurrentProcessId to ProcessIdToSessionId and checks its success flag. Only the non-Windows branch returns a fixed zero.

## Proof strategy

Compare successful calls with the operating system's session for the current process and model a failed lookup. Treating failure as session 0 would conflate an error with a valid Windows session.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A session number scopes named jobs. It is neither an account identity nor proof that a particular job still exists.

[PDD Kit terms](../../../../plans/glossary.md)
