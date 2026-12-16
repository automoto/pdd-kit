# `offerStatusLine`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/setup/status-line/offer-status-line.md) · [Invariants](../../../../plans/packages/setup/status-line/offer-status-line.md#invariants)

[Current implementation](../../../../packages/setup/src/status-line.ts) · [`offerStatusLine` at the reference revision](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L164-L249)

## Evidence

Setup offers one agent a status line and keeps the earlier setting for uninstall when it renews its own line.

## Proof strategy

Compare no terminal, refusal and acceptance with a percent sign in the Windows path. Separate a missing file from a missing link target. Compare a same-profile renewal with an offer for another file. Insert a replacement command during the prompt and compare both the settings and the recovery record.

Compare each [model property](../../../../plans/packages/setup/status-line/offer-status-line.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** An unusable command or a dangling settings link cannot authorize an edit. A saved setting belongs to the profile that accepted it. A new saved command must not be overwritten.

[Status line eligibility scope and limits](../settings-eligibility.md) · [Status line setup and removal scope and limits](profile-ownership.md) · [StatusLine correspondence](settings-ownership-model.md) · [StatusLineEligibility correspondence](../settings-checks-model.md) · [Status line eligibility terms](../../../../plans/packages/setup/eligibility-glossary.md) · [Status line setup and removal terms](../../../../plans/packages/setup/status-line/glossary.md)

Related operations: [`OpenCode.install`](../agents/install-opencode.md), [`restoreStatusLine`](restore-status-line.md).

## Source revisions

- [`offerStatusLine`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L164-L249) in `packages/setup/src/status-line.ts`
- [`offerStatusLine`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L164-L277) in `packages/setup/src/status-line.ts`
