# `@githubnext/pdd-kit-opencode/tui`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/opencode-plugin/tui/tui.md) · [Invariants](../../../../plans/apps/opencode-plugin/tui/tui.md#invariants)

[Current implementation](../../../../apps/opencode-plugin/tui.tsx) · [`pddKitTui` implementation](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/tui-plugin.ts#L310)

## Evidence

The ./tui export calls pddKitTui from tui-plugin.ts. Its tui and setup hooks use separate views for home and session, and followProgress checks the space for each on resize.

## Proof strategy

Resize across 84 and 85 columns in OpenCode 2 and compare the two locations separately. Using terminal width instead of free space would draw over the session key hints.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The host reports the width and project directory. Hiding the line is a display choice and does not erase the local record.

[PDD Kit terms](../../../../plans/glossary.md)
