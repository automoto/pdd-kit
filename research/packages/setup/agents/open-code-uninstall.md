# `OpenCode.uninstall`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/setup/agents/open-code-uninstall.md) · [Invariants](../../../../plans/packages/setup/agents/open-code-uninstall.md#invariants)

[Current implementation](../../../../packages/setup/src/agents.ts) · [`uninstall` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/setup/src/agents.ts#L621-L627)

## Evidence

The eligibility model checks removal and installation together. It checks the extra list only for removal. [Shared cases](../../../../plans/packages/setup/agents/install-opencode.md#invariants).

Removal checks cli.json as well as the two installation files.

## Proof strategy

Compare the three files before and after each failed validation. Check that install does not need the extra removal list.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** A broken link is not an absent settings file.

[StatusLineEligibility correspondence](../settings-checks-model.md) · [PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`OpenCode.install`](install-opencode.md).
