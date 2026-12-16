# `bundledSkills`: evidence and limits

[Module](__research__.md) · [Plan](../../../plans/apps/amp-plugin/bundled-skills.md) · [Invariants](../../../plans/apps/amp-plugin/bundled-skills.md#invariants)

[Current implementation](../../../apps/amp-plugin/.plugin-root/index.ts) · [`bundledSkills` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/amp-plugin/.plugin-root/index.ts#L14)

## Evidence

bundledSkills reads directory entries relative to the plugin module, filters and sorts their names. The registration loop adds the skills/ prefix itself.

## Proof strategy

Permute directory creation order and add nested skills, loose files and empty folders. Compare against the two expected names. A recursive scan would incorrectly register inner.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The plugin uses its own directory rather than the open workspace. It checks that SKILL.md exists, not whether Amp will accept its contents.

[PDD Kit terms](../../../plans/glossary.md)
