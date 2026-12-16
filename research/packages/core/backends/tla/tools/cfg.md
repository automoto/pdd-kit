# `pdd-kit tool tla cfg`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/tla/tools/cfg.md) · [Invariants](../../../../../../plans/packages/core/backends/tla/tools/cfg.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/tla/tools.ts) · [`cfg` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tla/tools.ts#L94)

## Evidence

tlcModelProblems rejects liveness under symmetry even with stated fairness. The cfg handler checks all problems before calling writeFile on the requested path.

## Proof strategy

Cross the presence of a temporal property with the presence of symmetry while keeping a valid safety check. Reject the combination rather than silently dropping the property to make a file.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/tla/tools/cfg.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Validation checks the model description, not the operators in the TLA+ module. The stated fairness is written as a comment, not added to the specification.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
