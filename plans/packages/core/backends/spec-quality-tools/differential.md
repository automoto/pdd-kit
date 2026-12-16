Status: draft

# `pdd-kit tool <backend> differential` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs a harness that compares two programs or replays traces and records differences and errors in JSON.
- **Entrypoints:**
  - `pdd-kit tool <backend> differential` → `differential`, `traceVerdict`, `replayPasses`: Runs a harness that compares two programs or replays traces and records differences and errors in JSON.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/spec-quality-tools/differential.md) · [Proof strategy](../../../../../research/packages/core/backends/spec-quality-tools/differential.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/spec-quality-tools.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md)

**Conditions and security:** The manifest selects executable programs. Replay counts come from the harness's final JSON line, not an independent observation of each trace.

**Boundary case:** Given crosscheck/Lock/manifest.json selects replay and the final summary says cases 100, edge_cases 4, replayed 100 and disagreements 0, I run pdd-kit tool tla differential crosscheck/Lock --cases 100 --seed 42 --out /tmp/lock.json. The required outcome: the command prints PROBLEM and the report says only 100 of 104 traces were judged.

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool <backend> differential` → [`differential`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/spec-quality-tools.ts#L1162), [`traceVerdict`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L16-L21), `replayPasses`

- **Description:** Runs a harness that compares two programs or replays traces and records differences and errors in JSON.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`replay-rules.ts:16-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L16-L21)

```typescript
export function traceVerdict(kind: string, violated: string, traceEnd: string): string {
  // A recorded trace agrees with the model exactly when TLC reports the trace's end reached: some behavior of the model takes every recorded step
  //@ ensures (\result === "agrees") <==> (kind === "counterexample" && traceEnd !== "" && violated === traceEnd)
  // A recorded trace disagrees with the model exactly when TLC finished its run with no error; any other result, an unfinished run included, is an error
  //@ ensures (\result === "disagrees") <==> (kind === "pass")
  //@ ensures \result === "agrees" || \result === "disagrees" || \result === "error"
```

