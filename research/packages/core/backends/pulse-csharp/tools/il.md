# `pdd-kit tool pulse-csharp il`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-csharp/tools/il.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-csharp/tools/il.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts) · [`il` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L102)

## Evidence

il joins ilCallees with palDefinedIn. The scratch build forces TRACE, while the second check reads each project's evaluated DefineConstants for both configurations.

## Proof strategy

Keep the source fixed and move PAL between Debug and Release, then replace it with PAL_TEST. Only the exact token in the selected configuration should be flagged; a substring search would misfire.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The IL comes from a scratch library, not the project's deployed assembly. Nearby projects are evaluated separately by MSBuild with their selected SDKs.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
