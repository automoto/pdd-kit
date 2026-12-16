# `OpenCode plugin`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/opencode-plugin/pdd-kit.md) · [Invariants](../../../plans/apps/opencode-plugin/pdd-kit.md#invariants)

[Current implementation](../../../apps/opencode-plugin/index.ts) · [`pddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/index.ts#L18)

## Evidence

The config callback checks membership before appending and uses the default server only when none is configured.

## Proof strategy

Apply the edit twice and compare the arrays and existing server object by value.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A configured pldb server takes precedence over the default.

[PDD Kit terms](../../../plans/glossary.md)

Related operations: [`pdd-kit-atomic`](../atomic-extension/pdd-kit.md).
