# `panelChecklist`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/panel-checklist.md) · [Invariants](../../../../../plans/packages/core/progress/view/panel-checklist.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`panelChecklist` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L245)

## Evidence

checklistRows builds a step target from entries and key, then looks up a place separately. OpenCode turns these targets into dialog choices.

## Proof strategy

Generate histories with and without chat places, keeping the key fixed. Compare open keys and link labels separately. Requiring a chat to open a step would hide older entries.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Unrecorded steps also get rows. A row opens only with a key and defined entries. A chat label indicates a stored place, not a verified marker.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
