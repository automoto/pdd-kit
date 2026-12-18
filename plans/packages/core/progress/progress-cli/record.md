Status: draft

# `pdd-kit tool progress record` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Records a step of a plan's verification only when it follows the step before it and its evidence holds, and shows where verification stands.
- **Entrypoints:**
  - `pdd-kit tool progress record` → `runProgress`, `isStep`, `transitionRefusal`, `tryRefusal`, `waitingOn`, `milestoneOf`, `finishesMilestone`, `planClaimRefusal`, `setupClaimRefusal`, `quickClaimRefusal`, `triesAfter`, `evidenceNeeded`, `receiptProblem`, `recordedWorktree`, `covers`, `gateStep`, `currentProof`, `allCovered`, `backendGate`, `planGate`, `sourceCovers`, `checkedConfig`: Records a step of a plan's verification only when it follows the step before it and its evidence holds, and shows where verification stands.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/record.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/record.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md) · [PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The person authorizes proving. The agent reports whether both independent reviewers passed the same round. PDD Kit checks the recorded step and current proof evidence, not the reviewers’ identities or verdicts.

## Decisions

The operation path replaces the old folder name. The approval and evidence requirements still apply. The `slug` parameter now holds the case-sensitive path below `plans/` without `.md`.

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool progress record` → [`runProgress`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/progress-cli.ts#L422-L444), [`isStep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L66-L68), `transitionRefusal`, `tryRefusal`, `waitingOn`, `milestoneOf`, `finishesMilestone`, `planClaimRefusal`, `setupClaimRefusal`, `quickClaimRefusal`, `triesAfter`, `evidenceNeeded`, `receiptProblem`, `recordedWorktree`, `covers`, `gateStep`, `currentProof`, `allCovered`, `backendGate`, `planGate`, `sourceCovers`, `checkedConfig`

- **Description:** Records a step of a plan's verification only when it follows the step before it and its evidence holds, and shows where verification stands.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`step-rules.ts:66-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L66-L68)

```typescript
export function isStep(word: string): boolean {
  // A step is a plan's, a backend setup's or inline work's, and nothing else is
  //@ ensures \result <==> (isPlanStep(word) || isSetupStep(word) || isQuickStep(word))
```

[`step-rules.ts:77-81`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L77-L81)

```typescript
export function transitionRefusal(current: string, next: string): string {
  // A plan needs approval before proving, a review round before proved, and proved before shipping. Planning can resume at any step
  //@ ensures \result === "" <==> (isPlanningStep(next) || (next === "approved" && current === "plan.ready") || (isProvingStep(next) && (current === "approved" || isProvingStep(current))) || (isResultStep(next) && isProvingStep(current) && (next !== "proved" || current === "prove.attack")) || (isShippingStep(next) && (current === "proved" || isShippingStep(current))))
  // Note: the reason each refusal gives.
  //@ ensures \result === (isPlanningStep(next) ? "" : next === "approved" ? (current === "plan.ready" ? "" : "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and start with Status: ready to prove") : isProvingStep(next) ? (current === "approved" || isProvingStep(current) ? "" : "proving starts only after the person approves the plan: record approved once they say to prove it") : next === "proved" && current !== "prove.attack" ? "record prove.attack --try N and finish both independent reviews in that round before recording proved" : isResultStep(next) ? (isProvingStep(current) ? "" : "a proof's result follows proving: record prove.implement first") : isShippingStep(next) ? (current === "proved" || isShippingStep(current) ? "" : "shipping follows a passing proof: record proved first") : "pdd-kit has no step " + next)
```

[`step-rules.ts:123-127`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L123-L127)

```typescript
export function tryRefusal(kind: string, previous: number, count: number): string {
  // A try is refused unless it is from 1 up to its cap, 5 reviews and 10 attacks, and starts over at 1, repeats the last try or is the next one
  //@ ensures \result === "" <==> (1 <= count && count <= tryCap(kind) && (count === 1 || count === previous || count === previous + 1))
  // Note: the reason each refusal gives.
  //@ ensures \result === (count < 1 ? "--try takes a whole number from 1, not " + count : count > tryCap(kind) ? (kind === "review" ? "reviewers get" : "security testing gets") + " at most " + tryCap(kind) + " tries, and this is try " + count + ": stop and ask the person how to go on" : count !== 1 && count !== previous && count !== previous + 1 ? "try " + count + " doesn't follow try " + previous + ": the next try is " + (previous + 1) : "")
```

