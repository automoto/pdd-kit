Status: draft

# `pddKitSkillPaths` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `atomic-extension`, `interface`, `behavior` |

# Summary

- **What it does:** Returns PDD Kit skill directories for Atomic without offering copies already installed in the shared skills folder.
- **Entrypoints:**
  - `pddKitSkillPaths`: Returns PDD Kit skill directories for Atomic without offering copies already installed in the shared skills folder.

[Module](__plan__.md) · [Research](../../../research/apps/atomic-extension/pdd-kit-skill-paths.md) · [Proof strategy](../../../research/apps/atomic-extension/pdd-kit-skill-paths.md#proof-strategy) · [Source](../../../apps/atomic-extension/index.ts)

**Conditions and security:** The function checks for SKILL.md at the shared path but does not validate its text. Even an empty file there suppresses the bundled copy.

**Boundary case:** Given the bundle has pdd-plan/SKILL.md and /home/kim/.agents/skills/pdd-plan is empty, Atomic calls pddKitSkillPaths with /home/kim. The required outcome: the result includes the bundled pdd-plan directory, not the empty shared directory.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`pddKitSkillPaths`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/atomic-extension/index.ts#L34)

- **Description:** Returns PDD Kit skill directories for Atomic without offering copies already installed in the shared skills folder.

### Invariants

<details>
<summary>An empty shared skill directory does not hide a bundled skill of the same name from Atomic.</summary>

```mermaid
flowchart LR
    before["the bundle has pdd-plan/SKILL.md and /home/kim/.agents/skills/pdd-plan is empty"] --> call["Atomic calls pddKitSkillPaths with /home/kim"] --> result["the result includes the bundled pdd-plan directory, not the empty shared directory"]
```

**Caption:** An empty shared skill directory does not hide a bundled skill of the same name from Atomic.

**Tests**

<details>
<summary>Scenario: the result includes the bundled pdd-plan directory, not the empty shared directory</summary>

```gherkin
@integration @planned
Scenario: the result includes the bundled pdd-plan directory, not the empty shared directory
  Given the bundle has pdd-plan/SKILL.md and /home/kim/.agents/skills/pdd-plan is empty
  When Atomic calls pddKitSkillPaths with /home/kim
  Then the result includes the bundled pdd-plan directory, not the empty shared directory
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
