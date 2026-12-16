# `backendTitles`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/backend-titles.md) · [Invariants](../../../../../plans/packages/core/progress/view/backend-titles.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`backendTitles` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L13)

## Evidence

The Pulse C backend has two commas in its title. registryTitles loads the backend list for setup displays, where the full description would crowd the line.

## Proof strategy

Append arbitrary comma-led descriptions to a short name and check that the mapping stays unchanged. Splitting at the last comma fails for pulse-c.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Titles come from the supplied backends. Trimming spaces does not remove embedded terminal controls or check backend identity.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
