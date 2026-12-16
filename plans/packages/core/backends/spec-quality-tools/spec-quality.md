Status: draft

# `pdd-kit tool <backend> spec-quality` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Judges a unit's mutation and differential reports against its files, quality thresholds and equivalence reviews.
- **Entrypoints:**
  - `pdd-kit tool <backend> spec-quality` → `gate`, `stopReason`, `tooManyTimeouts`, `fullRunProblem`, `scoredMutants`, `requiredRuns`, `claimsTooMany`, `mutantsWanted`, `countProblem`, `settledStatus`, `standing`, `gateStatus`: Judges a unit's mutation and differential reports against its files, quality thresholds and equivalence reviews.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/spec-quality-tools/spec-quality.md) · [Proof strategy](../../../../../research/packages/core/backends/spec-quality-tools/spec-quality.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/spec-quality-tools.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md)

**Conditions and security:** The gate checks report hashes and supplied review decisions. A claim is not proof of equivalence, and the gate does not rerun the reviewer's work.

**Boundary case:** Given a complete spec.json for Increment covers inc.ts and inc.test.ts with 9 of 10 mutants killed, and claims.json calls the sole survivor equivalent without a review, I run pdd-kit tool lemmascript spec-quality --unit Increment --spec inc.ts --spot inc.test.ts --report spec.json --claims claims.json. The required outcome: the gate prints SPEC QUALITY PENDING REVIEW, lists the survivor key and exits 3.

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool <backend> spec-quality` → [`gate`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/spec-quality-tools.ts#L1347), [`stopReason`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L29-L33), `tooManyTimeouts`, `fullRunProblem`, `scoredMutants`, `requiredRuns`, `claimsTooMany`, `mutantsWanted`, `countProblem`, `settledStatus`, `standing`, `gateStatus`

- **Description:** Judges a unit's mutation and differential reports against its files, quality thresholds and equivalence reviews.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`score-rules.ts:29-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L29-L33)

```typescript
export function stopReason(stopped: Stop): string {
  // The stop rule names why a partial mutation run stopped: at its first survivor, at the end of its --sample, or when its --budget ran out
  //@ ensures stopped === "survivor" ==> \result === "stopped at its first survivor"
  //@ ensures stopped === "sample" ==> \result === "stopped at the end of its --sample"
  //@ ensures stopped === "budget" ==> \result === "stopped when its --budget ran out"
```

[`score-rules.ts:39-42`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L39-L42)

```typescript
export function tooManyTimeouts(timedOut: number, mutants: number): boolean {
  // The timeout bar refuses a mutation run where more than a tenth of its mutants timed out
  //@ ensures timedOut * 10 > mutants ==> \result
  //@ ensures timedOut * 10 <= mutants ==> !\result
```

