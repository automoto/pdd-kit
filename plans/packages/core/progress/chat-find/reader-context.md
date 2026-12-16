Status: draft

# `readerContext` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Builds the environment, project, cancellation signal and read budget for a chat search.
- **Entrypoints:**
  - `readerContext`: Builds the environment, project, cancellation signal and read budget for a chat search.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-find/reader-context.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-find/reader-context.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-find.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Readers receive the process environment and home directory. The context supplies limits and cancellation to readers but cannot force a host reader to obey them.

**Boundary case:** Given a search for /work/shop has spent its entire budget and its signal is aborted, readerContext creates a second context for /work/shop without a signal. The required outcome: the second context has 8 files and 67108864 bytes left and no signal.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`readerContext`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/chat-find.ts#L36)

- **Description:** Builds the environment, project, cancellation signal and read budget for a chat search.

### Invariants

<details>
<summary>Each context starts with its own budget of 8 files and 67108864 bytes, independent of spending in earlier contexts.</summary>

```mermaid
flowchart LR
    before["a search for /work/shop has spent its entire budget and its signal is aborted"] --> call["readerContext creates a second context for /work/shop without a signal"] --> result["the second context has 8 files and 67108864 bytes left and no signal"]
```

**Caption:** Each context starts with its own budget of 8 files and 67108864 bytes, independent of spending in earlier contexts.

**Tests**

<details>
<summary>Scenario: the second context has 8 files and 67108864 bytes left and no signal</summary>

```gherkin
@integration @planned
Scenario: the second context has 8 files and 67108864 bytes left and no signal
  Given a search for /work/shop has spent its entire budget and its signal is aborted
  When readerContext creates a second context for /work/shop without a signal
  Then the second context has 8 files and 67108864 bytes left and no signal
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
