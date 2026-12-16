# `progressTitle`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-title.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-title.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressTitle` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L236)

## Evidence

focusPlan looks for the active slug before comparing history timestamps. The ordinal comes from the original plans array, not a sorted copy.

## Proof strategy

Permute the plan list and history times with the active plan fixed. Only its ordinal should change with list order. Sorting by recency would pick pricing.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The title uses the supplied plan name and activity fields. It is not a check that the plan file exists or that the active entry is authentic.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
