# `Amp plugin`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/amp-plugin/pdd-kit.md) · [Invariants](../../../plans/apps/amp-plugin/pdd-kit.md#invariants)

[Current implementation](../../../apps/amp-plugin/.plugin-root/index.ts) · [`pddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/amp-plugin/.plugin-root/index.ts#L67)

## Evidence

Amp uses the shared search implementation and its own skill discovery.

## Proof strategy

Record the tool and skill registrations and compare the calls with those of the other adapters.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The host provides the working directory for a tool call.

[PDD Kit terms](../../../plans/glossary.md)

Related operations: [`pdd-kit-atomic`](../atomic-extension/pdd-kit.md).
