# `pdd-kit tool <backend> mutate`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/spec-quality-tools/mutate.md) · [Invariants](../../../../../plans/packages/core/backends/spec-quality-tools/mutate.md#invariants)

[Current implementation](../../../../../packages/core/src/backends/spec-quality-tools.ts) · [`mutate` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/spec-quality-tools.ts#L569)

## Evidence

outcomeOf delegates to checkOutcome. The report counts unviable results separately, while status 125 on the original files stops the run before any mutant is judged.

## Proof strategy

Keep the baseline passing and vary a mutant's exit over 0, 1, 125 and 128. Expect survived, killed, unviable and error respectively; counting every nonzero exit as a kill inflates the score.

Check the [quoted contracts](../../../../../plans/packages/core/backends/spec-quality-tools/mutate.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

Compare each [model property](../../../../../plans/packages/core/backends/spec-quality-tools/mutate.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** The supplied check executes a command chosen by the caller. Separate project copies keep changes apart but do not sandbox that command.

[PDD Kit scope and limits](../../../../verification-scope.md) · [SpecQualityJobs correspondence](worker-isolation-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).
