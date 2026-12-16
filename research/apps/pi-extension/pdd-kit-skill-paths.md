# `pddKitSkillPaths`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/pi-extension/pdd-kit-skill-paths.md) · [Invariants](../../../plans/apps/pi-extension/pdd-kit-skill-paths.md#invariants)

[Current implementation](../../../apps/pi-extension/index.ts) · [`pddKitSkillPaths` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L34)

## Evidence

Pi's resources_discover handler forwards these paths. skillsRoot prefers the packaged skills directory and uses the checkout's core skills only if the packaged directory is absent.

## Proof strategy

Vary the subset of shared skill files and compare returned folder names with the bundle minus that subset. Offering both copies would leave Pi to pick one and warn.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The filter trusts the supplied home and checks path existence, not the contents, version or author of the shared skill.

[PDD Kit terms](../../../plans/glossary.md)
