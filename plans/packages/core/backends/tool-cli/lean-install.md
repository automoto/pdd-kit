Status: draft

# `pdd-kit tool lean install` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `cli`, `setup` |

# Summary

- **What it does:** Installs the native Lean toolchain for new projects without changing a project's toolchain selection.
- **Entrypoints:**
  - `pdd-kit tool lean install` → `runTool`: Installs the native Lean toolchain for new projects without changing a project's toolchain selection.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/tool-cli/lean-install.md) · [Proof strategy](../../../../../research/packages/core/backends/tool-cli/lean-install.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/tool-cli.ts)

**Conditions and security:** Verify the pinned checksum before unpacking a download. Don't download a missing toolchain offline. Installation doesn't prove a theorem.

## Decisions

Keep the native toolchain separate from the release LemmaScript requires for TypeScript.

# Entrypoints

## 1. `pdd-kit tool lean install` → [`runTool`](https://github.com/githubnext/pdd-kit/blob/36286cae7904c2a2a5ccdc62a76e981e39db12ba/packages/core/src/backends/tool-cli.ts#L386-L404)

- **Description:** Installs the native Lean toolchain for new projects without changing a project's toolchain selection.

### Invariants

<details>
<summary>The command prints the native toolchain name only if Lean reports the pinned commit and Lake starts successfully.</summary>

```mermaid
flowchart LR
    check{"Lean reports the pinned commit?"} -->|yes| lake{"Lake starts?"}
    check -->|no| fail["Exit 1"]
    lake -->|no| fail
    lake -->|yes| ok["Print the toolchain name and exit 0"]
```

**Caption:** A cached toolchain with the wrong Lean commit fails even if both programs exist.

**Tests**

<details>
<summary>Scenario: the cached Lean reports the wrong commit</summary>

```gherkin
@integration @planned
Scenario: the cached Lean reports the wrong commit
  Given the native toolchain folder holds Lean and Lake
  And Lean reports a different commit
  When I run pdd-kit tool lean install
  Then the command exits 1 without printing a successful installation
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
