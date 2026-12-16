# `pdd-kit tool pulse-csharp trust`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/packages/core/backends/pulse-csharp/tools/trust.md) · [Invariants](../../../../../../plans/packages/core/backends/pulse-csharp/tools/trust.md#invariants)

[Current implementation](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts) · [`trust` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L142)

## Evidence

The trust handler routes to palcsTrust, which refuses PALCS0900 and PALCS0902 by code before the ordinary error-severity check.

## Proof strategy

Vary the comment and diagnostic severity for PALCS0902 and PALCS0900. Require rejection in every case; an error-only filter would let both warnings through.

Check the [quoted contracts](../../../../../../plans/packages/core/backends/pulse-csharp/tools/trust.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** The gate relies on the supplied translation artifacts, F* messages and project evaluation. A comment can explain permitted assumptions but cannot turn Pal.Assume into a proof.

[PDD Kit scope and limits](../../../../../verification-scope.md) · [PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).
