# `pdd-kit tool pulse-c survey`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-c/tools/survey.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-c/tools/survey.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-c/tools.ts) · [`surveyTool` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L41)

## Evidence

survey groups severity-1 messages starting with '(internal' as later errors. surveyTool lists those errors separately if PAL reported no direct refusal.

## Proof strategy

Compare an internal array-type diagnostic with a block-scope static storage refusal at the same line. Reject treating every severity-1 diagnostic as a reason to rewrite the unit.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A survey reports translation limits, not proof success. A type error may still require an annotation before verification can succeed.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
