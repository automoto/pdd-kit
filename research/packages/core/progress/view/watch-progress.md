# `watchProgress`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/watch-progress.md) · [Invariants](../../../../../plans/packages/core/progress/view/watch-progress.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`watchProgress` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L89)

## Evidence

Each subscription wraps the callback in a distinct listener and passes that listener to unwatchFile. The nonpersistent watcher need not keep a process alive.

## Proof strategy

Compare two shared-callback subscriptions after one stops with a single live control subscription. Stop both and change the size again. Removing every listener by path would silence the first change.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Polling reports file metadata changes, not trusted record contents. Several writes between polls may produce only one notification.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
