# `Gemini CLI /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/gemini/commands/pdd-status.md) · [Invariants](../../../../plans/apps/gemini/commands/pdd-status.md#invariants)

[Current implementation](../../../../apps/gemini/.plugin-root/commands/pdd-status.toml) · [`pdd-status` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/gemini/.plugin-root/commands/pdd-status.toml#L1)

## Evidence

The Gemini CLI instructions select progress show for an empty argument or links. A numeric selection uses progress open.

## Proof strategy

Exercise an empty argument, links and 3. Compare the response with the corresponding CLI output. Check the host separately: a prompt cannot enforce faithful execution.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The prompt directs the host to return the output unchanged. A failed or empty result gets one plain line.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit tool progress show`](../../../packages/core/progress/progress-cli/show.md), [`pdd-kit tool progress open`](../../../packages/core/progress/progress-cli/open.md).
