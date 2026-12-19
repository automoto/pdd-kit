# `progressPanel`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/progress-panel.md) · [Invariants](../../../../../plans/packages/core/progress/view/progress-panel.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`progressPanel` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L250-L352)

## Evidence

The original plan singles out this case: A step appears above the selected answer.

Opening the same step twice starts two file-list requests. Only the current opening's latest request may update the files or their evidence. A refresh keeps the selected file by path and anchor if it survives. An editor command uses the file and line visible at the keypress, even if the user presses Esc before the editor starts.

The [file preview model](../../../../../packages/core/src/progress/FilePreview.model/FilePreview.tla) explores two steps, three list requests, two file reads and one editor keypress. It covers refreshes, failed reads, late replies and disposal. The [replay](../../../../../packages/core/src/progress/FilePreview.model/crosscheck/replay.mjs) controls when real reads return and compares the panel and editor arguments after each event. The model assumes a fixed anchor per path. It does not cover chat, layout, switching projects or the editor process.

## Proof strategy

Interleave two opens, a reload and completions in both orders. Compare row keys, current preview and per-record cache rather than row positions.

Compare each [model property](../../../../../plans/packages/core/progress/view/progress-panel.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Keep a surviving selection. A stale read must not replace a newer preview.

[Status Panel scope and limits](../../../../panel-selection.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [StatusPanel correspondence](../../../../preview-ownership-model.md) · [Status Panel terms](../../../../../plans/panel-glossary.md)

Related operations: [`Atomic /pdd-status`](../../../../apps/atomic-extension/pdd-status.md), [`OpenCode /pdd-status`](../../../../apps/opencode-plugin/tui-plugin/status-dialog.md).
