# `completionDelay`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/completion-delay/completion-delay.md) · [Invariants](../../../../../plans/packages/core/progress/completion-delay/completion-delay.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/completion-delay.ts) · [`completionDelay` at the reference revision](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

## Evidence

Lets a completed bar disappear without deleting the record. Lean checks the delay, not the timer or the agent.

## Proof strategy

Check elapsed times just below, at and above five seconds. Move the clock back and compare the clamped delay with the recorded completion time. Timer scheduling remains outside the calculation.

Check the [quoted contracts](../../../../../plans/packages/core/progress/completion-delay/completion-delay.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Expire only the passive display, not history. The latest recorded step must confirm completion.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md)[Definitions and assumptions](../../../../../plans/packages/core/progress/completion-delay/completion-delay.md#glossary)
