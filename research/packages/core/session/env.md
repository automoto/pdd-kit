# `pdd-kit tool env`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/core/session/env.md) · [Invariants](../../../../plans/packages/core/session/env.md#invariants)

[Current implementation](../../../../packages/core/src/session.ts) · [`formatSessionEnvironment` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/session.ts#L270)

## Evidence

The formatter quotes shell words, but PATH still treats a colon as a separator on Unix.

## Proof strategy

Evaluate the generated text in an isolated shell and compare PATH entries with the ordered input.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** Only trusted tool locations should supply executable commands.

[PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`sessionEnvironment`](session-environment.md).
