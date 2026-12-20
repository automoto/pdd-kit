# `pdd-kit tool gobra trust`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/gobra/tools/trust.md) · [Invariants](../../../../../../plans/packages/core/backends/gobra/tools/trust.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/gobra/tools.ts)

## Evidence

`gobraTrust` records every input file, member obligation, missing declared function, and refuted SPOT in a single `TrustLedger`, checks `go list -json` via `readGoList`, verifies `go build` and `go test -c` parity, and requires Viper verification failures in `stats.json` for sibling `*_refute_*.go` files.

## Proof strategy

Exercise `gobraTrust` with unit tests covering every soundness hazard, missing or stray `// TRUSTED:` comments, `stats.json` tampering, `go list` drift, positive SPOTs, and refuted SPOTs, plus end-to-end verification against the pinned Gobra jar.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Gobra's soundness rests on the pinned Gobra jar, Viper Silicon, Z3, and the stock Go compiler checked by `go list` and `go build`.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
