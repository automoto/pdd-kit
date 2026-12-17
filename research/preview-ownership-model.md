# StatusPanel: implementation correspondence

[Module](__research__.md) · [Executable transitions](../packages/core/src/progress/StatusPanel.model/StatusPanel.tla) · [Properties](../packages/core/src/progress/StatusPanel.model/StatusPanelSpec.tla)

Opening a row starts a read for that recording. Completion may update only the matching preview or cache. Finite schedules and synthetic chat data do not cover every host event.

## Trace evidence

[The replay harness](../packages/core/src/progress/StatusPanel.model/crosscheck/replay.mjs) compared implementation behavior with the model on 11 edge cases and 3 generated cases (seed `670`). It reported no disagreements. This checks these traces only, not all executions. The isolated run copied the pinned Java runtime into the harness’s temporary tools directory rather than downloading it.

## Operations

- [`progressPanel`](packages/core/progress/view/progress-panel.md#proof-strategy)
- [`Atomic /pdd-status`](apps/atomic-extension/pdd-status.md#proof-strategy)
- [`Pi /pdd-status`](apps/pi-extension/pdd-status.md#proof-strategy)
- [`OpenCode /pdd-status`](apps/opencode-plugin/tui-plugin/status-dialog.md#proof-strategy)
