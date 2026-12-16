# `pdd-kit tool lemmascript trust`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/lemmascript/tools/trust.md) · [Invariants](../../../../../../plans/packages/core/backends/lemmascript/tools/trust.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/lemmascript/tools.ts) · [`trust` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/lemmascript/tools.ts#L195)

## Evidence

The LemmaScript trust handler uses trustTool. In trust-kit/main.ts, sameText compares the programs before lemmascriptTrust receives the bundled audit path.

## Proof strategy

Compare an exact copy, a CRLF copy and a copy missing one byte. Only the last should fail the audit argument check; matching the basename alone would accept it.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/lemmascript/tools/trust.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The path is not authority to substitute a different Lean audit. The gate checks its contents and uses the carried program rather than reopening the supplied copy for execution.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