[`step-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L135-L137)

```typescript
export function waitingOn(step: string): string {
  // Who the run waits on depends on its step alone: reviewers at plan.review, attackers at prove.attack, you to read, approve or unblock, tools while installing, nobody when done, else the agent
  //@ ensures \result === (step === "plan.review" ? "reviewers" : step === "prove.attack" ? "attackers" : step === "plan.intent-review" || step === "plan.ready" || step === "blocked" || step === "failed" ? "you" : step === "setup.install" ? "tools" : step === "ship.done" || step === "quick.done" ? "nobody" : "agent")
```

[`step-rules.ts:147-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L147-L150)

```typescript
export function milestoneOf(step: string): number {
  // Each of a plan's steps belongs to one of the eight milestones, in the order a plan goes through them, and nothing else belongs to any
  //@ ensures \result === (step === "plan.intent" || step === "plan.backend" ? 0 : step === "plan.spec" || step === "plan.check" ? 1 : step === "plan.review" ? 2 : step === "plan.write" || step === "plan.intent-review" ? 3 : step === "plan.ready" || step === "approved" ? 4 : step === "prove.implement" ? 5 : step === "prove.attack" || step === "prove.repair" || isResultStep(step) ? 6 : isShippingStep(step) ? 7 : -1)
  //@ ensures isPlanStep(step) <==> (0 <= \result && \result <= 7)
```

[`step-rules.ts:163-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L163-L165)

```typescript
export function finishesMilestone(step: string): boolean {
  // Only approval, a passing proof and a finished ship finish their milestone
  //@ ensures \result <==> (step === "approved" || step === "proved" || step === "ship.done")
```

[`step-rules.ts:175-179`](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/step-rules.ts#L175-L179)

```typescript
export function planClaimRefusal(slugOk: boolean, slug: string, step: string, current: string, previousTries: number, tryGiven: boolean, count: number, backendGiven: boolean, noteGiven: boolean): string {
  // A plan's claim fits only a plan's step that follows its current one, with a try exactly when the step counts tries and within its rule, a backend for plan.backend and a reason for blocked or failed
  //@ ensures \result === "" <==> (slugOk && isPlanStep(step) && transitionRefusal(current, step) === "" && (tryKindOf(step) !== "" ? tryGiven && tryRefusal(tryKindOf(step), previousTries, count) === "" : !tryGiven) && (step !== "plan.backend" || backendGiven) && ((step !== "blocked" && step !== "failed") || noteGiven))
  // Note: the reason each refusal gives, the first that holds.
  //@ ensures \result === (!slugOk ? "\"" + slug + "\" isn't an operation path: use the path under plans/ without .md" : !isPlanStep(step) ? (isSetupStep(step) ? step + " belongs to a backend's setup: record it with --setup BACKEND" : step + " belongs to inline work: record it with --quick") : transitionRefusal(current, step) !== "" ? transitionRefusal(current, step) : tryKindOf(step) !== "" && !tryGiven ? step + " counts tries: give the try with --try N" : tryKindOf(step) !== "" && tryRefusal(tryKindOf(step), previousTries, count) !== "" ? tryRefusal(tryKindOf(step), previousTries, count) : tryKindOf(step) === "" && tryGiven ? step + " counts no tries, so it takes no --try" : step === "plan.backend" && !backendGiven ? "plan.backend names the backend the plan chose: give it with --backend BACKEND" : (step === "blocked" || step === "failed") && !noteGiven ? step + " says why: give the reason with --note TEXT" : "")
```

[`step-rules.ts:199-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L199-L202)

```typescript
export function setupClaimRefusal(step: string, tryGiven: boolean): string {
  // A backend's setup takes only its own steps, and never a try
  //@ ensures \result === "" <==> (isSetupStep(step) && !tryGiven)
  //@ ensures \result === (!isSetupStep(step) ? "a backend's setup records only setup.install, setup.connect, setup.ready, not " + step : tryGiven ? step + " counts no tries, so it takes no --try" : "")
```

[`step-rules.ts:209-212`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L209-L212)

```typescript
export function quickClaimRefusal(step: string, tryGiven: boolean): string {
  // Inline work takes only its own steps, and never a try
  //@ ensures \result === "" <==> (isQuickStep(step) && !tryGiven)
  //@ ensures \result === (!isQuickStep(step) ? "inline work records only quick.checking and quick.done, not " + step : tryGiven ? step + " counts no tries, so it takes no --try" : "")
```

[`step-rules.ts:225-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L225-L228)

```typescript
export function triesAfter(step: string, tryGiven: boolean, count: number, review: number, attack: number): Tries {
  // A claim's try sets the count of the kind its step counts, approval sets reviews back to 0 and a proof's result sets attacks back to 0, and nothing else moves them
  //@ ensures \result.review === (step === "approved" ? 0 : step === "plan.review" && tryGiven ? count : review)
  //@ ensures \result.attack === (isResultStep(step) ? 0 : step === "prove.attack" && tryGiven ? count : attack)
```

[`step-rules.ts:239-241`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L239-L241)

```typescript
export function evidenceNeeded(target: string, step: string): string {
  // Each of plan.ready, proved, ship.done and setup.ready is checked against its own evidence before it is recorded, and no other step needs evidence
  //@ ensures \result === (target === "plan" && step === "plan.ready" ? "plan-ready" : target === "plan" && step === "proved" ? "proved" : target === "plan" && step === "ship.done" ? "shipped" : target === "setup" && step === "setup.ready" ? "setup-ready" : "")
```

[`step-rules.ts:257-260`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L257-L260)

```typescript
export function receiptProblem(found: boolean, exitCode: number, sameFiles: boolean, covered: boolean): string {
  // A run shows a step only when it is recorded, exited 0, ran on the files as they are now and checked every file the plan proves
  //@ ensures \result === "" <==> (found && exitCode === 0 && sameFiles && covered)
  //@ ensures \result === (!found ? "none" : exitCode !== 0 ? "failed" : !sameFiles ? "stale" : !covered ? "uncovered" : "")
```

[`step-rules.ts:269-271`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L269-L271)

```typescript
export function recordedWorktree(exitCode: number, worktree: string): string {
  // A receipt records the files' fingerprint only for a run that passed, so a failed run's receipt matches no files
  //@ ensures \result === (exitCode === 0 ? worktree : "")
```

[`step-rules.ts:281-283`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L281-L283)

```typescript
export function covers(target: string, folder: boolean, stem: string, unit: string): boolean {
  // A target covers a file when it is the file, a folder holding it, or a file it shares its name with up to a dot in the same folder, as x.ts covers x.spec.lean
  //@ ensures \result === (unit === target || (folder ? (target === "" || unit.slice(0, target.length + 1) === target + "/") : (stem !== "" && unit.slice(0, stem.length + 1) === stem + "." && unit.slice(stem.length + 1).indexOf("/") < 0)))
```

[`step-rules.ts:290-296`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L290-L296)

```typescript
export function gateStep(gate: string, current: string): string {
  // Each gate records only its own step, and only from the steps before it in its stage
  //@ ensures \result === (gate === "plan check" && (current === "plan.intent" || current === "plan.backend" || current === "plan.spec") ? "plan.check" : gate === "trust-gate" && (current === "ship.build" || current === "ship.ci") ? "ship.done" : gate === "ready" && current !== "setup.ready" ? "setup.ready" : "")
  // A plan's step that a gate records may follow the plan's step, and never moves the plan back to an earlier milestone
  //@ ensures \result === "" || \result === "setup.ready" || (transitionRefusal(current, \result) === "" && milestoneOf(current) <= milestoneOf(\result))
  // Recording a gate's step once leaves the same gate no step to record again
  //@ ensures \result === "" || (\result !== current && gateStep(gate, \result) === "")
```

[`step-rules.ts:310-312`](https://github.com/githubnext/pdd-kit/blob/2940d6e0c0ba40d26755520c72a678f04a6e738a/packages/core/src/progress/step-rules.ts#L310-L312)

```typescript
export function currentProof(exitCode: number, saved: string, now: string): boolean {
  // A proof counts only when it passed and both fingerprints are present and equal
  //@ ensures \result <==> (exitCode === 0 && saved === now && now !== "")
```

[`step-rules.ts:318-321`](https://github.com/githubnext/pdd-kit/blob/2940d6e0c0ba40d26755520c72a678f04a6e738a/packages/core/src/progress/step-rules.ts#L318-L321)

```typescript
export function allCovered(required: readonly string[], checked: readonly string[]): boolean {
  //@ type i nat
  // Coverage needs a nonempty list and a match for every required name, not merely the same number of names
  //@ ensures \result <==> (required.length > 0 && forall(k: nat, k < required.length ==> checked.includes(required[k])))
```

[`step-rules.ts:333-337`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L333-L337)

```typescript
export function backendGate(tool: string, args: readonly string[], exitCode: number, inProject: boolean, recorded: boolean): string {
  // Only a passing setup check with a receipt or a passing trust gate check for this project can advance progress
  //@ ensures \result === "ready" <==> (inProject && exitCode === 0 && recorded && tool === "ready")
  //@ ensures \result === "trust-gate" <==> (inProject && exitCode === 0 && tool === "trust-gate" && args.includes("--check"))
  //@ ensures \result === "" || \result === "ready" || \result === "trust-gate"
```

[`step-rules.ts:345-347`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L345-L347)

```typescript
export function planGate(gate: string, subject: string, slug: string, backends: readonly string[]): boolean {
  // A plan check concerns only the named plan, a trust gate only plans using that backend, and a setup check no plan
  //@ ensures \result <==> ((gate === "plan check" && subject === slug) || (gate === "trust-gate" && exists(i: nat, i < backends.length && backends[i] === subject)))
```

[`step-rules.ts:364-366`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/step-rules.ts#L364-L366)

```typescript
export function sourceCovers(backend: string, target: string, folder: boolean, stem: string, unit: string, crate: string, lean: string): boolean {
  // Only Verus covers folders, only for Rust in the same crate; other source gates cover their exact inputs and LemmaScript's own Lean files
  //@ ensures \result <==> ((backend === "verus" && unit.length >= 3 && unit.slice(unit.length - 3, unit.length) === ".rs" && (folder ? covers(target, true, "", unit) && covers(crate, true, "", target) : unit === target)) || (!folder && stem !== "" && ((backend === "lemmascript" && (target === stem + ".ts" || target === stem + ".mts" || target === stem + ".cts") && (unit === target || (lean !== "" && (unit === lean + ".types.lean" || unit === lean + ".def.lean" || unit === lean + ".spec.lean" || unit === lean + ".proof.lean")))) || (backend === "pulse-c" && (target === stem + ".c" || target === stem + ".h") && unit === target) || (backend === "pulse-csharp" && target === stem + ".cs" && unit === target))))
```

[`step-rules.ts:381-384`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/step-rules.ts#L381-L384)

```typescript
export function checkedConfig(spec: string, config: string, stem: string): string {
  // A TLC run credits only the configuration with its own same-named module beside it, never another pair in that folder
  //@ ensures \result !== "" <==> (stem !== "" && spec === stem + ".tla" && config === stem + ".cfg")
  //@ ensures \result === "" || \result === config
```

</details>

### Invariants

<details>
<summary>A step is a plan's, a backend setup's or inline work's, and nothing else is</summary>

```mermaid
flowchart LR
  W["word"] --> P{"a plan's step?"}
  P -- "plan.intent … ship.done" --> S[step]
  W --> U{"a setup step?"}
  U -- "setup.install, setup.connect, setup.ready" --> S
  W --> Q{"inline work?"}
  Q -- "quick.checking, quick.done" --> S
  W -- "plan.done, anything else" --> N[no step]
```

**Caption:** Only the plan's, setup's and inline work's steps are steps.

**Formal spec**

[`step-rules.ts:66-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L66-L68)

```typescript
export function isStep(word: string): boolean {
  // A step is a plan's, a backend setup's or inline work's, and nothing else is
  //@ ensures \result <==> (isPlanStep(word) || isSetupStep(word) || isQuickStep(word))
```

**Tests**

<details>
<summary>Scenario: ship.ci is a step.</summary>

```gherkin
@test @proved @spotIsStep
Scenario: ship.ci is a step.
  Given isStep("ship.ci")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: plan.done is no step.</summary>

```gherkin
@test @proved @spotNotAStep
Scenario: plan.done is no step.
  Given isStep("plan.done")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: not_a_step_counts</summary>

```gherkin
@test @refuted @refuteNotAStepCounts
Scenario: not_a_step_counts
  Given isStep("plan.done")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: progress-rules.ts's lists of steps, milestones and caps are the ones step-rules.ts decides by</summary>

```gherkin
@integration @passed
Scenario: progress-rules.ts's lists of steps, milestones and caps are the ones step-rules.ts decides by
  Given every step and words near them
  When  the rules and progress-rules.ts's lists read each
  Then  they agree on each step class, the milestones and the caps
```

</details>

</details>

<details>
<summary>A plan needs approval before proving, a review round before proved, and proved before shipping. Planning can resume at any step</summary>

```mermaid
flowchart LR
  Ready["Plan ready"] -->|Person approves| Work["Proving"]
  Work --> Review["Independent review"]
  Review -->|Repair needed| Repair["Repair"] --> Review
  Review -->|Record proved| Done["Proven"] --> Ship["Shipping"]
  Work --> Stop["Blocked or failed"]
  Review --> Stop
  Repair --> Stop
```

**Caption:** Only a review round can lead to `proved`. A repair requires another round. Returning to planning requires fresh approval before proving again.

**Formal spec**

[`step-rules.ts:77-81`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L77-L81)

```typescript
export function transitionRefusal(current: string, next: string): string {
  // A plan needs approval before proving, a review round before proved, and proved before shipping. Planning can resume at any step
  //@ ensures \result === "" <==> (isPlanningStep(next) || (next === "approved" && current === "plan.ready") || (isProvingStep(next) && (current === "approved" || isProvingStep(current))) || (isResultStep(next) && isProvingStep(current) && (next !== "proved" || current === "prove.attack")) || (isShippingStep(next) && (current === "proved" || isShippingStep(current))))
  // Note: the reason each refusal gives.
  //@ ensures \result === (isPlanningStep(next) ? "" : next === "approved" ? (current === "plan.ready" ? "" : "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and start with Status: ready to prove") : isProvingStep(next) ? (current === "approved" || isProvingStep(current) ? "" : "proving starts only after the person approves the plan: record approved once they say to prove it") : next === "proved" && current !== "prove.attack" ? "record prove.attack --try N and finish both independent reviews in that round before recording proved" : isResultStep(next) ? (isProvingStep(current) ? "" : "a proof's result follows proving: record prove.implement first") : isShippingStep(next) ? (current === "proved" || isShippingStep(current) ? "" : "shipping follows a passing proof: record proved first") : "pdd-kit has no step " + next)
```

**Tests**

<details>
<summary>Scenario: proving before approval is refused.</summary>

```gherkin
@test @proved @spotProvingBeforeApproval
Scenario: proving before approval is refused.
  Given transitionRefusal("plan.write", "prove.implement")
  When  the rule decides
  Then  it gives "proving starts only after the person approves the plan: record approved once they say to prove it"
```

</details>

<details>
<summary>Scenario: approval follows plan.ready.</summary>

```gherkin
@test @proved @spotApprovalFromReady
Scenario: approval follows plan.ready.
  Given transitionRefusal("plan.ready", "approved")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: approval anywhere else is refused.</summary>

```gherkin
@test @proved @spotApprovalElsewhere
Scenario: approval anywhere else is refused.
  Given transitionRefusal("plan.review", "approved")
  When  the rule decides
  Then  it gives "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and start with Status: ready to prove"
```

</details>

<details>
<summary>Scenario: a planning step may follow a proof.</summary>

```gherkin
@test @proved @spotPlanningAnytime
Scenario: a planning step may follow a proof.
  Given transitionRefusal("proved", "plan.spec")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: implementation alone cannot finish a proof.</summary>

```gherkin
@test @proved @spotNeedsReview
Scenario: implementation alone cannot finish a proof.
  Given transitionRefusal("prove.implement", "proved")
  When  the rule decides
  Then  it gives "record prove.attack --try N and finish both independent reviews in that round before recording proved"
```

</details>

<details>
<summary>Scenario: a repair needs another review.</summary>

```gherkin
@test @proved @spotRepairNeedsReview
Scenario: a repair needs another review.
  Given transitionRefusal("prove.repair", "proved")
  When  the rule decides
  Then  it gives "record prove.attack --try N and finish both independent reviews in that round before recording proved"
```

</details>

<details>
<summary>Scenario: the agent can report success after independent review.</summary>

```gherkin
@test @proved @spotResultAfterProving
Scenario: the agent can report success after independent review.
  Given transitionRefusal("prove.attack", "proved")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: skip_proof_review</summary>

```gherkin
@test @refuted @refuteSkipReview
Scenario: skip_proof_review
  Given transitionRefusal("prove.implement", "proved")
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: skip_review_after_repair</summary>

```gherkin
@test @refuted @refuteSkipReviewAfterRepair
Scenario: skip_review_after_repair
  Given transitionRefusal("prove.repair", "proved")
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: a check passes before review</summary>

```gherkin
@integration @passed
Scenario: a check passes before review
  Given a person approved the plan and the proof check passed
  When  the agent tries to record proved before review or immediately after a repair
  Then  the claim is refused and the plan cannot enter shipping
  When  the agent records another review round and reports success with current evidence
  Then  the plan can enter shipping
```

</details>

<details>
<summary>Scenario: shipping before a passing proof is refused.</summary>

```gherkin
@test @proved @spotShipBeforeProved
Scenario: shipping before a passing proof is refused.
  Given transitionRefusal("prove.repair", "ship.build")
  When  the rule decides
  Then  it gives "shipping follows a passing proof: record proved first"
```

</details>

<details>
<summary>Scenario: shipping follows a passing proof.</summary>

```gherkin
@test @proved @spotShipAfterProved
Scenario: shipping follows a passing proof.
  Given transitionRefusal("proved", "ship.build")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: proving_before_approval</summary>

```gherkin
@test @refuted @refuteProvingBeforeApproval
Scenario: proving_before_approval
  Given transitionRefusal("plan.write", "prove.implement")
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: approval_without_ready</summary>

```gherkin
@test @refuted @refuteApprovalWithoutReady
Scenario: approval_without_ready
  Given transitionRefusal("plan.review", "approved")
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: ship_before_proved</summary>

```gherkin
@test @refuted @refuteShipBeforeProved
Scenario: ship_before_proved
  Given transitionRefusal("prove.repair", "ship.build")
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: which step may follow which, the tries, who the run waits on and what finishes a milestone are as the inline code decided, for every pair of steps</summary>

```gherkin
@integration @passed
Scenario: which step may follow which, the tries, who the run waits on and what finishes a milestone are as the inline code decided, for every pair of steps
  Given every pair of steps and words, and every try from -2 to 13 after 0 to 12
  When  the rules and the earlier inline code decide
  Then  they agree
```

</details>

<details>
<summary>Scenario: proving before the person approves is refused, and the record is left as it was</summary>

```gherkin
@integration @passed
Scenario: proving before the person approves is refused, and the record is left as it was
  Given a project whose plan is not approved
  When  prove.attack is recorded
  Then  it is refused and the record is unchanged
```

</details>

</details>

<details>
<summary>A try is refused unless it is from 1 up to its cap, 5 reviews and 10 attacks, and starts over at 1, repeats the last try or is the next one</summary>

```mermaid
flowchart LR
  T["try count after previous"] --> L{"1 ≤ count ≤ cap? (5 reviews, 10 attacks)"}
  L -- no --> R["refused: below 1, or stop and ask"]
  L -- yes --> O{"1, the same, or previous + 1?"}
  O -- no --> S["refused: the next try is previous + 1"]
  O -- yes --> A["accepted"]
```

**Caption:** Review rounds stop at 5 and attack rounds at 10, one at a time.

**Formal spec**

[`step-rules.ts:123-127`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L123-L127)

```typescript
export function tryRefusal(kind: string, previous: number, count: number): string {
  // A try is refused unless it is from 1 up to its cap, 5 reviews and 10 attacks, and starts over at 1, repeats the last try or is the next one
  //@ ensures \result === "" <==> (1 <= count && count <= tryCap(kind) && (count === 1 || count === previous || count === previous + 1))
  // Note: the reason each refusal gives.
  //@ ensures \result === (count < 1 ? "--try takes a whole number from 1, not " + count : count > tryCap(kind) ? (kind === "review" ? "reviewers get" : "security testing gets") + " at most " + tryCap(kind) + " tries, and this is try " + count + ": stop and ask the person how to go on" : count !== 1 && count !== previous && count !== previous + 1 ? "try " + count + " doesn't follow try " + previous + ": the next try is " + (previous + 1) : "")
```

**Tests**

<details>
<summary>Scenario: a sixth review try is refused.</summary>

```gherkin
@test @proved @spotReviewCap
Scenario: a sixth review try is refused.
  Given tryRefusal("review", 5, 6)
  When  the rule decides
  Then  it gives "reviewers get at most 5 tries, and this is try 6: stop and ask the person how to go on"
```

</details>

<details>
<summary>Scenario: a tenth attack try follows the ninth.</summary>

```gherkin
@test @proved @spotAttackTenth
Scenario: a tenth attack try follows the ninth.
  Given tryRefusal("attack", 9, 10)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: an eleventh attack try is refused.</summary>

```gherkin
@test @proved @spotAttackCap
Scenario: an eleventh attack try is refused.
  Given tryRefusal("attack", 10, 11)
  When  the rule decides
  Then  it gives "security testing gets at most 10 tries, and this is try 11: stop and ask the person how to go on"
```

</details>

<details>
<summary>Scenario: a try that skips one is refused.</summary>

```gherkin
@test @proved @spotTrySkips
Scenario: a try that skips one is refused.
  Given tryRefusal("review", 1, 3)
  When  the rule decides
  Then  it gives "try 3 doesn't follow try 1: the next try is 2"
```

</details>

<details>
<summary>Scenario: a try may repeat the last one.</summary>

```gherkin
@test @proved @spotTryRepeats
Scenario: a try may repeat the last one.
  Given tryRefusal("review", 2, 2)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a try may start over at 1.</summary>

```gherkin
@test @proved @spotTryStartsOver
Scenario: a try may start over at 1.
  Given tryRefusal("review", 4, 1)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a try below 1 is refused.</summary>

```gherkin
@test @proved @spotTryZero
Scenario: a try below 1 is refused.
  Given tryRefusal("attack", 0, 0)
  When  the rule decides
  Then  it gives "--try takes a whole number from 1, not 0"
```

</details>

<details>
<summary>Scenario: sixth_review</summary>

```gherkin
@test @refuted @refuteSixthReview
Scenario: sixth_review
  Given tryRefusal("review", 5, 6)
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: eleventh_attack</summary>

```gherkin
@test @refuted @refuteEleventhAttack
Scenario: eleventh_attack
  Given tryRefusal("attack", 10, 11)
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: try_skips</summary>

```gherkin
@test @refuted @refuteTrySkips
Scenario: try_skips
  Given tryRefusal("review", 1, 3)
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: reviewer tries go one at a time, may start over, and stop at five</summary>

```gherkin
@integration @passed
Scenario: reviewer tries go one at a time, may start over, and stop at five
  Given a plan at plan.review
  When  tries 1, 2, 1, 3 and 6 are recorded
  Then  the skipping and sixth tries are refused
```

</details>

</details>

<details>
<summary>Who the run waits on depends on its step alone: reviewers at plan.review, attackers at prove.attack, you to read, approve or unblock, tools while installing, nobody when done, else the agent</summary>

```mermaid
flowchart LR
  R["plan.review"] --> RV[reviewers]
  A["prove.attack"] --> AT[attackers]
  Y["plan.intent-review, plan.ready, blocked, failed"] --> YOU[you]
  I["setup.install"] --> T[tools]
  D["ship.done, quick.done"] --> N[nobody]
  O["any other"] --> AG[agent]
```

**Caption:** Who the run waits on is derived from its step, never claimed.

**Formal spec**

[`step-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L135-L137)

```typescript
export function waitingOn(step: string): string {
  // Who the run waits on depends on its step alone: reviewers at plan.review, attackers at prove.attack, you to read, approve or unblock, tools while installing, nobody when done, else the agent
  //@ ensures \result === (step === "plan.review" ? "reviewers" : step === "prove.attack" ? "attackers" : step === "plan.intent-review" || step === "plan.ready" || step === "blocked" || step === "failed" ? "you" : step === "setup.install" ? "tools" : step === "ship.done" || step === "quick.done" ? "nobody" : "agent")
```

**Tests**

<details>
<summary>Scenario: approval waits on you.</summary>

```gherkin
@test @proved @spotWaitingOnYou
Scenario: approval waits on you.
  Given waitingOn("plan.ready")
  When  the rule decides
  Then  it gives "you"
```

</details>

<details>
<summary>Scenario: reviews wait on the reviewers.</summary>

```gherkin
@test @proved @spotWaitingOnReviewers
Scenario: reviews wait on the reviewers.
  Given waitingOn("plan.review")
  When  the rule decides
  Then  it gives "reviewers"
```

</details>

<details>
<summary>Scenario: security testing waits on the attackers.</summary>

```gherkin
@test @proved @spotWaitingOnAttackers
Scenario: security testing waits on the attackers.
  Given waitingOn("prove.attack")
  When  the rule decides
  Then  it gives "attackers"
```

</details>

<details>
<summary>Scenario: installing a backend waits on the tools.</summary>

```gherkin
@test @proved @spotWaitingOnTools
Scenario: installing a backend waits on the tools.
  Given waitingOn("setup.install")
  When  the rule decides
  Then  it gives "tools"
```

</details>

<details>
<summary>Scenario: a shipped plan waits on nobody.</summary>

```gherkin
@test @proved @spotWaitingOnNobody
Scenario: a shipped plan waits on nobody.
  Given waitingOn("ship.done")
  When  the rule decides
  Then  it gives "nobody"
```

</details>

<details>
<summary>Scenario: writing the proof waits on the agent.</summary>

```gherkin
@test @proved @spotWaitingOnAgent
Scenario: writing the proof waits on the agent.
  Given waitingOn("prove.implement")
  When  the rule decides
  Then  it gives "agent"
```

</details>

</details>

<details>
<summary>Each of a plan's steps belongs to one of the eight milestones, in the order a plan goes through them, and nothing else belongs to any</summary>

```mermaid
flowchart LR
  S0["plan.intent, plan.backend"] --> M0[0]
  S4["plan.ready, approved"] --> M4[4]
  S6["prove.attack, prove.repair, proved, blocked, failed"] --> M6[6]
  S7["ship.*"] --> M7[7]
  X["setup.ready"] --> MX["-1"]
```

**Caption:** Each plan step sits under one of the eight milestones, in order.

**Formal spec**

[`step-rules.ts:147-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L147-L150)

```typescript
export function milestoneOf(step: string): number {
  // Each of a plan's steps belongs to one of the eight milestones, in the order a plan goes through them, and nothing else belongs to any
  //@ ensures \result === (step === "plan.intent" || step === "plan.backend" ? 0 : step === "plan.spec" || step === "plan.check" ? 1 : step === "plan.review" ? 2 : step === "plan.write" || step === "plan.intent-review" ? 3 : step === "plan.ready" || step === "approved" ? 4 : step === "prove.implement" ? 5 : step === "prove.attack" || step === "prove.repair" || isResultStep(step) ? 6 : isShippingStep(step) ? 7 : -1)
  //@ ensures isPlanStep(step) <==> (0 <= \result && \result <= 7)
```

**Tests**

<details>
<summary>Scenario: a blocked proof sits under security testing.</summary>

```gherkin
@test @proved @spotMilestoneResult
Scenario: a blocked proof sits under security testing.
  Given milestoneOf("blocked")
  When  the rule decides
  Then  it gives 6
```

</details>

<details>
<summary>Scenario: a setup step has no plan milestone.</summary>

```gherkin
@test @proved @spotMilestoneNotAStep
Scenario: a setup step has no plan milestone.
  Given milestoneOf("setup.ready")
  When  the rule decides
  Then  it gives -1
```

</details>

</details>

<details>
<summary>Only approval, a passing proof and a finished ship finish their milestone</summary>

```mermaid
flowchart LR
  A["approved"] --> F["finishes its milestone"]
  P["proved"] --> F
  S["ship.done"] --> F
  O["any other step, blocked and failed too"] --> N["finishes none"]
```

**Caption:** Only approval, a passing proof and a finished ship mark their milestone done.

**Formal spec**

[`step-rules.ts:163-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L163-L165)

```typescript
export function finishesMilestone(step: string): boolean {
  // Only approval, a passing proof and a finished ship finish their milestone
  //@ ensures \result <==> (step === "approved" || step === "proved" || step === "ship.done")
```

**Tests**

<details>
<summary>Scenario: approval finishes its milestone.</summary>

```gherkin
@test @proved @spotApprovalFinishes
Scenario: approval finishes its milestone.
  Given finishesMilestone("approved")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a blocked proof finishes no milestone.</summary>

```gherkin
@test @proved @spotBlockedFinishesNothing
Scenario: a blocked proof finishes no milestone.
  Given finishesMilestone("blocked")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: blocked_finishes</summary>

```gherkin
@test @refuted @refuteBlockedFinishes
Scenario: blocked_finishes
  Given finishesMilestone("blocked")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

</details>

<details>
<summary>A plan's claim fits only a plan's step that follows its current one, with a try exactly when the step counts tries and within its rule, a backend for plan.backend and a reason for blocked or failed</summary>

```mermaid
flowchart TD
  C["a plan's claim"] --> S{"slug?"}
  S -- no --> R1[refused]
  S -- yes --> P{"a plan's step?"}
  P -- no --> R2["refused: setup or inline work"]
  P -- yes --> T{"follows the current step?"}
  T -- no --> R3[transition refusal]
  T -- yes --> K{"counts tries?"}
  K -- "yes, no --try" --> R4[refused]
  K -- "yes, --try" --> TR{"try rule"}
  K -- "no, --try" --> R5[refused]
  TR -- refused --> R6[refused]
  K -- "no, none" --> B{"plan.backend without a backend, or blocked/failed without a note?"}
  TR -- ok --> B
  B -- yes --> R7[refused]
  B -- no --> OK[fits]
```

**Caption:** A claim fits only a following step, with its try, backend or reason as the step needs.

**Formal spec**

[`step-rules.ts:175-179`](https://github.com/githubnext/pdd-kit/blob/e13a4aa58387873c050bf8d2ee925c7bdbfe48f3/packages/core/src/progress/step-rules.ts#L175-L179)

```typescript
export function planClaimRefusal(slugOk: boolean, slug: string, step: string, current: string, previousTries: number, tryGiven: boolean, count: number, backendGiven: boolean, noteGiven: boolean): string {
  // A plan's claim fits only a plan's step that follows its current one, with a try exactly when the step counts tries and within its rule, a backend for plan.backend and a reason for blocked or failed
  //@ ensures \result === "" <==> (slugOk && isPlanStep(step) && transitionRefusal(current, step) === "" && (tryKindOf(step) !== "" ? tryGiven && tryRefusal(tryKindOf(step), previousTries, count) === "" : !tryGiven) && (step !== "plan.backend" || backendGiven) && ((step !== "blocked" && step !== "failed") || noteGiven))
  // Note: the reason each refusal gives, the first that holds.
  //@ ensures \result === (!slugOk ? "\"" + slug + "\" isn't an operation path: use the path under plans/ without .md" : !isPlanStep(step) ? (isSetupStep(step) ? step + " belongs to a backend's setup: record it with --setup BACKEND" : step + " belongs to inline work: record it with --quick") : transitionRefusal(current, step) !== "" ? transitionRefusal(current, step) : tryKindOf(step) !== "" && !tryGiven ? step + " counts tries: give the try with --try N" : tryKindOf(step) !== "" && tryRefusal(tryKindOf(step), previousTries, count) !== "" ? tryRefusal(tryKindOf(step), previousTries, count) : tryKindOf(step) === "" && tryGiven ? step + " counts no tries, so it takes no --try" : step === "plan.backend" && !backendGiven ? "plan.backend names the backend the plan chose: give it with --backend BACKEND" : (step === "blocked" || step === "failed") && !noteGiven ? step + " says why: give the reason with --note TEXT" : "")
```

**Tests**

<details>
<summary>Scenario: a review claim needs its try.</summary>

```gherkin
@test @proved @spotClaimNeedsTry
Scenario: a review claim needs its try.
  Given planClaimRefusal(true, "refunds", "plan.review", "plan.check", 0, false, 0, false, false)
  When  the rule decides
  Then  it gives "plan.review counts tries: give the try with --try N"
```

</details>

<details>
<summary>Scenario: a blocked claim needs its reason.</summary>

```gherkin
@test @proved @spotClaimNoteForBlocked
Scenario: a blocked claim needs its reason.
  Given planClaimRefusal(true, "refunds", "blocked", "prove.attack", 0, false, 0, false, false)
  When  the rule decides
  Then  it gives "blocked says why: give the reason with --note TEXT"
```

</details>

<details>
<summary>Scenario: a path outside the plan tree is refused.</summary>

```gherkin
@test @proved @spotClaimBadSlug
Scenario: a path outside the plan tree is refused.
  Given planClaimRefusal(false, "../refunds", "plan.intent", "", 0, false, 0, false, false)
  When  the rule decides
  Then  it gives "\"../refunds\" isn't an operation path: use the path under plans/ without .md"
```

</details>

<details>
<summary>Scenario: a first attack after writing the proof fits.</summary>

```gherkin
@test @proved @spotClaimFits
Scenario: a first attack after writing the proof fits.
  Given planClaimRefusal(true, "refunds", "prove.attack", "prove.implement", 0, true, 1, false, false)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: claim_without_try</summary>

```gherkin
@test @refuted @refuteClaimWithoutTry
Scenario: claim_without_try
  Given planClaimRefusal(true, "refunds", "plan.review", "plan.check", 0, false, 0, false, false)
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: a claim fits, and its tries move, as the inline code decided, for every step a claim can name</summary>

```gherkin
@integration @passed
Scenario: a claim fits, and its tries move, as the inline code decided, for every step a claim can name
  Given every step, current step, try, backend and note
  When  the rules and the earlier claimRefusal and applyClaim decide
  Then  they agree
```

</details>

</details>

<details>
<summary>A backend's setup takes only its own steps, and never a try</summary>

```mermaid
flowchart LR
  C["setup claim"] --> S{"setup step, no --try?"}
  S -- yes --> OK[fits]
  S -- no --> R[refused]
```

**Caption:** A backend's setup takes only its own steps, and never a try.

**Formal spec**

[`step-rules.ts:199-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L199-L202)

```typescript
export function setupClaimRefusal(step: string, tryGiven: boolean): string {
  // A backend's setup takes only its own steps, and never a try
  //@ ensures \result === "" <==> (isSetupStep(step) && !tryGiven)
  //@ ensures \result === (!isSetupStep(step) ? "a backend's setup records only setup.install, setup.connect, setup.ready, not " + step : tryGiven ? step + " counts no tries, so it takes no --try" : "")
```

**Tests**

<details>
<summary>Scenario: a setup claim takes no try.</summary>

```gherkin
@test @proved @spotSetupClaimTry
Scenario: a setup claim takes no try.
  Given setupClaimRefusal("setup.ready", true)
  When  the rule decides
  Then  it gives "setup.ready counts no tries, so it takes no --try"
```

</details>

</details>

<details>
<summary>Inline work takes only its own steps, and never a try</summary>

```mermaid
flowchart LR
  C["inline work claim"] --> S{"quick step, no --try?"}
  S -- yes --> OK[fits]
  S -- no --> R[refused]
```

**Caption:** Inline work takes only its own steps, and never a try.

**Formal spec**

[`step-rules.ts:209-212`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L209-L212)

```typescript
export function quickClaimRefusal(step: string, tryGiven: boolean): string {
  // Inline work takes only its own steps, and never a try
  //@ ensures \result === "" <==> (isQuickStep(step) && !tryGiven)
  //@ ensures \result === (!isQuickStep(step) ? "inline work records only quick.checking and quick.done, not " + step : tryGiven ? step + " counts no tries, so it takes no --try" : "")
```

**Tests**

<details>
<summary>Scenario: inline work may finish.</summary>

```gherkin
@test @proved @spotQuickClaim
Scenario: inline work may finish.
  Given quickClaimRefusal("quick.done", false)
  When  the rule decides
  Then  it gives ""
```

</details>

</details>

<details>
<summary>A claim's try sets the count of the kind its step counts, approval sets reviews back to 0 and a proof's result sets attacks back to 0, and nothing else moves them</summary>

```mermaid
flowchart LR
  A["approved"] --> R0["reviews 0"]
  RV["plan.review --try n"] --> RN["reviews n"]
  AT["prove.attack --try n"] --> AN["attacks n"]
  RS["proved, blocked, failed"] --> A0["attacks 0"]
```

**Caption:** Only a step's own try moves its count, and approval and a result set them back.

**Formal spec**

[`step-rules.ts:225-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L225-L228)

```typescript
export function triesAfter(step: string, tryGiven: boolean, count: number, review: number, attack: number): Tries {
  // A claim's try sets the count of the kind its step counts, approval sets reviews back to 0 and a proof's result sets attacks back to 0, and nothing else moves them
  //@ ensures \result.review === (step === "approved" ? 0 : step === "plan.review" && tryGiven ? count : review)
  //@ ensures \result.attack === (isResultStep(step) ? 0 : step === "prove.attack" && tryGiven ? count : attack)
```

**Tests**

<details>
<summary>Scenario: approval sets the reviews back to 0.</summary>

```gherkin
@test @proved @spotTriesResetOnApproval
Scenario: approval sets the reviews back to 0.
  Given triesAfter("approved", false, 0, 3, 0)
  When  the rule decides
  Then  its review count is 0
```

</details>

<details>
<summary>Scenario: an attack's try becomes the count.</summary>

```gherkin
@test @proved @spotTriesTakeTheTry
Scenario: an attack's try becomes the count.
  Given triesAfter("prove.attack", true, 4, 0, 3)
  When  the rule decides
  Then  its attack count is 4
```

</details>

<details>
<summary>Scenario: a failed proof sets the attacks back to 0.</summary>

```gherkin
@test @proved @spotTriesResetOnResult
Scenario: a failed proof sets the attacks back to 0.
  Given triesAfter("failed", false, 0, 0, 7)
  When  the rule decides
  Then  its attack count is 0
```

</details>

<details>
<summary>Scenario: tries_kept_on_approval</summary>

```gherkin
@test @refuted @refuteTriesKeptOnApproval
Scenario: tries_kept_on_approval
  Given triesAfter("approved", false, 0, 3, 0)
  When  the rule decides
  Then  it gives 3, which it can't
```

</details>

</details>

<details>
<summary>Each of plan.ready, proved, ship.done and setup.ready is checked against its own evidence before it is recorded, and no other step needs evidence</summary>

```mermaid
flowchart LR
  PR["plan.ready"] --> E1["plan check + inline status"]
  AP["approved"] --> E2["plan.ready first (transition)"]
  PV["prove.*"] --> E3["approved first (transition)"]
  PD["proved"] --> E4["each backend's passing run on the files as they are"]
  SD["ship.done"] --> E5["each gate current"]
  SR["setup.ready"] --> E6["a passing ready check"]
```

**Caption:** Every step that claims progress shows its evidence before it is recorded.

**Formal spec**

[`step-rules.ts:239-241`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L239-L241)

```typescript
export function evidenceNeeded(target: string, step: string): string {
  // Each of plan.ready, proved, ship.done and setup.ready is checked against its own evidence before it is recorded, and no other step needs evidence
  //@ ensures \result === (target === "plan" && step === "plan.ready" ? "plan-ready" : target === "plan" && step === "proved" ? "proved" : target === "plan" && step === "ship.done" ? "shipped" : target === "setup" && step === "setup.ready" ? "setup-ready" : "")
```

**Tests**

<details>
<summary>Scenario: proved needs a passing proof run.</summary>

```gherkin
@test @proved @spotEvidenceForProved
Scenario: proved needs a passing proof run.
  Given evidenceNeeded("plan", "proved")
  When  the rule decides
  Then  it gives "proved"
```

</details>

<details>
<summary>Scenario: approval needs no evidence beyond plan.ready.</summary>

```gherkin
@test @proved @spotEvidenceForApproved
Scenario: approval needs no evidence beyond plan.ready.
  Given evidenceNeeded("plan", "approved")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: setup.ready needs a passing ready check.</summary>

```gherkin
@test @proved @spotEvidenceForSetupReady
Scenario: setup.ready needs a passing ready check.
  Given evidenceNeeded("setup", "setup.ready")
  When  the rule decides
  Then  it gives "setup-ready"
```

</details>

<details>
<summary>Scenario: each step's evidence, and what a recorded run shows, are as evidence.ts decided</summary>

```gherkin
@integration @passed
Scenario: each step's evidence, and what a recorded run shows, are as evidence.ts decided
  Given every target and step, and every recorded run
  When  the rules and the earlier evidence.ts decide
  Then  they agree
```

</details>

<details>
<summary>Scenario: proved needs the plan's backend to have passed its trust account on the files as they are now</summary>

```gherkin
@integration @passed
Scenario: proved needs the plan's backend to have passed its trust account on the files as they are now
  Given a plan with a backend
  When  proved is recorded before a run, after a failed one and after the files change
  Then  each is refused
```

</details>

</details>

<details>
<summary>A run shows a step only when it is recorded, exited 0, ran on the files as they are now and checked every file the plan proves</summary>

```mermaid
flowchart LR
  R["recorded run"] --> F{"recorded?"}
  F -- no --> N[none]
  F -- yes --> X{"exit 0?"}
  X -- no --> FA[failed]
  X -- yes --> S{"same files?"}
  S -- no --> ST[stale]
  S -- yes --> C{"covers the plan's files?"}
  C -- no --> U[uncovered]
  C -- yes --> OK[passes]
```

**Caption:** A run counts only when it is recorded, exited 0, ran on the files as they are and checked every file the plan proves.

**Formal spec**

[`step-rules.ts:257-260`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L257-L260)

```typescript
export function receiptProblem(found: boolean, exitCode: number, sameFiles: boolean, covered: boolean): string {
  // A run shows a step only when it is recorded, exited 0, ran on the files as they are now and checked every file the plan proves
  //@ ensures \result === "" <==> (found && exitCode === 0 && sameFiles && covered)
  //@ ensures \result === (!found ? "none" : exitCode !== 0 ? "failed" : !sameFiles ? "stale" : !covered ? "uncovered" : "")
```

**Tests**

<details>
<summary>Scenario: a run on files that changed since is stale.</summary>

```gherkin
@test @proved @spotReceiptStale
Scenario: a run on files that changed since is stale.
  Given receiptProblem(true, 0, false, true)
  When  the rule decides
  Then  it gives "stale"
```

</details>

<details>
<summary>Scenario: a run that exited 1 failed.</summary>

```gherkin
@test @proved @spotReceiptFailed
Scenario: a run that exited 1 failed.
  Given receiptProblem(true, 1, true, true)
  When  the rule decides
  Then  it gives "failed"
```

</details>

<details>
<summary>Scenario: a passing run on the files as they are passes.</summary>

```gherkin
@test @proved @spotReceiptPasses
Scenario: a passing run on the files as they are passes.
  Given receiptProblem(true, 0, true, true)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a passing run that left a file the plan proves unchecked shows it uncovered.</summary>

```gherkin
@test @proved @spotReceiptUncovered
Scenario: a passing run that left a file the plan proves unchecked shows it uncovered.
  Given receiptProblem(true, 0, true, false)
  When  the rule decides
  Then  it gives "uncovered"
```

</details>

<details>
<summary>Scenario: stale_receipt_passes</summary>

```gherkin
@test @refuted @refuteStaleReceiptPasses
Scenario: stale_receipt_passes
  Given receiptProblem(true, 0, false, true)
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

<details>
<summary>Scenario: uncovered_run_passes</summary>

```gherkin
@test @refuted @refuteUncoveredRunPasses
Scenario: uncovered_run_passes
  Given receiptProblem(true, 0, true, false)
  When  the rule decides
  Then  it gives "", which it can't
```

</details>

</details>

<details>
<summary>A receipt records the files' fingerprint only for a run that passed, so a failed run's receipt matches no files</summary>

```mermaid
flowchart LR
  R["a gate run"] --> X{"exit 0?"}
  X -- yes --> W["receipt keeps the files' fingerprint"]
  X -- no --> N["receipt keeps none: it matches no files"]
```

**Caption:** Only a passing run leaves a fingerprint, so a failed receipt edited to read as a pass matches no files.

**Formal spec**

[`step-rules.ts:269-271`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L269-L271)

```typescript
export function recordedWorktree(exitCode: number, worktree: string): string {
  // A receipt records the files' fingerprint only for a run that passed, so a failed run's receipt matches no files
  //@ ensures \result === (exitCode === 0 ? worktree : "")
```

**Tests**

<details>
<summary>Scenario: a failed run records no fingerprint.</summary>

```gherkin
@test @proved @spotFailedRunNoFingerprint
Scenario: a failed run records no fingerprint.
  Given recordedWorktree(1, "f00d")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a passing run records the files' fingerprint.</summary>

```gherkin
@test @proved @spotPassingRunFingerprint
Scenario: a passing run records the files' fingerprint.
  Given recordedWorktree(0, "f00d")
  When  the rule decides
  Then  it gives "f00d"
```

</details>

<details>
<summary>Scenario: failed_run_fingerprinted</summary>

```gherkin
@test @refuted @refuteFailedRunFingerprinted
Scenario: failed_run_fingerprinted
  Given recordedWorktree(1, "f00d")
  When  the rule decides
  Then  it gives "f00d", which it can't
```

</details>

<details>
<summary>Scenario: a failed run's receipt records no fingerprint of the files, so passing it off as a pass shows nothing proved</summary>

```gherkin
@integration @passed
Scenario: a failed run's receipt records no fingerprint of the files, so passing it off as a pass shows nothing proved
  Given a failed trust run
  When  its receipt's exit code is edited to 0 and proved is recorded
  Then  the receipt has no fingerprint and proved is refused
```

</details>

</details>

<details>
<summary>A target covers a file when it is the file, a folder holding it, or a file it shares its name with up to a dot in the same folder, as x.ts covers x.spec.lean</summary>

```mermaid
flowchart LR
  T["target"] --> E{"the file itself?"}
  E -- yes --> Y[covered]
  E -- no --> D{"a folder?"}
  D -- yes --> I{"the top, or the file is inside it?"}
  I -- yes --> Y
  I -- no --> N[not covered]
  D -- no --> S{"same folder, named like it up to a dot?"}
  S -- yes --> Y
  S -- no --> N
```

**Caption:** This rule compares names alone. The source rule below also checks the backend and the crate. A folder match alone never proves a file or a TLC model.

**Formal spec**

[`step-rules.ts:281-283`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/step-rules.ts#L281-L283)

```typescript
export function covers(target: string, folder: boolean, stem: string, unit: string): boolean {
  // A target covers a file when it is the file, a folder holding it, or a file it shares its name with up to a dot in the same folder, as x.ts covers x.spec.lean
  //@ ensures \result === (unit === target || (folder ? (target === "" || unit.slice(0, target.length + 1) === target + "/") : (stem !== "" && unit.slice(0, stem.length + 1) === stem + "." && unit.slice(stem.length + 1).indexOf("/") < 0)))
```

**Tests**

<details>
<summary>Scenario: a file covers itself.</summary>

```gherkin
@test @proved @spotFileCoversItself
Scenario: a file covers itself.
  Given covers("src/a.ts", false, "src/a", "src/a.ts")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a file covers its proof's files beside it.</summary>

```gherkin
@test @proved @spotFileCoversItsSpec
Scenario: a file covers its proof's files beside it.
  Given covers("src/a.ts", false, "src/a", "src/a.spec.lean")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a file doesn't cover another file.</summary>

```gherkin
@test @proved @spotFileMissesOther
Scenario: a file doesn't cover another file.
  Given covers("src/a.ts", false, "src/a", "src/ab.ts")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a file doesn't cover a file in a folder named like it.</summary>

```gherkin
@test @proved @spotFileMissesFolderLikeIt
Scenario: a file doesn't cover a file in a folder named like it.
  Given covers("src/a.ts", false, "src/a", "src/a.d/b.ts")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a folder covers a file in it.</summary>

```gherkin
@test @proved @spotFolderCoversFileIn
Scenario: a folder covers a file in it.
  Given covers("models/tla/Handshake", true, "", "models/tla/Handshake/HandshakeSpec.tla")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a folder doesn't cover a folder named like it.</summary>

```gherkin
@test @proved @spotFolderMissesSibling
Scenario: a folder doesn't cover a folder named like it.
  Given covers("models/tla/Hand", true, "", "models/tla/Handshake/HandshakeSpec.tla")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: the project's top covers every file.</summary>

```gherkin
@test @proved @spotTopCoversAll
Scenario: the project's top covers every file.
  Given covers("", true, "", "crates/a/src/lib.rs")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: other_file_covered</summary>

```gherkin
@test @refuted @refuteOtherFileCovered
Scenario: other_file_covered
  Given covers("src/a.ts", false, "src/a", "src/ab.ts")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: proved needs passing runs that checked each file the plan's formal specs link, and names the ones they didn't</summary>

```gherkin
@integration @passed
Scenario: proved needs passing runs that checked each file the plan's formal specs link, and names the ones they didn't
  Given a plan whose formal spec links lib.ts, lib.spec.lean and other.ts
  When  proved is recorded after a passing run on lib.ts, on an unrelated file, then on both TypeScript files
  Then  the first two are refused naming the files left, and the third is recorded
```

</details>

<details>
<summary>Scenario: a gate's run is bound to what it was given to check: its files, Verus's crate, TLC's module and configuration, and nothing outside the project</summary>

```gherkin
@integration @passed
Scenario: a gate's run is bound to what it was given to check: its files, Verus's crate, TLC's module and configuration, and nothing outside the project
  Given trust and tlc calls with files, options, a crate and a spec
  When  their targets are read
  Then  only project files, the Verus scope, or the exact TLC pair count
```

</details>

</details>

<details>
<summary>Each gate records only its own step, and only from the steps before it in its stage</summary>

```mermaid
flowchart LR
  G["Passing check"] -->|Plan in preparation| C["plan.check"]
  G -->|Proof check| V["Receipt only"]
  G -->|Current gate during shipping| D["ship.done"]
  G -->|Setup not yet ready| Y["setup.ready"]
```

**Caption:** A proof check never marks a plan proven. The agent still has to report the review result.

**Formal spec**

[`step-rules.ts:290-296`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L290-L296)

```typescript
export function gateStep(gate: string, current: string): string {
  // Each gate records only its own step, and only from the steps before it in its stage
  //@ ensures \result === (gate === "plan check" && (current === "plan.intent" || current === "plan.backend" || current === "plan.spec") ? "plan.check" : gate === "trust-gate" && (current === "ship.build" || current === "ship.ci") ? "ship.done" : gate === "ready" && current !== "setup.ready" ? "setup.ready" : "")
  //@ ensures \result === "" || \result === "setup.ready" || (transitionRefusal(current, \result) === "" && milestoneOf(current) <= milestoneOf(\result))
  //@ ensures \result === "" || (\result !== current && gateStep(gate, \result) === "")
```

**Tests**

<details>
<summary>Scenario: a passing plan check records plan.check while the contracts are written.</summary>

```gherkin
@test @proved @spotGatePlanCheck
Scenario: a passing plan check records plan.check while the contracts are written.
  Given gateStep("plan check", "plan.spec")
  When  the rule decides
  Then  it gives "plan.check"
```

</details>

<details>
<summary>Scenario: a passing trust check leaves a repair open for another review.</summary>

```gherkin
@test @proved @spotGateTrustKeepsRepair
Scenario: a passing trust check leaves a repair open for another review.
  Given gateStep("trust", "prove.repair")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a current trust gate records ship.done while CI is wired.</summary>

```gherkin
@test @proved @spotGateShips
Scenario: a current trust gate records ship.done while CI is wired.
  Given gateStep("trust-gate", "ship.ci")
  When  the rule decides
  Then  it gives "ship.done"
```

</details>

<details>
<summary>Scenario: a passing ready check records setup.ready once.</summary>

```gherkin
@test @proved @spotGateReadyOnce
Scenario: a passing ready check records setup.ready once.
  Given gateStep("ready", "setup.ready")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: each plan needs coverage from all its backends</summary>

```gherkin
@integration @passed
Scenario: each plan needs coverage from all its backends
  Given a Rust plan and a plan linking both the Rust file and two TypeScript files
  When  Verus fails, then passes, and LemmaScript checks one TypeScript file and then the other
  Then  neither plan advances automatically and the mixed plan needs both TypeScript checks before the agent can record proved
```

</details>

<details>
<summary>Scenario: outside Git a passing plan check records its own plan with an explicit matching --repo</summary>

```gherkin
@integration @passed
Scenario: outside Git a passing plan check records its own plan with an explicit matching --repo
  Given an unversioned project with a plan at plan.spec
  When  plan check passes with the project as --repo
  Then  the plan reaches plan.check
```

</details>

<details>
<summary>Scenario: a successful ready preflight records setup without replacing the plan waiting for approval</summary>

```gherkin
@integration @passed
Scenario: a successful ready preflight records setup without replacing the plan waiting for approval
  Given a plan waiting for the person's approval
  When  a ready check passes
  Then  the backend reaches setup.ready and the plan still waits on the person
```

</details>

<details>
<summary>Scenario: in a project that keeps no progress record, the gates write nothing and print what they always have</summary>

```gherkin
@integration @passed
Scenario: in a project that keeps no progress record, the gates write nothing and print what they always have
  Given a project with no .pdd-kit/state folder
  When  trust, ready and plan check pass in it
  Then  each prints only its own output, exits as before, and no file changes
```

</details>

</details>

<details>
<summary>A plan's step that a gate records may follow the plan's step, and never moves the plan back to an earlier milestone</summary>

```mermaid
flowchart LR
  A["plan at prove.implement"] -- "plan check passes" --> A
  B["plan at plan.ready"] -- "trust passes" --> B
  C["plan at prove.repair"] -- "trust passes" --> C
```

**Caption:** A plan that is proving stays where it is when its plan check passes, and a plan waiting for approval isn't proved by a passing trust account.

**Formal spec**

[`step-rules.ts:290-296`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L290-L296)

```typescript
export function gateStep(gate: string, current: string): string {
  //@ ensures \result === (gate === "plan check" && (current === "plan.intent" || current === "plan.backend" || current === "plan.spec") ? "plan.check" : gate === "trust-gate" && (current === "ship.build" || current === "ship.ci") ? "ship.done" : gate === "ready" && current !== "setup.ready" ? "setup.ready" : "")
  // A plan's step that a gate records may follow the plan's step, and never moves the plan back to an earlier milestone
  //@ ensures \result === "" || \result === "setup.ready" || (transitionRefusal(current, \result) === "" && milestoneOf(current) <= milestoneOf(\result))
  //@ ensures \result === "" || (\result !== current && gateStep(gate, \result) === "")
```

**Tests**

<details>
<summary>Scenario: a passing plan check never moves a plan that is proving back to planning.</summary>

```gherkin
@test @proved @spotGatePlanCheckKeepsProving
Scenario: a passing plan check never moves a plan that is proving back to planning.
  Given gateStep("plan check", "prove.implement")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a passing trust account records nothing before the person approves the plan.</summary>

```gherkin
@test @proved @spotGateTrustBeforeApproval
Scenario: a passing trust account records nothing before the person approves the plan.
  Given gateStep("trust", "plan.ready")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: plan_check_moves_proving_back</summary>

```gherkin
@test @refuted @refutePlanCheckMovesProvingBack
Scenario: plan_check_moves_proving_back
  Given gateStep("plan check", "prove.implement")
  When  the rule decides
  Then  it gives "plan.check", which it can't
```

</details>

<details>
<summary>Scenario: trust_proves_before_approval</summary>

```gherkin
@test @refuted @refuteTrustProvesBeforeApproval
Scenario: trust_proves_before_approval
  Given gateStep("trust", "plan.ready")
  When  the rule decides
  Then  it gives "proved", which it can't
```

</details>

</details>

<details>
<summary>Recording a gate's step once leaves the same gate no step to record again</summary>

```mermaid
flowchart LR
  A["plan.spec"] -- "plan check passes" --> B["plan.check"]
  B -- "plan check passes again" --> B
```

**Caption:** Repeating the check leaves the plan at the same step without recording a second transition.

**Formal spec**

[`step-rules.ts:290-296`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L290-L296)

```typescript
export function gateStep(gate: string, current: string): string {
  //@ ensures \result === (gate === "plan check" && (current === "plan.intent" || current === "plan.backend" || current === "plan.spec") ? "plan.check" : gate === "trust-gate" && (current === "ship.build" || current === "ship.ci") ? "ship.done" : gate === "ready" && current !== "setup.ready" ? "setup.ready" : "")
  //@ ensures \result === "" || \result === "setup.ready" || (transitionRefusal(current, \result) === "" && milestoneOf(current) <= milestoneOf(\result))
  // Recording a gate's step once leaves the same gate no step to record again
  //@ ensures \result === "" || (\result !== current && gateStep(gate, \result) === "")
```

**Tests**

<details>
<summary>Scenario: a passing trust check cannot finish an active review.</summary>

```gherkin
@test @proved @spotGateTrustKeepsReview
Scenario: a passing trust check cannot finish an active review.
  Given gateStep("trust", "prove.attack")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: trust_finishes_review</summary>

```gherkin
@test @refuted @refuteTrustFinishesReview
Scenario: trust_finishes_review
  Given gateStep("trust", "prove.attack")
  When  the rule decides
  Then  it gives "proved", which it can't
```

</details>

<details>
<summary>Scenario: a passing TLC verdict supplies evidence without ending review, and a repeat adds no history</summary>

```gherkin
@integration @passed
Scenario: a passing TLC verdict supplies evidence without ending review, and a repeat adds no history
  Given a proving TLA+ plan with a model and its configuration
  When  TLC fails, passes and then passes again
  Then  a passing receipt replaces the failure without changing the plan’s step
```

</details>

</details>

<details>
<summary>A proof counts only when it passed and both fingerprints are present and equal</summary>

```mermaid
flowchart LR
  F["fingerprint before the proof"] --> M{"same nonempty fingerprint at the end?"}
  M -- yes --> E{"exit 0?"}
  E -- yes --> R["receipt with fingerprint"]
  M -- no --> N["no current proof"]
  E -- no --> N
```

**Caption:** At issue time the two fingerprints bracket the tool run. At claim time the saved fingerprint must still match the project. An unreadable tree has no fingerprint.

**Formal spec**

[`step-rules.ts:310-312`](https://github.com/githubnext/pdd-kit/blob/2940d6e0c0ba40d26755520c72a678f04a6e738a/packages/core/src/progress/step-rules.ts#L310-L312)

```typescript
export function currentProof(exitCode: number, saved: string, now: string): boolean {
  // A proof counts only when it passed and both fingerprints are present and equal
  //@ ensures \result <==> (exitCode === 0 && saved === now && now !== "")
```

**Tests**

<details>
<summary>Scenario: a passing run on identical readable files counts.</summary>

```gherkin
@test @proved @spotProofCurrent
Scenario: a passing run on identical readable files counts.
  Given currentProof(0, "ab12", "ab12")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a passing run on changed files does not count.</summary>

```gherkin
@test @proved @spotProofChanged
Scenario: a passing run on changed files does not count.
  Given currentProof(0, "ab12", "ab13")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: changed_proof_counts</summary>

```gherkin
@test @refuted @refuteProofChanged
Scenario: changed_proof_counts
  Given currentProof(0, "ab12", "ab13")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: two missing fingerprints cannot show a proof current.</summary>

```gherkin
@test @proved @spotProofUnreadable
Scenario: two missing fingerprints cannot show a proof current.
  Given currentProof(0, "", "")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a proof that finishes after its input changed cannot record proved or leave a current receipt</summary>

```gherkin
@integration @passed
Scenario: a proof that finishes after its input changed cannot record proved or leave a current receipt
  Given a proof of lib.rs in progress
  When  the file changes before the check returns success
  Then  the command succeeds but the agent cannot claim proved with that receipt
```

</details>

</details>

<details>
<summary>Coverage needs a nonempty list and a match for every required name, not merely the same number of names</summary>

```mermaid
flowchart LR
  P["current passing targets"] --> F{"every linked file covered?"}
  F -- yes --> B{"every backend covers a file?"}
  B -- yes --> Y["enough coverage"]
  B -- no --> N["refuse proved"]
  F -- no --> N
```

**Caption:** The same rule checks two lists: the required inputs against those covered together, and the required backends against those contributing a check. A TLA+ model requires all configurations directly beside it. A missing link, an empty list or a gap prevents the claim.

**Formal spec**

[`step-rules.ts:318-321`](https://github.com/githubnext/pdd-kit/blob/2940d6e0c0ba40d26755520c72a678f04a6e738a/packages/core/src/progress/step-rules.ts#L318-L321)

```typescript
export function allCovered(required: readonly string[], checked: readonly string[]): boolean {
  //@ type i nat
  // Coverage needs a nonempty list and a match for every required name, not merely the same number of names
  //@ ensures \result <==> (required.length > 0 && forall(k: nat, k < required.length ==> checked.includes(required[k])))
```

**Tests**

<details>
<summary>Scenario: separate runs cover both files in either order.</summary>

```gherkin
@test @proved @spotCoverageTogether
Scenario: separate runs cover both files in either order.
  Given allCovered(["lib.rs", "app.ts"], ["app.ts", "lib.rs"])
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: two checks of one file do not cover the other file.</summary>

```gherkin
@test @proved @spotCoverageGap
Scenario: two checks of one file do not cover the other file.
  Given allCovered(["lib.rs", "app.ts"], ["lib.rs", "lib.rs"])
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: duplicate_checks_cover_a_gap</summary>

```gherkin
@test @refuted @refuteCoverageGap
Scenario: duplicate_checks_cover_a_gap
  Given allCovered(["lib.rs", "app.ts"], ["lib.rs", "lib.rs"])
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: an empty list is not evidence.</summary>

```gherkin
@test @proved @spotCoverageEmpty
Scenario: an empty list is not evidence.
  Given allCovered([], ["lib.rs"])
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: every backend must cover a file of the plan, not just have a passing run in the project</summary>

```gherkin
@integration @passed
Scenario: every backend must cover a file of the plan, not just have a passing run in the project
  Given a plan using Verus and LemmaScript and a passing Verus run covering the Rust file
  When  LemmaScript passes on an unrelated file, then on a file of the plan
  Then  only the second run supplies the missing evidence for a reviewed proof
```

</details>

<details>
<summary>Scenario: a passing proof cannot ignore a missing file among the files the plan links</summary>

```gherkin
@integration @passed
Scenario: a passing proof cannot ignore a missing file among the files the plan links
  Given a plan linking lib.rs and missing.rs
  When  a proof passes on the crate
  Then  the record stays put and a manual claim names missing.rs
```

</details>

</details>

<details>
<summary>Only a passing setup check with a receipt or a passing trust gate check for this project can advance progress</summary>

```mermaid
flowchart LR
  C["backend command"] --> L{"exit 0 in this project?"}
  L -- no --> N["no claim"]
  L -- yes --> W{"trust-gate --check?"}
  W -- yes --> G["Check shipping evidence"]
  W -- no --> R{"Ready with a receipt?"}
  R -- no --> N
  R -- yes --> S["Check setup evidence"]
```

**Caption:** Only setup and shipping checks can move progress automatically for a backend. A receipt alone does not finish review.

**Formal spec**

[`step-rules.ts:333-337`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L333-L337)

```typescript
export function backendGate(tool: string, args: readonly string[], exitCode: number, inProject: boolean, recorded: boolean): string {
  // Only a passing setup check with a receipt or a passing trust gate check for this project can advance progress
  //@ ensures \result === "ready" <==> (inProject && exitCode === 0 && recorded && tool === "ready")
  //@ ensures \result === "trust-gate" <==> (inProject && exitCode === 0 && tool === "trust-gate" && args.includes("--check"))
  //@ ensures \result === "" || \result === "ready" || \result === "trust-gate"
```

**Tests**

<details>
<summary>Scenario: a passing TLC run supplies evidence but does not finish review.</summary>

```gherkin
@test @proved @spotTlcLeavesReview
Scenario: a passing TLC run supplies evidence but does not finish review.
  Given backendGate("tlc", ["Safety.tla"], 0, true, true)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a passing ready check with a receipt is a setup gate.</summary>

```gherkin
@test @proved @spotReadyCounts
Scenario: a passing ready check with a receipt is a setup gate.
  Given backendGate("ready", [], 0, true, true)
  When  the rule decides
  Then  it gives "ready"
```

</details>

<details>
<summary>Scenario: a trust receipt does not finish review.</summary>

```gherkin
@test @proved @spotTrustLeavesReview
Scenario: a trust receipt does not finish review.
  Given backendGate("trust", [], 0, true, true)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: trust_finishes_proof</summary>

```gherkin
@test @refuted @refuteTrustFinishesProof
Scenario: trust_finishes_proof
  Given backendGate("trust", [], 0, true, true)
  When  the rule decides
  Then  it gives "trust", which it can't
```

</details>

<details>
<summary>Scenario: writing a trust gate does not check it.</summary>

```gherkin
@test @proved @spotGateWrite
Scenario: writing a trust gate does not check it.
  Given backendGate("trust-gate", [], 0, true, false)
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: writing_a_gate_counts</summary>

```gherkin
@test @refuted @refuteGateWrite
Scenario: writing_a_gate_counts
  Given backendGate("trust-gate", [], 0, true, false)
  When  the rule decides
  Then  it gives "trust-gate", which it can't
```

</details>

<details>
<summary>Scenario: a current trust gate records ship.done for a plan whose CI is being wired, and only when its check passes</summary>

```gherkin
@integration @passed
Scenario: a current trust gate records ship.done for a plan whose CI is being wired, and only when its check passes
  Given a plan at ship.ci
  When  the gate is written, another folder is checked, and then the project's own gate is checked
  Then  only the last check advances the plan
```

</details>

<details>
<summary>Scenario: a receipt binds targets through a link above the project, never through one inside it</summary>

```gherkin
@integration @passed
Scenario: a receipt binds targets through a link above the project, never through one inside it
  Given a project reached through a directory alias
  When  receipt targets resolve relative to the project top
  Then  only aliases above the project identify the same targets
```

</details>

</details>

<details>
<summary>A plan check concerns only the named plan, a trust gate only plans using that backend, and a setup check no plan</summary>

```mermaid
flowchart LR
  G["passing gate"] -- "plan check" --> S["same slug"]
  G -- "trust-gate" --> B["plans using the backend"]
  G -- "ready" --> N["no plan"]
```

**Caption:** A plan named verus and a plan proved with Verus are not interchangeable. Setup is about the backend alone.

**Formal spec**

[`step-rules.ts:345-347`](https://github.com/githubnext/pdd-kit/blob/efe9ac59f87271a63d5b33f4bc5e0ec154d789da/packages/core/src/progress/step-rules.ts#L345-L347)

```typescript
export function planGate(gate: string, subject: string, slug: string, backends: readonly string[]): boolean {
  // A plan check concerns only the named plan, a trust gate only plans using that backend, and a setup check no plan
  //@ ensures \result <==> ((gate === "plan check" && subject === slug) || (gate === "trust-gate" && exists(i: nat, i < backends.length && backends[i] === subject)))
```

**Tests**

<details>
<summary>Scenario: a trust gate check concerns a plan using the backend among several.</summary>

```gherkin
@test @proved @spotPlanBackend
Scenario: a trust gate check concerns a plan using the backend among several.
  Given planGate("trust-gate", "tla", "refunds", ["verus", "tla"])
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: checking a slug that names a backend does not check that backend’s plans.</summary>

```gherkin
@test @proved @spotWrongPlan
Scenario: checking a slug that names a backend does not check that backend’s plans.
  Given planGate("plan check", "verus", "refunds", ["verus"])
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: check_matches_backend_not_slug</summary>

```gherkin
@test @refuted @refuteWrongPlan
Scenario: check_matches_backend_not_slug
  Given planGate("plan check", "verus", "refunds", ["verus"])
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: a plan check that fails on a later plan records none of them</summary>

```gherkin
@integration @passed
Scenario: a plan check that fails on a later plan records none of them
  Given two named plans at plan.spec and a third plan not named
  When  the second fails, then both pass
  Then  only the second command updates the two named plans
```

</details>

<details>
<summary>Scenario: a passing check of a linked plan or with another project's tests cannot advance the plan</summary>

```gherkin
@integration @passed
Scenario: a passing check of a linked plan or with another project's tests cannot advance the plan
  Given a plan at plan.spec
  When  the checker uses another repository or the plan file is reached through a link inside the project
  Then  the command succeeds but the record does not change
```

</details>

</details>

<details>
<summary>Only Verus covers folders, only for Rust in the same crate; other source gates cover their exact inputs and LemmaScript's own Lean files</summary>

```mermaid
flowchart LR
  T["current receipt"] --> V{"Verus?"}
  V -- yes --> R{"Rust in the checked scope and crate?"}
  R -- yes --> Y["covered"]
  V -- no --> E{"exact source or its own Lean module?"}
  E -- yes --> Y
  R -- no --> N["not covered"]
  E -- no --> N
```

**Caption:** A crate cannot cover a nested package or a TypeScript file. Verus --files limits coverage to the listed Rust files and folders. LemmaScript companions use the module name the compiler reads. Unknown kinds get no credit.

**Formal spec**

[`step-rules.ts:364-366`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/step-rules.ts#L364-L366)

```typescript
export function sourceCovers(backend: string, target: string, folder: boolean, stem: string, unit: string, crate: string, lean: string): boolean {
  // Only Verus covers folders, only for Rust in the same crate; other source gates cover their exact inputs and LemmaScript's own Lean files
  //@ ensures \result <==> ((backend === "verus" && unit.length >= 3 && unit.slice(unit.length - 3, unit.length) === ".rs" && (folder ? covers(target, true, "", unit) && covers(crate, true, "", target) : unit === target)) || (!folder && stem !== "" && ((backend === "lemmascript" && (target === stem + ".ts" || target === stem + ".mts" || target === stem + ".cts") && (unit === target || (lean !== "" && (unit === lean + ".types.lean" || unit === lean + ".def.lean" || unit === lean + ".spec.lean" || unit === lean + ".proof.lean")))) || (backend === "pulse-c" && (target === stem + ".c" || target === stem + ".h") && unit === target) || (backend === "pulse-csharp" && target === stem + ".cs" && unit === target))))
```

**Tests**

<details>
<summary>Scenario: a crate covers one of its Rust files.</summary>

```gherkin
@test @proved @spotCrateRust
Scenario: a crate covers one of its Rust files.
  Given sourceCovers("verus", "crate", true, "", "crate/src/lib.rs", "crate", "")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a root crate does not cover a TypeScript source.</summary>

```gherkin
@test @proved @spotCrateOtherLanguage
Scenario: a root crate does not cover a TypeScript source.
  Given sourceCovers("verus", "", true, "", "lib.ts", "", "")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: crate_checks_typescript</summary>

```gherkin
@test @refuted @refuteCrateOtherLanguage
Scenario: crate_checks_typescript
  Given sourceCovers("verus", "", true, "", "lib.ts", "", "")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: a root crate does not cover another package below it.</summary>

```gherkin
@test @proved @spotNestedCrate
Scenario: a root crate does not cover another package below it.
  Given sourceCovers("verus", "", true, "", "nested/lib.rs", "nested", "")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: crate_checks_nested_package</summary>

```gherkin
@test @refuted @refuteNestedCrate
Scenario: crate_checks_nested_package
  Given sourceCovers("verus", "", true, "", "nested/lib.rs", "nested", "")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: a named Rust file does not cover another file with its stem.</summary>

```gherkin
@test @proved @spotScopedRust
Scenario: a named Rust file does not cover another file with its stem.
  Given sourceCovers("verus", "src/a.rs", false, "src/a", "src/a.test.rs", "", "")
  When  the rule decides
  Then  it gives false
```

</details>

<details>
<summary>Scenario: scoped_file_checks_sibling</summary>

```gherkin
@test @refuted @refuteScopedRust
Scenario: scoped_file_checks_sibling
  Given sourceCovers("verus", "src/a.rs", false, "src/a", "src/a.test.rs", "", "")
  When  the rule decides
  Then  it gives true, which it can't
```

</details>

<details>
<summary>Scenario: a TypeScript source covers the proof of its named Lean module.</summary>

```gherkin
@test @proved @spotLeanModule
Scenario: a TypeScript source covers the proof of its named Lean module.
  Given sourceCovers("lemmascript", "src/file.ts", false, "src/file", "src/Sum.proof.lean", "", "src/Sum")
  When  the rule decides
  Then  it gives true
```

</details>

<details>
<summary>Scenario: Verus credits only its crate-relative --files, never an outside crate or an unchecked Rust file</summary>

```gherkin
@integration @passed
Scenario: Verus credits only its crate-relative --files, never an outside crate or an unchecked Rust file
  Given a plan linking three Rust sources and one test in a crate
  When  an outside check passes, then a partial --files check and then one for the last file
  Then  no outside receipt is written and the last check supplies the remaining evidence for proved
```

</details>

<details>
<summary>Scenario: a parent crate never checks a nested crate, other languages, or files of unknown kind</summary>

```gherkin
@integration @passed
Scenario: a parent crate never checks a nested crate, other languages, or files of unknown kind
  Given plans linking a nested package and files of other kinds
  When  a parent crate passes, then the nested crate passes
  Then  only the nested crate's own check supplies evidence for its Rust plan
```

</details>

<details>
<summary>Scenario: LemmaScript credits the checked module's own generated names, not arbitrary same-stem files</summary>

```gherkin
@integration @passed
Scenario: LemmaScript credits the checked module's own generated names, not arbitrary same-stem files
  Given a source with a lean-module directive and a second source with an mts suffix
  When  the two source files pass
  Then  only the plan naming their own Lean files has sufficient evidence for proved
```

</details>

<details>
<summary>Scenario: a legacy whole-crate receipt cannot stand in for a scoped proof</summary>

```gherkin
@integration @passed
Scenario: a legacy whole-crate receipt cannot stand in for a scoped proof
  Given an old receipt giving the entire crate as its scope
  When  the plan claims proved
  Then  the claim is refused until the gate runs again
```

</details>

</details>

<details>
<summary>A TLC run credits only the configuration with its own same-named module beside it, never another pair in that folder</summary>

```mermaid
flowchart LR
  M["linked model folder"] --> A["each configuration directly beside it"]
  A --> P{"current pass on Name.tla with Name.cfg?"}
  P -- yes --> C["credit Name.cfg only"]
  P -- no --> N["not proved"]
```

**Caption:** A fresh pass on a different module cannot overwrite or satisfy a failed check. The coverage rule requires a nonempty list of configurations and a match for each one.

**Formal spec**

[`step-rules.ts:381-384`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/step-rules.ts#L381-L384)

```typescript
export function checkedConfig(spec: string, config: string, stem: string): string {
  // A TLC run credits only the configuration with its own same-named module beside it, never another pair in that folder
  //@ ensures \result !== "" <==> (stem !== "" && spec === stem + ".tla" && config === stem + ".cfg")
  //@ ensures \result === "" || \result === config
```

**Tests**

<details>
<summary>Scenario: TLC credits the matching module and configuration.</summary>

```gherkin
@test @proved @spotMatchingConfig
Scenario: TLC credits the matching module and configuration.
  Given checkedConfig("model/Full.tla", "model/Full.cfg", "model/Full")
  When  the rule decides
  Then  it gives "model/Full.cfg"
```

</details>

<details>
<summary>Scenario: checking another module with the same configuration does not count.</summary>

```gherkin
@test @proved @spotDifferentConfig
Scenario: checking another module with the same configuration does not count.
  Given checkedConfig("model/Tiny.tla", "model/Full.cfg", "model/Tiny")
  When  the rule decides
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: other_module_checks_full</summary>

```gherkin
@test @refuted @refuteDifferentConfig
Scenario: other_module_checks_full
  Given checkedConfig("model/Tiny.tla", "model/Full.cfg", "model/Tiny")
  When  the rule decides
  Then  it gives "model/Full.cfg", which it can't
```

</details>

<details>
<summary>Scenario: TLC needs every configuration beside a linked model to pass with its own module</summary>

```gherkin
@integration @passed
Scenario: TLC needs every configuration beside a linked model to pass with its own module
  Given a model with three sibling configurations and another under crosscheck
  When  one passes, another fails, a mismatched pair passes and then the third passes
  Then  the failed configuration remains required until its own passing rerun completes the evidence
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
