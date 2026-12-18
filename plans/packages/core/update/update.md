Status: draft

# `pdd-kit update` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `cli`, `installer`, `security` |

# Summary

- **What it does:** Installs a newer stable release on request. A source checkout gets instructions instead.
- **Entrypoints:**
  - `runUpdate`: Checks the installed copy, looks up the latest stable release and runs the installer only for an upgrade.

[Module](__plan__.md) · [Research](../../../../research/packages/core/update/update.md) · [Proof strategy](../../../../research/packages/core/update/update.md#proof-strategy) · [Source](../../../../packages/core/src/update.ts)

```mermaid
flowchart LR
    Start["pdd-kit update"] --> Managed{"Release install?"}
    Managed -->|No| Git["Show checkout instructions"]
    Managed -->|Yes| Latest{"Newer stable release?"}
    Latest -->|Yes| Install["Run bundled installer"]
    Latest -->|No| Keep["Keep current version"]
    Latest -->|Lookup failed| Error["Report failure"]
```

**Caption:** An update notice never starts the installer. Only the command can do that.

**Conditions and security:** A fresh minimal install stays minimal. Setup otherwise uses its saved selection or redetects agents. A failed lookup leaves the install alone. Setup can fail after replacement.

**Formal coverage:** Lean checks [`isSourceCheckout`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.ts#L20-L23), [`compareRelease`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.ts#L8-L18) and [`updateAction`](https://github.com/githubnext/pdd-kit/blob/da6c5cfb328998013c767b7fc3cabcc539c82adc/packages/core/src/update-rules.ts#L25-L35) on parsed inputs. Tests cover tag parsing, command output and installer arguments. The proof does not cover downloads, file replacement or setup.

Related operations: [`updateNotice`](../update-check/update-notice.md).

## Decisions

Compare major, minor and patch as integers, in that order. A stable release follows its prerelease. The installer receives the exact release tag.

# Entrypoints

## 1. `runUpdate`

- **Description:** Checks the installed copy, looks up the latest stable release and runs the installer only for an upgrade.

### Invariants

<details>
<summary>Only a newer stable target qualifies for installation.</summary>

```mermaid
flowchart LR
    Target["Latest: 0.0.10"] --> Check{"Installed"}
    Check -->|"0.0.9"| Upgrade["Install 0.0.10"]
    Check -->|"0.0.10"| Same["Up to date"]
    Check -->|"0.0.11"| Keep["Keep 0.0.11"]
```

**Caption:** Patch 10 follows patch 9. An equal or older target never triggers installation.

**Tests**

<details>
<summary>Scenario: the latest release is already installed</summary>

```gherkin
@integration @passed
Scenario: the latest release is already installed
  Given the installed version and the latest stable release are both 0.0.8
  When the person runs pdd-kit update
  Then the command reports that the release is current and exits 0 without starting the installer
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
