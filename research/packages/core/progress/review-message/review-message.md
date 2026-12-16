# `reviewMessage`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/review-message/review-message.md) · [Invariants](../../../../../plans/packages/core/progress/review-message/review-message.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/review-message.ts) · [`reviewMessage` at the reference revision](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/review-message.ts#L1-L4)

## Evidence

Shows the phase during questions and asks for approval only when the plan is ready. Lean checks the message, not the caller.

## Proof strategy

Check both steps against the literal messages and vary the operation path. Compare the displayed location with the selected file. A renderer cannot establish that approval happened.

Check the [quoted contracts](../../../../../plans/packages/core/progress/review-message/review-message.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Ask for approval only at readiness. Rendering a question is not authorization to prove.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md)[Definitions and assumptions](../../../../../plans/packages/core/progress/review-message/review-message.md#glossary)
