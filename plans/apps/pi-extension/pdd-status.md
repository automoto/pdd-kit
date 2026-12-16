Status: draft

# `Pi /pdd-status` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `pi-extension`, `interface`, `behavior` |

# Summary

- **What it does:** Opens the progress panel in an interactive Pi session.
- **Entrypoints:**
  - `Pi /pdd-status` → `pddKit`: Opens the progress panel in an interactive Pi session.

[Module](__plan__.md) · [Research](../../../research/apps/pi-extension/pdd-status.md) · [Proof strategy](../../../research/apps/pi-extension/pdd-status.md#proof-strategy) · [Source](../../../apps/pi-extension/index.ts)

[StatusPanel correspondence](../../../research/preview-ownership-model.md)

**Conditions and security:** Host capabilities determine whether the UI can open.

**Boundary case:** Given a Pi session in print mode, the user invokes /pdd-status. The required outcome: no overlay opens.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`Atomic /pdd-status`](../atomic-extension/pdd-status.md).

## Decisions

The shared host tests passed for both Atomic and Pi, including print mode. The proposed example here is a separate test of Pi. [Shared cases](../atomic-extension/pdd-status.md#invariants).

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `Pi /pdd-status` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L48)

- **Description:** Opens the progress panel in an interactive Pi session.

### Invariants

<details>
<summary>A session without a terminal interface opens no overlay.</summary>

```mermaid
flowchart LR
    before["a Pi session in print mode"] --> call["the user invokes /pdd-status"] --> result["no overlay opens"]
```

**Caption:** A session without a terminal interface opens no overlay.

**Tests**

<details>
<summary>Scenario: no overlay opens</summary>

```gherkin
@integration @planned
Scenario: no overlay opens
  Given a Pi session in print mode
  When the user invokes /pdd-status
  Then no overlay opens
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
