# `planDecisions`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/decisions/plan-decisions.md) · [Invariants](../../../../../plans/packages/core/progress/decisions/plan-decisions.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/decisions.ts) · [`planDecisions` at the reference revision](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/decisions.ts#L57)

## Evidence

The reader now scans only the Decisions section of the operation page. A bullet from a code example or the Summary must not become a chat answer.

## Proof strategy

Generate plan pages with matching answered bullets before, inside and after the section, then compare against the ordered in-section items. Parsing every bullet on the page would admit Currency.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The reader validates the operation key. Listing answers does not open a chat. A stored reference does not establish that the chat is available.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [ChatLinks correspondence](../reference-order-model.md) · [PDD Kit terms](../../../../../plans/glossary.md)
