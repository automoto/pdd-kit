# `progressViewAt`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/progress-view-at.md) · [Invariants](../../../../../plans/packages/core/progress/view/progress-view-at.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`progressViewAt` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L37)

## Evidence

snapshot handles RecordUnreadable separately from an empty record and rethrows other errors. Unlike a passive footer, this view does not apply the completion countdown.

## Proof strategy

Compare missing, malformed and valid empty records in separate roots. Treating all read failures as no progress would suppress the malformed file warning.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller chooses the root. The warning does not repeat the parser error or the record contents, and it does not repair the file.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
