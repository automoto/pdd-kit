Status: draft

# `pdd-kit tool progress open` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Shows a numbered step or answer, or previews the chat named by a reference.
- **Entrypoints:**
  - `pdd-kit tool progress open` → `open`: Shows a numbered step or answer, or previews the chat named by a reference.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/open.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/open.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The digest checks selection freshness, not permission to read a chat. Without --expect a number selects the current row.

**Boundary case:** Given I saved the digest of row 2 named Rounding from show --format json --links and a new recorded step now occupies row 2, I run pdd-kit tool progress open 2 with --expect set to the saved digest. The required outcome: the command exits 1, reports that the row changed on stderr and leaves stdout empty.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `pdd-kit tool progress open` → [`open`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L333)

- **Description:** Shows a numbered step or answer, or previews the chat named by a reference.

### Invariants

<details>
<summary>If a numbered row exists but its digest differs from a valid --expect digest, the command exits 1 without printing a preview.</summary>

```mermaid
flowchart LR
    before["I saved the digest of row 2 named Rounding from show --format json --links and a new recorded step now occupies row 2"] --> call["I run pdd-kit tool progress open 2 with --expect set to the saved digest"] --> result["the command exits 1, reports that the row changed on stderr and leaves stdout empty"]
```

**Caption:** If a numbered row exists but its digest differs from a valid --expect digest, the command exits 1 without printing a preview.

**Tests**

<details>
<summary>Scenario: the command exits 1, reports that the row changed on stderr and leaves stdout empty</summary>

```gherkin
@integration @planned
Scenario: the command exits 1, reports that the row changed on stderr and leaves stdout empty
  Given I saved the digest of row 2 named Rounding from show --format json --links and a new recorded step now occupies row 2
  When I run pdd-kit tool progress open 2 with --expect set to the saved digest
  Then the command exits 1, reports that the row changed on stderr and leaves stdout empty
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
