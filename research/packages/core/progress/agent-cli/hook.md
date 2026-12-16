# `pdd-kit tool progress hook`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/agent-cli/hook.md) · [Invariants](../../../../../plans/packages/core/progress/agent-cli/hook.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/agent-cli.ts) · [`runAgentProgress` at the reference revision](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69)

## Evidence

The original plan singles out this case: the same blue note needs no save.

## Proof strategy

Race two calls on a fresh note. Compare the replies with the saved line and repeat with a second session. A marker change alone is not a visible change.

Compare each [model property](../../../../../plans/packages/core/progress/agent-cli/hook.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Use the same project, session and agent when comparing messages. A failed save must not announce a change.

[Agent Progress scope and limits](hook-delivery.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [AgentProgress correspondence](hook-delivery-model.md) · [Agent Progress terms](../../../../../plans/packages/core/progress/agent-cli/glossary.md)

Related operations: [`pdd-kit tool progress status-line`](status-line.md).

## Source revisions

- [`runAgentProgress`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-cli.ts#L47-L69) in `packages/core/src/progress/agent-cli.ts`
- [`progressHook`](https://github.com/githubnext/pdd-kit/blob/5ab058bea578aba34579fd2e30480dc9b61317a6/packages/core/src/progress/agent-progress.ts#L205-L213) in `packages/core/src/progress/agent-progress.ts`
