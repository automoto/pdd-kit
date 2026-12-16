Status: draft

# `planDecisions` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Reads the answered questions from the Decisions section of the requested plan.
- **Entrypoints:**
  - `planDecisions`: Reads the answered questions from the Decisions section of the requested plan.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/decisions/plan-decisions.md) · [Proof strategy](../../../../../research/packages/core/progress/decisions/plan-decisions.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/decisions.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [ChatLinks correspondence](../../../../../research/packages/core/progress/reference-order-model.md)

**Conditions and security:** The reader validates the operation key. Listing answers does not open a chat. A stored reference does not establish that the chat is available.

**Boundary case:** Given plans/packages/core/refunds.md has an answered Rounding item under ## Decisions and an answered Currency item under the following ## Examples heading, planDecisions reads the key packages/core/refunds under the project root. The required outcome: the result contains only Rounding, not Currency.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. [`planDecisions`](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/decisions.ts#L57)

- **Description:** Reads the answered questions from the Decisions section of the requested plan.

### Invariants

<details>
<summary>Within Decisions, bullets with an answer or a valid chat reference appear in document order.</summary>

```mermaid
flowchart LR
    before["plans/packages/core/refunds.md has an answered Rounding item under ## Decisions and an answered Currency item under the following ## Examples heading"] --> call["planDecisions reads the key packages/core/refunds under the project root"] --> result["the result contains only Rounding, not Currency"]
```

**Caption:** Within Decisions, bullets with an answer or a valid chat reference appear in document order.

**Tests**

<details>
<summary>Scenario: the result contains only Rounding, not Currency</summary>

```gherkin
@integration @planned
Scenario: the result contains only Rounding, not Currency
  Given plans/packages/core/refunds.md has an answered Rounding item under ## Decisions and an answered Currency item under the following ## Examples heading
  When planDecisions reads the key packages/core/refunds under the project root
  Then the result contains only Rounding, not Currency
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
