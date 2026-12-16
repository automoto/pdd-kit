# `pdd-kit tool progress plans`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/plans.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/plans.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`plans` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L258) (before the operation path migration)

## Evidence

The original flat key check rejected accounts/charge. The revised check accepts nested keys. declarePlans retains existing positions and appends new keys in first-seen order.

## Proof strategy

Insert ../outside at every position in an otherwise accepted list and compare the record before and after. Writing each key as it passes would save a partial list.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The command checks the keys before opening the record for writing. Declaring a plan does not check its contents or approve it.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
