# `session-env.mjs`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/claude-code-plugin/scripts/session-env.md) · [Invariants](../../../../plans/apps/claude-code-plugin/scripts/session-env.md#invariants)

[Current implementation](../../../../apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs) · [`writeSessionEnvironment` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs#L15)

## Evidence

The hook checks the last character before writing the output.

## Proof strategy

Use empty, terminated and unterminated files and compare the exact prefix after each append.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only a successful command supplies shell text.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit-atomic`](../../atomic-extension/pdd-kit.md).
