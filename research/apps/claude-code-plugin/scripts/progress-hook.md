# `progress-hook.mjs`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/claude-code-plugin/scripts/progress-hook.md) · [Invariants](../../../../plans/apps/claude-code-plugin/scripts/progress-hook.md#invariants)

[Current implementation](../../../../apps/claude-code-plugin/.plugin-root/scripts/progress-hook.mjs) · [`runPddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/scripts/progress-hook.mjs#L2)

## Evidence

The Copilot and Gemini copies share the same launcher. It passes stdin through and inspects the status before writing stdout.

## Proof strategy

Compare an absent installation, a nonzero exit and a successful response with identical output bytes.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A missing installation or a failed child must not expose diagnostics as progress.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit tool progress hook`](../../../packages/core/progress/agent-cli/hook.md).
