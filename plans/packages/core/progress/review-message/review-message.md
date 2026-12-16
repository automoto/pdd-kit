Status: draft

# `reviewMessage` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `TypeScript`, `LemmaScript`, `CLI` |

# Summary

- **What it does:** Shows the phase during questions and asks for approval only when the plan is ready.
- **Entrypoints:**
  - `reviewMessage`: Shows the phase during questions and asks for approval only when the plan is ready.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/review-message/review-message.md) · [Proof strategy](../../../../../research/packages/core/progress/review-message/review-message.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/review-message.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** Ask for approval only at readiness. Rendering a question is not authorization to prove.

## Decisions

The operation path replaces the old folder name. The approval and evidence requirements still apply. The `slug` parameter now holds the case-sensitive path below `plans/` without `.md`.

The earlier review marked the message ready to prove. The changed location needs a new review.

The requested behavior is in [#672](https://github.com/githubnext/pdd-kit/issues/672). The renderer supplies the actual step and slug. Terminal width, the percentage and the approval process are outside the proof.

# Entrypoints

## 1. [`reviewMessage`](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/review-message.ts#L1-L4)

- **Description:** Shows the phase during questions and asks for approval only when the plan is ready.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`review-message.ts:1-4`](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/review-message.ts#L1-L4)

```typescript
export function reviewMessage(step: "plan.intent-review" | "plan.ready", slug: string): string {
  // Intent review says “Clarifying your intent” and only the approval step asks you to approve the named plan
  //@ ensures step === "plan.intent-review" ==> \result === "Clarifying your intent"
  //@ ensures step === "plan.ready" ==> \result === "Waiting for you: approve the plan to start proving (plans/" + slug + ".md)"
```

</details>

### Invariants

<details>
<summary>Intent review says “Clarifying your intent” and only the approval step asks you to approve the named plan</summary>

```mermaid
flowchart LR
    A["Question or approval?"] --> B["Clarifying your intent"]
    A --> C["Ask for approval"]
```

**Caption:** The wording changes when the plan is ready.

**Formal spec**

[`review-message.ts:1-4`](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/review-message.ts#L1-L4)

```typescript
export function reviewMessage(step: "plan.intent-review" | "plan.ready", slug: string): string {
  // Intent review says “Clarifying your intent” and only the approval step asks you to approve the named plan
  //@ ensures step === "plan.intent-review" ==> \result === "Clarifying your intent"
  //@ ensures step === "plan.ready" ==> \result === "Waiting for you: approve the plan to start proving (plans/" + slug + ".md)"
```

**Tests**

<details>
<summary>Scenario: reviewing store</summary>

```gherkin
@test @proved @spotClarifying
Scenario: reviewing store
  Given the store plan is being discussed
  When reviewMessage formats the message
  Then the message says Clarifying your intent
```

</details>

<details>
<summary>Scenario: approving refunds</summary>

```gherkin
@test @proved @spotApproval
Scenario: approving refunds
  Given the refunds plan is ready
  When reviewMessage formats the message
  Then the message asks for approval and names plans/refunds.md
```

</details>

<details>
<summary>Scenario: reject the old prompt</summary>

```gherkin
@test @refuted @refuteWaiting
Scenario: reject the old prompt
  Given the store plan is being discussed
  When reviewMessage formats the message
  Then the old waiting question is rejected
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Messages

**Step**:
One of the two review steps. The slug names the plan.
_Avoid_: user response

**Result**:
The exact message that reviewMessage returns.
_Avoid_: rendered terminal

## Relationships

- The caller supplies the inputs and displays the result.

## Flagged ambiguities

- The function produces text. It does not change the state of the caller.

## Trusted Computing Base

**Translation** *(assumed)*:
LemmaScript translates plain strings and dense arrays faithfully for these inputs. Built-ins are unchanged. → [reviewMessage](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/review-message.ts#L1-L4)

**Inputs and output** *(assumed)*:
The renderer supplies the actual step and slug. Terminal width, the percentage and the approval process are outside the proof. → [reviewMessage](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/review-message.ts#L1-L4)

</details>
