# `pdd-kit tool lemmascript report`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/lemmascript/tools/report.md) · [Invariants](../../../../../../plans/packages/core/backends/lemmascript/tools/report.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/lemmascript/tools.ts) · [`report` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/lemmascript/tools.ts#L58)

## Evidence

reportFile calls hasProveCorrect for each extracted name in the selected proof file. The rule distinguishes a complete name from a matching prefix.

## Proof strategy

Vary the next character after clamp. A plain prefix match would incorrectly accept clampy. The boundary check is not a Unicode identifier parser: clampπ still counts for clamp.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/lemmascript/tools/report.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Finding a prove_correct marker is a text check, not a kernel verdict. Even a declaration with an unfinished body can contain that marker.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
