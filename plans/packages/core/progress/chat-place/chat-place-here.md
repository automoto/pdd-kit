Status: draft

# `chatPlaceHere` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Records the current chat marker, ISO time and session claims drawn from an environment.
- **Entrypoints:**
  - `chatPlaceHere`: Records the current chat marker, ISO time and session claims drawn from an environment.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-place/chat-place-here.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-place/chat-place-here.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-place.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Environment values are claims, not proof of session ownership. ID checks exclude path separators; an explicitly supplied marker is accepted as given.

**Boundary case:** Given PI_SESSION_ID and ATOMIC_SESSION_ID both equal a1, COPILOT_AGENT_SESSION_ID is c1 and CLAUDE_CODE_SESSION_ID is ../other, chatPlaceHere receives that environment, 2026-12-12T01:34:07Z and marker pk3c91e07a. The required outcome: the place has marker pk3c91e07a, time 2026-12-12T01:34:07.000Z and only Copilot c1 followed by Atomic a1.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`chatPlaceHere`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-place.ts#L64)

- **Description:** Records the current chat marker, ISO time and session claims drawn from an environment.

### Invariants

<details>
<summary>When PI_SESSION_ID and ATOMIC_SESSION_ID match, the Pi claim is omitted. Other agents may still claim the same ID.</summary>

```mermaid
flowchart LR
    before["PI_SESSION_ID and ATOMIC_SESSION_ID both equal a1, COPILOT_AGENT_SESSION_ID is c1 and CLAUDE_CODE_SESSION_ID is ../other"] --> call["chatPlaceHere receives that environment, 2026-12-12T01:34:07Z and marker pk3c91e07a"] --> result["the place has marker pk3c91e07a, time 2026-12-12T01:34:07.000Z and only Copilot c1 followed by Atomic a1"]
```

**Caption:** When PI_SESSION_ID and ATOMIC_SESSION_ID match, the Pi claim is omitted. Other agents may still claim the same ID.

**Tests**

<details>
<summary>Scenario: the place has marker pk3c91e07a, time 2026-12-12T01:34:07.000Z and only Copilot c1 followed by Atomic a1</summary>

```gherkin
@integration @planned
Scenario: the place has marker pk3c91e07a, time 2026-12-12T01:34:07.000Z and only Copilot c1 followed by Atomic a1
  Given PI_SESSION_ID and ATOMIC_SESSION_ID both equal a1, COPILOT_AGENT_SESSION_ID is c1 and CLAUDE_CODE_SESSION_ID is ../other
  When chatPlaceHere receives that environment, 2026-12-12T01:34:07Z and marker pk3c91e07a
  Then the place has marker pk3c91e07a, time 2026-12-12T01:34:07.000Z and only Copilot c1 followed by Atomic a1
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
