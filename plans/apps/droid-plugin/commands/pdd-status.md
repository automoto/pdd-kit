Status: draft

# `Droid /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `droid-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Shows the checklist, its numbered links or the selected recording.
- **Entrypoints:**
  - `Droid /pdd-status` → `pdd-status`: Shows the checklist, its numbered links or the selected recording.

[Module](__plan__.md) · [Research](../../../../research/apps/droid-plugin/commands/pdd-status.md) · [Proof strategy](../../../../research/apps/droid-plugin/commands/pdd-status.md#proof-strategy) · [Source](../../../../apps/droid-plugin/.plugin-root/commands/pdd-status.md)

**Conditions and security:** The prompt directs the host to return the output unchanged. A failed or empty result gets one plain line.

**Boundary case:** Given recording 3 exists in the project, the user requests pdd-status 3. The required outcome: the response reproduces the output of pdd-kit tool progress open 3.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool progress show`](../../../packages/core/progress/progress-cli/show.md), [`pdd-kit tool progress open`](../../../packages/core/progress/progress-cli/open.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `Droid /pdd-status` → [`pdd-status`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/droid-plugin/.plugin-root/commands/pdd-status.md#L1)

- **Description:** Shows the checklist, its numbered links or the selected recording.

### Invariants

<details>
<summary>A number opens one recording instead of printing the whole checklist.</summary>

```mermaid
flowchart LR
    before["recording 3 exists in the project"] --> call["the user requests pdd-status 3"] --> result["the response reproduces the output of pdd-kit tool progress open 3"]
```

**Caption:** A number opens one recording instead of printing the whole checklist.

**Tests**

<details>
<summary>Scenario: the response reproduces the output of pdd-kit tool progress open 3</summary>

```gherkin
@integration @planned
Scenario: the response reproduces the output of pdd-kit tool progress open 3
  Given recording 3 exists in the project
  When the user requests pdd-status 3
  Then the response reproduces the output of pdd-kit tool progress open 3
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
