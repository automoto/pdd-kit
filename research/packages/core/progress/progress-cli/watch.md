# `pdd-kit tool progress watch`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/watch.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/watch.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`watch` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L391) (before the operation path migration)

## Evidence

watch calls watchRefusal before watchPanel. The refusal names the missing side and gives a noninteractive command.

## Proof strategy

Check all four terminal and pipe combinations against the missingTerminal contract. A check of input alone would send alternate-screen controls down the output pipe.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The panel uses raw keyboard input and terminal control sequences. It checks both streams before changing the terminal mode.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)
