Status: draft

# `bundledSkills` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `amp-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Lists the skill names that the Amp plugin can offer from its own skills folder.
- **Entrypoints:**
  - `bundledSkills`: Lists the skill names that the Amp plugin can offer from its own skills folder.

[Module](__plan__.md) · [Research](../../../research/apps/amp-plugin/bundled-skills.md) · [Proof strategy](../../../research/apps/amp-plugin/bundled-skills.md#proof-strategy) · [Source](../../../apps/amp-plugin/.plugin-root/index.ts)

**Conditions and security:** The plugin uses its own directory rather than the open workspace. It checks that SKILL.md exists, not whether Amp will accept its contents.

**Boundary case:** Given the plugin has just skills/zeta/SKILL.md, skills/alpha/SKILL.md and skills/group/inner/SKILL.md, Amp's plugin calls bundledSkills. The required outcome: the result is alpha followed by zeta, with neither group nor inner.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`bundledSkills`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/amp-plugin/.plugin-root/index.ts#L14)

- **Description:** Lists the skill names that the Amp plugin can offer from its own skills folder.

### Invariants

<details>
<summary>The result contains the sorted names of immediate child directories with a SKILL.md entry, not paths or nested skill names.</summary>

```mermaid
flowchart LR
    before["the plugin has just skills/zeta/SKILL.md, skills/alpha/SKILL.md and skills/group/inner/SKILL.md"] --> call["Amp&#x27;s plugin calls bundledSkills"] --> result["the result is alpha followed by zeta, with neither group nor inner"]
```

**Caption:** The result contains the sorted names of immediate child directories with a SKILL.md entry, not paths or nested skill names.

**Tests**

<details>
<summary>Scenario: the result is alpha followed by zeta, with neither group nor inner</summary>

```gherkin
@integration @planned
Scenario: the result is alpha followed by zeta, with neither group nor inner
  Given the plugin has just skills/zeta/SKILL.md, skills/alpha/SKILL.md and skills/group/inner/SKILL.md
  When Amp's plugin calls bundledSkills
  Then the result is alpha followed by zeta, with neither group nor inner
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
