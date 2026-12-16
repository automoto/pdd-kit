Status: draft

# `pdd-kit tool tla apalache` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs the pinned Apalache symbolic checker with the supplied arguments and prints its command and output.
- **Entrypoints:**
  - `pdd-kit tool tla apalache` → `apalache`: Runs the pinned Apalache symbolic checker with the supplied arguments and prints its command and output.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/tla/tools/apalache.md) · [Proof strategy](../../../../../../research/packages/core/backends/tla/tools/apalache.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/tla/tools.ts)

**Conditions and security:** This wrapper does not turn checker output into a proof verdict. A bounded search to length 2 alone says nothing about longer runs.

**Boundary case:** Given apalache-mc starts successfully for Counter.tla, prints a counterexample and exits 1, I run pdd-kit tool tla apalache check --inv=Safe --length=2 Counter.tla. The required outcome: the output includes exited 1 and the counterexample while the pdd-kit process exits 0.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool tla apalache` → [`apalache`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tla/tools.ts#L140)

- **Description:** Runs the pinned Apalache symbolic checker with the supplied arguments and prints its command and output.

### Invariants

<details>
<summary>If Apalache starts and exits normally with status 1, the CLI prints that failure but exits 0 for the completed diagnostic.</summary>

```mermaid
flowchart LR
    before["apalache-mc starts successfully for Counter.tla, prints a counterexample and exits 1"] --> call["I run pdd-kit tool tla apalache check --inv=Safe --length=2 Counter.tla"] --> result["the output includes exited 1 and the counterexample while the pdd-kit process exits 0"]
```

**Caption:** If Apalache starts and exits normally with status 1, the CLI prints that failure but exits 0 for the completed diagnostic.

**Tests**

<details>
<summary>Scenario: the output includes exited 1 and the counterexample while the pdd-kit process exits 0</summary>

```gherkin
@integration @planned
Scenario: the output includes exited 1 and the counterexample while the pdd-kit process exits 0
  Given apalache-mc starts successfully for Counter.tla, prints a counterexample and exits 1
  When I run pdd-kit tool tla apalache check --inv=Safe --length=2 Counter.tla
  Then the output includes exited 1 and the counterexample while the pdd-kit process exits 0
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
