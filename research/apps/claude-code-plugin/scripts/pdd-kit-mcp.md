# `pdd-kit-mcp`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/claude-code-plugin/scripts/pdd-kit-mcp.md) · [Invariants](../../../../plans/apps/claude-code-plugin/scripts/pdd-kit-mcp.md#invariants)

[Current implementation](../../../../apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp) · [`pdd-kit-mcp` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp#L3)

## Evidence

The launcher tests absolute directories in order.

## Proof strategy

Place an executable fixture only in a relative directory and assert its marker is absent.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The shell must not execute a local program from a relative path.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit-atomic`](../../atomic-extension/pdd-kit.md).
