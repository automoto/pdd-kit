# `pdd-kit tool pulse-c report`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-c/tools/report.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-c/tools/report.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-c/tools.ts) · [`report` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L86)

## Evidence

After describeFStarOutput, report reads each generated file and calls scanFStarSource even on exit 0. The source scan can reveal an escape missing from the messages.

## Proof strategy

Compare generated modules with and without an admit call while keeping verifier output identical. A reader of verifier messages alone would miss the changed body.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The report exposes possible proof gaps for inspection. Neither a verified module line nor a successful report exit establishes a justified trust account.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
