# `progressPercent`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-percent.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-percent.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressPercent` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L214)

## Evidence

The milestoneOf and finishesMilestone contracts in step-rules.ts distinguish reaching a milestone from finishing it. The renderer gives no extra credit for retries.

## Proof strategy

Compare each allowed step and the absent step with a hand-worked table of half milestones out of sixteen. Truncating instead of rounding would give 62 at approval.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only the current step is considered. The percentage does not prove approval, count attempts or validate the order of earlier steps.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