[`replay-rules.ts:55-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L55-L57)

```typescript
export function replayPasses(verdicts: string[]): boolean {
  // Trace replay passes only when TLC finds a behavior of the model that takes every recorded step of every trace, and never when TLC didn't finish
  //@ ensures \result <==> (verdicts.length > 0 && forall(k: nat, k < verdicts.length ==> verdicts[k] === "agrees"))
```

</details>

### Invariants

<details>
<summary>A replay summary that counts fewer traces than its generated cases plus edge cases records an error even with zero disagreements.</summary>

```mermaid
flowchart LR
    before["crosscheck/Lock/manifest.json selects replay and the final summary says cases 100, edge_cases 4, replayed 100 and disagreements 0"] --> call["I run pdd-kit tool tla differential crosscheck/Lock --cases 100 --seed 42 --out /tmp/lock.json"] --> result["the command prints PROBLEM and the report says only 100 of 104 traces were judged"]
```

**Caption:** A replay summary that counts fewer traces than its generated cases plus edge cases records an error even with zero disagreements.

**Tests**

<details>
<summary>Scenario: the command prints PROBLEM and the report says only 100 of 104 traces were judged</summary>

```gherkin
@integration @planned
Scenario: the command prints PROBLEM and the report says only 100 of 104 traces were judged
  Given crosscheck/Lock/manifest.json selects replay and the final summary says cases 100, edge_cases 4, replayed 100 and disagreements 0
  When I run pdd-kit tool tla differential crosscheck/Lock --cases 100 --seed 42 --out /tmp/lock.json
  Then the command prints PROBLEM and the report says only 100 of 104 traces were judged
```

</details>

</details>

<details>
<summary>A recorded trace agrees with the model exactly when TLC reports the trace's end reached: some behavior of the model takes every recorded step</summary>

```mermaid
flowchart LR
    t["TLC on the trace spec"] --> c{"outcome"}
    c -- "counterexample to TraceUnfinished" --> a["agrees"]
    c -- "counterexample to TypeOK" --> e["error"]
```

**Caption:** Only a counterexample to the trace-end invariant makes a trace agree; a counterexample to any other invariant is an error. Value domain: strings are only compared for equality and arrays only counted, so the Unicode and UTF-16 readings agree on well-formed strings; packages/core/test/replay-rules.test.ts runs each contract in Node on astral characters and lone surrogates. No number comes from outside. The committed test: [`replay-rules.test.ts:1-255`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/replay-rules.test.ts#L1-L255).

**Formal spec**

[`replay-rules.ts:16-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L16-L21)

```typescript
export function traceVerdict(kind: string, violated: string, traceEnd: string): string {
  // A recorded trace agrees with the model exactly when TLC reports the trace's end reached: some behavior of the model takes every recorded step
  //@ ensures (\result === "agrees") <==> (kind === "counterexample" && traceEnd !== "" && violated === traceEnd)
  //@ ensures (\result === "disagrees") <==> (kind === "pass")
  //@ ensures \result === "agrees" || \result === "disagrees" || \result === "error"
```

**Tests**

<details>
<summary>Scenario: TLC reporting the trace-end invariant violated means the trace agrees</summary>

```gherkin
@test @proved @spotTraceEndAgrees
Scenario: TLC reporting the trace-end invariant violated means the trace agrees
  Given TLC reported a counterexample to "TraceUnfinished", the trace-end invariant
  When  traceVerdict is given that outcome
  Then  it answers "agrees"
```

</details>

<details>
<summary>Scenario: a counterexample to another invariant than the trace-end one is an error, not agreement</summary>

```gherkin
@test @proved @spotOtherInvariantIsError
Scenario: a counterexample to another invariant than the trace-end one is an error, not agreement
  Given TLC reported a counterexample to "TypeOK", with "TraceUnfinished" the trace-end invariant
  When  traceVerdict is given that outcome
  Then  it answers "error"
```

</details>

<details>
<summary>Scenario: with no trace-end invariant named, no counterexample is agreement</summary>

```gherkin
@test @proved @spotNoTraceEndIsError
Scenario: with no trace-end invariant named, no counterexample is agreement
  Given TLC reported a counterexample naming "", and no trace-end invariant is named
  When  traceVerdict is given that outcome
  Then  it answers "error"
```

</details>

<details>
<summary>Scenario: another invariant's counterexample agrees (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteOtherInvariantAgrees
Scenario: another invariant's counterexample agrees (a wrong answer that must not prove)
  Given TLC reported a counterexample to "TypeOK"
  Then  the claim that it answers "agrees" does not prove
```

</details>

<details>
<summary>Scenario: the trace-end counterexample disagrees (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteTraceEndDisagrees
Scenario: the trace-end counterexample disagrees (a wrong answer that must not prove)
  Given TLC reported a counterexample to "TraceUnfinished"
  Then  the claim that it answers "disagrees" does not prove
```

</details>

<details>
<summary>Scenario: each verdict keeps its contract in Node on any outcome, invariant and trace-end name, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: each verdict keeps its contract in Node on any outcome, invariant and trace-end name, astral characters and lone surrogates included
  Given every outcome, invariant and trace-end name from a list with astral characters and lone surrogates
  When  traceVerdict reads them in Node
  Then  it agrees exactly on a counterexample to the named trace-end invariant, and disagrees exactly on a pass
```

</details>

<details>
<summary>Scenario: the McpRoots harness reads each outcome TLC printed for a trace spec as traceVerdict decides it, as before except for another invariant's counterexample</summary>

```gherkin
@integration @passed
Scenario: the McpRoots harness reads each outcome TLC printed for a trace spec as traceVerdict decides it, as before except for another invariant's counterexample
  Given real pdd-kit tool tla tlc output for seven trace specs
  When  the McpRoots harness reads each
  Then  it names the outcome and the violated invariant, its verdict equals traceVerdict's, and only another invariant's counterexample differs from the old reading
```

</details>

</details>

<details>
<summary>A recorded trace disagrees with the model exactly when TLC finished its run with no error; any other result, an unfinished run included, is an error</summary>

```mermaid
flowchart LR
    t["TLC on the trace spec"] --> c{"outcome"}
    c -- "pass" --> d["disagrees"]
    c -- "unchecked" --> e["error"]
    c -- "error" --> e
```

**Caption:** A finished run with no error means no behavior takes the trace; an unfinished or failed run is an error, never agreement. Value domain: strings are only compared for equality and arrays only counted, so the Unicode and UTF-16 readings agree on well-formed strings; packages/core/test/replay-rules.test.ts runs each contract in Node on astral characters and lone surrogates. No number comes from outside. The committed test: [`replay-rules.test.ts:1-255`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/replay-rules.test.ts#L1-L255).

**Formal spec**

[`replay-rules.ts:16-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L16-L21)

