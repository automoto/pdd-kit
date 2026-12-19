# `Atomic /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/atomic-extension/pdd-status.md) · [Invariants](../../../plans/apps/atomic-extension/pdd-status.md#invariants)

[Current implementation](../../../apps/atomic-extension/index.ts) · [`pddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/apps/atomic-extension/index.ts#L79-L96)

## Evidence

The original plan singles out this case: No terminal interface.

## Proof strategy

Invoke the command with and without a terminal host. Record overlay calls and verify selection, dismissal and cleanup using the shared panel.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only a terminal interface can host the overlay. Print mode opens nothing.

[Status Panel scope and limits](../../panel-selection.md) · [StatusPanel correspondence](../../preview-ownership-model.md) · [Status Panel terms](../../../plans/panel-glossary.md)

Related operations: [`Pi /pdd-status`](../pi-extension/pdd-status.md), [`progressPanel`](../../packages/core/progress/view/progress-panel.md), [`OpenCode /pdd-status`](../opencode-plugin/tui-plugin/status-dialog.md).

## Source revisions

- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/apps/atomic-extension/index.ts#L79-L96) in `apps/atomic-extension/index.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/apps/pi-extension/index.ts#L81-L97) in `apps/pi-extension/index.ts`

## Evidence from the former /pdd-graph plans

The former status-panel plan's second entrypoint and the former pdd-graph plan's second entrypoint covered both commands; their invariants are here and on the other host's page. The replay now covers both commands on both hosts: 126 traces agree.
