# `Copilot CLI /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../../plans/apps/copilot/com.github.copilot/extensions/pdd-status/pdd-status.md) · [Invariants](../../../../../../plans/apps/copilot/com.github.copilot/extensions/pdd-status/pdd-status.md#invariants)

[Current implementation](../../../../../../apps/copilot/.plugin-root/com.github.copilot/extensions/pdd-status/status.mjs) · [`pddStatus` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/copilot/.plugin-root/com.github.copilot/extensions/pdd-status/status.mjs#L42)

## Evidence

The [picker tests](../../../../../../tests/plugins.test.ts) replace a row while the dialog is open. The extension logs the failure instead of displaying another recording.

## Proof strategy

Replace a row between listing and selection. Check that the number and digest, not just the displayed text, reach the CLI. The fixture exercises the registered handler, not the full host UI.

**Trust boundary:** The digest protects selections from the picker. A direct number opens the current row.

[PDD Kit terms](../../../../../../plans/glossary.md)

Related operations: [`pdd-status`](../../../../skills/.agent-only/pdd-status/pdd-status.md), [`pdd-kit tool progress open`](../../../../../packages/core/progress/progress-cli/open.md), [`pdd-kit tool progress show`](../../../../../packages/core/progress/progress-cli/show.md).
