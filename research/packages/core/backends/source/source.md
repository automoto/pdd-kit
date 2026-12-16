# `pdd-kit tool <backend> source`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/source/source.md) · [Invariants](../../../../../plans/packages/core/backends/source/source.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/source.ts) · [`sourceTool` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/source.ts#L156)

## Evidence

sourceTool returns the list before calling pinnedToolHome. The TLA+ source table places tla2tools first and Apalache second, so the list includes more than the default. For Lean, the source resolver separates a release tag from the toolchain repository name.

## Proof strategy

Run the list operation with Git absent and with a recording Git executable. Compare the names and require zero checkout calls; fetching the default source first would fail offline.

Check the [quoted contracts](../../../../../plans/packages/core/backends/source/source.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** A cached checkout is identified by its detached HEAD and origin, not by a check of every working file. A listing does not verify local source contents.

[PDD Kit scope and limits](../../../../verification-scope.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).
