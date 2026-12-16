# `pdd-kit tool tla tlc`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/tla/tools/tlc.md) · [Invariants](../../../../../../plans/packages/core/backends/tla/tools/tlc.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/tla/tools.ts) · [`tlc` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tla/tools.ts#L44)

## Evidence

parseTlcOutput combines the configuration with the forwarded options. seenOf applies -deadlock before computing the checks-nothing gap, and tlc returns 0 only for a pass.

## Proof strategy

Hold a clean TLC transcript fixed and vary -deadlock and the presence of an invariant. Only disabling the sole check should lose the pass; trusting TLC exit 0 alone misses this case.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/tla/tools/tlc.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** A pass concerns only the model under the selected constants and constraints. It does not prove that production code implements that model.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
