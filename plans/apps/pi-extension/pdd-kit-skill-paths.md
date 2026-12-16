Status: draft

# `pddKitSkillPaths` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `pi-extension`, `interface`, `behavior` |

# Summary

- **What it does:** Returns the PDD Kit skill directories that Pi should discover alongside shared skills.
- **Entrypoints:**
  - `pddKitSkillPaths`: Returns the PDD Kit skill directories that Pi should discover alongside shared skills.

[Module](__plan__.md) · [Research](../../../research/apps/pi-extension/pdd-kit-skill-paths.md) · [Proof strategy](../../../research/apps/pi-extension/pdd-kit-skill-paths.md#proof-strategy) · [Source](../../../apps/pi-extension/index.ts)

**Conditions and security:** The filter trusts the supplied home and checks path existence, not the contents, version or author of the shared skill.

**Boundary case:** Given the bundle includes pdd-plan and pdd-prove and /home/alex/.agents/skills/pdd-plan/SKILL.md is the only shared skill file, Pi calls pddKitSkillPaths with /home/alex. The required outcome: the returned directories include pdd-prove but not pdd-plan.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`pddKitSkillPaths`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L34)

- **Description:** Returns the PDD Kit skill directories that Pi should discover alongside shared skills.

### Invariants

<details>
<summary>Pi omits a bundled skill if the same directory name under the supplied home's .agents/skills already contains SKILL.md.</summary>

```mermaid
flowchart LR
    before["the bundle includes pdd-plan and pdd-prove and /home/alex/.agents/skills/pdd-plan/SKILL.md is the only shared skill file"] --> call["Pi calls pddKitSkillPaths with /home/alex"] --> result["the returned directories include pdd-prove but not pdd-plan"]
```

**Caption:** Pi omits a bundled skill if the same directory name under the supplied home's .agents/skills already contains SKILL.md.

**Tests**

<details>
<summary>Scenario: the returned directories include pdd-prove but not pdd-plan</summary>

```gherkin
@integration @planned
Scenario: the returned directories include pdd-prove but not pdd-plan
  Given the bundle includes pdd-plan and pdd-prove and /home/alex/.agents/skills/pdd-plan/SKILL.md is the only shared skill file
  When Pi calls pddKitSkillPaths with /home/alex
  Then the returned directories include pdd-prove but not pdd-plan
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
