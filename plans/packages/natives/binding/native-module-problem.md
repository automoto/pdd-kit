Status: draft

# `nativeModuleProblem` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Returns a native loader diagnostic on failure or undefined on a successful probe.
- **Entrypoints:**
  - `nativeModuleProblem`: Returns a native loader diagnostic on failure or undefined on a successful probe.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/binding/native-module-problem.md) · [Proof strategy](../../../../research/packages/natives/binding/native-module-problem.md#proof-strategy) · [Source](../../../../packages/natives/binding.mjs)

**Conditions and security:** The probe discards stdout and stderr, but checkout guidance may include a local path. A child process is not a sandbox.

**Boundary case:** Given a release loader writes private-note-42 to stderr and exits with code 139, nativeModuleProblem checks that release directory. The required outcome: the diagnostic contains EXIT_139 and does not contain private-note-42.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`nativeModuleProblem`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/binding.mjs#L212)

- **Description:** Returns a native loader diagnostic on failure or undefined on a successful probe.

### Invariants

<details>
<summary>A probe that prints text and exits 139 produces a diagnostic containing EXIT_139 rather than the child's printed text.</summary>

```mermaid
flowchart LR
    before["a release loader writes private-note-42 to stderr and exits with code 139"] --> call["nativeModuleProblem checks that release directory"] --> result["the diagnostic contains EXIT_139 and does not contain private-note-42"]
```

**Caption:** A probe that prints text and exits 139 produces a diagnostic containing EXIT_139 rather than the child's printed text.

**Tests**

<details>
<summary>Scenario: the diagnostic contains EXIT_139 and does not contain private-note-42</summary>

```gherkin
@integration @planned
Scenario: the diagnostic contains EXIT_139 and does not contain private-note-42
  Given a release loader writes private-note-42 to stderr and exits with code 139
  When nativeModuleProblem checks that release directory
  Then the diagnostic contains EXIT_139 and does not contain private-note-42
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
