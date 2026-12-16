Status: draft

# `pdd-kit tool progress show` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Prints local progress as a status line, checklist or JSON, with optional numbers for opening steps and answers.
- **Entrypoints:**
  - `pdd-kit tool progress show` → `show`: Prints local progress as a status line, checklist or JSON, with optional numbers for opening steps and answers.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/show.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/show.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The display reads local state, not a proof result. An unreadable record causes an error rather than a fresh record.

**Boundary case:** Given the project has no .pdd-kit/state/progress.json, I run pdd-kit tool progress show --format json --links. The required outcome: the command exits 0 with null percent, waitingOn set to nobody and zero rows in opens, and the file remains absent.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool progress show` → [`show`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L280)

- **Description:** Prints local progress as a status line, checklist or JSON, with optional numbers for opening steps and answers.

### Invariants

<details>
<summary>With no progress record, --format json --links reports percent as null, waitingOn as nobody and opens as an empty array.</summary>

```mermaid
flowchart LR
    before["the project has no .pdd-kit/state/progress.json"] --> call["I run pdd-kit tool progress show --format json --links"] --> result["the command exits 0 with null percent, waitingOn set to nobody and zero rows in opens, and the file remains absent"]
```

**Caption:** With no progress record, --format json --links reports percent as null, waitingOn as nobody and opens as an empty array.

**Tests**

<details>
<summary>Scenario: the command exits 0 with null percent, waitingOn set to nobody and zero rows in opens, and the file remains absent</summary>

```gherkin
@integration @planned
Scenario: the command exits 0 with null percent, waitingOn set to nobody and zero rows in opens, and the file remains absent
  Given the project has no .pdd-kit/state/progress.json
  When I run pdd-kit tool progress show --format json --links
  Then the command exits 0 with null percent, waitingOn set to nobody and zero rows in opens, and the file remains absent
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
