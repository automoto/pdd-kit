Status: draft

# `pdd-kit tool pulse-c report` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Translates C with PAL and reports verifier messages, assumptions and warning signs in the C and generated Pulse modules.
- **Entrypoints:**
  - `pdd-kit tool pulse-c report` → `report`: Translates C with PAL and reports verifier messages, assumptions and warning signs in the C and generated Pulse modules.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-c/tools/report.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-c/tools/report.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-c/tools.ts)

**Conditions and security:** The report exposes possible proof gaps for inspection. Neither a verified module line nor a successful report exit establishes a justified trust account.

**Boundary case:** Given PAL generates Func_inc.fst with admit (); on line 8 and F* reports Verified module: Func_inc without an admit diagnostic, I run pdd-kit tool pulse-c report src/inc.c. The required outcome: the report includes the verification message and a generated Func_inc.fst:8 line naming admit.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool pulse-c report` → [`report`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L86)

- **Description:** Translates C with PAL and reports verifier messages, assumptions and warning signs in the C and generated Pulse modules.

### Invariants

<details>
<summary>An admit call found in a generated module is printed even if the verifier reports that module as verified.</summary>

```mermaid
flowchart LR
    before["PAL generates Func_inc.fst with admit (); on line 8 and F* reports Verified module: Func_inc without an admit diagnostic"] --> call["I run pdd-kit tool pulse-c report src/inc.c"] --> result["the report includes the verification message and a generated Func_inc.fst:8 line naming admit"]
```

**Caption:** An admit call found in a generated module is printed even if the verifier reports that module as verified.

**Tests**

<details>
<summary>Scenario: the report includes the verification message and a generated Func_inc.fst:8 line naming admit</summary>

```gherkin
@integration @planned
Scenario: the report includes the verification message and a generated Func_inc.fst:8 line naming admit
  Given PAL generates Func_inc.fst with admit (); on line 8 and F* reports Verified module: Func_inc without an admit diagnostic
  When I run pdd-kit tool pulse-c report src/inc.c
  Then the report includes the verification message and a generated Func_inc.fst:8 line naming admit
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
