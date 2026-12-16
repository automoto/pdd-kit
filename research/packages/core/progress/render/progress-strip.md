# `progressStrip`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-strip.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-strip.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressStrip` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L244)

## Evidence

milestoneStatuses supplies the eight marks, but the fraction uses a one-based position from milestoneOf. A plan with no step instead starts at 0/8.

## Proof strategy

Compare prove.attack, blocked and proved against a shared seventh-position fixture with three different marks. Counting only completed marks would report 6/8 for blocked.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The marks describe the supplied step, not independently checked history. A stopped mark cannot explain why the plan stopped.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
