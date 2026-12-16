# `CI source check`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/.github/scripts/unit-sources/unchecked-sources.md) · [Invariants](../../../../plans/.github/scripts/unit-sources/unchecked-sources.md#invariants)

[Current implementation](../../../../.github/scripts/unit-sources.ts) · [`uncheckedSources` at the reference revision](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L78)

## Evidence

The original plan singles out this case: the source check runs before partitioning.

## Proof strategy

Delete its generated definition from a temporary fixture and compare the missing list with and without a neighboring unit. Keep the fixture exclusions explicit.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Check tracked sources before partitioning CI work. An ungenerated marked test cannot disappear from the inventory.

[LemmaScript test file selection scope and limits](../../../test-selection.md) · [LemmaScript test file selection terms](../../../../plans/test-selection-glossary.md)

Related operations: [`selectSpotFiles`](../../../packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md), [`LemmaScript check and prove`](../../../packages/core/backends/lemmascript/generate-and-build.md).
