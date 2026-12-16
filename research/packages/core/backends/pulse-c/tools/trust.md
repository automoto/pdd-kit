# `pdd-kit tool pulse-c trust`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-c/tools/trust.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-c/tools/trust.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-c/tools.ts) · [`trust` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L209)

## Evidence

The trust handler selects palTrust through trustTool. palTrust requires a single T in the defining object and collects both strong and weak definitions in other repository objects.

## Proof strategy

Compare an extra object with U push, W push and T push while the proved object retains T push. An undefined reference is not a rival definition; counting only strong definitions would miss W.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/pulse-c/tools/trust.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The account relies on the supplied PAL run, compiler output and repository object symbols. It does not establish what an arbitrary deployment links from outside the repository.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
