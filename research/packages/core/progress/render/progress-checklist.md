# `progressChecklist`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-checklist.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-checklist.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressChecklist` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L468)

## Evidence

progressChecklistRows enables numbering when decisions is defined. Unlinked steps still receive a number, so a person can open an older card without a chat.

## Proof strategy

Compare omitted, empty and one-answer lists for the same history. The recorded step should keep number 1 when the first answer becomes number 2. Checking only list length would miss the empty-list case.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A row number identifies a local choice for this rendering only. It does not establish that a chat exists or that the same number will identify the same row after a change.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
