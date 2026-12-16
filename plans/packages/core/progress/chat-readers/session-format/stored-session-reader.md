Status: draft

# `storedSessionReader` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Adapts a host session loader to find a marked tool result and return nearby chat messages.
- **Entrypoints:**
  - `storedSessionReader`: Adapts a host session loader to find a marked tool result and return nearby chat messages.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/progress/chat-readers/session-format/stored-session-reader.md) · [Proof strategy](../../../../../../research/packages/core/progress/chat-readers/session-format/stored-session-reader.md#proof-strategy) · [Source](../../../../../../packages/core/src/progress/chat-readers/session-format.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The host loader controls which entries are returned. Matching output and a call ID is not authentication, and this adapter does not impose the file reader's byte budget on the loader.

**Boundary case:** Given Pi session p1 contains a user quote and a successful bash result for call c1, both saying 'Chat mark: pk3c91e07a', the reader created by storedSessionReader searches p1 for marker pk3c91e07a and call c2. The required outcome: it reports marker-not-found for Pi session p1 instead of returning an excerpt.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`storedSessionReader`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-readers/session-format.ts#L119)

- **Description:** Adapts a host session loader to find a marked tool result and return nearby chat messages.

### Invariants

<details>
<summary>When a claim names a call, only a complete marker or canonical chat link line in tool output from that call can anchor an excerpt.</summary>

```mermaid
flowchart LR
    before["Pi session p1 contains a user quote and a successful bash result for call c1, both saying &#x27;Chat mark: pk3c91e07a&#x27;"] --> call["the reader created by storedSessionReader searches p1 for marker pk3c91e07a and call c2"] --> result["it reports marker-not-found for Pi session p1 instead of returning an excerpt"]
```

**Caption:** When a claim names a call, only a complete marker or canonical chat link line in tool output from that call can anchor an excerpt.

**Tests**

<details>
<summary>Scenario: it reports marker-not-found for Pi session p1 instead of returning an excerpt</summary>

```gherkin
@integration @planned
Scenario: it reports marker-not-found for Pi session p1 instead of returning an excerpt
  Given Pi session p1 contains a user quote and a successful bash result for call c1, both saying 'Chat mark: pk3c91e07a'
  When the reader created by storedSessionReader searches p1 for marker pk3c91e07a and call c2
  Then it reports marker-not-found for Pi session p1 instead of returning an excerpt
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
