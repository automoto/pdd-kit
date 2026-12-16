Status: draft

# `pddKit.setup` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `opencode-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Registers the search tool, bundled skills, pldb server and shell environment hook in OpenCode 2.
- **Entrypoints:**
  - `pddKit.setup` → `setup`: Registers the search tool, bundled skills, pldb server and shell environment hook in OpenCode 2.

[Module](__plan__.md) · [Research](../../../../research/apps/opencode-plugin/server/setup.md) · [Proof strategy](../../../../research/apps/opencode-plugin/server/setup.md#proof-strategy) · [Source](../../../../apps/opencode-plugin/server.ts)

**Conditions and security:** The host supplies the existing entries and project directory. Keeping a user-selected server does not verify its identity or contents.

**Boundary case:** Given OpenCode 2 has a custom pdd-plan skill and a local pldb server but no pdd-prove skill, the host calls pddKit.setup for /work/a. The required outcome: the custom pdd-plan and local pldb entries remain unchanged and the bundled pdd-prove skill is added.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pddKit.setup` → [`setup`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/opencode-plugin/server.ts#L38)

- **Description:** Registers the search tool, bundled skills, pldb server and shell environment hook in OpenCode 2.

### Invariants

<details>
<summary>OpenCode 2 setup keeps an existing skill or pldb server when the host already returns an entry for that name.</summary>

```mermaid
flowchart LR
    before["OpenCode 2 has a custom pdd-plan skill and a local pldb server but no pdd-prove skill"] --> call["the host calls pddKit.setup for /work/a"] --> result["the custom pdd-plan and local pldb entries remain unchanged and the bundled pdd-prove skill is added"]
```

**Caption:** OpenCode 2 setup keeps an existing skill or pldb server when the host already returns an entry for that name.

**Tests**

<details>
<summary>Scenario: the custom pdd-plan and local pldb entries remain unchanged and the bundled pdd-prove skill is added</summary>

```gherkin
@integration @planned
Scenario: the custom pdd-plan and local pldb entries remain unchanged and the bundled pdd-prove skill is added
  Given OpenCode 2 has a custom pdd-plan skill and a local pldb server but no pdd-prove skill
  When the host calls pddKit.setup for /work/a
  Then the custom pdd-plan and local pldb entries remain unchanged and the bundled pdd-prove skill is added
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
