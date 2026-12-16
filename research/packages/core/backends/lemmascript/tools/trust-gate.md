# `pdd-kit tool lemmascript trust-gate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/lemmascript/tools/trust-gate.md) · [Invariants](../../../../../../plans/packages/core/backends/lemmascript/tools/trust-gate.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/lemmascript/tools.ts) · [`lemmascriptTools` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/lemmascript/tools.ts#L202)

## Evidence

lemmascriptTools registers trustGateTool for lemmascript. The shared committed file set includes both the Lean program and lscLockName whenever the script serves LemmaScript.

## Proof strategy

Remove each of the three generated files in turn and compare check mode with a normal rewrite. A script-only comparison would miss a lost audit or lockfile.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** This checks the committed inputs for CI, not whether CI installed the dependencies or ran Lean.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
