Status: draft

# `progressViewAt` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Reads progress at a known root and returns the status line, checklist and groups for an explicit view.
- **Entrypoints:**
  - `progressViewAt`: Reads progress at a known root and returns the status line, checklist and groups for an explicit view.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/progress-view-at.md) · [Proof strategy](../../../../../research/packages/core/progress/view/progress-view-at.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The caller chooses the root. The warning does not repeat the parser error or the record contents, and it does not repair the file.

**Boundary case:** Given the file /work/shop/.pdd-kit/state/progress.json contains only an opening brace, progressViewAt reads /work/shop. The required outcome: the line says the progress record cannot be read and points to pdd-kit tool progress show, with no checklist rows or groups.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressViewAt`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L37)

- **Description:** Reads progress at a known root and returns the status line, checklist and groups for an explicit view.

### Invariants

<details>
<summary>An unreadable progress record yields a warning view with empty checklist and groups; an absent record yields undefined.</summary>

```mermaid
flowchart LR
    before["the file /work/shop/.pdd-kit/state/progress.json contains only an opening brace"] --> call["progressViewAt reads /work/shop"] --> result["the line says the progress record cannot be read and points to pdd-kit tool progress show, with no checklist rows or groups"]
```

**Caption:** An unreadable progress record yields a warning view with empty checklist and groups; an absent record yields undefined.

**Tests**

<details>
<summary>Scenario: the line says the progress record cannot be read and points to pdd-kit tool progress show, with no checklist rows or groups</summary>

```gherkin
@integration @planned
Scenario: the line says the progress record cannot be read and points to pdd-kit tool progress show, with no checklist rows or groups
  Given the file /work/shop/.pdd-kit/state/progress.json contains only an opening brace
  When progressViewAt reads /work/shop
  Then the line says the progress record cannot be read and points to pdd-kit tool progress show, with no checklist rows or groups
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
