# `progressView`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/progress-view.md) · [Invariants](../../../../../plans/packages/core/progress/view/progress-view.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`progressView` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L32)

## Evidence

progressView passes the result of progressRoot to progressViewAt. That distinction lets a session launched in a package see the shared project record.

## Proof strategy

Compare nested calls in an isolated worktree with progressViewAt on its known root at the same width. A conflicting child record exposes implementations that skip root discovery.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Root selection depends on Git and the process environment. A failed Git lookup can fall back to the working directory, not a verified checkout.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
