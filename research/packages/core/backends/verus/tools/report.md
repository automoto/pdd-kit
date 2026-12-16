# `pdd-kit tool verus report`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/verus/tools/report.md) · [Invariants](../../../../../../plans/packages/core/backends/verus/tools/report.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/verus/tools.ts) · [`report` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L123)

## Evidence

describeResults collects the function breakdown across modules in each JSON result. functionResults combines repeated successes with logical AND before display.

## Proof strategy

Permute repeated successes and failures for two names and compare each printed verdict with the set of names having a failure. A last-result rule misses a failure followed by success.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/verus/tools/report.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The report relies on Cargo and Verus output. A successful CLI exit indicates a report was produced, not that every function was verified.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