```typescript
export function traceVerdict(kind: string, violated: string, traceEnd: string): string {
  //@ ensures (\result === "agrees") <==> (kind === "counterexample" && traceEnd !== "" && violated === traceEnd)
  // A recorded trace disagrees with the model exactly when TLC finished its run with no error; any other result, an unfinished run included, is an error
  //@ ensures (\result === "disagrees") <==> (kind === "pass")
  //@ ensures \result === "agrees" || \result === "disagrees" || \result === "error"
```

**Tests**

<details>
<summary>Scenario: TLC finishing with no error means no behavior of the model takes the trace: it disagrees</summary>

```gherkin
@test @proved @spotPassDisagrees
Scenario: TLC finishing with no error means no behavior of the model takes the trace: it disagrees
  Given TLC finished the trace spec's run with no error
  When  traceVerdict is given that outcome
  Then  it answers "disagrees"
```

</details>

<details>
<summary>Scenario: a run TLC didn't finish says nothing about the trace: it is an error</summary>

```gherkin
@test @proved @spotUncheckedIsError
Scenario: a run TLC didn't finish says nothing about the trace: it is an error
  Given TLC stopped before exploring every state
  When  traceVerdict is given that outcome
  Then  it answers "error"
```

</details>

<details>
<summary>Scenario: a run TLC couldn't check is an error</summary>

```gherkin
@test @proved @spotTlcErrorIsError
Scenario: a run TLC couldn't check is an error
  Given TLC couldn't parse or check the trace spec
  When  traceVerdict is given that outcome
  Then  it answers "error"
```

</details>

