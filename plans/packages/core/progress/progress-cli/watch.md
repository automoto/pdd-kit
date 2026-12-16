Status: draft

# `pdd-kit tool progress watch` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Follows the live checklist in a terminal and lets the reader open a step or answer.
- **Entrypoints:**
  - `pdd-kit tool progress watch` → `watch`: Follows the live checklist in a terminal and lets the reader open a step or answer.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/watch.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/watch.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The panel uses raw keyboard input and terminal control sequences. It checks both streams before changing the terminal mode.

**Boundary case:** Given standard input is a terminal and standard output is a pipe, I run pdd-kit tool progress watch. The required outcome: the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool progress watch` → [`watch`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L391)

- **Description:** Follows the live checklist in a terminal and lets the reader open a step or answer.

### Invariants

<details>
<summary>If either standard input or standard output is not a terminal, watch exits 2 before drawing the panel.</summary>

```mermaid
flowchart LR
    before["standard input is a terminal and standard output is a pipe"] --> call["I run pdd-kit tool progress watch"] --> result["the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr"]
```

**Caption:** If either standard input or standard output is not a terminal, watch exits 2 before drawing the panel.

**Tests**

<details>
<summary>Scenario: the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr</summary>

```gherkin
@integration @planned
Scenario: the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr
  Given standard input is a terminal and standard output is a pipe
  When I run pdd-kit tool progress watch
  Then the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
