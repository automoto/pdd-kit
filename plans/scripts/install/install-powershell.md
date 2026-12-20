Status: draft

# `install.ps1` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `install`, `interface`, `behavior` |

# Summary

- **What it does:** Installs the matching Windows release or the checkout containing the script.
- **Entrypoints:**
  - `install.ps1`: Installs the matching Windows release or the checkout containing the script.

[Module](__plan__.md) · [Research](../../../research/scripts/install/install-powershell.md) · [Proof strategy](../../../research/scripts/install/install-powershell.md#proof-strategy) · [Source](../../../scripts/install.ps1)

**Conditions and security:** The checksum list must come from the selected release.

**Boundary case:** Given a Windows release with a listed SHA-256, one byte of the downloaded archive changes. The required outcome: the installer rejects the archive before installing it.

**Formal coverage:** The [shared installation model](../../../research/scripts/install/install.md#release-installation-model) checks release selection, verification, replacement and rollback for bounded inputs. The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`install.sh`](install.md).

## Decisions

The shared installer checks include a passing Windows refusal case: the existing copy survives a checksum mismatch. [Shared cases](install.md#invariants).

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`install.ps1`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/scripts/install.ps1#L11)

- **Description:** Installs the matching Windows release or the checkout containing the script.

### Invariants

<details>
<summary>A checksum mismatch prevents installation of the downloaded archive.</summary>

```mermaid
flowchart LR
    before["a Windows release with a listed SHA-256"] --> call["one byte of the downloaded archive changes"] --> result["the installer rejects the archive before installing it"]
```

**Caption:** A checksum mismatch prevents installation of the downloaded archive.

**Tests**

<details>
<summary>Scenario: the installer rejects the archive before installing it</summary>

```gherkin
@integration @planned
Scenario: the installer rejects the archive before installing it
  Given a Windows release with a listed SHA-256
  When one byte of the downloaded archive changes
  Then the installer rejects the archive before installing it
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
