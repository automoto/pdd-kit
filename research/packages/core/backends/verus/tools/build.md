# `pdd-kit tool verus build`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/verus/tools/build.md) · [Invariants](../../../../../../plans/packages/core/backends/verus/tools/build.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/verus/tools.ts) · [`build` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L215)

## Evidence

build asks readPackages for the dependency graph and inspects target kinds separately from metadata.verus.verify. A plain Rust dependency can still run build code.

## Proof strategy

Vary the dependency's verify flag and build target independently and compare the report to Cargo metadata. A workspace-only list would miss codec entirely.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** This is a diagnostic list, not a safe-build verdict. Its output includes the values of selected environment variables and Cargo settings.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
