# `progressDisplay`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/progress-display.md) · [Invariants](../../../../../plans/packages/core/progress/view/progress-display.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`progressDisplay` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L137)

## Evidence

passiveSnapshot uses completionDelay on the last history entry. The timer schedules a new read, not a blind clear that could hide a newer plan.

## Proof strategy

Use a controlled clock to compare runs with and without a resize at 4 seconds, checking 4999 and 5000 milliseconds. Restarting the countdown on resize would leave the line visible until second 9.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The deadline uses the local clock and recorded timestamp. Clearing a status is not deletion of the record or proof that CI passed.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
