# `pdd-kit-pi`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/pi-extension/pdd-kit.md) · [Invariants](../../../plans/apps/pi-extension/pdd-kit.md#invariants)

[Current implementation](../../../apps/pi-extension/index.ts) · [`pddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L48)

## Evidence

The extension delegates search to the shared core instead of parsing files in the host.

## Proof strategy

Capture calls with a minimal Pi host and compare the registered schema with the core tool.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The host owns the session directory and cancellation signal.

[PDD Kit terms](../../../plans/glossary.md)

Related operations: [`pdd-kit-atomic`](../atomic-extension/pdd-kit.md).
