# `progressGroups`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-groups.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-groups.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressGroups` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L283)

## Evidence

The quick branch returns immediately after setup. Only the plan path builds counted groups from Plan, Prove and Ship milestones.

## Proof strategy

Add arbitrary saved plans while keeping setup and active quick work fixed. The two groups should not change. Always appending plan stages would mix unrelated work into the quick check.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller supplies records and backend titles. Quick notes are escaped for display, but the entries behind a row can still contain original notes and chat claims.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
