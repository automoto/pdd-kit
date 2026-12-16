Status: draft

# `pdd-kit tool <backend> ready` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs the backend's setup check in the project and reports its result to the progress record when available.
- **Entrypoints:**
  - `pdd-kit tool <backend> ready` → `runReadyCheck`: Runs the backend's setup check in the project and reports its result to the progress record when available.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/tool-cli/ready.md) · [Proof strategy](../../../../../research/packages/core/backends/tool-cli/ready.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/tool-cli.ts)

**Conditions and security:** The readiness check is backend-specific. Verus inspects installed files and crate metadata. LemmaScript builds Lake packages. A pass is not a proof verdict.

**Boundary case:** Given TLA+ setup is at setup.connect, the TLC jar is present and java -version exits 7 with the message bad runtime, I run pdd-kit tool tla ready. The required outcome: stderr includes bad runtime, the CLI exits 1 and setup stays at setup.connect.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool <backend> ready` → [`runReadyCheck`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tool-cli.ts#L273)

- **Description:** Runs the backend's setup check in the project and reports its result to the progress record when available.

### Invariants

<details>
<summary>A nonzero ready check exits through the CLI as 1 and cannot advance setup to setup.ready.</summary>

```mermaid
flowchart LR
    before["TLA+ setup is at setup.connect, the TLC jar is present and java -version exits 7 with the message bad runtime"] --> call["I run pdd-kit tool tla ready"] --> result["stderr includes bad runtime, the CLI exits 1 and setup stays at setup.connect"]
```

**Caption:** A nonzero ready check exits through the CLI as 1 and cannot advance setup to setup.ready.

**Tests**

<details>
<summary>Scenario: stderr includes bad runtime, the CLI exits 1 and setup stays at setup.connect</summary>

```gherkin
@integration @planned
Scenario: stderr includes bad runtime, the CLI exits 1 and setup stays at setup.connect
  Given TLA+ setup is at setup.connect, the TLC jar is present and java -version exits 7 with the message bad runtime
  When I run pdd-kit tool tla ready
  Then stderr includes bad runtime, the CLI exits 1 and setup stays at setup.connect
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
