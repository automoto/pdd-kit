# `OpenCode /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/opencode-plugin/tui-plugin/status-dialog.md) · [Invariants](../../../../plans/apps/opencode-plugin/tui-plugin/status-dialog.md#invariants)

[Current implementation](../../../../apps/opencode-plugin/tui-plugin.ts) · [`registerStatusDialog` at the reference revision](https://github.com/githubnext/pdd-kit/blob/228bfb7f25b4eb5d916f45c5f01527d947b6c390/apps/opencode-plugin/tui-plugin.ts#L61-L119)

## Evidence

The original plan singles out this case: Confirm a card to return to the list.

## Proof strategy

Complete a pending read after dismissal, then after disposal. Compare the actual dialog calls with the selected key, not just the last successful lookup.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only the current card may display a chat reply. Closing the dialog must stop later reads from reopening it.

[Status Panel scope and limits](../../../panel-selection.md) · [StatusPanel correspondence](../../../preview-ownership-model.md) · [Status Panel terms](../../../../plans/panel-glossary.md)

Related operations: [`progressPanel`](../../../packages/core/progress/view/progress-panel.md), [`Atomic /pdd-status`](../../atomic-extension/pdd-status.md).

## Evidence from the former /pdd-graph plans

From the former status-panel plan's fourth entrypoint and the former pdd-graph plan's third.
