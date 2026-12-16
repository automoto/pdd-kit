# `pdd-kit tool progress ref`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/ref.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/ref.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`ref` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L242) (before the operation path migration)

## Evidence

ref calls chatPlaceHere and chatLink without opening the progress record. sessionClaims filters the IDs before URL encoding, so making a reference does not advance a step.

## Proof strategy

Decode the output for pairs of IDs with a slash, a leading dot or lengths of 128 and 129. Merely escaping ../other would still leave an unsafe ID after decoding.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Environment values are claims, not proof that the chat exists. The reference can expose session IDs to anyone who sees the output.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [PDD Kit terms](../../../../../plans/glossary.md)
