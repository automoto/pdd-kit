Status: draft

# `withHostReaders` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Combines a base set of chat readers with the readers supplied by an agent integration.
- **Entrypoints:**
  - `withHostReaders`: Combines a base set of chat readers with the readers supplied by an agent integration.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-find/with-host-readers.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-find/with-host-readers.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-find.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** A host override is trusted code that can read session data and return its own result. The merge does not validate it or retry a refusal with the base reader.

**Boundary case:** Given the core readers and a host Atomic reader that reports history-not-found for session a1, withHostReaders merges that single override and the caller looks up a1 through the merged Atomic reader. The required outcome: the result is history-not-found rather than the core Atomic refusal, and the Pi reader is unchanged.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`withHostReaders`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-find.ts#L33)

- **Description:** Combines a base set of chat readers with the readers supplied by an agent integration.

### Invariants

<details>
<summary>A host reader replaces the base reader for its agent only; all unmentioned agents keep their base readers.</summary>

```mermaid
flowchart LR
    before["the core readers and a host Atomic reader that reports history-not-found for session a1"] --> call["withHostReaders merges that single override and the caller looks up a1 through the merged Atomic reader"] --> result["the result is history-not-found rather than the core Atomic refusal, and the Pi reader is unchanged"]
```

**Caption:** A host reader replaces the base reader for its agent only; all unmentioned agents keep their base readers.

**Tests**

<details>
<summary>Scenario: the result is history-not-found rather than the core Atomic refusal, and the Pi reader is unchanged</summary>

```gherkin
@integration @planned
Scenario: the result is history-not-found rather than the core Atomic refusal, and the Pi reader is unchanged
  Given the core readers and a host Atomic reader that reports history-not-found for session a1
  When withHostReaders merges that single override and the caller looks up a1 through the merged Atomic reader
  Then the result is history-not-found rather than the core Atomic refusal, and the Pi reader is unchanged
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
