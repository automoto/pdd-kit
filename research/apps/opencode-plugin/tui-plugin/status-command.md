# `OpenCode 2 /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/opencode-plugin/tui-plugin/status-command.md) · [Invariants](../../../../plans/apps/opencode-plugin/tui-plugin/status-command.md#invariants)

[Current implementation](../../../../apps/opencode-plugin/tui-plugin.ts) · [`registerStatusCommand` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/tui-plugin.ts#L163)

## Evidence

The global command is pdd-kit.status. Each new dialog aborts its predecessor; a chat reply checks that card's signal, and only a true Back result reopens the list.

## Proof strategy

Delay the first lookup, close its card or choose Back and select a second row, then finish the first lookup. Updating on every completion would put old text over the new selection.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The lookup may read local chat text. Closing the card prevents a late display update, not necessarily completion of the underlying read.

[PDD Kit terms](../../../../plans/glossary.md)
