# `installSummary`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/setup/install-summary/install-summary.md) · [Invariants](../../../../plans/packages/setup/install-summary/install-summary.md#invariants)

[Current implementation](../../../../packages/setup/src/install-summary.ts) · [`installSummary` at the reference revision](https://github.com/githubnext/pdd-kit/blob/5ae2531956aa3e66903f0b5d93e4027dae35b364/packages/setup/src/install-summary.ts#L1-L7)

## Evidence

Names configured agents and suggests a first prompt, or explains how to set up an agent. Lean checks the message, not the caller.

## Proof strategy

Generate zero through three actions. Compare names and prompt order with actual setup output, including a failed agent. The message function cannot validate discovery.

Check the [quoted contracts](../../../../plans/packages/setup/install-summary/install-summary.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Use only configured agents and the actions supplied for them. The summary does not establish installation success.

[Definitions and assumptions](../../../../plans/packages/setup/install-summary/install-summary.md#glossary)
