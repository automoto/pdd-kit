# `pddKitSkillPaths`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/atomic-extension/pdd-kit-skill-paths.md) · [Invariants](../../../plans/apps/atomic-extension/pdd-kit-skill-paths.md#invariants)

[Current implementation](../../../apps/atomic-extension/index.ts) · [`pddKitSkillPaths` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/atomic-extension/index.ts#L34)

## Evidence

Atomic would load both copies. The resources_discover hook uses a filter on the shared SKILL.md path and returns the matching bundle directories, not the files.

## Proof strategy

Compare discovery for a missing directory, an empty directory and one containing an empty SKILL.md. Checking only the directory would hide a working skill after an incomplete install.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The function checks for SKILL.md at the shared path but does not validate its text. Even an empty file there suppresses the bundled copy.

[PDD Kit terms](../../../plans/glossary.md)
