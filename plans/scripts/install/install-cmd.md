Status: draft

# `install.cmd` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `install`, `interface`, `behavior` |

# Summary

- **What it does:** Runs the adjacent PowerShell installer and returns its exit code.
- **Entrypoints:**
  - `install.cmd`: Runs the adjacent PowerShell installer and returns its exit code.

[Module](__plan__.md) · [Research](../../../research/scripts/install/install-cmd.md) · [Proof strategy](../../../research/scripts/install/install-cmd.md#proof-strategy) · [Source](../../../scripts/install.cmd)

**Conditions and security:** The wrapper names Windows PowerShell under SystemRoot, not a project command.

**Boundary case:** Given the sibling installer returns 9, the command wrapper exits. The required outcome: the caller sees exit code 9.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`install.sh`](install.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`install.cmd`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/scripts/install.cmd#L3)

- **Description:** Runs the adjacent PowerShell installer and returns its exit code.

### Invariants

<details>
<summary>The command wrapper propagates the installer’s failure code.</summary>

```mermaid
flowchart LR
    before["the sibling installer returns 9"] --> call["the command wrapper exits"] --> result["the caller sees exit code 9"]
```

**Caption:** The command wrapper propagates the installer’s failure code.

**Tests**

<details>
<summary>Scenario: the caller sees exit code 9</summary>

```gherkin
@integration @planned
Scenario: the caller sees exit code 9
  Given the sibling installer returns 9
  When the command wrapper exits
  Then the caller sees exit code 9
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
