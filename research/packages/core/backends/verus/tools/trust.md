# `pdd-kit tool verus trust`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/verus/tools/trust.md) · [Invariants](../../../../../../plans/packages/core/backends/verus/tools/trust.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/verus/tools.ts) · [`trust` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L166)

## Evidence

The trust handler checks filesWithExpect before useTrustedVerus and trustAccount. The two modes compare different evidence: source comments or the whole account.

## Proof strategy

Compare both option orders with the committed gate. Repeated --files options are a separate case: the CLI combines them, whereas the committed gate refuses duplicates.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/verus/tools/trust.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The file filter limits inline reason checks, not the whole verification run. A matching trust list records assumptions rather than proving them true.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
