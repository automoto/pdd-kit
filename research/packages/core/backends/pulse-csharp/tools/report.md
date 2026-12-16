# `pdd-kit tool pulse-csharp report`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-csharp/tools/report.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-csharp/tools/report.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts) · [`report` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L41)

## Evidence

runPalcs reads diagnostics.json independently of the exit code and adds one to the start line. report prints each severity and palcsLine rather than filtering to errors.

## Proof strategy

Feed warning-only results at zero-based lines 0 and 9 and compare the displayed lines with 1 and 10. Filtering on a failing process exit would lose both warnings.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Warnings can represent assumptions such as an admitted method. The report is diagnostic and does not decide whether the Release build matches the verified code.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