<details>
<summary>Scenario: an unfinished run agrees (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteUncheckedAgrees
Scenario: an unfinished run agrees (a wrong answer that must not prove)
  Given TLC stopped before exploring every state
  Then  the claim that it answers "agrees" does not prove
```

</details>

<details>
<summary>Scenario: a clean pass agrees (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refutePassAgrees
Scenario: a clean pass agrees (a wrong answer that must not prove)
  Given TLC finished with no error
  Then  the claim that it answers "agrees" does not prove
```

</details>

<details>
<summary>Scenario: the McpRoots harness judges a trace only from a run of pdd-kit tool tla tlc that exited 0 by itself, by the outcome on its first line, and fails when any trace ended in an error</summary>

```gherkin
@integration @passed
Scenario: the McpRoots harness judges a trace only from a run of pdd-kit tool tla tlc that exited 0 by itself, by the outcome on its first line, and fails when any trace ended in an error
  Given runs that failed, were stopped, or printed their outcome late or on standard error
  When  the harness judges each
  Then  each is an error, and the harness exits 1 when any trace is one
```

</details>

</details>

<details>
<summary>Trace replay passes only when TLC finds a behavior of the model that takes every recorded step of every trace, and never when TLC didn't finish</summary>

```mermaid
flowchart LR
    v["verdicts: agrees, agrees"] --> p["passes"]
    w["verdicts: agrees, error"] --> f["fails"]
    x["no verdicts"] --> f
```

**Caption:** A replay passes only with at least one trace and every trace agreeing; one disagreement or error fails it. Value domain: strings are only compared for equality and arrays only counted, so the Unicode and UTF-16 readings agree on well-formed strings; packages/core/test/replay-rules.test.ts runs each contract in Node on astral characters and lone surrogates. No number comes from outside. The committed test: [`replay-rules.test.ts:1-255`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/replay-rules.test.ts#L1-L255).

**Formal spec**

[`replay-rules.ts:55-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L55-L57)

```typescript
export function replayPasses(verdicts: string[]): boolean {
  // Trace replay passes only when TLC finds a behavior of the model that takes every recorded step of every trace, and never when TLC didn't finish
  //@ ensures \result <==> (verdicts.length > 0 && forall(k: nat, k < verdicts.length ==> verdicts[k] === "agrees"))
```

[`replay-rules.ts:37-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L37-L52)

```typescript
export function disagreementCount(verdicts: string[]): number {
  // Note: the count a replay's summary reports, which replayPasses reads.
  //@ ensures \result === disagreementsFrom(verdicts, 0)
  //@ type i nat
  //@ type count nat
  let count = 0;
  let i = 0;
  while (i < verdicts.length) {
    //@ invariant i <= verdicts.length
    //@ invariant count + disagreementsFrom(verdicts, i) === disagreementsFrom(verdicts, 0)
    //@ decreases verdicts.length - i
    if (verdicts[i] !== "agrees") count = count + 1;
    i = i + 1;
  }
  return count;
}
```

[`replay-rules.ts:28-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/replay-rules.ts#L28-L34)

```typescript
//@ pure
export function disagreementsFrom(verdicts: string[], k: number): number {
  //@ type k nat
  //@ decreases verdicts.length - k
  if (k >= verdicts.length) return 0;
  return (verdicts[k] === "agrees" ? 0 : 1) + disagreementsFrom(verdicts, k + 1);
}
```

**Tests**

<details>
<summary>Scenario: a replay of two traces that both agree passes</summary>

```gherkin
@test @proved @spotAllAgreePasses
Scenario: a replay of two traces that both agree passes
  Given the verdicts agrees and agrees
  When  replayPasses is asked
  Then  it answers true
```

</details>

<details>
<summary>Scenario: one trace that ended in an error fails the replay</summary>

```gherkin
@test @proved @spotOneErrorFails
Scenario: one trace that ended in an error fails the replay
  Given the verdicts agrees and error
  When  replayPasses is asked
  Then  it answers false
```

</details>

<details>
<summary>Scenario: one trace that disagrees fails the replay</summary>

```gherkin
@test @proved @spotOneDisagreementFails
Scenario: one trace that disagrees fails the replay
  Given the verdicts disagrees and agrees
  When  replayPasses is asked
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a replay of no trace fails</summary>

```gherkin
@test @proved @spotNoTracesFails
Scenario: a replay of no trace fails
  Given no verdicts
  When  replayPasses is asked
  Then  it answers false
```

</details>

<details>
<summary>Scenario: the count of a replay's disagreements counts each trace that disagrees or ended in an error, once</summary>

```gherkin
@test @proved @spotCount
Scenario: the count of a replay's disagreements counts each trace that disagrees or ended in an error, once
  Given the verdicts agrees, disagrees, error and agrees
  When  disagreementCount is asked
  Then  it answers 2
```

</details>

<details>
<summary>Scenario: a replay with an error passes (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteOneErrorPasses
Scenario: a replay with an error passes (a wrong answer that must not prove)
  Given the verdicts agrees and error
  Then  the claim that replayPasses answers true does not prove
```

</details>

<details>
<summary>Scenario: an empty replay passes (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteNoTracesPasses
Scenario: an empty replay passes (a wrong answer that must not prove)
  Given no verdicts
  Then  the claim that replayPasses answers true does not prove
```

</details>

<details>
<summary>Scenario: errors are not counted (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteCount
Scenario: errors are not counted (a wrong answer that must not prove)
  Given the verdicts agrees, disagrees, error and agrees
  Then  the claim that disagreementCount answers 1 does not prove
```

</details>

<details>
<summary>Scenario: pdd-kit tool tla differential takes the harness's replay summary, and refuses the line a recording-only run prints</summary>

```gherkin
@integration @passed
Scenario: pdd-kit tool tla differential takes the harness's replay summary, and refuses the line a recording-only run prints
  Given the harness's replay summary and its recording-only line
  When  pdd-kit tool tla differential reads each
  Then  it takes the replay's 3 cases with 0 disagreements, and reports the recording-only line as no summary
```

</details>

<details>
<summary>Scenario: the replay's count and pass keep their contracts in Node on verdict lists of any strings</summary>

```gherkin
@integration @passed
Scenario: the replay's count and pass keep their contracts in Node on verdict lists of any strings
  Given 2,000 generated verdict lists and a million errors
  When  disagreementCount and replayPasses read them in Node
  Then  the count is every verdict that isn't agrees, and the replay passes only with one trace or more, all agreeing
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
