# `pdd-kit tool <backend> ready`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/tool-cli/ready.md) · [Invariants](../../../../../plans/packages/core/backends/tool-cli/ready.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/tool-cli.ts) · [`runReadyCheck` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tool-cli.ts#L273)

## Evidence

runReadyCheck forwards both streams and maps every exit other than zero to 1. backendGate requires both exit 0 and a receipt before it selects ready.

## Proof strategy

Vary the ready program's exit across 0, 1, 7 and 125 in a project that records progress. Check the streams and setup step, not just whether the program started.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The readiness check is backend-specific. Verus inspects installed files and crate metadata. LemmaScript builds Lake packages. A pass is not a proof verdict.

[PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](run-tool.md).
