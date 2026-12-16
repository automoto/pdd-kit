# `pdd-kit tool <backend> spec-quality`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/spec-quality-tools/spec-quality.md) · [Invariants](../../../../../plans/packages/core/backends/spec-quality-tools/spec-quality.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/spec-quality-tools.ts) · [`gate` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/spec-quality-tools.ts#L1347)

## Evidence

gate passes claims about actual survivors and reviews separately to judgeSpecQuality. The status table assigns pending-review its own exit code, distinct from failure and bad usage.

## Proof strategy

Hold the report fixed and compare an unclaimed survivor, a claim alone, a matching confirmation with evidence and a distinguishing input. Expect exits 1, 3, 0 and 1; never accept self-assertion alone.

Check the [quoted contracts](../../../../../plans/packages/core/backends/spec-quality-tools/spec-quality.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The gate checks report hashes and supplied review decisions. A claim is not proof of equivalence, and the gate does not rerun the reviewer's work.

[PDD Kit scope and limits](../../../../verification-scope.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).
