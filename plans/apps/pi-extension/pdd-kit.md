Status: draft

# `pdd-kit-pi` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `pi-extension`, `interface`, `behavior` |

# Summary

- **What it does:** Registers PDD Kit for a Pi session.
- **Entrypoints:**
  - `pdd-kit-pi` → `pddKit`: Registers PDD Kit for a Pi session.

[Module](__plan__.md) · [Research](../../../research/apps/pi-extension/pdd-kit.md) · [Proof strategy](../../../research/apps/pi-extension/pdd-kit.md#proof-strategy) · [Source](../../../apps/pi-extension/index.ts)

**Conditions and security:** The host owns the session directory and cancellation signal.

**Boundary case:** Given a Pi session without a terminal overlay, the host loads pddKit. The required outcome: the host receives the ast_grep registration.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit-atomic`](../atomic-extension/pdd-kit.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit-pi` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/pi-extension/index.ts#L48)

- **Description:** Registers PDD Kit for a Pi session.

### Invariants

<details>
<summary>A session can invoke ast_grep through the extension.</summary>

```mermaid
flowchart LR
    before["a Pi session without a terminal overlay"] --> call["the host loads pddKit"] --> result["the host receives the ast_grep registration"]
```

**Caption:** A session can invoke ast_grep through the extension.

**Tests**

<details>
<summary>Scenario: the host receives the ast_grep registration</summary>

```gherkin
@integration @planned
Scenario: the host receives the ast_grep registration
  Given a Pi session without a terminal overlay
  When the host loads pddKit
  Then the host receives the ast_grep registration
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
