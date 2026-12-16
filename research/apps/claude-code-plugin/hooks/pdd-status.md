# `Claude Code /pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/claude-code-plugin/hooks/pdd-status.md) · [Invariants](../../../../plans/apps/claude-code-plugin/hooks/pdd-status.md#invariants)

[Current implementation](../../../../apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js) · [`register` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/hooks/pdd-status.js#L17)

## Evidence

The command reads the text before attempting to place the pane, so a UI failure need not discard the result.

## Proof strategy

Compare a placed pane, an unplaced pane and a failing pane API. Complete an older width adjustment after a second invocation and check that it cannot overwrite the active view.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only the first argument selects a view. The host passes it as an argument, not as shell text.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit tool progress show`](../../../packages/core/progress/progress-cli/show.md).
