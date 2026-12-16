# `pdd-kit tool progress show`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/show.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/show.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`show` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L280) (before the operation path migration)

## Evidence

readProgress supplies an empty record only for a missing file. The JSON branch uses focusPlan for percent and adds opens only when --links is present.

## Proof strategy

Compare JSON for a missing record, a declared but unstarted plan and a malformed record. Returning 0 percent for every empty case would confuse no plan with a plan at its start.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The display reads local state, not a proof result. An unreadable record causes an error rather than a fresh record.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
