# `pdd-kit tool pulse-c toolchain`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-c/tools/toolchain.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-c/tools/toolchain.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-c/tools.ts) · [`toolchain` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L151)

## Evidence

toolchain resolves fstar.exe and derives the install root from its real path. Its compare helper prints digest mismatches separately from read failures and returns text, not a gate status.

## Proof strategy

Compare an intact installation, a one-byte change and a removed krml file. Expect MATCH, DIFFERENT and MISSING respectively; version text cannot distinguish these cases.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The command runs the selected F* executable for its version before comparing hashes. It is not a pre-execution integrity gate.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
