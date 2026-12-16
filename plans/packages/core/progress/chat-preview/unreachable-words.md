Status: draft

# `unreachableWords` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Explains why a requested chat could not be shown in words a reader can act on.
- **Entrypoints:**
  - `unreachableWords`: Explains why a requested chat could not be shown in words a reader can act on.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-preview/unreachable-words.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-preview/unreachable-words.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-preview.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The explanation reflects the reader's report. For read-refused it includes the supplied reason verbatim, so callers must account for sensitive or unsafe text.

**Boundary case:** Given a Pi reader found session p1 but the mark pk3c91e07a was only quoted, unreachableWords receives marker-not-found for Pi session p1. The required outcome: the explanation says Pi's chat does not hold this mark and may have been rewound or not written yet.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`unreachableWords`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-preview.ts#L8)

- **Description:** Explains why a requested chat could not be shown in words a reader can act on.

### Invariants

<details>
<summary>A missing marker is described as a missing mark in the named agent's chat, not as missing local chat history.</summary>

```mermaid
flowchart LR
    before["a Pi reader found session p1 but the mark pk3c91e07a was only quoted"] --> call["unreachableWords receives marker-not-found for Pi session p1"] --> result["the explanation says Pi&#x27;s chat does not hold this mark and may have been rewound or not written yet"]
```

**Caption:** A missing marker is described as a missing mark in the named agent's chat, not as missing local chat history.

**Tests**

<details>
<summary>Scenario: the explanation says Pi's chat does not hold this mark and may have been rewound or not written yet</summary>

```gherkin
@integration @planned
Scenario: the explanation says Pi's chat does not hold this mark and may have been rewound or not written yet
  Given a Pi reader found session p1 but the mark pk3c91e07a was only quoted
  When unreachableWords receives marker-not-found for Pi session p1
  Then the explanation says Pi's chat does not hold this mark and may have been rewound or not written yet
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
