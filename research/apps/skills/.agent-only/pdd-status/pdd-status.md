# `pdd-status`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/apps/skills/.agent-only/pdd-status/pdd-status.md) · [Invariants](../../../../../plans/apps/skills/.agent-only/pdd-status/pdd-status.md#invariants)

[Current implementation](../../../../../apps/skills/.agent-only/pdd-status/SKILL.md) · [`pdd-status` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/skills/.agent-only/pdd-status/SKILL.md#L2)

## Evidence

The Codex, Copilot CLI and Kiro CLI instructions select progress show for an empty argument or links. A numeric selection uses progress open.

## Proof strategy

Exercise an empty argument, links and 3. Compare the response with the corresponding CLI output. Check the host separately: a prompt cannot enforce faithful execution.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The prompt directs the host to return the output unchanged. A failed or empty result gets one plain line. Codex invokes `$pdd-status`, Copilot CLI uses `/pdd-kit:pdd-status` without its experimental extension, and Kiro CLI uses `/pdd-status`.

[PDD Kit terms](../../../../../plans/glossary.md)

Related operations: [`pdd-kit tool progress show`](../../../../packages/core/progress/progress-cli/show.md), [`pdd-kit tool progress open`](../../../../packages/core/progress/progress-cli/open.md), [`Copilot CLI /pdd-status`](../../../copilot/com.github.copilot/extensions/pdd-status/pdd-status.md).
