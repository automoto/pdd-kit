# `progressDisplay`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/progress-display.md) · [Invariants](../../../../../plans/packages/core/progress/view/progress-display.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`progressDisplay` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L137)

## Evidence

passiveSnapshot uses completionDelay on the last history entry. The timer schedules a new read, not a blind clear that could hide a newer plan.

A file watcher only knows the path it started with. A missing progress file can mean a clean project, not a rename. The live display compares the project directory's device and file identifiers on refresh. It asks for a reload if the folder is unavailable or has changed identity. Only a host-supplied path redirects the display. The record still identifies plans by their relative keys.

## Proof strategy

Use a controlled clock to compare runs with and without a resize at 4 seconds, checking 4999 and 5000 milliseconds. Restarting the countdown on resize would leave the line visible until second 9.

[Display tests](../../../../../packages/core/test/progress-render.test.ts) move a project while idle, put a different record at its old path, and supply the new path. They check the reload instruction and the next update from the new location. Removing the record alone should instead clear the line. These tests rely on filesystem identifiers and notifications. They don't prove event delivery or the absence of a concurrent directory change during a read.

**Trust boundary:** The deadline uses the local clock and recorded timestamp. Clearing a status is not deletion of the record or proof that CI passed.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
