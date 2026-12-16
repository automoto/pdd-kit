# `progressBar`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-bar.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-bar.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressBar` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L227)

## Evidence

The filled length comes from the rounded percentage. A separate test for blocked or failed adds the stop mark, so equal fill levels need not mean equal status.

## Proof strategy

Enumerate every step in both styles and compare the cell counts and stop markers. Distinguish failed from prove.repair: both are at 81 percent but only failed is stopped.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The bar relies on the supplied step. A percentage is a display estimate, not evidence that any particular check passed.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
