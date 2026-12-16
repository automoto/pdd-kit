Status: draft

# `progressDisplay` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Creates a controller that starts, refreshes and stops a live status line for an agent session.
- **Entrypoints:**
  - `progressDisplay`: Creates a controller that starts, refreshes and stops a live status line for an agent session.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/progress-display.md) · [Proof strategy](../../../../../research/packages/core/progress/view/progress-display.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** The deadline uses the local clock and recorded timestamp. Clearing a status is not deletion of the record or proof that CI passed.

**Boundary case:** Given refunds is at ship.done with its last ship.done entry at 10:00:00 UTC and the display starts at 10:00:03 UTC, the terminal resizes at 10:00:04 UTC and the clock reaches 10:00:05 UTC. The required outcome: the next redraw clears the pdd-kit status while the recorded completion remains available.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`progressDisplay`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/view.ts#L137)

- **Description:** Creates a controller that starts, refreshes and stops a live status line for an agent session.

### Invariants

<details>
<summary>For an unchanged active plan ending in a dated ship.done entry, the passive line expires five seconds after that entry, not five seconds after a refresh.</summary>

```mermaid
flowchart LR
    before["refunds is at ship.done with its last ship.done entry at 10:00:00 UTC and the display starts at 10:00:03 UTC"] --> call["the terminal resizes at 10:00:04 UTC and the clock reaches 10:00:05 UTC"] --> result["the next redraw clears the pdd-kit status while the recorded completion remains available"]
```

**Caption:** For an unchanged active plan ending in a dated ship.done entry, the passive line expires five seconds after that entry, not five seconds after a refresh.

**Tests**

<details>
<summary>Scenario: the next redraw clears the pdd-kit status while the recorded completion remains available</summary>

```gherkin
@integration @planned
Scenario: the next redraw clears the pdd-kit status while the recorded completion remains available
  Given refunds is at ship.done with its last ship.done entry at 10:00:00 UTC and the display starts at 10:00:03 UTC
  When the terminal resizes at 10:00:04 UTC and the clock reaches 10:00:05 UTC
  Then the next redraw clears the pdd-kit status while the recorded completion remains available
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
