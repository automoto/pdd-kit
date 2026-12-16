# `LemmaScript check and prove`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/lemmascript/generate-and-build.md) · [Invariants](../../../../../plans/packages/core/backends/lemmascript/generate-and-build.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/lemmascript/index.ts) · [`generateAndBuild` at the reference revision](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L205-L249)

## Evidence

The original plan singles out this case: changing the limit makes a wrong claim provable.

## Proof strategy

Keep a refutation beside a unit and remove the last positive example. Compare the generated files and the refusal with the mixed file case.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A file with only a refuted claim must still reach the check.

[LemmaScript test file selection scope and limits](../../../../test-selection.md) · [LemmaScript test file selection terms](../../../../../plans/test-selection-glossary.md)

Related operations: [`selectSpotFiles`](spot-file-rules/select-spot-files.md), [`CI source check`](../../../../.github/scripts/unit-sources/unchecked-sources.md), [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Source revisions

- [`generateAndBuild`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L205-L249) in `packages/core/src/backends/lemmascript/index.ts`
- [`checkStep`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L260-L285) in `packages/core/src/backends/lemmascript/index.ts`
