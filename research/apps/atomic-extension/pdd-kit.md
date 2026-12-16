# `pdd-kit-atomic`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/atomic-extension/pdd-kit.md) · [Invariants](../../../plans/apps/atomic-extension/pdd-kit.md#invariants)

[Current implementation](../../../apps/atomic-extension/index.ts) · [`pddKit` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/atomic-extension/index.ts#L40-L93)

## Evidence

The original plan singles out this case: a session's shell finds the pdd-kit command after session start.

## Proof strategy

Compare extension registration with the other session adapters. Supply duplicate skill names and a relative PATH entry. Check the host’s actual registrations and shell, not only the generated variables.

Check the [quoted contracts](../../../plans/apps/atomic-extension/pdd-kit.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Register tools and skills for the session. A project-local executable must not displace the selected runtime.

[PDD Kit scope and limits](../../verification-scope.md) · [PDD Kit terms](../../../plans/glossary.md)

Related operations: [`pdd-kit-pi`](../pi-extension/pdd-kit.md), [`OpenCode plugin`](../opencode-plugin/pdd-kit.md), [`Amp plugin`](../amp-plugin/pdd-kit.md), [`session-env.mjs`](../claude-code-plugin/scripts/session-env.md), [`pdd-kit-mcp`](../claude-code-plugin/scripts/pdd-kit-mcp.md), [`sessionEnvironment`](../../packages/core/session/session-environment.md).

## Source revisions

- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/atomic-extension/index.ts#L40-L93) in `apps/atomic-extension/index.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/pi-extension/index.ts#L40-L95) in `apps/pi-extension/index.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/opencode-plugin/index.ts#L17-L38) in `apps/opencode-plugin/index.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/amp-plugin/.plugin-root/index.ts#L25-L45) in `apps/amp-plugin/.plugin-root/index.ts`
- [`session-env.mjs`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs#L1-L30) in `apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs`
- [`pdd-kit-mcp`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp#L1-L11) in `apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp`
- [`distinctNames`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L26-L45) in `packages/core/src/agent-variable-rules.ts`
- [`firstSet`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/agent-variable-rules.ts#L47-L62) in `packages/core/src/agent-variable-rules.ts`
