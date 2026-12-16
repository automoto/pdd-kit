# `pdd-kit tool tla apalache`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/tla/tools/apalache.md) · [Invariants](../../../../../../plans/packages/core/backends/tla/tools/apalache.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/tla/tools.ts) · [`apalache` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tla/tools.ts#L140)

## Evidence

apalache throws on a start error but returns processFailure and the output tail as text for a completed run. runBackendTool assigns text results exit 0.

## Proof strategy

Compare a checker that exits 1 after printing a trace with one that cannot start. Expect CLI exits 0 and 1 respectively; forwarding every child status would erase that distinction.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** This wrapper does not turn checker output into a proof verdict. A bounded search to length 2 alone says nothing about longer runs.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
