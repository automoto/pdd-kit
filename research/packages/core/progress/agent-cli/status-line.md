# `pdd-kit tool progress status-line`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/agent-cli/status-line.md) · [Invariants](../../../../../plans/packages/core/progress/agent-cli/status-line.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/agent-cli.ts) · [`runAgentProgress` at the reference revision](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69)

## Evidence

The original plan singles out this case: Claude prints both lines in order.

## Proof strategy

Call twice with an unchanged message. Compare ordering with the original command alone and test the no-project case separately for Droid.

Compare each [model property](../../../../../plans/packages/core/progress/agent-cli/status-line.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Render the original line and current project state without advancing hook memory.

[Agent Progress scope and limits](hook-delivery.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [AgentProgress correspondence](hook-delivery-model.md) · [Agent Progress terms](../../../../../plans/packages/core/progress/agent-cli/glossary.md)

Related operations: [`pdd-kit tool progress hook`](hook.md).

## Source revisions

- [`runAgentProgress`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69) in `packages/core/src/progress/agent-cli.ts`
- [`statusLine`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L133-L148) in `packages/core/src/progress/agent-progress.ts`
