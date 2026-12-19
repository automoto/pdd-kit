# `Pi /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/pi-extension/pdd-status.md) · [Invariants](../../../plans/apps/pi-extension/pdd-status.md#invariants)

[Current implementation](../../../apps/pi-extension/index.ts) · [`pddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L48)

## Evidence

The shared host tests passed for both Atomic and Pi, including print mode. The proposed example here is a separate test of Pi. [Shared cases](../../../plans/apps/atomic-extension/pdd-status.md#invariants).

Pi and Atomic share the panel but register commands in separate hosts.

## Proof strategy

Compare print and interactive hosts with identical progress records and count overlay calls.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Host capabilities determine whether the UI can open.

[StatusPanel correspondence](../../preview-ownership-model.md) · [PDD Kit terms](../../../plans/glossary.md)

Related operations: [`Atomic /pdd-status`](../atomic-extension/pdd-status.md).

## Evidence from the former /pdd-graph plans

The former status-panel plan's second entrypoint and the former pdd-graph plan's second entrypoint covered both commands; their invariants are here and on the other host's page. The replay now covers both commands on both hosts: 126 traces agree.