[`score-rules.ts:46-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L46-L55)

```typescript
export function fullRunProblem(partial: boolean, hasStop: boolean, stopped: Stop, generated: number, planned: number, cached: number, errors: number, timedOut: number, mutants: number): string {
  // The full-run rule accepts a mutation report only when it isn't partial, names no stop, ran every mutant it chose, reused none from a cache, ended none abnormally and timed out at most a tenth
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors === 0 && timedOut * 10 <= mutants ==> \result === ""
  //@ ensures (partial || hasStop) && stopped === "survivor" ==> \result === "it is partial: it stopped at its first survivor, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures (partial || hasStop) && stopped === "sample" ==> \result === "it is partial: it stopped at the end of its --sample, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures (partial || hasStop) && stopped === "budget" ==> \result === "it is partial: it stopped when its --budget ran out, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned !== generated ==> \result === "it ran " + generated + " of the " + planned + " mutants it chose; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned === generated && cached > 0 ==> \result === "it reused " + cached + " outcomes from a cache, which only an iteration run reads; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors > 0 ==> \result === "" + errors + " of its mutants ended abnormally even run alone (a signal, or an exit status of 128 or more); make the check exit 1 to 127 when it fails, then run mutate again"
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors === 0 && timedOut * 10 > mutants ==> \result === "too many timeouts: " + timedOut + " of its " + mutants + " mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again"
```

[`score-rules.ts:65-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L65-L67)

```typescript
export function scoredMutants(generated: number, unviable: number, equivalents: number): number {
  // The score counts every judged mutant that isn't a confirmed equivalent, so a survivor lowers the score unless a review confirms it equivalent
  //@ ensures \result === generated - unviable - equivalents
```

[`score-rules.ts:71-79`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L71-L79)

```typescript
export function requiredRuns(phase: Phase, relation: Relation): RequiredRuns {
  // The required-runs rule asks for spec mutants when planning, model mutants and a differential run where a model or extraction stands between spec and code, and code or model mutants after a proof
  //@ ensures relation === "none" ==> !\result.spec && !\result.model && !\result.code && !\result.differential
  //@ ensures relation === "model" || relation === "extraction" ==> \result.differential
  //@ ensures relation === "in-place" ==> !\result.differential
  //@ ensures phase === "plan" && relation === "in-place" ==> \result.spec && !\result.model && !\result.code
  //@ ensures phase === "plan" && (relation === "model" || relation === "extraction") ==> \result.spec && \result.model && !\result.code
  //@ ensures phase === "prove" && relation === "model" ==> !\result.spec && \result.model && !\result.code
  //@ ensures phase === "prove" && (relation === "in-place" || relation === "extraction") ==> !\result.spec && !\result.model && \result.code
```

[`score-rules.ts:86-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L86-L89)

```typescript
export function claimsTooMany(claimed: number, judged: number): boolean {
  // The equivalence bar refuses a run where more than a fifth of the judged mutants are claimed equivalent
  //@ ensures claimed * 5 > judged ==> \result
  //@ ensures claimed * 5 <= judged ==> !\result
```

[`score-rules.ts:93-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L93-L98)

```typescript
export function mutantsWanted(minimum: number, available: number, unviable: number): number {
  //@ requires minimum >= 0
  // The count bar asks for the kind's minimum number of judged mutants, or every site that can be judged when there are fewer
  //@ ensures available - unviable >= minimum ==> \result === minimum
  //@ ensures available - unviable < minimum && available - unviable >= 0 ==> \result === available - unviable
  //@ ensures available - unviable < 0 ==> \result === 0
```

[`score-rules.ts:104-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L104-L110)

```typescript
export function countProblem(available: number, mutants: number, judged: number, unviable: number, wanted: number): CountProblem {
  // The count bar refuses a kind with no site to mutate, none of its mutants judged, more than half unviable, or fewer judged than wanted
  //@ ensures available === 0 ==> \result === "no-sites"
  //@ ensures available !== 0 && mutants > 0 && judged === 0 ==> \result === "none-judged"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 > mutants ==> \result === "too-many-unviable"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 <= mutants && judged < wanted ==> \result === "too-few"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 <= mutants && judged >= wanted ==> \result === "none"
```

[`score-rules.ts:118-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L118-L123)

```typescript
export function settledStatus(claimed: boolean, decisions: number, everyConfirms: boolean): SurvivorStatus {
  // A surviving mutant counts as equivalent only when it is claimed and every review decision on it, of at least one, confirms it with a cited command
  //@ ensures !claimed ==> \result === "open"
  //@ ensures claimed && decisions === 0 ==> \result === "claimed"
  //@ ensures \result === "confirmed" <==> claimed && decisions !== 0 && everyConfirms
  //@ ensures claimed && decisions !== 0 && !everyConfirms ==> \result === "rejected"
```

[`score-rules.ts:129-133`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L129-L133)

```typescript
export function standing(status: SurvivorStatus): Standing {
  // A surviving mutant is a gap unless a review confirmed it equivalent, and waits as pending while its claim has no decision
  //@ ensures \result === "cleared" <==> status === "confirmed"
  //@ ensures \result === "pending" <==> status === "claimed"
  //@ ensures \result === "gap" <==> (status === "open" || status === "rejected")
```

[`score-rules.ts:139-143`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L139-L143)

```typescript
export function gateStatus(gaps: number, problems: number, pending: number): GateStatus {
  // The gate passes only with no gap, no problem and no pending claim, and fails whenever there is a gap or a problem
  //@ ensures \result === "pass" <==> gaps === 0 && problems === 0 && pending === 0
  //@ ensures gaps !== 0 || problems !== 0 ==> \result === "fail"
  //@ ensures gaps === 0 && problems === 0 && pending !== 0 ==> \result === "pending-review"
```

</details>

### Invariants

<details>
<summary>If the only open issue is a survivor claimed equivalent but not yet reviewed, the gate prints PENDING REVIEW and exits 3.</summary>

```mermaid
flowchart LR
    before["a complete spec.json for Increment covers inc.ts and inc.test.ts with 9 of 10 mutants killed, and claims.json calls the sole survivor equivalent without a review"] --> call["I run pdd-kit tool lemmascript spec-quality --unit Increment --spec inc.ts --spot inc.test.ts --report spec.json --claims claims.json"] --> result["the gate prints SPEC QUALITY PENDING REVIEW, lists the survivor key and exits 3"]
```

**Caption:** If the only open issue is a survivor claimed equivalent but not yet reviewed, the gate prints PENDING REVIEW and exits 3.

**Tests**

<details>
<summary>Scenario: the gate prints SPEC QUALITY PENDING REVIEW, lists the survivor key and exits 3</summary>

```gherkin
@integration @planned
Scenario: the gate prints SPEC QUALITY PENDING REVIEW, lists the survivor key and exits 3
  Given a complete spec.json for Increment covers inc.ts and inc.test.ts with 9 of 10 mutants killed, and claims.json calls the sole survivor equivalent without a review
  When I run pdd-kit tool lemmascript spec-quality --unit Increment --spec inc.ts --spot inc.test.ts --report spec.json --claims claims.json
  Then the gate prints SPEC QUALITY PENDING REVIEW, lists the survivor key and exits 3
```

</details>

</details>

<details>
<summary>The stop rule names why a partial mutation run stopped: at its first survivor, at the end of its --sample, or when its --budget ran out</summary>

```mermaid
flowchart LR
  S["stopped: survivor, 5 of 20 run"] --> A["it stopped at its first survivor"]
  P["partial, no stop named, 7 of 20 run"] --> B["it stopped at the end of its --sample"]
  G["stopped: budget, 9 of 20 run"] --> C["it stopped when its --budget ran out"]
```

**Caption:** Three partial runs of 20 mutants and the reason the stop rule gives each: a stop at the first survivor after 5, the end of the --sample after 7 (also when the report names no stop), and the --budget running out after 9. Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:29-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L29-L33)

```typescript
export function stopReason(stopped: Stop): string {
  // The stop rule names why a partial mutation run stopped: at its first survivor, at the end of its --sample, or when its --budget ran out
  //@ ensures stopped === "survivor" ==> \result === "stopped at its first survivor"
  //@ ensures stopped === "sample" ==> \result === "stopped at the end of its --sample"
  //@ ensures stopped === "budget" ==> \result === "stopped when its --budget ran out"
```

**Tests**

<details>
<summary>Scenario: a run that names its first survivor as its stop is partial, with its partial flag unset</summary>

```gherkin
@test @proved @spotStoppedAtSurvivorIsPartial
Scenario: a run that names its first survivor as its stop is partial, with its partial flag unset
  Given a report with partial false, stopped "survivor", 5 of 20 mutants run
  When  the full-run rule reads it
  Then  it says "it is partial: it stopped at its first survivor, after 5 of 20 mutants; run mutate again without --sample or --budget"
```

</details>

<details>
<summary>Scenario: a partial run that names no stop is read as stopped at the end of its --sample</summary>

```gherkin
@test @proved @spotPartialWithoutStopIsSample
Scenario: a partial run that names no stop is read as stopped at the end of its --sample
  Given a report with partial true, no stop, 7 of 20 mutants run
  When  the full-run rule reads it
  Then  it says "it is partial: it stopped at the end of its --sample, after 7 of 20 mutants; run mutate again without --sample or --budget"
```

</details>

<details>
<summary>Scenario: a run that names its budget as its stop is partial</summary>

```gherkin
@test @proved @spotStoppedAtBudgetIsPartial
Scenario: a run that names its budget as its stop is partial
  Given a report with partial false, stopped "budget", 9 of 20 mutants run
  When  the full-run rule reads it
  Then  it says "it is partial: it stopped when its --budget ran out, after 9 of 20 mutants; run mutate again without --sample or --budget"
```

</details>

</details>

<details>
<summary>The timeout bar refuses a mutation run where more than a tenth of its mutants timed out</summary>

```mermaid
flowchart LR
  R["a run of 20 mutants"] --> Q{"more than a tenth, over 2, timed out?"}
  Q -->|"2 timed out"| OK["allowed"]
  Q -->|"3 timed out"| NO["refused: too many timeouts"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  class OK ok
  class NO bad
```

**Caption:** Of 20 mutants, 2 timing out is exactly a tenth and is allowed (green); 3 is more than a tenth and is refused (red). Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:39-42`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L39-L42)

```typescript
export function tooManyTimeouts(timedOut: number, mutants: number): boolean {
  // The timeout bar refuses a mutation run where more than a tenth of its mutants timed out
  //@ ensures timedOut * 10 > mutants ==> \result
  //@ ensures timedOut * 10 <= mutants ==> !\result
```

**Tests**

<details>
<summary>Scenario: a tenth of the mutants timing out is allowed, more is not</summary>

```gherkin
@test @proved @spotTenthOfTimeoutsAllowed
Scenario: a tenth of the mutants timing out is allowed, more is not
  Given 20 mutants
  When  2, then 3, of them timed out
  Then  the timeout bar allows 2 and refuses 3
```

</details>

<details>
<summary>Scenario: 3 timeouts of 20 passing the full-run rule doesn't prove</summary>

```gherkin
@test @refuted @refuteThreeOfTwentyTimeoutsPass
Scenario: 3 timeouts of 20 passing the full-run rule doesn't prove
  Given a full report of 20 mutants with 3 timed out
  When  the full-run rule reads it
  Then  the claim that it finds no problem fails to prove
```

</details>

</details>

<details>
<summary>The full-run rule accepts a mutation report only when it isn't partial, names no stop, ran every mutant it chose, reused none from a cache, ended none abnormally and timed out at most a tenth</summary>

```mermaid
flowchart TD
  R["a report of the 20 mutants it chose"] --> P{"partial, or names a stop?"}
  P -->|"yes, 5 run"| X1["refused: it is partial"]
  P -->|no| N{"ran all 20?"}
  N -->|"19 or 21 run"| X2["refused: it ran 19 of the 20"]
  N -->|"20 run"| C{"an outcome from a cache?"}
  C -->|"1 cached"| X3["refused: it reused 1 outcome"]
  C -->|none| E{"an abnormal end?"}
  E -->|"1 ended abnormally"| X4["refused: 1 ended abnormally"]
  E -->|none| T{"over 2 timed out?"}
  T -->|"3 timed out"| X5["refused: too many timeouts"]
  T -->|"2 timed out"| OK["accepted: no problem"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  class OK ok
  class X1,X2,X3,X4,X5 bad
```

**Caption:** The full-run rule's checks on a report of 20 mutants, in the order it makes them: the first that fails names the problem (red), and only a report that passes all five is accepted (green), as one where exactly 2 timed out is. Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:46-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L46-L55)

```typescript
export function fullRunProblem(partial: boolean, hasStop: boolean, stopped: Stop, generated: number, planned: number, cached: number, errors: number, timedOut: number, mutants: number): string {
  // The full-run rule accepts a mutation report only when it isn't partial, names no stop, ran every mutant it chose, reused none from a cache, ended none abnormally and timed out at most a tenth
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors === 0 && timedOut * 10 <= mutants ==> \result === ""
  //@ ensures (partial || hasStop) && stopped === "survivor" ==> \result === "it is partial: it stopped at its first survivor, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures (partial || hasStop) && stopped === "sample" ==> \result === "it is partial: it stopped at the end of its --sample, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures (partial || hasStop) && stopped === "budget" ==> \result === "it is partial: it stopped when its --budget ran out, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned !== generated ==> \result === "it ran " + generated + " of the " + planned + " mutants it chose; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned === generated && cached > 0 ==> \result === "it reused " + cached + " outcomes from a cache, which only an iteration run reads; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors > 0 ==> \result === "" + errors + " of its mutants ended abnormally even run alone (a signal, or an exit status of 128 or more); make the check exit 1 to 127 when it fails, then run mutate again"
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors === 0 && timedOut * 10 > mutants ==> \result === "too many timeouts: " + timedOut + " of its " + mutants + " mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again"
```

[`score-rules.proof.lean:18-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.proof.lean#L18-L26)

```lean
/-- The full-run rule gives no problem only for a full run: one that isn't partial, names no stop, ran every mutant it
chose, reused none from a cache, ended none abnormally and timed out at most a tenth. The contract's messages imply it;
this states it, for counts of at least 0. -/
theorem fullRunProblem_accepts_only_full_runs («partial» hasStop : Bool) (stopped : Stop)
    (generated planned cached errors timedOut mutants : Int) (h_cached : cached ≥ 0) (h_errors : errors ≥ 0)
    (h : Pure.fullRunProblem «partial» hasStop stopped generated planned cached errors timedOut mutants = "") :
    «partial» = false ∧ hasStop = false ∧ planned = generated ∧ cached = 0 ∧ errors = 0 ∧ timedOut * 10 ≤ mutants := by
  cases stopped <;> simp only [Pure.fullRunProblem, Pure.stopReason, Pure.tooManyTimeouts] at h <;>
    split_ifs at h <;> simp_all [String.append_eq_empty_iff, String.append_assoc] <;> omega
```

**Tests**

<details>
<summary>Scenario: a full run where exactly a tenth timed out is read</summary>

```gherkin
@test @proved @spotTenthTimedOutIsFull
Scenario: a full run where exactly a tenth timed out is read
  Given a report of 20 of 20 mutants, none cached or abnormal, 2 timed out
  When  the full-run rule reads it
  Then  it finds no problem
```

</details>

<details>
<summary>Scenario: 3 of 20 timed out is refused with the timeout advice</summary>

```gherkin
@test @proved @spotTooManyTimeoutsRefused
Scenario: 3 of 20 timed out is refused with the timeout advice
  Given a report of 20 of 20 mutants, 3 timed out
  When  the full-run rule reads it
  Then  it says "too many timeouts: 3 of its 20 mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again"
```

</details>

<details>
<summary>Scenario: a run one mutant short of its plan is refused</summary>

```gherkin
@test @proved @spotShortRunRefused
Scenario: a run one mutant short of its plan is refused
  Given a report that ran 19 of the 20 mutants it chose
  When  the full-run rule reads it
  Then  it says "it ran 19 of the 20 mutants it chose; run mutate again without --sample or --budget"
```

</details>

<details>
<summary>Scenario: a run past its plan is refused</summary>

```gherkin
@test @proved @spotOverRunRefused
Scenario: a run past its plan is refused
  Given a report that ran 21 of the 20 mutants it chose
  When  the full-run rule reads it
  Then  it says "it ran 21 of the 20 mutants it chose; run mutate again without --sample or --budget"
```

</details>

<details>
<summary>Scenario: a run that reused one cached outcome is refused</summary>

```gherkin
@test @proved @spotCachedRunRefused
Scenario: a run that reused one cached outcome is refused
  Given a report of 20 of 20 mutants with 1 outcome from a cache
  When  the full-run rule reads it
  Then  it says "it reused 1 outcomes from a cache, which only an iteration run reads; run mutate again without --sample or --budget"
```

</details>

<details>
<summary>Scenario: a run with one abnormal end is refused</summary>

```gherkin
@test @proved @spotAbnormalEndRefused
Scenario: a run with one abnormal end is refused
  Given a report of 20 of 20 mutants, 1 of them ended abnormally
  When  the full-run rule reads it
  Then  it says "1 of its mutants ended abnormally even run alone (a signal, or an exit status of 128 or more); make the check exit 1 to 127 when it fails, then run mutate again"
```

</details>

<details>
<summary>Scenario: a run with a cached outcome passing doesn't prove</summary>

```gherkin
@test @refuted @refuteCachedRunPasses
Scenario: a run with a cached outcome passing doesn't prove
  Given a report of 20 of 20 mutants with 1 cached outcome
  When  the full-run rule reads it
  Then  the claim that it finds no problem fails to prove
```

</details>

<details>
<summary>Scenario: a run short of its plan passing doesn't prove</summary>

```gherkin
@test @refuted @refuteUnfinishedRunPasses
Scenario: a run short of its plan passing doesn't prove
  Given a report that ran 19 of the 20 mutants it chose
  When  the full-run rule reads it
  Then  the claim that it finds no problem fails to prove
```

</details>

</details>

<details>
<summary>The score counts every judged mutant that isn't a confirmed equivalent, so a survivor lowers the score unless a review confirms it equivalent</summary>

```mermaid
flowchart LR
  G["22 mutants run"] -->|"less 2 unviable"| J["20 judged"]
  J -->|"less 2 confirmed equivalent"| S["18 scored"]
  U["a survivor no review confirmed"] -->|"stays in"| S
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  class S ok
  class U bad
```

**Caption:** Of 22 mutants, 2 unviable and 2 confirmed equivalent leave the 18 the score counts (green); a survivor no review confirmed (red) stays among the 18, so it lowers the score. Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:65-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L65-L67)

```typescript
export function scoredMutants(generated: number, unviable: number, equivalents: number): number {
  // The score counts every judged mutant that isn't a confirmed equivalent, so a survivor lowers the score unless a review confirms it equivalent
  //@ ensures \result === generated - unviable - equivalents
```

**Tests**

<details>
<summary>Scenario: the score counts judged mutants that aren't confirmed equivalents</summary>

```gherkin
@test @proved @spotScoreCountsJudgedNonEquivalents
Scenario: the score counts judged mutants that aren't confirmed equivalents
  Given 22 mutants, 2 unviable, 2 confirmed equivalent
  When  the score's count is taken
  Then  it is 18
```

</details>

<details>
<summary>Scenario: a survivor nobody confirmed leaving the score doesn't prove</summary>

```gherkin
@test @refuted @refuteUnconfirmedSurvivorLeavesTheScore
Scenario: a survivor nobody confirmed leaving the score doesn't prove
  Given 20 mutants, none unviable, none confirmed equivalent
  When  the score's count is taken
  Then  the claim that it is 18 fails to prove
```

</details>

</details>

<details>
<summary>The required-runs rule asks for spec mutants when planning, model mutants and a differential run where a model or extraction stands between spec and code, and code or model mutants after a proof</summary>

```mermaid
flowchart LR
  subgraph Plan["Planning"]
    PI["in-place"] --> PI2["spec mutants"]
    PM["model or extraction"] --> PM2["spec and model mutants, a differential run"]
  end
  subgraph Prove["After a proof"]
    VI["in-place"] --> VI2["code mutants"]
    VE["extraction"] --> VE2["code mutants, a differential run"]
    VM["model"] --> VM2["model mutants, a differential run"]
  end
  N["a trusted boundary, in either phase"] --> N2["no run"]
```

**Caption:** The runs each phase and relation needs: planning mutates the spec, and the model too where one stands between spec and code; after a proof the code is mutated, or the model for a modelled unit; a model or an extraction always adds a differential run, and a trusted boundary needs none. Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:71-79`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L71-L79)

```typescript
export function requiredRuns(phase: Phase, relation: Relation): RequiredRuns {
  // The required-runs rule asks for spec mutants when planning, model mutants and a differential run where a model or extraction stands between spec and code, and code or model mutants after a proof
  //@ ensures relation === "none" ==> !\result.spec && !\result.model && !\result.code && !\result.differential
  //@ ensures relation === "model" || relation === "extraction" ==> \result.differential
  //@ ensures relation === "in-place" ==> !\result.differential
  //@ ensures phase === "plan" && relation === "in-place" ==> \result.spec && !\result.model && !\result.code
  //@ ensures phase === "plan" && (relation === "model" || relation === "extraction") ==> \result.spec && \result.model && !\result.code
  //@ ensures phase === "prove" && relation === "model" ==> !\result.spec && \result.model && !\result.code
  //@ ensures phase === "prove" && (relation === "in-place" || relation === "extraction") ==> !\result.spec && !\result.model && \result.code
```

**Tests**

<details>
<summary>Scenario: planning an in-place unit needs spec mutants only</summary>

```gherkin
@test @proved @spotPlanInPlaceNeedsSpecOnly
Scenario: planning an in-place unit needs spec mutants only
  Given phase plan and relation in-place
  When  the required runs are asked for
  Then  spec mutants only, and no differential run
```

</details>

<details>
<summary>Scenario: planning a modelled unit needs spec and model mutants and a differential run</summary>

```gherkin
@test @proved @spotPlanModelNeedsSpecModelAndDifferential
Scenario: planning a modelled unit needs spec and model mutants and a differential run
  Given phase plan and relation model
  When  the required runs are asked for
  Then  spec and model mutants, no code mutants, and a differential run
```

</details>

<details>
<summary>Scenario: after proving an extraction, the code is mutated and a differential run is needed</summary>

```gherkin
@test @proved @spotProveExtractionNeedsCodeAndDifferential
Scenario: after proving an extraction, the code is mutated and a differential run is needed
  Given phase prove and relation extraction
  When  the required runs are asked for
  Then  code mutants only, and a differential run
```

</details>

<details>
<summary>Scenario: after proving a modelled unit, the model is mutated and a differential run is needed</summary>

```gherkin
@test @proved @spotProveModelNeedsModelAndDifferential
Scenario: after proving a modelled unit, the model is mutated and a differential run is needed
  Given phase prove and relation model
  When  the required runs are asked for
  Then  model mutants only, and a differential run
```

</details>

<details>
<summary>Scenario: a trusted boundary needs no run</summary>

```gherkin
@test @proved @spotTrustedBoundaryNeedsNothing
Scenario: a trusted boundary needs no run
  Given phase prove and relation none
  When  the required runs are asked for
  Then  no mutants of any kind and no differential run
```

</details>

<details>
<summary>Scenario: proving an extraction asking for model mutants doesn't prove</summary>

```gherkin
@test @refuted @refuteProvingExtractionMutatesTheModel
Scenario: proving an extraction asking for model mutants doesn't prove
  Given phase prove and relation extraction
  When  the required runs are asked for
  Then  the claim that model mutants are needed fails to prove
```

</details>

<details>
<summary>Scenario: planning an in-place unit asking for a differential run doesn't prove</summary>

```gherkin
@test @refuted @refutePlanningInPlaceNeedsADifferential
Scenario: planning an in-place unit asking for a differential run doesn't prove
  Given phase plan and relation in-place
  When  the required runs are asked for
  Then  the claim that a differential run is needed fails to prove
```

</details>

</details>

<details>
<summary>The equivalence bar refuses a run where more than a fifth of the judged mutants are claimed equivalent</summary>

```mermaid
flowchart LR
  R["a run with 20 judged mutants"] --> Q{"more than a fifth, over 4, claimed equivalent?"}
  Q -->|"4 claimed"| OK["allowed"]
  Q -->|"5 claimed"| NO["refused: too many claims"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  class OK ok
  class NO bad
```

**Caption:** Of 20 judged mutants, 4 claimed equivalent is exactly a fifth and is allowed (green); 5 is more than a fifth and is refused (red). Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:86-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L86-L89)

```typescript
export function claimsTooMany(claimed: number, judged: number): boolean {
  // The equivalence bar refuses a run where more than a fifth of the judged mutants are claimed equivalent
  //@ ensures claimed * 5 > judged ==> \result
  //@ ensures claimed * 5 <= judged ==> !\result
```

**Tests**

<details>
<summary>Scenario: a fifth of claims is allowed, more is not</summary>

```gherkin
@test @proved @spotFifthOfClaimsAllowed
Scenario: a fifth of claims is allowed, more is not
  Given 20 judged mutants
  When  4, then 5, are claimed equivalent
  Then  the equivalence bar allows 4 and refuses 5
```

</details>

<details>
<summary>Scenario: a fifth of claims being too many doesn't prove</summary>

```gherkin
@test @refuted @refuteAFifthOfClaimsIsTooMany
Scenario: a fifth of claims being too many doesn't prove
  Given 20 judged mutants, 4 claimed equivalent
  When  the equivalence bar is asked
  Then  the claim that it refuses them fails to prove
```

</details>

</details>

<details>
<summary>The count bar asks for the kind's minimum number of judged mutants, or every site that can be judged when there are fewer</summary>

```mermaid
flowchart LR
  A["minimum 20; 12 sites less 2 unviable: 10 judgeable"] --> W1["wants 10, every judgeable site"]
  B["minimum 10; 12 sites less 2 unviable: 10 judgeable"] --> W2["wants 10, the minimum"]
  C["minimum 20; 2 sites less 3 unviable"] --> W3["wants 0, never fewer"]
```

**Caption:** The count bar wants the kind's minimum, or every site that can be judged (its sites less its unviable mutants) when that is fewer: 10 of a minimum of 20 when 12 sites less 2 unviable leave 10, the minimum when there are just enough, and 0, never a negative number, when 3 unviable outnumber 2 sites. Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:93-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L93-L98)

```typescript
export function mutantsWanted(minimum: number, available: number, unviable: number): number {
  //@ requires minimum >= 0
  // The count bar asks for the kind's minimum number of judged mutants, or every site that can be judged when there are fewer
  //@ ensures available - unviable >= minimum ==> \result === minimum
  //@ ensures available - unviable < minimum && available - unviable >= 0 ==> \result === available - unviable
  //@ ensures available - unviable < 0 ==> \result === 0
```

**Tests**

<details>
<summary>Scenario: fewer judgeable sites than the minimum are all wanted</summary>

```gherkin
@test @proved @spotWantsEveryJudgeableSite
Scenario: fewer judgeable sites than the minimum are all wanted
  Given a minimum of 20, 12 sites and 2 unviable mutants
  When  the count bar's number is taken
  Then  it is 10
```

</details>

<details>
<summary>Scenario: exactly as many judgeable sites as the minimum want the minimum</summary>

```gherkin
@test @proved @spotJustEnoughSitesWantTheMinimum
Scenario: exactly as many judgeable sites as the minimum want the minimum
  Given a minimum of 10, 12 sites and 2 unviable mutants
  When  the count bar's number is taken
  Then  it is 10
```

</details>

<details>
<summary>Scenario: no judgeable site wants none</summary>

```gherkin
@test @proved @spotNoJudgeableSiteWantsNone
Scenario: no judgeable site wants none
  Given a minimum of 20, 2 sites and 2 unviable mutants
  When  the count bar's number is taken
  Then  it is 0
```

</details>

<details>
<summary>Scenario: more unviable mutants than sites want none, never a negative number</summary>

```gherkin
@test @proved @spotMoreUnviableThanSitesWantsNone
Scenario: more unviable mutants than sites want none, never a negative number
  Given a minimum of 20, 2 sites and 3 unviable mutants
  When  the count bar's number is taken
  Then  it is 0
```

</details>

<details>
<summary>Scenario: a minimum of 0 wants none</summary>

```gherkin
@test @proved @spotZeroMinimumWantsNone
Scenario: a minimum of 0 wants none
  Given a minimum of 0, 5 sites and 1 unviable mutant
  When  the count bar's number is taken
  Then  it is 0
```

</details>

</details>

<details>
<summary>The count bar refuses a kind with no site to mutate, none of its mutants judged, more than half unviable, or fewer judged than wanted</summary>

```mermaid
flowchart TD
  K["one kind's runs"] --> S{"any site to mutate?"}
  S -->|"0 sites"| R1["refused: no-sites"]
  S -->|"12 or 20 sites"| J{"mutants run, none judged?"}
  J -->|"1 run, 0 judged"| R2["refused: none-judged"]
  J -->|no| U{"more than half unviable?"}
  U -->|"6 of 10"| R3["refused: too-many-unviable"]
  U -->|"5 of 10"| W{"fewer judged than wanted?"}
  W -->|"5 judged, 6 wanted"| R4["refused: too-few"]
  W -->|"5 judged, 5 wanted"| OK["no problem"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  class OK ok
  class R1,R2,R3,R4 bad
```

**Caption:** The count bar's checks on one kind, in order: no site, a mutant run but none judged, more than half unviable (6 of 10, while 5 of 10 is allowed), or fewer judged than wanted each refuse it (red); 5 judged against 5 wanted passes (green). Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:104-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L104-L110)

```typescript
export function countProblem(available: number, mutants: number, judged: number, unviable: number, wanted: number): CountProblem {
  // The count bar refuses a kind with no site to mutate, none of its mutants judged, more than half unviable, or fewer judged than wanted
  //@ ensures available === 0 ==> \result === "no-sites"
  //@ ensures available !== 0 && mutants > 0 && judged === 0 ==> \result === "none-judged"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 > mutants ==> \result === "too-many-unviable"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 <= mutants && judged < wanted ==> \result === "too-few"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 <= mutants && judged >= wanted ==> \result === "none"
```

[`score-rules.proof.lean:43-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.proof.lean#L43-L50)

```lean
/-- The count bar finds no problem only when every bar passes: a site to mutate, a judged mutant when any ran, at most
half unviable, and as many judged as wanted. The contract's other clauses imply it; this states it. -/
theorem countProblem_none_only_when_every_bar_passes (available mutants judged unviable wanted : Int)
    (h : Pure.countProblem available mutants judged unviable wanted = CountProblem.none) :
    available ≠ 0 ∧ ¬(mutants > 0 ∧ judged = 0) ∧ unviable * 2 ≤ mutants ∧ judged ≥ wanted := by
  simp only [Pure.countProblem] at h
  split_ifs at h
  simp_all
```

**Tests**

<details>
<summary>Scenario: a kind with no site to mutate is refused first</summary>

```gherkin
@test @proved @spotNoSitesRefused
Scenario: a kind with no site to mutate is refused first
  Given 0 sites, 3 mutants, 3 judged, none unviable, 0 wanted
  When  the count bar judges the kind
  Then  it is refused as no-sites
```

</details>

<details>
<summary>Scenario: a kind whose one mutant couldn't be judged is refused</summary>

```gherkin
@test @proved @spotOneUnjudgedMutantRefused
Scenario: a kind whose one mutant couldn't be judged is refused
  Given 12 sites, 1 mutant, 0 judged, 1 unviable, 1 wanted
  When  the count bar judges the kind
  Then  it is refused as none-judged
```

</details>

<details>
<summary>Scenario: a kind no mutant ran for, with sites to mutate, is too few</summary>

```gherkin
@test @proved @spotNoMutantRunIsTooFew
Scenario: a kind no mutant ran for, with sites to mutate, is too few
  Given 12 sites, no mutant run, 10 wanted
  When  the count bar judges the kind
  Then  it is refused as too-few
```

</details>

<details>
<summary>Scenario: a kind that wants no mutant passes with none run</summary>

```gherkin
@test @proved @spotNothingWantedNothingRunPasses
Scenario: a kind that wants no mutant passes with none run
  Given 12 sites, no mutant run, 0 wanted
  When  the count bar judges the kind
  Then  it finds no problem
```

</details>

<details>
<summary>Scenario: an unviable count with no mutant run is still too many unviable</summary>

```gherkin
@test @proved @spotUnviableWithNoMutantRefused
Scenario: an unviable count with no mutant run is still too many unviable
  Given 12 sites, no mutant run, 1 unviable, 0 wanted
  When  the count bar judges the kind
  Then  it is refused as too-many-unviable
```

</details>

<details>
<summary>Scenario: exactly half unviable isn't more than half</summary>

```gherkin
@test @proved @spotHalfUnviableAllowed
Scenario: exactly half unviable isn't more than half
  Given 20 sites, 10 mutants, 5 judged and 5 unviable
  When  the count bar judges the kind with 5, then 6, wanted
  Then  it finds no problem with 5 wanted, and too few with 6
```

</details>

<details>
<summary>Scenario: more than half unviable is refused before the count</summary>

```gherkin
@test @proved @spotMostlyUnviableRefused
Scenario: more than half unviable is refused before the count
  Given 20 sites, 10 mutants, 4 judged, 6 unviable, 10 wanted
  When  the count bar judges the kind
  Then  it is refused as too-many-unviable
```

</details>

<details>
<summary>Scenario: one judged mutant short of the wanted count is too few</summary>

```gherkin
@test @proved @spotOneShortIsTooFew
Scenario: one judged mutant short of the wanted count is too few
  Given 20 sites, 10 mutants, 9 judged, 1 unviable, 10 wanted
  When  the count bar judges the kind
  Then  it is refused as too-few
```

</details>

<details>
<summary>Scenario: a mostly unviable kind passing doesn't prove</summary>

```gherkin
@test @refuted @refuteMostlyUnviableKindPasses
Scenario: a mostly unviable kind passing doesn't prove
  Given 20 sites, 10 mutants, 4 judged, 6 unviable, 4 wanted
  When  the count bar judges the kind
  Then  the claim that it finds no problem fails to prove
```

</details>

</details>

<details>
<summary>A surviving mutant counts as equivalent only when it is claimed and every review decision on it, of at least one, confirms it with a cited command</summary>

```mermaid
flowchart TD
  M["a surviving mutant"] --> C{"claimed equivalent?"}
  C -->|no| O["open"]
  C -->|yes| D{"any review decision?"}
  D -->|none| CL["claimed, waiting"]
  D -->|"1 or more"| E{"every decision confirms it, with a cited command?"}
  E -->|"1 of 1 confirms"| CF["confirmed equivalent"]
  E -->|"2, not all confirming"| RJ["rejected"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class CF ok
  class O,RJ bad
  class CL wait
```

**Caption:** A survivor is confirmed equivalent (green) only when it was claimed and every review decision on it, of at least one, confirms it with a cited command: one confirming decision confirms it, and two that don't all confirm reject it (red). A claim with no decision yet waits (yellow); a survivor nobody claimed stays open (red). Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:118-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L118-L123)

```typescript
export function settledStatus(claimed: boolean, decisions: number, everyConfirms: boolean): SurvivorStatus {
  // A surviving mutant counts as equivalent only when it is claimed and every review decision on it, of at least one, confirms it with a cited command
  //@ ensures !claimed ==> \result === "open"
  //@ ensures claimed && decisions === 0 ==> \result === "claimed"
  //@ ensures \result === "confirmed" <==> claimed && decisions !== 0 && everyConfirms
  //@ ensures claimed && decisions !== 0 && !everyConfirms ==> \result === "rejected"
```

**Tests**

<details>
<summary>Scenario: a claimed survivor every decision confirms no longer counts</summary>

```gherkin
@test @proved @spotConfirmedClaimClears
Scenario: a claimed survivor every decision confirms no longer counts
  Given a claimed survivor with 1 decision, which confirms it
  When  its status and standing are settled
  Then  it is cleared
```

</details>

<details>
<summary>Scenario: a claimed survivor whose decisions don't all confirm it is a gap</summary>

```gherkin
@test @proved @spotRejectedClaimIsGap
Scenario: a claimed survivor whose decisions don't all confirm it is a gap
  Given a claimed survivor with 2 decisions, not all confirming
  When  its status and standing are settled
  Then  it is a gap
```

</details>

</details>

<details>
<summary>A surviving mutant is a gap unless a review confirmed it equivalent, and waits as pending while its claim has no decision</summary>

```mermaid
flowchart LR
  CF["confirmed"] --> CL["cleared"]
  C["claimed, no decision yet"] --> P["pending"]
  O["open: never claimed, even with 3 confirming decisions"] --> G["gap"]
  R["rejected"] --> G
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class CL ok
  class P wait
  class G bad
```

**Caption:** What each survivor does to the gate: a confirmed one is cleared (green), a claim with no decision yet is pending (yellow), and an open or rejected one is a gap (red), even an unclaimed survivor that 3 decisions confirm. Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:129-133`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L129-L133)

```typescript
export function standing(status: SurvivorStatus): Standing {
  // A surviving mutant is a gap unless a review confirmed it equivalent, and waits as pending while its claim has no decision
  //@ ensures \result === "cleared" <==> status === "confirmed"
  //@ ensures \result === "pending" <==> status === "claimed"
  //@ ensures \result === "gap" <==> (status === "open" || status === "rejected")
```

**Tests**

<details>
<summary>Scenario: a claimed survivor with no decision waits</summary>

```gherkin
@test @proved @spotUndecidedClaimPends
Scenario: a claimed survivor with no decision waits
  Given a claimed survivor with no decision
  When  its status and standing are settled
  Then  it is pending
```

</details>

<details>
<summary>Scenario: a survivor nobody claimed is a gap, whatever the reviews say</summary>

```gherkin
@test @proved @spotUnclaimedSurvivorIsGap
Scenario: a survivor nobody claimed is a gap, whatever the reviews say
  Given an unclaimed survivor with 3 confirming decisions
  When  its status and standing are settled
  Then  it is a gap
```

</details>

<details>
<summary>Scenario: an undecided claim clearing doesn't prove</summary>

```gherkin
@test @refuted @refuteUndecidedClaimClears
Scenario: an undecided claim clearing doesn't prove
  Given a claimed survivor with no decision
  When  its status and standing are settled
  Then  the claim that it is cleared fails to prove
```

</details>

</details>

<details>
<summary>The gate passes only with no gap, no problem and no pending claim, and fails whenever there is a gap or a problem</summary>

```mermaid
flowchart LR
  A["no gap, problem or pending claim"] --> PASS["pass"]
  B["one pending claim"] --> WAIT["pending-review"]
  C["a problem and a pending claim"] --> FAIL["fail"]
  D["one gap"] --> FAIL
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class PASS ok
  class WAIT wait
  class FAIL bad
```

**Caption:** The gate's status on four units: it passes with nothing open (green), waits on a pending claim (yellow), and fails on a problem, even beside a pending claim, or on a gap (red). Value domain: every count the rules get is a whole number from 0 to Number.MAX_SAFE_INTEGER (report counts, bounded by the schema) or a length of a list; strings are the rules' own ASCII literals. packages/core/test/score-rules-domain.test.ts checks the whole-number bars against specQualityThresholds' float fractions up to Number.MAX_SAFE_INTEGER - 9, the decimal spelling of counts, and that fractions, NaN, the infinities, negatives and 2^53 and past are refused at the schema. The committed test: [`score-rules-domain.test.ts:1-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/score-rules-domain.test.ts#L1-L69).

**Formal spec**

[`score-rules.ts:139-143`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/score-rules.ts#L139-L143)

```typescript
export function gateStatus(gaps: number, problems: number, pending: number): GateStatus {
  // The gate passes only with no gap, no problem and no pending claim, and fails whenever there is a gap or a problem
  //@ ensures \result === "pass" <==> gaps === 0 && problems === 0 && pending === 0
  //@ ensures gaps !== 0 || problems !== 0 ==> \result === "fail"
  //@ ensures gaps === 0 && problems === 0 && pending !== 0 ==> \result === "pending-review"
```

**Tests**

<details>
<summary>Scenario: the gate passes with nothing open, waits on a pending claim, and fails on a problem or a gap</summary>

```gherkin
@test @proved @spotGateStatuses
Scenario: the gate passes with nothing open, waits on a pending claim, and fails on a problem or a gap
  Given no gap, problem or pending claim; then one pending claim; then a problem and a pending claim; then one gap
  When  the gate's status is taken
  Then  it is pass, then pending-review, then fail, then fail
```

</details>

<details>
<summary>Scenario: the gate passing with a pending claim doesn't prove</summary>

```gherkin
@test @refuted @refuteGatePassesWithAPendingClaim
Scenario: the gate passing with a pending claim doesn't prove
  Given no gap or problem and one pending claim
  When  the gate's status is taken
  Then  the claim that it passes fails to prove
```

</details>

</details>

<details>
<summary>The spec-quality bar passes only on full runs, and counts every surviving mutant against the score unless a confirmed equivalence names it</summary>

```mermaid
flowchart LR
  R["a unit's mutation reports"] --> F{"each a full run?"}
  F -->|"partial, short, cached, abnormal or too many timeouts"| P["a problem: none of its mutants count, the bar fails"]
  F -->|yes| S["each surviving mutant, counted against the score"]
  S --> Q{"a confirmed equivalence names it?"}
  Q -->|yes| C["cleared: out of the score"]
  Q -->|"claimed, not yet reviewed"| W["pending: the bar waits for review"]
  Q -->|no| G["a gap: the bar fails"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class C ok
  class W wait
  class P,G bad
```

**Caption:** How judgeSpecQuality and settleSpecQuality read a unit's reports in the integration tests: a run that isn't full is a problem and none of its mutants count, and each surviving mutant counts against the score unless a confirmed equivalence clears it (green). A claim still waiting for review holds the bar as pending (yellow); a problem or an unconfirmed survivor fails it (red).

**Tests**

<details>
<summary>Scenario: the gate passes a unit whose runs are on the current files and clear every bar, and scores and summarizes each run</summary>

```gherkin
@integration @passed
Scenario: the gate passes a unit whose runs are on the current files and clear every bar, and scores and summarizes each run
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: the gate reads only a full mutation run: one that is partial, short of its plan, cached, ended abnormally or timed out too often is a problem, and none of its mutants count</summary>

```gherkin
@integration @passed
Scenario: the gate reads only a full mutation run: one that is partial, short of its plan, cached, ended abnormally or timed out too often is a problem, and none of its mutants count
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: a claimed equivalent waits for review, counts only when every decision on it confirms it with evidence, and never past a fifth of a run</summary>

```gherkin
@integration @passed
Scenario: a claimed equivalent waits for review, counts only when every decision on it confirms it with evidence, and never past a fifth of a run
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: an unviable mutant counts toward no score and no bar: the bar asks for every site that can be judged, never one nothing judged</summary>

```gherkin
@integration @passed
Scenario: an unviable mutant counts toward no score and no bar: the bar asks for every site that can be judged, never one nothing judged
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: after a proof an in-place unit needs only code mutants, a trusted boundary nothing, and a unit no resolution names or no unit at all never passes</summary>

```gherkin
@integration @passed
Scenario: after a proof an in-place unit needs only code mutants, a trusted boundary nothing, and a unit no resolution names or no unit at all never passes
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: a mutation score is the killed share of every judged mutant that isn't a confirmed equivalent: an unviable one counts for nothing</summary>

```gherkin
@integration @passed
Scenario: a mutation score is the killed share of every judged mutant that isn't a confirmed equivalent: an unviable one counts for nothing
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: requiredRuns lists the kinds a stage needs in the order spec, model, code, and a trusted boundary needs none</summary>

```gherkin
@integration @passed
Scenario: requiredRuns lists the kinds a stage needs in the order spec, model, code, and a trusted boundary needs none
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

<details>
<summary>Scenario: a report missing a count or a field a full run must state, with a count out of range, or with an outcome no tool writes is never read as a pass</summary>

```gherkin
@integration @passed
Scenario: a report missing a count or a field a full run must state, with a count out of range, or with an outcome no tool writes is never read as a pass
  Given the scripted unit's reports in packages/core/test/spec-quality.test.ts
  When  judgeSpecQuality and settleSpecQuality read them
  Then  the test's assertions hold
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
