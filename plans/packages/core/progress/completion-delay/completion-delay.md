Status: ready to prove

# `completionDelay` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `TypeScript`, `LemmaScript`, `status line` |

# Summary

- **What it does:** Decides whether a passive progress bar stays visible and when to check it again.
- **Entrypoints:**
  - `completionDelay`: Decides whether a passive progress bar stays visible and when to check it again.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/completion-delay/completion-delay.md) · [Proof strategy](../../../../../research/packages/core/progress/completion-delay/completion-delay.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/completion-delay.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** Expire only the passive display, not history. The latest recorded step must confirm completion.

## Decisions

[#678](https://github.com/githubnext/pdd-kit/issues/678) requests a brief delay. The assumed delay is five seconds. Only the passive bar expires, not an explicit status request or stored history.

# Entrypoints

## 1. [`completionDelay`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

- **Description:** Decides whether a passive progress bar stays visible and when to check it again.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`completion-delay.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

```typescript
export function completionDelay(step: string, recordedStep: string, completedAt: number, now: number): number {
  // Only a completed plan whose last entry confirms completion has a countdown. Other plans return −1
  //@ ensures \result === -1 <==> (step !== "ship.done" || step !== recordedStep)
  // A completed plan stays visible for five seconds from the recorded time, with at most five seconds left if the clock moves back
  //@ ensures step === "ship.done" && recordedStep === step && now < completedAt ==> \result === 5000
  //@ ensures step === "ship.done" && recordedStep === step && now >= completedAt && now - completedAt < 5000 ==> \result === 5000 - (now - completedAt)
  //@ ensures step === "ship.done" && recordedStep === step && now - completedAt >= 5000 ==> \result === 0
```

</details>

### Invariants

<details>
<summary>Only a completed plan whose last entry confirms completion has a countdown. Other plans return −1</summary>

```mermaid
flowchart LR
    A["Current and last recorded step"] --> B{"Both ship.done?"}
    B -->|No| C["Keep the bar without a timer"]
    B -->|Yes| D["Check the completion time"]
```

**Caption:** An old completion cannot hide a different step.

**Formal spec**

[`completion-delay.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

```typescript
export function completionDelay(step: string, recordedStep: string, completedAt: number, now: number): number {
  // Only a completed plan whose last entry confirms completion has a countdown. Other plans return −1
  //@ ensures \result === -1 <==> (step !== "ship.done" || step !== recordedStep)
  //@ ensures step === "ship.done" && recordedStep === step && now < completedAt ==> \result === 5000
  //@ ensures step === "ship.done" && recordedStep === step && now >= completedAt && now - completedAt < 5000 ==> \result === 5000 - (now - completedAt)
  //@ ensures step === "ship.done" && recordedStep === step && now - completedAt >= 5000 ==> \result === 0
```

**Tests**

<details>
<summary>Scenario: Work doesn't expire</summary>

```gherkin
@test @proved @spotWorking
Scenario: Work doesn't expire
  Given the step is prove.implement and the last entry records prove.implement at 1200 milliseconds
  When completionDelay checks at 6200 milliseconds
  Then the result is -1
```

</details>

<details>
<summary>Scenario: A plan waiting for you stays visible</summary>

```gherkin
@test @proved @spotWaiting
Scenario: A plan waiting for you stays visible
  Given the step is plan.intent-review and the last entry records plan.intent-review at 1200 milliseconds
  When completionDelay checks at 99999 milliseconds
  Then the result is -1
```

</details>

<details>
<summary>Scenario: A failure stays visible</summary>

```gherkin
@test @proved @spotFailed
Scenario: A failure stays visible
  Given the step is failed and the last entry records failed at 1200 milliseconds
  When completionDelay checks at 1200 milliseconds
  Then the result is -1
```

</details>

<details>
<summary>Scenario: An old completion doesn't hide new work</summary>

```gherkin
@test @proved @spotStaleCompletion
Scenario: An old completion doesn't hide new work
  Given the step is plan.spec and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 7000 milliseconds
  Then the result is -1
```

</details>

<details>
<summary>Scenario: An unconfirmed completion isn't enough</summary>

```gherkin
@test @proved @spotMissing
Scenario: An unconfirmed completion isn't enough
  Given the step is ship.done and the last entry records ship.ci at 1200 milliseconds
  When completionDelay checks at 7000 milliseconds
  Then the result is -1
```

</details>

<details>
<summary>Scenario: reject an expiry while waiting</summary>

```gherkin
@test @refuted @refuteWaitingExpiry
Scenario: reject an expiry while waiting
  Given the step is plan.intent-review and the last entry records plan.intent-review at 1200 milliseconds
  When completionDelay checks at 99999 milliseconds
  Then zero is rejected
```

</details>

</details>

<details>
<summary>A completed plan stays visible for five seconds from the recorded time, with at most five seconds left if the clock moves back</summary>

```mermaid
flowchart LR
    A["Recorded completion"] --> B["Visible for five seconds"] --> C["Return zero"]
```

**Caption:** A refresh uses the original completion time, not the refresh time.

**Formal spec**

[`completion-delay.ts:1-7`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

```typescript
export function completionDelay(step: string, recordedStep: string, completedAt: number, now: number): number {
  //@ ensures \result === -1 <==> (step !== "ship.done" || step !== recordedStep)
  // A completed plan stays visible for five seconds from the recorded time, with at most five seconds left if the clock moves back
  //@ ensures step === "ship.done" && recordedStep === step && now < completedAt ==> \result === 5000
  //@ ensures step === "ship.done" && recordedStep === step && now >= completedAt && now - completedAt < 5000 ==> \result === 5000 - (now - completedAt)
  //@ ensures step === "ship.done" && recordedStep === step && now - completedAt >= 5000 ==> \result === 0
```

**Tests**

<details>
<summary>Scenario: Clock skew cannot extend one timer past five seconds</summary>

```gherkin
@test @proved @spotFuture
Scenario: Clock skew cannot extend one timer past five seconds
  Given the step is ship.done and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 1199 milliseconds
  Then the result is 5000
```

</details>

<details>
<summary>Scenario: A fresh completion has five seconds left</summary>

```gherkin
@test @proved @spotJustDone
Scenario: A fresh completion has five seconds left
  Given the step is ship.done and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 1200 milliseconds
  Then the result is 5000
```

</details>

<details>
<summary>Scenario: The last millisecond stays visible</summary>

```gherkin
@test @proved @spotLastMillisecond
Scenario: The last millisecond stays visible
  Given the step is ship.done and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 6199 milliseconds
  Then the result is 1
```

</details>

<details>
<summary>Scenario: The bar expires at exactly five seconds</summary>

```gherkin
@test @proved @spotExpired
Scenario: The bar expires at exactly five seconds
  Given the step is ship.done and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 6200 milliseconds
  Then the result is 0
```

</details>

<details>
<summary>Scenario: Reopening an old plan doesn't restart its countdown</summary>

```gherkin
@test @proved @spotReopened
Scenario: Reopening an old plan doesn't restart its countdown
  Given the step is ship.done and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 6201 milliseconds
  Then the result is 0
```

</details>

<details>
<summary>Scenario: reject an early expiry</summary>

```gherkin
@test @refuted @refuteEarlyExpiry
Scenario: reject an early expiry
  Given the step is ship.done and the last entry records ship.done at 1200 milliseconds
  When completionDelay checks at 6199 milliseconds
  Then zero is rejected
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Visibility

**Step**:
The current plan step. Only `ship.done` marks a completed run.
_Avoid_: percentage

**Delay**:
Milliseconds to the next check. Zero means hide the bar and −1 means keep it without scheduling a check.
_Avoid_: time spent proving

## Relationships

- The last entry must match the current step before its timestamp can hide the bar.

## Flagged ambiguities

- The five seconds start at completion. A client that polls may update later.

## Trusted Computing Base

**Clock and inputs** *(assumed)*:
The caller supplies the current step, last recorded step and two valid JavaScript Date timestamps in whole milliseconds. → [`completionDelay`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

**Translation** *(assumed)*:
LemmaScript models numbers as integers. Both timestamps and the deadline fit the exact integer range. The proof assumes plain values and unchanged built-ins. → [`completionDelay`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

**Display** *(assumed)*:
Agents must refresh the correct project and ignore obsolete timers. Tests cover these calls, not the timing proof. → [`completionDelay`](https://github.com/githubnext/pdd-kit/blob/b8182c5f974f4eefea4900a2ae6cfdb49e2dd8bc/packages/core/src/progress/completion-delay.ts#L1-L7)

</details>
