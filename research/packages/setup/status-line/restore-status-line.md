# `restoreStatusLine`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/setup/status-line/restore-status-line.md) · [Invariants](../../../../plans/packages/setup/status-line/restore-status-line.md#invariants)

[Current implementation](../../../../packages/setup/src/status-line.ts) · [`restoreStatusLine` at the reference revision](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L305-L356)

## Evidence

The original plan singles out this case: a mismatched listing keeps the saved command.

## Proof strategy

Retarget a link to identical bytes. Compare refusal with a matching path, then add a theme before renewal to distinguish byte equality from permission to delete.

Compare each [model property](../../../../plans/packages/setup/status-line/restore-status-line.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Restore only a matching live record and preserve unrelated settings. A preview changes nothing.

[Status line setup and removal scope and limits](profile-ownership.md) · [StatusLine correspondence](settings-ownership-model.md) · [Status line setup and removal terms](../../../../plans/packages/setup/status-line/glossary.md)

Related operations: [`offerStatusLine`](offer-status-line.md).
