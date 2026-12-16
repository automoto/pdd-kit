# `progressLine`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-line.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-line.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressLine` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L144)

## Evidence

The renderer tries three complete layouts before shortening text. It keeps a stop mark in the barless layout and avoids painting a cut phrase.

## Proof strategy

Sweep widths around each complete rendering and compare the retained words with an unbounded line. Cutting the full string at 80 would lose part of the current action while retaining the bar.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Plan and quick notes escape C0 and C1 controls. The host controls painting, and character counts are not a guarantee of terminal cell width.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
