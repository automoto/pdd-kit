# `pdd-kit tool gobra trust-gate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/gobra/tools/trust-gate.md) · [Invariants](../../../../../../plans/packages/core/backends/gobra/tools/trust-gate.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/gobra/tools.ts)

## Evidence

`trustGateTool("gobra")` delegates to `writeTrustGate`, which merges `gobra` into the served backend set through `gate-file-rules.ts` and writes `.github/pdd-kit/trust-gate.mjs` through a bound `containedWrites` handle.

## Proof strategy

Verify in `trust-gate.test.ts` that writing every subset of gate backends in any order produces identical files, passes `node --check`, and passes `--check` only for served backends.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The committed script runs in CI with Node.js alone and reads repository files by path without loading PDD Kit's native addon.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
