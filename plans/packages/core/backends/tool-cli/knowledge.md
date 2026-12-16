Status: draft

# `pdd-kit tool <backend> knowledge` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Prints the backend's skills, tool pins, setup steps, runner commands, layout and CI instructions.
- **Entrypoints:**
  - `pdd-kit tool <backend> knowledge` → `knowledgeOf`: Prints the backend's skills, tool pins, setup steps, runner commands, layout and CI instructions.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/tool-cli/knowledge.md) · [Proof strategy](../../../../../research/packages/core/backends/tool-cli/knowledge.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/tool-cli.ts)

**Conditions and security:** This prints commands, not proof results. Verus checks the resolved crate location before suggesting where to run them.

**Boundary case:** Given the current folder is /work/app and /work/other/src/lib.rs belongs to a different crate, I run pdd-kit tool verus knowledge ../other/src/lib.rs. The required outcome: the command exits 1, says the file is outside the project and prints no setup block.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool <backend> knowledge` → [`knowledgeOf`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tool-cli.ts#L447)

- **Description:** Prints the backend's skills, tool pins, setup steps, runner commands, layout and CI instructions.

### Invariants

<details>
<summary>For a Rust file outside the project, Verus knowledge exits 1 instead of printing runner commands for the project root.</summary>

```mermaid
flowchart LR
    before["the current folder is /work/app and /work/other/src/lib.rs belongs to a different crate"] --> call["I run pdd-kit tool verus knowledge ../other/src/lib.rs"] --> result["the command exits 1, says the file is outside the project and prints no setup block"]
```

**Caption:** For a Rust file outside the project, Verus knowledge exits 1 instead of printing runner commands for the project root.

**Tests**

<details>
<summary>Scenario: the command exits 1, says the file is outside the project and prints no setup block</summary>

```gherkin
@integration @planned
Scenario: the command exits 1, says the file is outside the project and prints no setup block
  Given the current folder is /work/app and /work/other/src/lib.rs belongs to a different crate
  When I run pdd-kit tool verus knowledge ../other/src/lib.rs
  Then the command exits 1, says the file is outside the project and prints no setup block
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
