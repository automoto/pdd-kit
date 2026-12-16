# `pddKit.setup`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/apps/opencode-plugin/server/setup.md) · [Invariants](../../../../plans/apps/opencode-plugin/server/setup.md#invariants)

[Current implementation](../../../../apps/opencode-plugin/server.ts) · [`setup` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/server.ts#L38)

## Evidence

The package root exports server.ts for OpenCode 2. The skill and MCP transforms check get before adding entries; the tool and create.before shell hook are separate registrations.

## Proof strategy

Generate subsets of installed skill names and both server states. Compare the final registry with one that fills only missing names. Unconditional replacement would silently switch a configured server.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The host supplies the existing entries and project directory. Keeping a user-selected server does not verify its identity or contents.

[PDD Kit terms](../../../../plans/glossary.md)
