# `pdd-kit tool verus trust-gate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/verus/tools/trust-gate.md) · [Invariants](../../../../../../plans/packages/core/backends/verus/tools/trust-gate.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/verus/tools.ts) · [`verusTools` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L279)

## Evidence

verusTools registers trustGateTool for verus. The shared gateStanding rule distinguishes leftover from current, and writeThrough returns retirement advice rather than removing a file.

## Proof strategy

Compare an old generated file, a copy with a changed middle and an unrelated same-name script. Require refusal for the first two only; deleting by filename would discard local checks.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The legacy file is recognized by its opening and final call. The command cannot tell whether the project added checks or still invokes that file in CI.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
