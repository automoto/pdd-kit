# `pdd-kit tool pulse-c trust-gate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-c/tools/trust-gate.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-c/tools/trust-gate.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-c/tools.ts) · [`pulseCTools` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L212)

## Evidence

pulseCTools registers trustGateTool for pulse-c. The shared stateThrough function takes the union of the served backends and the requested one in a fixed order.

## Proof strategy

Write the two backend gates in both orders and repeat the pulse-c write. Compare the final scripts and both --check results; a last-writer-wins script drops Verus.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The writer rebuilds the script from the recognized backend list. It does not promise to preserve hand edits to the generated script or verify the C project.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
