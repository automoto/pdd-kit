# `pdd-kit tool pulse-csharp trust-gate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-csharp/tools/trust-gate.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-csharp/tools/trust-gate.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts) · [`pulseCsharpTools` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L145)

## Evidence

pulseCsharpTools registers trustGateTool for pulse-csharp. Although both Pulse backends share one script body, gateStanding checks membership before comparing file contents.

## Proof strategy

Compare --check before and after explicitly adding pulse-csharp, preserving the file bytes across each check. Sharing the same bundled gate code is not evidence that both commands are enabled.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The check compares the files in the selected folder. A current script elsewhere does not establish that the project's CI uses it.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
