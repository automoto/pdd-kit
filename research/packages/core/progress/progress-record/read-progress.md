# `readProgress`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-record/read-progress.md) · [Invariants](../../../../../plans/packages/core/progress/progress-record/read-progress.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-record.ts) · [`readProgress` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-record.ts#L104)

## Evidence

readProjectFile distinguishes a missing path from a read failure. parseRecord checks nested records, including active targets, before the data reaches a display.

## Proof strategy

Compare missing, valid empty and malformed files, including a backend containing a separator. Check file bytes before and after. Converting every failure to an empty record would hide invalid data.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The project-file reader rejects a linked progress file and the parser checks backend names used for receipt paths. A well-formed record is still local data, not proof evidence.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
