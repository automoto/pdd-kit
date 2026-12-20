# `pdd-kit tool gobra report`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/gobra/tools/report.md) · [Invariants](../../../../../../plans/packages/core/backends/gobra/tools/report.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/gobra/tools.ts)

## Evidence

`gobraReport` runs `runGobra` with `--overflow`, `--noassumeInjectivityOnInhale`, `--checkConsistency`, and `--gobraDirectory` in a scratch folder, then formats Gobra error lines, `summarizeStats`, `gobraSoundnessProblems`, `gobraMarkers`, and `gobraEnvironmentNotes`.

## Proof strategy

Feed `summarizeStats` with `trusted`, `abstract`, failed, empty-`viperMembers`, and cleanly verified `stats.json` entries and assert that only non-empty verified callables print `VERIFIED`.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The report is diagnostic and does not check `// TRUSTED:` comments, Go build parity, or refuted SPOTs.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
