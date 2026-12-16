# `OpenCode.install`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/setup/agents/install-opencode.md) · [Invariants](../../../../plans/packages/setup/agents/install-opencode.md#invariants)

[Current implementation](../../../../packages/setup/src/agents.ts) · [`OpenCode.install` at the reference revision](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L605-L619)

## Evidence

The original plan singles out this case: A missing terminal target blocks installation.

## Proof strategy

Vary which list is unreadable and inspect all files after each call. Compare install with removal, which checks an additional file.

Compare each [model property](../../../../plans/packages/setup/agents/install-opencode.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Check all applicable OpenCode lists before writing. A bad file must not permit partial edits.

[Status line eligibility scope and limits](../settings-eligibility.md) · [StatusLineEligibility correspondence](../settings-checks-model.md) · [Status line eligibility terms](../../../../plans/packages/setup/eligibility-glossary.md)

Related operations: [`OpenCode.uninstall`](open-code-uninstall.md), [`offerStatusLine`](../status-line/offer-status-line.md).

## Source revisions

- [`OpenCode.install`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L605-L619) in `packages/setup/src/agents.ts`
- [`OpenCode.uninstall`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L620-L626) in `packages/setup/src/agents.ts`
