# `selectSpotFiles`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md) · [Invariants](../../../../../../plans/packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/lemmascript/spot-file-rules.ts) · [`selectSpotFiles` at the reference revision](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L15-L56)

## Evidence

The original plan singles out this case: a marked beside file qualifies.

## Proof strategy

Generate duplicate paths with changing presence and marker flags. Compare membership and uniqueness with a set and first occurrence order with the previous implementation.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Select present unit paths and eligible neighboring tests once, including negative-only files.

[LemmaScript test file selection scope and limits](../../../../../test-selection.md) · [LemmaScript test file selection terms](../../../../../../plans/test-selection-glossary.md)

Related operations: [`LemmaScript check and prove`](../generate-and-build.md), [`CI source check`](../../../../../.github/scripts/unit-sources/unchecked-sources.md), [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
