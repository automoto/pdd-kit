Status: draft

# `session-env.mjs` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `claude-code-plugin`, `interface`, `behavior` |

# Summary

- **What it does:** Appends the shell environment to the agent’s session file.
- **Entrypoints:**
  - `session-env.mjs` → `writeSessionEnvironment`: Appends the shell environment to the agent’s session file.

[Module](__plan__.md) · [Research](../../../../research/apps/claude-code-plugin/scripts/session-env.md) · [Proof strategy](../../../../research/apps/claude-code-plugin/scripts/session-env.md#proof-strategy) · [Source](../../../../apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs)

**Conditions and security:** Only a successful command supplies shell text.

**Boundary case:** Given a nonempty environment file without a final newline, the hook appends a successful environment result on Unix. The required outcome: a newline separates the original text from the first export.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`pdd-kit-atomic`](../../atomic-extension/pdd-kit.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `session-env.mjs` → [`writeSessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs#L15)

- **Description:** Appends the shell environment to the agent’s session file.

### Invariants

<details>
<summary>An existing last line cannot merge with the first new export.</summary>

```mermaid
flowchart LR
    before["a nonempty environment file without a final newline"] --> call["the hook appends a successful environment result on Unix"] --> result["a newline separates the original text from the first export"]
```

**Caption:** An existing last line cannot merge with the first new export.

**Tests**

<details>
<summary>Scenario: a newline separates the original text from the first export</summary>

```gherkin
@integration @planned
Scenario: a newline separates the original text from the first export
  Given a nonempty environment file without a final newline
  When the hook appends a successful environment result on Unix
  Then a newline separates the original text from the first export
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
