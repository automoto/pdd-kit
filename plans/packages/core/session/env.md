Status: draft

# `pdd-kit tool env` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Prints the session environment for the requested shell.
- **Entrypoints:**
  - `pdd-kit tool env` → `formatSessionEnvironment`: Prints the session environment for the requested shell.

[Module](__plan__.md) · [Research](../../../../research/packages/core/session/env.md) · [Proof strategy](../../../../research/packages/core/session/env.md#proof-strategy) · [Source](../../../../packages/core/src/session.ts)

**Conditions and security:** Only trusted tool locations should supply executable commands.

**Boundary case:** Given a tool folder named /tmp/a b, the agent evaluates the printed sh assignments. The required outcome: the folder name keeps its space.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`sessionEnvironment`](session-environment.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool env` → [`formatSessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/session.ts#L270)

- **Description:** Prints the session environment for the requested shell.

### Invariants

<details>
<summary>Shell metacharacters in a folder name remain part of that folder.</summary>

```mermaid
flowchart LR
    before["a tool folder named /tmp/a b"] --> call["the agent evaluates the printed sh assignments"] --> result["the folder name keeps its space"]
```

**Caption:** Shell metacharacters in a folder name remain part of that folder.

**Tests**

<details>
<summary>Scenario: the folder name keeps its space</summary>

```gherkin
@integration @planned
Scenario: the folder name keeps its space
  Given a tool folder named /tmp/a b
  When the agent evaluates the printed sh assignments
  Then the folder name keeps its space
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
