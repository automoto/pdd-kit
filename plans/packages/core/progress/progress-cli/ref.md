Status: draft

# `pdd-kit tool progress ref` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Prints a chat reference with a new marker, the current time and session details from the shell.
- **Entrypoints:**
  - `pdd-kit tool progress ref` → `ref`: Prints a chat reference with a new marker, the current time and session details from the shell.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/ref.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/ref.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Environment values are claims, not proof that the chat exists. The reference can expose session IDs to anyone who sees the output.

**Boundary case:** Given the only session variables are CLAUDE_CODE_SESSION_ID=../other and PI_SESSION_ID=p1, I run pdd-kit tool progress ref. The required outcome: the command exits 0 and the decoded reference contains pi=p1 and no claude field.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool progress ref` → [`ref`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L242)

- **Description:** Prints a chat reference with a new marker, the current time and session details from the shell.

### Invariants

<details>
<summary>A session ID containing a slash is omitted from the printed reference without dropping a valid ID from another agent.</summary>

```mermaid
flowchart LR
    before["the only session variables are CLAUDE_CODE_SESSION_ID=../other and PI_SESSION_ID=p1"] --> call["I run pdd-kit tool progress ref"] --> result["the command exits 0 and the decoded reference contains pi=p1 and no claude field"]
```

**Caption:** A session ID containing a slash is omitted from the printed reference without dropping a valid ID from another agent.

**Tests**

<details>
<summary>Scenario: the command exits 0 and the decoded reference contains pi=p1 and no claude field</summary>

```gherkin
@integration @planned
Scenario: the command exits 0 and the decoded reference contains pi=p1 and no claude field
  Given the only session variables are CLAUDE_CODE_SESSION_ID=../other and PI_SESSION_ID=p1
  When I run pdd-kit tool progress ref
  Then the command exits 0 and the decoded reference contains pi=p1 and no claude field
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
