# `pdd-kit tool <backend> differential`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/spec-quality-tools/differential.md) · [Invariants](../../../../../plans/packages/core/backends/spec-quality-tools/differential.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/spec-quality-tools.ts) · [`differential` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/spec-quality-tools.ts#L1162)

## Evidence

The replay branch compares replayed with caseCount plus edgeCount and writes errors alongside disagreements. Printing a report is not a passing gate verdict. The replay predicates below describe the harness that supplies the report. The command reads its summary rather than invoking those predicates directly.

## Proof strategy

Hold 100 generated and 4 edge cases fixed and try replayed values 100, 103, 104 and 105. Accept only 104; comparing with the generated count alone loses the edge cases.

Check the [quoted contracts](../../../../../plans/packages/core/backends/spec-quality-tools/differential.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The manifest selects executable programs. Replay counts come from the harness's final JSON line, not an independent observation of each trace.

[PDD Kit scope and limits](../../../../verification-scope.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).
