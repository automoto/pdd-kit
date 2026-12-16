Status: draft

# `pdd-kit tool <backend> mutate` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Checks an unmodified snapshot and individual mutations in fresh copies, then writes a mutation report.
- **Entrypoints:**
  - `pdd-kit tool <backend> mutate` → `mutate`, `applied`, `keyOrder`, `sampledIndices`, `maskSpans`, `spliceOffsets`, `cSegments`, `rustCommentEnd`, `rustLiteralEnd`, `rustLifetimeEnd`, `rustNumberEnd`, `checkOutcome`, `rerunsAlone`, `workerCount`, `takesNext`, `reportedLength`, `stoppedReason`: Checks an unmodified snapshot and individual mutations in fresh copies, then writes a mutation report.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/spec-quality-tools/mutate.md) · [Proof strategy](../../../../../research/packages/core/backends/spec-quality-tools/mutate.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/spec-quality-tools.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md) · [SpecQualityJobs correspondence](../../../../../research/packages/core/backends/spec-quality-tools/worker-isolation-model.md)

**Conditions and security:** The supplied check executes a command chosen by the caller. Separate project copies keep changes apart but do not sandbox that command.

**Boundary case:** Given node check.mjs exits 0 for inc.js as written and 125 if the line return x + 1; changes, I run pdd-kit tool lemmascript mutate --kind code --check 'node check.mjs' --work /tmp/inc-work --out /tmp/inc.json inc.js. The required outcome: the report marks a change to return x + 1; as unviable and excludes it from the mutation score.

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool <backend> mutate` → [`mutate`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/spec-quality-tools.ts#L569), [`applied`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L9-L15), `keyOrder`, `sampledIndices`, `maskSpans`, `spliceOffsets`, `cSegments`, `rustCommentEnd`, `rustLiteralEnd`, `rustLifetimeEnd`, `rustNumberEnd`, `checkOutcome`, `rerunsAlone`, `workerCount`, `takesNext`, `reportedLength`, `stoppedReason`

- **Description:** Checks an unmodified snapshot and individual mutations in fresh copies, then writes a mutation report.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`mutant-rules.ts:9-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L9-L15)

```typescript
export function applied(text: string, start: number, end: number, replacement: string): string {
  //@ requires 0 <= start && start <= end && end <= text.length
  // Applying a mutant replaces exactly its span with its text and leaves every other character of the file as it was
  //@ ensures \result.length === text.length - (end - start) + replacement.length
  //@ ensures \result.slice(0, start) === text.slice(0, start)
  //@ ensures \result.slice(start, start + replacement.length) === replacement
  //@ ensures \result.slice(start + replacement.length, \result.length) === text.slice(end, text.length)
```

[`mutant-rules.ts:178-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L178-L185)

```typescript
export function keyOrder(operators: string[], keys: number[], byKey: number[]): number[] {
  //@ requires operators.length === keys.length
  // The mutant order lists every mutant exactly once, and lists a mutant of every operator before any operator's second
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < operators.length)
  //@ ensures forall(i: nat, i < operators.length ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && operators[\result[a]] === operators[\result[b]] ==> forall(i: nat, i < operators.length ==> exists(k: nat, k < b && operators[\result[k]] === operators[i]))))
  //@ ensures \result.length === operators.length
```

[`mutant-rules.ts:196-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L196-L202)

```typescript
export function sampledIndices(order: number[], max: number): number[] {
  // A sample of at most max mutants is every mutant when there are no more than max, and otherwise the first max the order lists, in file order
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] < \result[b]))
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < order.length)
  //@ ensures order.length <= max ==> forall(i: nat, i < order.length ==> i in \result)
  //@ ensures order.length > max ==> forall(k: nat, k < \result.length ==> exists(j: nat, j < order.length && j < max && order[j] === \result[k]))
  //@ ensures order.length > max ==> forall(j: nat, j < order.length && j < max && 0 <= order[j] && order[j] < order.length ==> order[j] in \result)
```

[`mask-rules.ts:751-773`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L751-L773)

```typescript
export function maskSpans(units: string[], language: string): MaskSpans {
  // Each comment and string is hidden from its opener through its close, or to the end, and no opener is left in code; a //@ line or a C# spec string hides only its markers
  //@ ensures \result.hiddenStarts.length === \result.hiddenEnds.length && \result.specStarts.length === \result.specEnds.length
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length ==> 0 <= \result.hiddenStarts[k] && \result.hiddenStarts[k] < \result.hiddenEnds[k] && \result.hiddenEnds[k] <= units.length)
  //@ ensures forall(k: nat, k + 1 < \result.hiddenStarts.length ==> \result.hiddenEnds[k] <= \result.hiddenStarts[k + 1])
  //@ ensures forall(p: nat, p < units.length && forall(k: nat, k < \result.hiddenStarts.length ==> p < \result.hiddenStarts[k] || \result.hiddenEnds[k] <= p) ==> !opensAt(units, p, language))
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length ==> opensAt(units, \result.hiddenStarts[k], language) || (language === "csharp" && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < \result.hiddenStarts[k] && \result.specEnds[j] === \result.hiddenStarts[k] + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, \result.hiddenStarts[k], "\"") || unitIs(units, \result.hiddenStarts[k], "\n"))) || (regexLanguage(language) && (unitIs(units, \result.hiddenStarts[k], "/") || unitIs(units, \result.hiddenStarts[k], "}"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n")) ==> e === s + 1)))
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length && specLineAt(units, \result.hiddenStarts[k], language) ==> \result.hiddenEnds[k] === \result.hiddenStarts[k] + 3)
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && lineCommentAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && blockOpenAt(units, s, language) ==> e === blockRule(units, language, s + 2, 1) && s + 2 <= e && (e < units.length ==> blockCloseAt(units, e - 2, language)) && (!nests(language) ==> forall(p: nat, s + 2 <= p && p + 2 < e ==> !blockCloseAt(units, p, language))))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && tripleAt(units, s, language) ==> s + 3 <= e && (e < units.length ==> s + 6 <= e && units[e - 3] === units[s] && units[e - 2] === units[s] && units[e - 1] === units[s]) && forall(p: nat, s + 3 <= p && p + 3 < e ==> !(units[p] === units[s] && units[p + 1] === units[s] && units[p + 2] === units[s])))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s) ==> e === s + 1 && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] === s))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(regexLanguage(language) && unitIs(units, s, "`")) && !(exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && !(language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s)) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
  //@ ensures forall(k: nat, k < \result.specStarts.length ==> 0 <= \result.specStarts[k] && \result.specStarts[k] < \result.specEnds[k] && \result.specEnds[k] <= units.length && exists(j: nat, j < \result.hiddenStarts.length && \result.hiddenStarts[j] === \result.specStarts[k]))
  //@ ensures forall(k: nat, forall(s: nat, k < \result.specStarts.length && s === \result.specStarts[k] ==> specLineAt(units, s, language) || (language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s))))
  //@ ensures forall(k: nat, k + 1 < \result.specStarts.length ==> \result.specStarts[k] < \result.specStarts[k + 1])
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length && specLineAt(units, \result.hiddenStarts[k], language) ==> exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] === \result.hiddenStarts[k]))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && specLineAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && !specLineAt(units, s, language) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && !specLineAt(units, s, language) && e < units.length ==> exists(j: nat, j < \result.hiddenStarts.length && \result.hiddenStarts[j] <= e - 1 && e - 1 < \result.hiddenEnds[j]))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !opensAt(units, s, language) && regexLanguage(language) && !unitIs(units, s, "}") ==> unitIs(units, s, "/") && regexRule(units, s + 1, false) < e && unitIs(units, regexRule(units, s + 1, false), "/") && forall(p: nat, regexRule(units, s + 1, false) < p && p < e ==> wordUnitAt(units, p)) && (e === units.length || !wordUnitAt(units, e)))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && regexLanguage(language) && (unitIs(units, s, "`") || unitIs(units, s, "}")) ==> e === templateStop(units, templateRule(units, s + 1)))))
```

[`c-lex-rules.ts:71-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L71-L76)

```typescript
export function spliceOffsets(units: string): number[] {
  // C reads every offset of the text but each line splice's, once each and in order
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < units.length)
  //@ ensures forall(k: nat, forall(s: nat, k < \result.length && s === \result[k] ==> !spliceAt(units, s)))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
  //@ ensures forall(p: nat, p < units.length && !spliceAt(units, p) ==> exists(k: nat, k < \result.length && \result[k] === p))
```

[`c-lex-rules.ts:272-279`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L272-L279)

```typescript
export function cSegments(units: string, names: string, wides: string): CSegments {
  // The C scanner reads a spliced text as segments in order, each starting at the first offset past the one before that isn't white space, as kindAt and endAt say it reads there
  //@ ensures \result.starts.length === \result.ends.length && \result.starts.length === \result.kinds.length
  //@ ensures \result.starts.length === 0 ==> skipRule(units, 0) === units.length
  //@ ensures \result.starts.length > 0 ==> \result.starts[0] === skipRule(units, 0)
  //@ ensures forall(k: nat, forall(e: nat, k + 1 < \result.starts.length && e === \result.ends[k] ==> \result.starts[k + 1] === skipRule(units, e)))
  //@ ensures forall(e: nat, \result.starts.length > 0 && e === \result.ends[\result.ends.length - 1] ==> skipRule(units, e) === units.length)
  //@ ensures forall(k: nat, forall(s: nat, k < \result.starts.length && s === \result.starts[k] ==> s < \result.ends[k] && \result.ends[k] <= units.length && \result.kinds[k] === kindAt(units, names, s) && \result.ends[k] === endAt(units, names, wides, s)))
```

[`rust-lex-rules.ts:415-418`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L415-L418)

```typescript
export function rustCommentEnd(units: string, at: number): Offset {
  //@ type at nat
  // A line comment ends at its line's end, and block comments nest, one left open running to the end
  //@ ensures \result === commentRule(units, at)
```

[`rust-lex-rules.ts:432-436`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L432-L436)

```typescript
export function rustLiteralEnd(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  //@ type hashes nat
  // A raw string ends at its quote and hashes, a string at its unescaped quote, either at the end if left open; a quote opens a char only before an escape or one character and a quote
  //@ ensures \result === literalRule(units, nameAt, wide, at)
```

[`rust-lex-rules.ts:456-459`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L456-L459)

```typescript
export function rustLifetimeEnd(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  // A quote and a run of name's characters is a lifetime or a label, raw after r#, whether or not its first can start a name
  //@ ensures \result === lifetimeRule(units, nameAt, wide, at)
```

[`rust-lex-rules.ts:474-477`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L474-L477)

```typescript
export function rustNumberEnd(units: string, nameAt: string, startAt: string, wide: string, at: number): Offset {
  //@ type at nat
  // A number runs over its base prefix, digit run, fraction, exponent and any name after them as its suffix, never a range's dots or a method's name
  //@ ensures \result === numberRule(units, nameAt, startAt, wide, at)
```

[`mutate-job-rules.ts:17-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L17-L29)

```typescript
/**
 * The outcome of a check that `leftRunning` processes its timeout couldn't be seen to end, which may have read the next
 * mutant's files; else that `timedOut`, or ended `abnormally` (it couldn't start, or a signal ended it, so it has no exit
 * code), or else exited with `exit`.
 */
export function checkOutcome(leftRunning: boolean, timedOut: boolean, abnormally: boolean, exit: number): Outcome {
  // A mutant's outcome reads its check's end: processes left running, then its timeout, an abnormal end or an exit of 128 or more, then 0 as survived, 125 as unviable, any other exit as killed
  //@ ensures leftRunning ==> \result === "error"
  //@ ensures (!leftRunning && timedOut) ==> \result === "timeout"
  //@ ensures (!leftRunning && !timedOut && (abnormally || exit >= 128)) ==> \result === "error"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit === 0) ==> \result === "survived"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit === 125) ==> \result === "unviable"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit < 128 && exit !== 0 && exit !== 125) ==> \result === "killed"
```

[`mutate-job-rules.ts:45-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L45-L51)

```typescript
/**
 * Whether a mutant whose check gave `outcome` runs again alone, in a run of `workers` workers. The rule reads the run's
 * worker count, not whether another check ran beside this one: with more than one worker, any might have.
 */
export function rerunsAlone(workers: number, outcome: Outcome): boolean {
  // A mutant runs again alone only in a run of more than one worker, where others may have run beside it, and only when it timed out or ended abnormally
  //@ ensures \result <==> (workers > 1 && (outcome === "timeout" || outcome === "error"))
```

[`mutate-job-rules.ts:55-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L55-L60)

```typescript
/** How many workers run `tried` mutants when `jobs` may run at once and `reused` outcomes come from the cache. */
export function workerCount(jobs: number, tried: number, reused: number): number {
  // Mutate runs as many workers as the jobs asked for or the mutants left to run, whichever is fewer, and at least one
  //@ ensures (jobs >= 1 && jobs <= tried - reused) ==> \result === jobs
  //@ ensures (tried - reused >= 1 && tried - reused < jobs) ==> \result === tried - reused
  //@ ensures (jobs < 1 || tried - reused < 1) ==> \result === 1
```

[`mutate-job-rules.ts:66-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L66-L72)

```typescript
/**
 * Whether a worker takes the mutant at `position` of the `tried` ones: none past an iteration run's first survivor
 * (`stopAt`, when `stopping`), none once the budget ran out (`timeUp`) or the caller cancelled the run (`cancelled`).
 */
export function takesNext(position: number, tried: number, stopping: boolean, stopAt: number, timeUp: boolean, cancelled: boolean): boolean {
  // A worker takes a mutant only while one is left, before an iteration run's first survivor, within the budget and before the run is cancelled
  //@ ensures \result <==> (position < tried && (!stopping || position < stopAt) && !timeUp && !cancelled)
```

[`mutate-job-rules.ts:76-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L76-L88)

```typescript
/**
 * How many mutants the report lists: the first ones tried, while each has an outcome, up to the first that has none, and
 * in an iteration run up to its first survivor, which it lists. This says which mutants the report lists, not in what
 * order: the report then lists them by their place in the files.
 */
export function reportedLength(outcomes: Outcome[], has: boolean[], iterating: boolean): number {
  //@ type k nat
  //@ requires has.length === outcomes.length
  // The report lists the longest run of the first mutants tried that have an outcome, ending at an iteration run's first survivor; this is which it lists, not their order
  //@ ensures \result >= 0 && \result <= has.length
  //@ ensures forall(j: nat, j < \result ==> has[j])
  //@ ensures \result === has.length || !has[\result] || (iterating && \result > 0 && outcomes[\result - 1] === "survived")
  //@ ensures iterating ==> forall(j: nat, j + 1 < \result ==> outcomes[j] !== "survived")
```

[`mutate-job-rules.ts:106-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L106-L115)

```typescript
/**
 * Why a run reported fewer mutants than it planned: its first survivor, its budget, or its sample's size; "none" when it
 * reported them all.
 */
export function stoppedReason(reported: number, planned: number, survivors: number, budgetOut: boolean): StopReason {
  // A run is partial exactly when it reports fewer mutants than it planned, and then it names why: a survivor first, then its budget, else its sample
  //@ ensures reported >= planned ==> \result === "none"
  //@ ensures (reported < planned && survivors > 0) ==> \result === "survivor"
  //@ ensures (reported < planned && survivors <= 0 && budgetOut) ==> \result === "budget"
  //@ ensures (reported < planned && survivors <= 0 && !budgetOut) ==> \result === "sample"
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`SpecQualityJobsSpec.tla:39-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L39-L44)

```tla
\* A worker refreshes its tree only while no check of its runs there, and the reruns wait for every worker to stop
RefreshesOnlyFree == \A w \in Workers : Starts(w) => ~treeWork[w]
RerunsAfterWorkers == phase \in {"rerun", "report", "done"} => \A w \in Workers : wst[w] = "done" /\ ~treeWork[w]
TreeWorksWhileUsed == \A w \in Workers : treeWork[w] <=> wst[w] \in {"prep", "running"}
\* A tree works exactly while its worker prepares or checks a mutant in it, and the reruns use tree 1 only once every worker has stopped, so no two checks ever share a tree
TreeFreeBeforeRefresh == [][RefreshesOnlyFree]_vars /\ []RerunsAfterWorkers /\ []TreeWorksWhileUsed
```

[`SpecQualityJobsSpec.tla:46-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L46-L57)

```tla
\* In each step, a worker starts only a mutant not yet started, before the stop, the budget and a cancel; a check, only before its stop, the budget and a cancel; a rerun, before the last two
StartsWithinLimits ==
    /\ \A w \in Workers :
        /\ Starts(w) => (wpos'[w] \notin started /\ wpos'[w] < stopAt /\ ~timeUp /\ ~cancelled)
        /\ ChecksStart(w) => (~stop[w] /\ ~timeUp /\ ~cancelled)
    /\ (~rerunning /\ rerunning') => (~timeUp /\ ~cancelled)
\* Each mutant starts at most once, none after a published survivor before it, the budget or a cancel; no check starts once a signal for it fired; no rerun begins after either
StartsOnceWithinLimits == [][StartsWithinLimits]_vars

\* A survivor's published stop reaches every worker then preparing or checking a later mutant
StopReachesLater == stopAt' # stopAt => \A w \in Workers : (wst'[w] \in {"prep", "running"} /\ wpos'[w] > stopAt') => stop'[w]
SurvivorStopsLaterMutants == [][StopReachesLater]_vars
```

[`SpecQualityJobsSpec.tla:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L59-L66)

```tla
\* In each step, an outcome changes only in a rerun of a run of more than one worker, at the loop's mutant, from one not settled, and to none only once the budget ran out
OnlyRerunChanges ==
    \A p \in Positions : (results[p] # "none" /\ results'[p] # results[p]) =>
        /\ phase = "rerun" /\ W > 1 /\ results[p] \notin Settled
        /\ rerunI <= Len(rerunList) /\ p = rerunList[rerunI]
        /\ results'[p] = "none" => timeUp
\* A recorded outcome changes only in the alone-rerun loop, for the mutant it is at, and only from a timeout or an abnormal end: to its rerun's outcome, or to none once the budget ran out
OutcomesKeptButUnsettled == [][OnlyRerunChanges]_vars
```

[`SpecQualityJobsSpec.tla:68-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L68-L76)

```tla
\* The report lists the first mutants tried, each with its outcome, up to the first with none, the last mutant, or an iteration run's first survivor
ReportListsTheOrderedPrefix ==
    phase = "done" =>
        /\ Len(report) <= N
        /\ \A i \in 1..Len(report) : report[i] # "none" /\ report[i] = results[i - 1]
        /\ Iterating => \A i \in 1..(Len(report) - 1) : report[i] # "survived"
        /\ \/ Len(report) = N
           \/ results[Len(report)] = "none"
           \/ Iterating /\ Len(report) > 0 /\ report[Len(report)] = "survived"
```

[`SpecQualityJobsSpec.tla:78-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L78-L82)

```tla
\* A run fails only when the caller cancelled it, and then writes no report
FailsOnlyWhenCancelled == phase = "failed" => cancelled /\ report = <<>>

\* A run the caller cancels before its last look fails and writes no report, even when no check was running to reject
CancelledRunWritesNoReport == [](cancelled /\ phase \in {"parallel", "rerun"} => [](phase # "done"))
```

[`SpecQualityJobsSpec.tla:84-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L84-L88)

```tla
\* Every run ends, by writing its report or failing, and a failed one leaves no worker working in a tree and no rerun under way
RunEnds ==
    /\ <>(phase \in {"done", "failed"})
    /\ phase = "failed" ~> (\A w \in Workers : wst[w] = "done" /\ ~treeWork[w]) /\ ~rerunning
=============================================================================
```

</details>

### Invariants

<details>
<summary>A mutant whose check exits normally with status 125 is unviable and counts as neither killed nor survived.</summary>

```mermaid
flowchart LR
    before["node check.mjs exits 0 for inc.js as written and 125 if the line return x + 1; changes"] --> call["I run pdd-kit tool lemmascript mutate --kind code --check &#x27;node check.mjs&#x27; --work /tmp/inc-work --out /tmp/inc.json inc.js"] --> result["the report marks a change to return x + 1; as unviable and excludes it from the mutation score"]
```

**Caption:** A mutant whose check exits normally with status 125 is unviable and counts as neither killed nor survived.

**Tests**

<details>
<summary>Scenario: the report marks a change to return x + 1; as unviable and excludes it from the mutation score</summary>

```gherkin
@integration @planned
Scenario: the report marks a change to return x + 1; as unviable and excludes it from the mutation score
  Given node check.mjs exits 0 for inc.js as written and 125 if the line return x + 1; changes
  When I run pdd-kit tool lemmascript mutate --kind code --check 'node check.mjs' --work /tmp/inc-work --out /tmp/inc.json inc.js
  Then the report marks a change to return x + 1; as unviable and excludes it from the mutation score
```

</details>

</details>

<details>
<summary>Applying a mutant replaces exactly its span with its text and leaves every other character of the file as it was</summary>

```mermaid
flowchart LR
  A["x #lt; 3"] -->|"2 to 3 becomes #gt;"| B["x #gt; 3"]
  C["a #amp;#amp; b"] -->|"1 to 6 becomes nothing"| D["a"]
```

**Caption:** applied puts the replacement in the span and keeps every other character: in x < 3, replacing 2 to 3 by > gives x > 3, and in a && b, replacing 1 to 6 by nothing gives a.

**Formal spec**

[`mutant-rules.ts:9-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L9-L15)

```typescript
export function applied(text: string, start: number, end: number, replacement: string): string {
  //@ requires 0 <= start && start <= end && end <= text.length
  // Applying a mutant replaces exactly its span with its text and leaves every other character of the file as it was
  //@ ensures \result.length === text.length - (end - start) + replacement.length
  //@ ensures \result.slice(0, start) === text.slice(0, start)
  //@ ensures \result.slice(start, start + replacement.length) === replacement
  //@ ensures \result.slice(start + replacement.length, \result.length) === text.slice(end, text.length)
```

**Tests**

<details>
<summary>Scenario: swapping < for > replaces just that character</summary>

```gherkin
@test @proved @spotSwapReplacesSpan
Scenario: swapping < for > replaces just that character
  Given the text "x < 3"
  When  the span from 2 to 3 is replaced by ">"
  Then  the text is "x > 3"
```

</details>

<details>
<summary>Scenario: the replacement is inserted beside the span</summary>

```gherkin
@test @refuted @refuteSwapInsertsBesideSpan
Scenario: the replacement is inserted beside the span
  Given the text "x < 3"
  When  the span from 2 to 3 is replaced by ">"
  Then  Lean can't prove the text is "x >< 3"
```

</details>

<details>
<summary>Scenario: dropping a conjunct removes its span</summary>

```gherkin
@test @proved @spotDropRemovesSpan
Scenario: dropping a conjunct removes its span
  Given the text "a && b"
  When  the span from 1 to 6 is replaced by nothing
  Then  the text is "a"
```

</details>

<details>
<summary>Scenario: dropping a conjunct keeps text from inside the span</summary>

```gherkin
@test @refuted @refuteDropKeepsTextAfterSpan
Scenario: dropping a conjunct keeps text from inside the span
  Given the text "a && b"
  When  the span from 1 to 6 is replaced by nothing
  Then  Lean can't prove the text is "a b"
```

</details>

</details>

<details>
<summary>The mutant order lists every mutant exactly once, and lists a mutant of every operator before any operator's second</summary>

```mermaid
flowchart LR
  M0["mutant 0: x, key 1"] --> F["one of each operator: 0, then 2"]
  M2["mutant 2: y, key 3"] --> F
  M1["mutant 1: x, key 2"] --> R["the rest by key: 1"]
  F --> O["order 0, 2, 1"]
  R --> O
```

**Caption:** With operators x, x and y and keys 1, 2 and 3, the order is 0, 2, 1: one mutant of each operator, 0 and 2, comes before 1, the second x, and each mutant is listed once.

**Formal spec**

[`mutant-rules.ts:178-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L178-L185)

```typescript
export function keyOrder(operators: string[], keys: number[], byKey: number[]): number[] {
  //@ requires operators.length === keys.length
  // The mutant order lists every mutant exactly once, and lists a mutant of every operator before any operator's second
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < operators.length)
  //@ ensures forall(i: nat, i < operators.length ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && operators[\result[a]] === operators[\result[b]] ==> forall(i: nat, i < operators.length ==> exists(k: nat, k < b && operators[\result[k]] === operators[i]))))
  //@ ensures \result.length === operators.length
```

[`mutant-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L23-L29)

```typescript
export function operatorFirsts(operators: string[], keys: number[]): number[] {
  //@ requires operators.length === keys.length
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < operators.length)
  //@ ensures forall(i: nat, i < operators.length ==> exists(k: nat, k < \result.length && operators[\result[k]] === operators[i]))
  //@ ensures forall(k: nat, forall(m: nat, k < \result.length && m < \result.length && operators[\result[k]] === operators[\result[m]] ==> k === m))
  //@ ensures forall(k: nat, forall(j: nat, k < \result.length && j < operators.length && operators[j] === operators[\result[k]] ==> keys[\result[k]] < keys[j] || (keys[\result[k]] === keys[j] && \result[k] <= j)))
  //@ ensures forall(k: nat, forall(m: nat, k < m && m < \result.length ==> exists(i: nat, i < operators.length && operators[i] === operators[\result[k]] && forall(j: nat, j <= i ==> operators[j] !== operators[\result[m]]))))
```

[`mutant-rules.ts:152-157`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L152-L157)

```typescript
export function restByKey(firsts: number[], keys: number[], byKey: number[]): number[] {
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < keys.length && !(\result[k] in firsts))
  //@ ensures forall(i: nat, i < keys.length && !(i in firsts) ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> keys[\result[a]] < keys[\result[b]] || (keys[\result[a]] === keys[\result[b]] && \result[a] < \result[b])))
  // Note: an importing module's axiom for this contract needs a clause that names the result outside every forall.
  //@ ensures \result.length <= keys.length
```

[`mutant-rules.ts:76-80`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L76-L80)

```typescript
export function sortedByKey(byKey: number[], keys: number[]): boolean {
  //@ ensures \result ==> byKey.length === keys.length
  //@ ensures \result ==> forall(k: nat, k < byKey.length ==> 0 <= byKey[k] && byKey[k] < keys.length)
  //@ ensures \result ==> forall(i: nat, i < keys.length ==> i in byKey)
  //@ ensures \result ==> forall(a: nat, forall(b: nat, a < b && b < byKey.length ==> keys[byKey[a]] < keys[byKey[b]] || (keys[byKey[a]] === keys[byKey[b]] && byKey[a] < byKey[b])))
```

[`mutant-rules.ts:107-112`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L107-L112)

```typescript
export function restByInsertion(firsts: number[], keys: number[]): number[] {
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < keys.length && !(\result[k] in firsts))
  //@ ensures forall(i: nat, i < keys.length && !(i in firsts) ==> i in \result)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> keys[\result[a]] < keys[\result[b]] || (keys[\result[a]] === keys[\result[b]] && \result[a] < \result[b])))
  // Note: an importing module's axiom for this contract needs a clause that names the result outside every forall.
  //@ ensures \result.length <= keys.length
```

**Tests**

<details>
<summary>Scenario: the order's first two mutants have different operators</summary>

```gherkin
@test @proved @spotFirstTwoDiffer
Scenario: the order's first two mutants have different operators
  Given mutants with operators x, x and y and keys 1, 2 and 3
  When  the mutant order is made
  Then  its first two mutants' operators differ
```

</details>

<details>
<summary>Scenario: the order's first two share an operator</summary>

```gherkin
@test @refuted @refuteFirstTwoShareOperator
Scenario: the order's first two share an operator
  Given mutants with operators x, x and y and keys 1, 2 and 3
  When  the mutant order is made
  Then  Lean can't prove its first two mutants share an operator
```

</details>

<details>
<summary>Scenario: an order with equal keys out of index order fails the check</summary>

```gherkin
@test @proved @spotTieOutOfOrderUnsorted
Scenario: an order with equal keys out of index order fails the check
  Given keys 4 and 4
  When  the order 1, 0 is checked
  Then  the check refuses it
```

</details>

<details>
<summary>Scenario: an order with equal keys out of index order passes the check</summary>

```gherkin
@test @refuted @refuteTieOutOfOrderSorted
Scenario: an order with equal keys out of index order passes the check
  Given keys 4 and 4
  When  the order 1, 0 is checked
  Then  Lean can't prove the check accepts it
```

</details>

<details>
<summary>Scenario: an order that leaves an index out fails the check</summary>

```gherkin
@test @proved @spotMissingIndexUnsorted
Scenario: an order that leaves an index out fails the check
  Given keys 1 and 2
  When  the order 0 is checked
  Then  the check refuses it
```

</details>

<details>
<summary>Scenario: an order that leaves an index out passes the check</summary>

```gherkin
@test @refuted @refuteMissingIndexSorted
Scenario: an order that leaves an index out passes the check
  Given keys 1 and 2
  When  the order 0 is checked
  Then  Lean can't prove the check accepts it
```

</details>

<details>
<summary>Scenario: an operator's first is its mutant with the smallest key</summary>

```gherkin
@test @proved @spotFirstHasSmallestKey
Scenario: an operator's first is its mutant with the smallest key
  Given mutants with operators a, b and a and keys 5, 7 and 3
  When  each operator's first is chosen
  Then  the first entry is index 2, operator a's mutant with key 3
```

</details>

<details>
<summary>Scenario: an operator's first is its earliest mutant in the file</summary>

```gherkin
@test @refuted @refuteFirstIsEarliestInFile
Scenario: an operator's first is its earliest mutant in the file
  Given mutants with operators a, b and a and keys 5, 7 and 3
  When  each operator's first is chosen
  Then  Lean can't prove the first entry is index 0
```

</details>

<details>
<summary>Scenario: with equal keys, the earlier mutant is the operator's first</summary>

```gherkin
@test @proved @spotEqualKeysTakeEarlier
Scenario: with equal keys, the earlier mutant is the operator's first
  Given two mutants of operator a, both with key 4
  When  each operator's first is chosen
  Then  the first entry is index 0
```

</details>

<details>
<summary>Scenario: with equal keys, the later mutant is the operator's first</summary>

```gherkin
@test @refuted @refuteEqualKeysTakeLater
Scenario: with equal keys, the later mutant is the operator's first
  Given two mutants of operator a, both with key 4
  When  each operator's first is chosen
  Then  Lean can't prove the first entry is index 1
```

</details>

<details>
<summary>Scenario: the rest leaves the firsts out and goes by key</summary>

```gherkin
@test @proved @spotRestBySmallerKey
Scenario: the rest leaves the firsts out and goes by key
  Given keys 1, 9 and 5, index 0 among the firsts, and the sorted order 0, 2, 1
  When  the rest is ordered
  Then  its first entry is index 2, whose key 5 is smaller than index 1's 9
```

</details>

<details>
<summary>Scenario: the rest goes in file order</summary>

```gherkin
@test @refuted @refuteRestInFileOrder
Scenario: the rest goes in file order
  Given keys 1, 9 and 5, index 0 among the firsts, and the sorted order 0, 2, 1
  When  the rest is ordered
  Then  Lean can't prove its first entry is index 1
```

</details>

<details>
<summary>Scenario: with equal keys, the rest goes in file order, even from a wrong order</summary>

```gherkin
@test @proved @spotRestEqualKeysInFileOrder
Scenario: with equal keys, the rest goes in file order, even from a wrong order
  Given keys 4 and 4, no firsts, and the wrong order 1, 0
  When  the rest is ordered
  Then  its first entry is index 0
```

</details>

<details>
<summary>Scenario: with equal keys, the rest goes in reverse file order</summary>

```gherkin
@test @refuted @refuteRestEqualKeysReversed
Scenario: with equal keys, the rest goes in reverse file order
  Given keys 4 and 4, no firsts, and the wrong order 1, 0
  When  the rest is ordered
  Then  Lean can't prove its first entry is index 1
```

</details>

</details>

<details>
<summary>A sample of at most max mutants is every mutant when there are no more than max, and otherwise the first max the order lists, in file order</summary>

```mermaid
flowchart LR
  O["order 2, 0, 1"] -->|"at most 2: its first two"| H["2 and 0"]
  H -->|"in file order"| S["sample 0, 2"]
  P["order 1, 0"] -->|"at most 5: all"| T["sample 0, 1"]
```

**Caption:** Of 3 mutants in the order 2, 0, 1, a sample of at most 2 is the order's first two, 2 and 0, listed in file order as 0, 2; of 2 mutants, a sample of at most 5 is both.

**Formal spec**

[`mutant-rules.ts:196-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutant-rules.ts#L196-L202)

```typescript
export function sampledIndices(order: number[], max: number): number[] {
  // A sample of at most max mutants is every mutant when there are no more than max, and otherwise the first max the order lists, in file order
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] < \result[b]))
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < order.length)
  //@ ensures order.length <= max ==> forall(i: nat, i < order.length ==> i in \result)
  //@ ensures order.length > max ==> forall(k: nat, k < \result.length ==> exists(j: nat, j < order.length && j < max && order[j] === \result[k]))
  //@ ensures order.length > max ==> forall(j: nat, j < order.length && j < max && 0 <= order[j] && order[j] < order.length ==> order[j] in \result)
```

**Tests**

<details>
<summary>Scenario: a sample of 2 of 3 is the order's first two, in file order</summary>

```gherkin
@test @proved @spotSampleTakesOrderHead
Scenario: a sample of 2 of 3 is the order's first two, in file order
  Given 3 mutants whose order is 2, 0, 1
  When  a sample of at most 2 is taken
  Then  its second index is 2: the sample is 0 and 2
```

</details>

<details>
<summary>Scenario: a sample of 2 of 3 is the file's first two</summary>

```gherkin
@test @refuted @refuteSampleTakesFileHead
Scenario: a sample of 2 of 3 is the file's first two
  Given 3 mutants whose order is 2, 0, 1
  When  a sample of at most 2 is taken
  Then  Lean can't prove its second index is 1
```

</details>

<details>
<summary>Scenario: a sample of at most 5 of 2 is both</summary>

```gherkin
@test @proved @spotSampleTakesAll
Scenario: a sample of at most 5 of 2 is both
  Given 2 mutants whose order is 1, 0
  When  a sample of at most 5 is taken
  Then  it holds 2 indices
```

</details>

<details>
<summary>Scenario: a sample of at most 5 of 2 is empty</summary>

```gherkin
@test @refuted @refuteSampleIsEmpty
Scenario: a sample of at most 5 of 2 is empty
  Given 2 mutants whose order is 1, 0
  When  a sample of at most 5 is taken
  Then  Lean can't prove it is empty
```

</details>

</details>

<details>
<summary>Each comment and string is hidden from its opener through its close, or to the end, and no opener is left in code; a //@ line or a C# spec string hides only its markers</summary>

```mermaid
flowchart LR
  S["//@x, a line break, y"] -->|"a //@ line"| S1["hidden 0 to 3, spec 0 to 4"]
  R["x = /a[/]b/;"] -->|"a regex: the / in [ ] doesn't close it"| R1["hidden 4 to 11"]
  D["a / b / c"] -->|"division, no regex"| D1["nothing hidden"]
  T["#96;a${b}c#96;"] -->|"template text; ${ } is code"| T1["hidden 0 to 4 and 5 to 8, b stays code"]
```

**Caption:** maskSpans hides each comment and string from its opener to its close. In TypeScript, x = /a[/]b/; hides the regular expression from 4 to 11, past the / inside [ ], while a / b / c hides nothing; `a${b}c` hides 0 to 4 and 5 to 8, everything but b, which stays code; and a //@ line hides only its 3 units and is spec to its line's end. Value domain: units are UTF-16 code units compared only with each other and with ASCII and BMP literals, so the proof holds for astral characters (two units) and lone surrogates (one unit) as Node reads them.

**Formal spec**

[`mask-rules.ts:751-773`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L751-L773)

```typescript
export function maskSpans(units: string[], language: string): MaskSpans {
  // Each comment and string is hidden from its opener through its close, or to the end, and no opener is left in code; a //@ line or a C# spec string hides only its markers
  //@ ensures \result.hiddenStarts.length === \result.hiddenEnds.length && \result.specStarts.length === \result.specEnds.length
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length ==> 0 <= \result.hiddenStarts[k] && \result.hiddenStarts[k] < \result.hiddenEnds[k] && \result.hiddenEnds[k] <= units.length)
  //@ ensures forall(k: nat, k + 1 < \result.hiddenStarts.length ==> \result.hiddenEnds[k] <= \result.hiddenStarts[k + 1])
  //@ ensures forall(p: nat, p < units.length && forall(k: nat, k < \result.hiddenStarts.length ==> p < \result.hiddenStarts[k] || \result.hiddenEnds[k] <= p) ==> !opensAt(units, p, language))
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length ==> opensAt(units, \result.hiddenStarts[k], language) || (language === "csharp" && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < \result.hiddenStarts[k] && \result.specEnds[j] === \result.hiddenStarts[k] + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, \result.hiddenStarts[k], "\"") || unitIs(units, \result.hiddenStarts[k], "\n"))) || (regexLanguage(language) && (unitIs(units, \result.hiddenStarts[k], "/") || unitIs(units, \result.hiddenStarts[k], "}"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n")) ==> e === s + 1)))
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length && specLineAt(units, \result.hiddenStarts[k], language) ==> \result.hiddenEnds[k] === \result.hiddenStarts[k] + 3)
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && lineCommentAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && blockOpenAt(units, s, language) ==> e === blockRule(units, language, s + 2, 1) && s + 2 <= e && (e < units.length ==> blockCloseAt(units, e - 2, language)) && (!nests(language) ==> forall(p: nat, s + 2 <= p && p + 2 < e ==> !blockCloseAt(units, p, language))))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && tripleAt(units, s, language) ==> s + 3 <= e && (e < units.length ==> s + 6 <= e && units[e - 3] === units[s] && units[e - 2] === units[s] && units[e - 1] === units[s]) && forall(p: nat, s + 3 <= p && p + 3 < e ==> !(units[p] === units[s] && units[p + 1] === units[s] && units[p + 2] === units[s])))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s) ==> e === s + 1 && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] === s))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(regexLanguage(language) && unitIs(units, s, "`")) && !(exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && !(language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s)) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
  //@ ensures forall(k: nat, k < \result.specStarts.length ==> 0 <= \result.specStarts[k] && \result.specStarts[k] < \result.specEnds[k] && \result.specEnds[k] <= units.length && exists(j: nat, j < \result.hiddenStarts.length && \result.hiddenStarts[j] === \result.specStarts[k]))
  //@ ensures forall(k: nat, forall(s: nat, k < \result.specStarts.length && s === \result.specStarts[k] ==> specLineAt(units, s, language) || (language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s))))
  //@ ensures forall(k: nat, k + 1 < \result.specStarts.length ==> \result.specStarts[k] < \result.specStarts[k + 1])
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length && specLineAt(units, \result.hiddenStarts[k], language) ==> exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] === \result.hiddenStarts[k]))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && specLineAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && !specLineAt(units, s, language) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && !specLineAt(units, s, language) && e < units.length ==> exists(j: nat, j < \result.hiddenStarts.length && \result.hiddenStarts[j] <= e - 1 && e - 1 < \result.hiddenEnds[j]))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !opensAt(units, s, language) && regexLanguage(language) && !unitIs(units, s, "}") ==> unitIs(units, s, "/") && regexRule(units, s + 1, false) < e && unitIs(units, regexRule(units, s + 1, false), "/") && forall(p: nat, regexRule(units, s + 1, false) < p && p < e ==> wordUnitAt(units, p)) && (e === units.length || !wordUnitAt(units, e)))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && regexLanguage(language) && (unitIs(units, s, "`") || unitIs(units, s, "}")) ==> e === templateStop(units, templateRule(units, s + 1)))))
```

[`mask-rules.ts:168-169`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L168-L169)

```typescript
export function blockRule(units: string[], language: string, scan: number, depth: number): number {
  //@ ensures \result === blockRule(units, language, scan, depth)
```

[`mask-rules.ts:184-189`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L184-L189)

```typescript
function blockEnd(units: string[], at: Offset, language: string): Offset {
  //@ requires blockOpenAt(units, at, language)
  //@ ensures \result === blockRule(units, language, at + 2, 1)
  //@ ensures at + 2 <= \result && \result <= units.length
  //@ ensures \result < units.length ==> blockCloseAt(units, \result - 2, language)
  //@ ensures !nests(language) ==> forall(p: nat, at + 2 <= p && p + 2 < \result ==> !blockCloseAt(units, p, language))
```

[`mask-rules.ts:214-218`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L214-L218)

```typescript
function tripleEnd(units: string[], at: Offset): Offset {
  //@ requires at + 3 <= units.length
  //@ ensures at + 3 <= \result && \result <= units.length
  //@ ensures \result < units.length ==> at + 6 <= \result && units[\result - 3] === units[at] && units[\result - 2] === units[at] && units[\result - 1] === units[at]
  //@ ensures forall(p: nat, at + 3 <= p && p + 3 < \result ==> !(units[p] === units[at] && units[p + 1] === units[at] && units[p + 2] === units[at]))
```

[`mask-rules.ts:254-258`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L254-L258)

```typescript
function quoteEnd(units: string[], at: Offset): Offset {
  //@ requires at < units.length
  //@ ensures at + 1 <= \result && \result <= units.length + 1
  //@ ensures \result < units.length ==> stopsAt(units, at, \result) && backslashesBefore(units, at + 1, \result) % 2 === 0
  //@ ensures forall(q: nat, at < q && q < \result && backslashesBefore(units, at + 1, q) % 2 === 0 ==> !stopsAt(units, at, q))
```

[`mask-rules.ts:148-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L148-L152)

```typescript
function lineEnd(units: string[], at: Offset): Offset {
  //@ requires at <= units.length
  //@ ensures at <= \result && \result <= units.length
  //@ ensures \result < units.length ==> units[\result] === "\n"
  //@ ensures forall(p: nat, at <= p && p < \result ==> units[p] !== "\n")
```

[`mask-rules.ts:330-331`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mask-rules.ts#L330-L331)

```typescript
function specAttributeBefore(units: string[], at: number): boolean {
  //@ ensures \result === specAttributeBefore(units, at)
```

**Tests**

<details>
<summary>Scenario: a line comment ends at its line's end</summary>

```gherkin
@test @proved @spotLineCommentStopsAtLineEnd
Scenario: a line comment ends at its line's end
  Given the C-like units a, /, /, b, a line break and c
  When  the spans are found
  Then  the first hidden span ends at unit 4, the line break
```

</details>

<details>
<summary>Scenario: a line comment runs to the text's end</summary>

```gherkin
@test @refuted @refuteLineCommentRunsToTheEnd
Scenario: a line comment runs to the text's end
  Given the C-like units a, /, /, b, a line break and c
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 6
```

</details>

<details>
<summary>Scenario: a //@ line hides only its //@</summary>

```gherkin
@test @proved @spotSpecLineHidesItsMarker
Scenario: a //@ line hides only its //@
  Given the TypeScript units /, /, @, x, a line break and y
  When  the spans are found
  Then  the first hidden span ends at unit 3
```

</details>

<details>
<summary>Scenario: a //@ line is hidden whole</summary>

```gherkin
@test @refuted @refuteSpecLineHiddenWhole
Scenario: a //@ line is hidden whole
  Given the TypeScript units /, /, @, x, a line break and y
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 4
```

</details>

<details>
<summary>Scenario: a //@ line is spec up to its line's end</summary>

```gherkin
@test @proved @spotSpecLineIsSpecToItsEnd
Scenario: a //@ line is spec up to its line's end
  Given the TypeScript units /, /, @, x, a line break and y
  When  the spans are found
  Then  the first spec span ends at unit 4
```

</details>

<details>
<summary>Scenario: a //@ line's spec runs past its line</summary>

```gherkin
@test @refuted @refuteSpecLineSpecPastItsEnd
Scenario: a //@ line's spec runs past its line
  Given the TypeScript units /, /, @, x, a line break and y
  When  the spans are found
  Then  Lean can't prove the first spec span ends at unit 6
```

</details>

<details>
<summary>Scenario: a TypeScript single-quoted string runs past a " and a /* to its own quote</summary>

```gherkin
@test @proved @spotSingleQuotedStringRunsToItsQuote
Scenario: a TypeScript single-quoted string runs past a " and a /* to its own quote
  Given the TypeScript units ', ", /, *, ' and x
  When  the spans are found
  Then  the first hidden span ends at unit 5
```

</details>

<details>
<summary>Scenario: a " closes a single-quoted string</summary>

```gherkin
@test @refuted @refuteDoubleQuoteClosesASingleQuotedString
Scenario: a " closes a single-quoted string
  Given the TypeScript units ', ", /, *, ' and x
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 2
```

</details>

<details>
<summary>Scenario: a JavaScript single-quoted string runs past a " and a /* to its own quote</summary>

```gherkin
@test @proved @spotJavaScriptSingleQuotedStringRunsToItsQuote
Scenario: a JavaScript single-quoted string runs past a " and a /* to its own quote
  Given the JavaScript units ', ", /, *, ' and x
  When  the spans are found
  Then  the first hidden span ends at unit 5
```

</details>

<details>
<summary>Scenario: an escaped quote doesn't close a string</summary>

```gherkin
@test @proved @spotEscapedQuoteStaysInTheString
Scenario: an escaped quote doesn't close a string
  Given the C-like units ", \, ", " and x
  When  the spans are found
  Then  the first hidden span ends at unit 4
```

</details>

<details>
<summary>Scenario: an escaped quote closes the string</summary>

```gherkin
@test @refuted @refuteEscapedQuoteClosesTheString
Scenario: an escaped quote closes the string
  Given the C-like units ", \, ", " and x
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 3
```

</details>

<details>
<summary>Scenario: a C-like block comment closes at its first */</summary>

```gherkin
@test @proved @spotBlockCommentClosesAtItsFirstClose
Scenario: a C-like block comment closes at its first */
  Given the C-like units of /*/**/*/
  When  the spans are found
  Then  the first hidden span ends at unit 6
```

</details>

<details>
<summary>Scenario: C-like block comments nest</summary>

```gherkin
@test @refuted @refuteCLikeBlockCommentsNest
Scenario: C-like block comments nest
  Given the C-like units of /*/**/*/
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 8
```

</details>

<details>
<summary>Scenario: a Lean block comment closes at the -/ that matches its opener</summary>

```gherkin
@test @proved @spotNestedCommentClosesAtItsMatch
Scenario: a Lean block comment closes at the -/ that matches its opener
  Given the Lean units of /-/--/-/ and x
  When  the spans are found
  Then  the first hidden span ends at unit 8
```

</details>

<details>
<summary>Scenario: a Lean block comment closes at the inner -/</summary>

```gherkin
@test @refuted @refuteLeanCommentClosesAtTheInnerClose
Scenario: a Lean block comment closes at the inner -/
  Given the Lean units of /-/--/-/ and x
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 6
```

</details>

<details>
<summary>Scenario: a Python triple-quoted string closes at its first closing triple</summary>

```gherkin
@test @proved @spotTripleQuotedStringClosesAtItsFirstTriple
Scenario: a Python triple-quoted string closes at its first closing triple
  Given the Python units of '''#'''#'''
  When  the spans are found
  Then  the first hidden span ends at unit 7
```

</details>

<details>
<summary>Scenario: a triple-quoted string runs to the last triple</summary>

```gherkin
@test @refuted @refuteTripleQuotedStringRunsToTheLastTriple
Scenario: a triple-quoted string runs to the last triple
  Given the Python units of '''#'''#'''
  When  the spans are found
  Then  Lean can't prove the first hidden span ends at unit 11
```

</details>

<details>
<summary>Scenario: an ordinary C# string is no spec</summary>

```gherkin
@test @proved @spotOrdinaryCSharpStringIsNoSpec
Scenario: an ordinary C# string is no spec
  Given the C# units ", x and "
  When  the spans are found
  Then  there is no spec span
```

</details>

<details>
<summary>Scenario: an ordinary C# string is spec</summary>

```gherkin
@test @refuted @refuteOrdinaryCSharpStringIsSpec
Scenario: an ordinary C# string is spec
  Given the C# units ", x and "
  When  the spans are found
  Then  Lean can't prove there is one spec span
```

</details>

<details>
<summary>Scenario: a spec attribute's string is one spec span</summary>

```gherkin
@test @proved @spotAttributeStringIsSpec
Scenario: a spec attribute's string is one spec span
  Given the C# units of [Requires("x")]
  When  the spans are found
  Then  there is one spec span
```

</details>

<details>
<summary>Scenario: a spec attribute's string is no spec</summary>

```gherkin
@test @refuted @refuteAttributeStringIsNoSpec
Scenario: a spec attribute's string is no spec
  Given the C# units of [Requires("x")]
  When  the spans are found
  Then  Lean can't prove there is no spec span
```

</details>

<details>
<summary>Scenario: the quote that closes a spec attribute's string is hidden alone</summary>

```gherkin
@test @proved @spotAttributeClosingQuoteHiddenAlone
Scenario: the quote that closes a spec attribute's string is hidden alone
  Given the C# units of [Requires("x")]
  When  the spans are found
  Then  the second hidden span, the closing quote at unit 12, ends at unit 13
```

</details>

<details>
<summary>Scenario: the closing quote's mask runs to the end</summary>

```gherkin
@test @refuted @refuteClosingQuoteMaskRunsOn
Scenario: the closing quote's mask runs to the end
  Given the C# units of [Requires("x")]
  When  the spans are found
  Then  Lean can't prove the second hidden span ends at unit 15
```

</details>

<details>
<summary>Scenario: an attribute string left open hides only the line break that ends it</summary>

```gherkin
@test @proved @spotOpenAttributeStringHidesItsLineBreak
Scenario: an attribute string left open hides only the line break that ends it
  Given the C# units of [Requires("x, a line break and y
  When  the spans are found
  Then  the second hidden span, the line break at unit 12, ends at unit 13
```

</details>

<details>
<summary>Scenario: an attribute string left open hides the next line too</summary>

```gherkin
@test @refuted @refuteOpenAttributeStringHidesTheNextLine
Scenario: an attribute string left open hides the next line too
  Given the C# units of [Requires("x, a line break and y
  When  the spans are found
  Then  Lean can't prove the second hidden span ends at unit 14
```

</details>

</details>

<details>
<summary>C reads every offset of the text but each line splice's, once each and in order</summary>

```mermaid
flowchart LR
  A["a, backslash, newline, b"] -->|"1 and 2 are a line splice"| B["C reads 0 and 3"]
  C["backslash, backslash, newline"] -->|"1 and 2 are a line splice"| D["C reads 0"]
```

**Caption:** In a, backslash, newline, b, the backslash and the newline at 1 and 2 are a line splice, so C reads offsets 0 and 3; of two backslashes and a newline, only the second backslash starts a splice, so C reads the first, at 0. Value domain: units are one-character ASCII strings compared only with ASCII literals, and LemmaScript's string model is JavaScript's on ASCII strings, so the proof's offsets are the text's UTF-16 offsets: an astral character is two units, the first marked wide, and a lone surrogate one.

**Formal spec**

[`c-lex-rules.ts:71-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L71-L76)

```typescript
export function spliceOffsets(units: string): number[] {
  // C reads every offset of the text but each line splice's, once each and in order
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < units.length)
  //@ ensures forall(k: nat, forall(s: nat, k < \result.length && s === \result[k] ==> !spliceAt(units, s)))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
  //@ ensures forall(p: nat, p < units.length && !spliceAt(units, p) ==> exists(k: nat, k < \result.length && \result[k] === p))
```

[`c-lex-rules.ts:58-65`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L58-L65)

```typescript
//@ pure
export function spliceAt(units: string, at: number): boolean {
  //@ ensures \result === spliceAt(units, at)
  //@ type at nat
  return (unitAt(units, at) === "\\" && (unitAt(units, at + 1) === "\n" || pairAt(units, at + 1, "\r", "\n")))
    || (unitAt(units, at) === "\n" && ((at >= 1 && unitAt(units, at - 1) === "\\") || (at >= 2 && pairAt(units, at - 2, "\\", "\r"))))
    || (unitAt(units, at) === "\r" && at >= 1 && unitAt(units, at - 1) === "\\" && unitAt(units, at + 1) === "\n");
}
```

**Tests**

<details>
<summary>Scenario: a line splice is left out</summary>

```gherkin
@test @proved @spotSpliceLeftOut
Scenario: a line splice is left out
  Given the units a, a backslash, a newline and b
  When  C's offsets are read
  Then  the second offset C reads is 3, the b
```

</details>

<details>
<summary>Scenario: a line splice is read as text</summary>

```gherkin
@test @refuted @refuteSpliceReadAsText
Scenario: a line splice is read as text
  Given the units a, a backslash, a newline and b
  When  C's offsets are read
  Then  Lean can't prove the second offset is 1, the backslash
```

</details>

<details>
<summary>Scenario: a backslash before a CR and a newline is a splice too</summary>

```gherkin
@test @proved @spotCrLfSpliceLeftOut
Scenario: a backslash before a CR and a newline is a splice too
  Given the units backslash, CR and newline
  When  C's offsets are read
  Then  C reads 0 offsets
```

</details>

<details>
<summary>Scenario: a backslash before a CR and a newline is read as text</summary>

```gherkin
@test @refuted @refuteCrLfSpliceReadAsText
Scenario: a backslash before a CR and a newline is read as text
  Given the units backslash, CR and newline
  When  C's offsets are read
  Then  Lean can't prove C reads 1 offset
```

</details>

<details>
<summary>Scenario: of two backslashes and a newline, C reads the first backslash</summary>

```gherkin
@test @proved @spotBackslashBeforeSpliceKept
Scenario: of two backslashes and a newline, C reads the first backslash
  Given the units backslash, backslash and newline
  When  C's offsets are read
  Then  C reads 1 offset
```

</details>

<details>
<summary>Scenario: of two backslashes and a newline, C reads nothing</summary>

```gherkin
@test @refuted @refuteDoubleBackslashDropsBoth
Scenario: of two backslashes and a newline, C reads nothing
  Given the units backslash, backslash and newline
  When  C's offsets are read
  Then  Lean can't prove C reads 0 offsets
```

</details>

</details>

<details>
<summary>The C scanner reads a spliced text as segments in order, each starting at the first offset past the one before that isn't white space, as kindAt and endAt say it reads there</summary>

```mermaid
flowchart LR
  A["/, /, x, newline, y"] --> B["comment, 0 to 3"]
  B -->|"the newline is white space"| C["word y, 4 to 5"]
  D["space, space, x"] -->|"0 and 1 are white space"| E["word x, 2 to 3"]
```

**Caption:** In //x, a newline and y, the comment is the first segment, from 0 to 3, and the next starts at 4, past the newline, as the word y; in two spaces and x, the first segment starts at 2. Value domain: units are one-character ASCII strings compared only with ASCII literals, and LemmaScript's string model is JavaScript's on ASCII strings, so the proof's offsets are the text's UTF-16 offsets: an astral character is two units, the first marked wide, and a lone surrogate one.

**Formal spec**

[`c-lex-rules.ts:272-279`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L272-L279)

```typescript
export function cSegments(units: string, names: string, wides: string): CSegments {
  // The C scanner reads a spliced text as segments in order, each starting at the first offset past the one before that isn't white space, as kindAt and endAt say it reads there
  //@ ensures \result.starts.length === \result.ends.length && \result.starts.length === \result.kinds.length
  //@ ensures \result.starts.length === 0 ==> skipRule(units, 0) === units.length
  //@ ensures \result.starts.length > 0 ==> \result.starts[0] === skipRule(units, 0)
  //@ ensures forall(k: nat, forall(e: nat, k + 1 < \result.starts.length && e === \result.ends[k] ==> \result.starts[k + 1] === skipRule(units, e)))
  //@ ensures forall(e: nat, \result.starts.length > 0 && e === \result.ends[\result.ends.length - 1] ==> skipRule(units, e) === units.length)
  //@ ensures forall(k: nat, forall(s: nat, k < \result.starts.length && s === \result.starts[k] ==> s < \result.ends[k] && \result.ends[k] <= units.length && \result.kinds[k] === kindAt(units, names, s) && \result.ends[k] === endAt(units, names, wides, s)))
```

[`c-lex-rules.ts:104-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L104-L110)

```typescript
//@ pure
export function skipRule(units: string, at: number): Offset {
  //@ ensures \result === skipRule(units, at)
  //@ type at nat
  //@ decreases units.length - at
  return at >= units.length ? units.length : (spaceAt(units, at) ? skipRule(units, at + 1) : at);
}
```

[`c-lex-rules.ts:173-180`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L173-L180)

```typescript
//@ pure
function kindAt(units: string, names: string, at: number): string {
  //@ ensures \result === kindAt(units, names, at)
  //@ type at nat
  return pairAt(units, at, "/", "/") || pairAt(units, at, "/", "*") ? "comment"
    : (unitAt(units, at) === "\"" || unitAt(units, at) === "'" ? "literal"
    : (at < units.length && flagAt(names, at) ? "word" : "punct"));
}
```

[`c-lex-rules.ts:187-196`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/c-lex-rules.ts#L187-L196)

```typescript
//@ pure
export function endAt(units: string, names: string, wides: string, at: number): Offset {
  //@ ensures \result === endAt(units, names, wides, at)
  //@ type at nat
  return pairAt(units, at, "/", "/") ? lineRule(units, at)
    : (pairAt(units, at, "/", "*") ? closeRule(units, at + 2)
    : (unitAt(units, at) === "\"" || unitAt(units, at) === "'" ? quoteRule(units, at, at + 1)
    : (at < units.length && flagAt(names, at) ? nameRule(units, names, wides, pairAt(units, at, "r", "#") && at + 2 < units.length && flagAt(names, at + 2) ? at + 2 : at)
    : at + punctLength(units, at))));
}
```

**Tests**

<details>
<summary>Scenario: white space is no segment</summary>

```gherkin
@test @proved @spotWhiteSpaceIsSkipped
Scenario: white space is no segment
  Given two spaces and x, with x a name character
  When  C's segments are read
  Then  the first segment starts at unit 2
```

</details>

<details>
<summary>Scenario: white space is a segment</summary>

```gherkin
@test @refuted @refuteWhiteSpaceIsASegment
Scenario: white space is a segment
  Given two spaces and x, with x a name character
  When  C's segments are read
  Then  Lean can't prove the first segment starts at unit 0
```

</details>

<details>
<summary>Scenario: a text of white space alone has no segment</summary>

```gherkin
@test @proved @spotOnlyWhiteSpaceHasNoSegment
Scenario: a text of white space alone has no segment
  Given a space, a tab and a newline
  When  C's segments are read
  Then  there are 0 segments
```

</details>

<details>
<summary>Scenario: a text of white space alone is one segment</summary>

```gherkin
@test @refuted @refuteWhiteSpaceAloneIsOneSegment
Scenario: a text of white space alone is one segment
  Given a space, a tab and a newline
  When  C's segments are read
  Then  Lean can't prove there is 1 segment
```

</details>

<details>
<summary>Scenario: a // comment ends at its line's newline, which it leaves out</summary>

```gherkin
@test @proved @spotLineCommentEndsBeforeNewline
Scenario: a // comment ends at its line's newline, which it leaves out
  Given the units /, /, x, a newline and y
  When  C's segments are read
  Then  the first segment ends at unit 3, the newline
```

</details>

<details>
<summary>Scenario: a // comment takes its newline</summary>

```gherkin
@test @refuted @refuteLineCommentTakesItsNewline
Scenario: a // comment takes its newline
  Given the units /, /, x, a newline and y
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 4
```

</details>

<details>
<summary>Scenario: a block comment closes at its first */</summary>

```gherkin
@test @proved @spotBlockCommentClosesAtFirstClose
Scenario: a block comment closes at its first */
  Given the units /, *, *, /, * and /
  When  C's segments are read
  Then  the first segment ends at unit 4
```

</details>

<details>
<summary>Scenario: a block comment runs to its last */</summary>

```gherkin
@test @refuted @refuteBlockCommentRunsToLastClose
Scenario: a block comment runs to its last */
  Given the units /, *, *, /, * and /
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 6
```

</details>

<details>
<summary>Scenario: an escaped quote doesn't close a string</summary>

```gherkin
@test @proved @spotEscapedQuoteStaysInString
Scenario: an escaped quote doesn't close a string
  Given the units ", a backslash, " and "
  When  C's segments are read
  Then  the first segment ends at unit 4
```

</details>

<details>
<summary>Scenario: an escaped quote closes the string</summary>

```gherkin
@test @refuted @refuteEscapedQuoteClosesString
Scenario: an escaped quote closes the string
  Given the units ", a backslash, " and "
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 3
```

</details>

<details>
<summary>Scenario: a char literal left open takes its line's newline</summary>

```gherkin
@test @proved @spotOpenCharTakesItsNewline
Scenario: a char literal left open takes its line's newline
  Given the units ', a, a newline and b
  When  C's segments are read
  Then  the first segment ends at unit 3
```

</details>

<details>
<summary>Scenario: a char literal left open stops before its newline</summary>

```gherkin
@test @refuted @refuteOpenCharStopsBeforeNewline
Scenario: a char literal left open stops before its newline
  Given the units ', a, a newline and b
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 2
```

</details>

<details>
<summary>Scenario: punctuation is the longest that starts there</summary>

```gherkin
@test @proved @spotLongestPunctuation
Scenario: punctuation is the longest that starts there
  Given the units <, =, =, > and x
  When  C's segments are read
  Then  the first segment ends at unit 4
```

</details>

<details>
<summary>Scenario: punctuation is the shortest that starts there</summary>

```gherkin
@test @refuted @refuteShortestPunctuation
Scenario: punctuation is the shortest that starts there
  Given the units <, =, =, > and x
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 2
```

</details>

<details>
<summary>Scenario: a name character marked wide takes the unit after it</summary>

```gherkin
@test @proved @spotWideNameCharacterTakesTwoUnits
Scenario: a name character marked wide takes the unit after it
  Given the units ~, ~, c and a space, the first ~ and c name characters, the first ~ wide
  When  C's segments are read
  Then  the first segment ends at unit 3
```

</details>

<details>
<summary>Scenario: a wide name character takes one unit</summary>

```gherkin
@test @refuted @refuteWideCharacterTakesOneUnit
Scenario: a wide name character takes one unit
  Given the units ~, ~, c and a space, the first ~ and c name characters, the first ~ wide
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 1
```

</details>

<details>
<summary>Scenario: r#x reads as one name</summary>

```gherkin
@test @proved @spotRawNameIsOneWord
Scenario: r#x reads as one name
  Given the units r, #, x and a space, r and x name characters
  When  C's segments are read
  Then  the first segment ends at unit 3
```

</details>

<details>
<summary>Scenario: r#x splits at the #</summary>

```gherkin
@test @refuted @refuteRawNameSplitsAtHash
Scenario: r#x splits at the #
  Given the units r, #, x and a space, r and x name characters
  When  C's segments are read
  Then  Lean can't prove the first segment ends at unit 1
```

</details>

<details>
<summary>Scenario: in a->b the arrow is one token</summary>

```gherkin
@test @proved @spotArrowIsOneToken
Scenario: in a->b the arrow is one token
  Given the units a, -, > and b, a and b name characters
  When  C's segments are read
  Then  the second segment ends at unit 3
```

</details>

<details>
<summary>Scenario: in a->b the arrow splits in two</summary>

```gherkin
@test @refuted @refuteArrowSplitsInTwo
Scenario: in a->b the arrow splits in two
  Given the units a, -, > and b, a and b name characters
  When  C's segments are read
  Then  Lean can't prove the second segment ends at unit 2
```

</details>

<details>
<summary>Scenario: a mixed text's five segments, their kinds and their starts</summary>

```gherkin
@test @proved @spotMixedTextSegments
Scenario: a mixed text's five segments, their kinds and their starts
  Given the units of x //y, a newline, "s"->z, with x, y, s and z name characters
  When  C's segments are read
  Then  there are 5, of kinds word comment literal punct word
  And   they start at units 0, 2, 6, 9 and 11
```

</details>

<details>
<summary>Scenario: a mixed text's segment kinds, in order</summary>

```gherkin
@test @proved @spotMixedTextKinds
Scenario: a mixed text's segment kinds, in order
  Given the units of x //y, a newline, "s"->z, with x, y, s and z name characters
  When  C's segments are read
  Then  their kinds are word comment literal punct word
```

</details>

<details>
<summary>Scenario: a mixed text ends on punctuation</summary>

```gherkin
@test @refuted @refuteMixedTextEndsOnPunctuation
Scenario: a mixed text ends on punctuation
  Given the units of x //y, a newline, "s"->z, with x, y, s and z name characters
  When  C's segments are read
  Then  Lean can't prove their kinds are word comment literal punct punct
```

</details>

<details>
<summary>Scenario: a mixed text's comment is punctuation</summary>

```gherkin
@test @refuted @refuteMixedTextCommentIsPunctuation
Scenario: a mixed text's comment is punctuation
  Given the units of x //y, a newline, "s"->z, with x, y, s and z name characters
  When  C's segments are read
  Then  Lean can't prove their kinds are word punct literal punct word
```

</details>

</details>

<details>
<summary>A line comment ends at its line's end, and block comments nest, one left open running to the end</summary>

```mermaid
flowchart LR
  A["unit at"] --> K{"opens"}
  K -->|"//"| L["first newline from at, not taken, or the end"]
  K -->|"/*"| B["depth 1: /* adds one, */ takes one; just past the */ that reaches 0, or the end"]
  K -->|"anything else"| N["at: no comment"]
```

**Caption:** The comment reader ends a line comment before its newline and a block comment just past the close that ends its nesting, or at the end. Value domain: units is ASCII, one character per UTF-16 code unit of the text, an astral character as ~~ and a lone surrogate as ~; units are compared only with ASCII literals, never with ~.

**Formal spec**

[`rust-lex-rules.ts:415-418`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L415-L418)

```typescript
export function rustCommentEnd(units: string, at: number): Offset {
  //@ type at nat
  // A line comment ends at its line's end, and block comments nest, one left open running to the end
  //@ ensures \result === commentRule(units, at)
```

[`rust-lex-rules.ts:147-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L147-L152)

```typescript
export function commentRule(units: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) === "/" && unitAt(units, at + 1) === "/") return lineEndFrom(units, at);
  if (unitAt(units, at) === "/" && unitAt(units, at + 1) === "*") return blockEndFrom(units, at + 2, 1);
  return at;
}
```

[`rust-lex-rules.ts:49-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L49-L55)

```typescript
function lineEndFrom(units: string, at: number): Offset {
  //@ type at nat
  //@ decreases units.length - at
  if (at >= units.length) return units.length;
  if (unitAt(units, at) === "\n") return at;
  return lineEndFrom(units, at + 1);
}
```

[`rust-lex-rules.ts:58-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L58-L69)

```typescript
function blockEndFrom(units: string, scan: number, depth: number): Offset {
  //@ type scan nat
  //@ type depth nat
  //@ decreases units.length - scan
  if (scan >= units.length) return units.length;
  if (unitAt(units, scan) === "/" && unitAt(units, scan + 1) === "*") return blockEndFrom(units, scan + 2, depth + 1);
  if (unitAt(units, scan) === "*" && unitAt(units, scan + 1) === "/") {
    if (depth <= 1) return scan + 2;
    return blockEndFrom(units, scan + 2, depth - 1);
  }
  return blockEndFrom(units, scan + 1, depth);
}
```

**Tests**

<details>
<summary>Scenario: a line comment stops before its newline</summary>

```gherkin
@test @proved @spotLineCommentStopsBeforeItsNewline
Scenario: a line comment stops before its newline
  Given the units /, /, a, a newline and b
  When  the comment reader reads at unit 0
  Then  it ends at unit 3
```

</details>

<details>
<summary>Scenario: a line comment takes its newline</summary>

```gherkin
@test @refuted @refuteLineCommentTakesItsNewline
Scenario: a line comment takes its newline
  Given the units /, /, a, a newline and b
  When  the comment reader reads at unit 0
  Then  Lean can't prove it ends at unit 4
```

</details>

<details>
<summary>Scenario: block comments nest</summary>

```gherkin
@test @proved @spotBlockCommentsNest
Scenario: block comments nest
  Given the units of /*/**/*/x
  When  the comment reader reads at unit 0
  Then  it ends at unit 8
```

</details>

<details>
<summary>Scenario: block comments don't nest</summary>

```gherkin
@test @refuted @refuteBlockCommentsDoNotNest
Scenario: block comments don't nest
  Given the units of /*/**/*/x
  When  the comment reader reads at unit 0
  Then  Lean can't prove it ends at unit 6
```

</details>

<details>
<summary>Scenario: an open block comment runs to the end, past its opener's star</summary>

```gherkin
@test @proved @spotOpenBlockCommentRunsToTheEnd
Scenario: an open block comment runs to the end, past its opener's star
  Given the units of /*/ x
  When  the comment reader reads at unit 0
  Then  it ends at unit 5
```

</details>

<details>
<summary>Scenario: the opener's star closes the comment</summary>

```gherkin
@test @refuted @refuteOpenerStarClosesTheComment
Scenario: the opener's star closes the comment
  Given the units of /*/ x
  When  the comment reader reads at unit 0
  Then  Lean can't prove it ends at unit 3
```

</details>

<details>
<summary>Scenario: a slash and a space open no comment</summary>

```gherkin
@test @proved @spotSlashOpensNoComment
Scenario: a slash and a space open no comment
  Given the units of / //
  When  the comment reader reads at unit 0
  Then  it ends at unit 0, where it started
```

</details>

<details>
<summary>Scenario: a slash and a space open a line comment</summary>

```gherkin
@test @refuted @refuteSlashOpensALineComment
Scenario: a slash and a space open a line comment
  Given the units of / //
  When  the comment reader reads at unit 0
  Then  Lean can't prove it ends at unit 4
```

</details>

</details>

<details>
<summary>A raw string ends at its quote and hashes, a string at its unescaped quote, either at the end if left open; a quote opens a char only before an escape or one character and a quote</summary>

```mermaid
flowchart LR
  A["unit at"] --> P{"a name's character ends before at"}
  P -->|"yes"| N["at: no literal"]
  P -->|"no"| R{"r, br or cr, #s, quote within 259 units"}
  R -->|"yes"| RC["first quote and as many #s, or the end"]
  R -->|"no"| Q{"quote"}
  Q -->|"#quot; b#quot; c#quot;"| S["first unescaped #quot;, over lines, or the end"]
  Q -->|"' or b' and a backslash"| E["first unescaped ' or newline, taken, or the end"]
  Q -->|"' or b' and one character"| CH["past the ' after it, else at"]
  Q -->|"none"| N
```

**Caption:** The literal reader reads a raw string, a string, or a char or byte literal where one starts, never just after a name's character. Value domain: units is ASCII, one character per UTF-16 code unit of the text, an astral character as ~~ and a lone surrogate as ~; units are compared only with ASCII literals, never with ~.

**Formal spec**

[`rust-lex-rules.ts:432-436`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L432-L436)

```typescript
export function rustLiteralEnd(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  //@ type hashes nat
  // A raw string ends at its quote and hashes, a string at its unescaped quote, either at the end if left open; a quote opens a char only before an escape or one character and a quote
  //@ ensures \result === literalRule(units, nameAt, wide, at)
```

[`rust-lex-rules.ts:155-166`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L155-L166)

```typescript
export function literalRule(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  if (nameEndsBefore(nameAt, wide, at)) return at;
  const start = rawHashStart(units, at);
  const hashes = hashesFrom(units, start);
  if (start > at && start + hashes < at + 260 && unitAt(units, start + hashes) === "\"") return rawCloseFrom(units, start + hashes + 1, hashes);
  const quote = quoteWidth(units, at);
  if (quote === 0) return at;
  const opener = at + quote - 1;
  if (unitAt(units, opener) === "\"") return quotedEndFrom(units, opener + 1, "\"", true);
  return charRule(units, wide, at, opener);
}
```

[`rust-lex-rules.ts:169-176`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L169-L176)

```typescript
function charRule(units: string, wide: string, at: number, opener: number): Offset {
  //@ type at nat
  //@ type opener nat
  if (unitAt(units, opener + 1) === "\\") return quotedEndFrom(units, opener + 1, "'", false);
  const width = flagAt(wide, opener + 1) ? 2 : 1;
  if (unitAt(units, opener + 1 + width) === "'" && unitAt(units, opener + 1) !== "\n") return opener + 2 + width;
  return at;
}
```

[`rust-lex-rules.ts:43-46`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L43-L46)

```typescript
function nameEndsBefore(nameAt: string, wide: string, at: number): boolean {
  //@ type at nat
  return at >= 2 && flagAt(wide, at - 2) ? flagAt(nameAt, at - 2) : at >= 1 && flagAt(nameAt, at - 1);
}
```

[`rust-lex-rules.ts:129-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L129-L134)

```typescript
function rawHashStart(units: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) === "r") return at + 1;
  if ((unitAt(units, at) === "b" || unitAt(units, at) === "c") && unitAt(units, at + 1) === "r") return at + 2;
  return at;
}
```

[`rust-lex-rules.ts:85-90`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L85-L90)

```typescript
function hashesFrom(units: string, from: number): Offset {
  //@ type from nat
  //@ decreases units.length - from
  if (from >= units.length || unitAt(units, from) !== "#") return 0;
  return 1 + hashesFrom(units, from + 1);
}
```

[`rust-lex-rules.ts:102-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L102-L109)

```typescript
function rawCloseFrom(units: string, j: number, hashes: number): Offset {
  //@ type j nat
  //@ type hashes nat
  //@ decreases units.length - j
  if (j >= units.length) return units.length;
  if (unitAt(units, j) === "\"" && allHashes(units, j + 1, hashes)) return j + 1 + hashes;
  return rawCloseFrom(units, j + 1, hashes);
}
```

[`rust-lex-rules.ts:93-99`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L93-L99)

```typescript
function allHashes(units: string, from: number, n: number): boolean {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  return unitAt(units, from) === "#" && allHashes(units, from + 1, n - 1);
}
```

[`rust-lex-rules.ts:137-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L137-L144)

```typescript
function quoteWidth(units: string, at: number): Offset {
  //@ type at nat
  if ((unitAt(units, at) === "b" || unitAt(units, at) === "c") && unitAt(units, at + 1) === "\"") return 2;
  if (unitAt(units, at) === "\"") return 1;
  if (unitAt(units, at) === "b" && unitAt(units, at + 1) === "'") return 2;
  if (unitAt(units, at) === "'") return 1;
  return 0;
}
```

[`rust-lex-rules.ts:75-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L75-L82)

```typescript
function quotedEndFrom(units: string, scan: number, quote: string, lines: boolean): Offset {
  //@ type scan nat
  //@ decreases units.length - scan
  if (scan >= units.length) return units.length;
  if (unitAt(units, scan) === quote || (!lines && unitAt(units, scan) === "\n")) return scan + 1;
  if (unitAt(units, scan) === "\\") return quotedEndFrom(units, scan + 2, quote, lines);
  return quotedEndFrom(units, scan + 1, quote, lines);
}
```

**Tests**

<details>
<summary>Scenario: a raw string runs past a plain quote to its quote and hash</summary>

```gherkin
@test @proved @spotRawStringClosesAtItsHashes
Scenario: a raw string runs past a plain quote to its quote and hash
  Given the units of r#"a"b"#x
  When  the literal reader reads at unit 0
  Then  it ends at unit 8
```

</details>

<details>
<summary>Scenario: a raw string closes at a plain quote</summary>

```gherkin
@test @refuted @refuteRawStringClosesAtAPlainQuote
Scenario: a raw string closes at a plain quote
  Given the units of r#"a"b"#x
  When  the literal reader reads at unit 0
  Then  Lean can't prove it ends at unit 5
```

</details>

<details>
<summary>Scenario: a raw string with two hashes runs past a quote and one hash</summary>

```gherkin
@test @proved @spotRawStringNeedsAllItsHashes
Scenario: a raw string with two hashes runs past a quote and one hash
  Given the units of r##"a"#b"##x
  When  the literal reader reads at unit 0
  Then  it ends at unit 11
```

</details>

<details>
<summary>Scenario: a raw string with two hashes closes at one</summary>

```gherkin
@test @refuted @refuteRawStringClosesAtOneHash
Scenario: a raw string with two hashes closes at one
  Given the units of r##"a"#b"##x
  When  the literal reader reads at unit 0
  Then  Lean can't prove it ends at unit 7
```

</details>

<details>
<summary>Scenario: a raw string's quote may be 259 units past its r, not 260</summary>

```gherkin
@test @proved @spotRawQuoteWithin260
Scenario: a raw string's quote may be 259 units past its r, not 260
  Given r, 258 # and a quote, and r, 259 # and a quote
  When  the literal reader reads at unit 0
  Then  the first runs to the end, unit 260, and the second ends at unit 0
```

</details>

<details>
<summary>Scenario: a quote 260 units past the r opens a raw string</summary>

```gherkin
@test @refuted @refuteRawQuoteWindowTakes260
Scenario: a quote 260 units past the r opens a raw string
  Given r, 258 # and a quote, and r, 259 # and a quote
  When  the literal reader reads at unit 0
  Then  Lean can't prove they end at units 260 and 261
```

</details>

<details>
<summary>Scenario: a quote 259 units past the r opens no raw string</summary>

```gherkin
@test @refuted @refuteRawQuoteWindowStopsAt259
Scenario: a quote 259 units past the r opens no raw string
  Given r, 258 # and a quote, and r, 259 # and a quote
  When  the literal reader reads at unit 0
  Then  Lean can't prove both end at unit 0
```

</details>

<details>
<summary>Scenario: br and cr open raw strings, rb doesn't</summary>

```gherkin
@test @proved @spotByteAndCRawStrings
Scenario: br and cr open raw strings, rb doesn't
  Given the units of br"a"x, cr#""#x and rb"a"
  When  the literal reader reads at unit 0
  Then  they end at units 5, 6 and 0
```

</details>

<details>
<summary>Scenario: rb opens a raw string</summary>

```gherkin
@test @refuted @refuteRbIsARawPrefix
Scenario: rb opens a raw string
  Given the units of br"a"x, cr#""#x and rb"a"
  When  the literal reader reads at unit 0
  Then  Lean can't prove they end at units 5, 6 and 5
```

</details>

<details>
<summary>Scenario: a string runs past an escaped quote and a line</summary>

```gherkin
@test @proved @spotStringRunsOverEscapesAndLines
Scenario: a string runs past an escaped quote and a line
  Given the units of "a\"b, a newline and c"x
  When  the literal reader reads at unit 0
  Then  it ends at unit 8
```

</details>

<details>
<summary>Scenario: an escaped quote closes the string</summary>

```gherkin
@test @refuted @refuteEscapedQuoteClosesTheString
Scenario: an escaped quote closes the string
  Given the units of "a\"b, a newline and c"x
  When  the literal reader reads at unit 0
  Then  Lean can't prove it ends at unit 4
```

</details>

<details>
<summary>Scenario: b" and c" open strings, and an open string runs to the end</summary>

```gherkin
@test @proved @spotByteAndCStrings
Scenario: b" and c" open strings, and an open string runs to the end
  Given the units of b"x" , c"x"  and "ab
  When  the literal reader reads at unit 0
  Then  they end at units 4, 4 and 3
```

</details>

<details>
<summary>Scenario: an open string is no literal</summary>

```gherkin
@test @refuted @refuteOpenStringIsNoLiteral
Scenario: an open string is no literal
  Given the units of b"x" , c"x"  and "ab
  When  the literal reader reads at unit 0
  Then  Lean can't prove they end at units 4, 4 and 0
```

</details>

<details>
<summary>Scenario: 'a' and b'a' are literals, c'a' isn't</summary>

```gherkin
@test @proved @spotCharAndByteLiterals
Scenario: 'a' and b'a' are literals, c'a' isn't
  Given the units of 'a' , b'a'  and c'a'
  When  the literal reader reads at unit 0
  Then  they end at units 3, 4 and 0
```

</details>

<details>
<summary>Scenario: c' opens a char literal</summary>

```gherkin
@test @refuted @refuteCQuoteOpensAChar
Scenario: c' opens a char literal
  Given the units of 'a' , b'a'  and c'a'
  When  the literal reader reads at unit 0
  Then  Lean can't prove they end at units 3, 4 and 4
```

</details>

<details>
<summary>Scenario: an escaped char runs to its quote or past its line's end</summary>

```gherkin
@test @proved @spotEscapedCharStopsAtItsLine
Scenario: an escaped char runs to its quote or past its line's end
  Given the units of '\'' and of '\x, a newline and y'
  When  the literal reader reads at unit 0
  Then  both end at unit 4
```

</details>

<details>
<summary>Scenario: an escaped char runs over its line</summary>

```gherkin
@test @refuted @refuteEscapedCharRunsOverItsLine
Scenario: an escaped char runs over its line
  Given the units of '\'' and of '\x, a newline and y'
  When  the literal reader reads at unit 0
  Then  Lean can't prove they end at units 4 and 6
```

</details>

<details>
<summary>Scenario: a character of two units between quotes is a char literal</summary>

```gherkin
@test @proved @spotWideCharIsOneCharacter
Scenario: a character of two units between quotes is a char literal
  Given ', the two units of 😀 and ', with the wide table true at unit 1, and the units of 'ab'
  When  the literal reader reads at unit 0
  Then  they end at units 4 and 0
```

</details>

<details>
<summary>Scenario: a character of two units is two characters</summary>

```gherkin
@test @refuted @refuteWideCharIsTwoCharacters
Scenario: a character of two units is two characters
  Given ', the two units of 😀 and ', with the wide table true at unit 1, and the units of 'ab'
  When  the literal reader reads at unit 0
  Then  Lean can't prove both end at unit 0
```

</details>

<details>
<summary>Scenario: a quote, a newline and a quote are no char literal</summary>

```gherkin
@test @proved @spotNewlineIsNoChar
Scenario: a quote, a newline and a quote are no char literal
  Given the units ', a newline and '
  When  the literal reader reads at unit 0
  Then  it ends at unit 0
```

</details>

<details>
<summary>Scenario: a newline between quotes is a char literal</summary>

```gherkin
@test @refuted @refuteNewlineIsAChar
Scenario: a newline between quotes is a char literal
  Given the units ', a newline and '
  When  the literal reader reads at unit 0
  Then  Lean can't prove it ends at unit 3
```

</details>

<details>
<summary>Scenario: no literal starts just after a name's character, narrow or astral</summary>

```gherkin
@test @proved @spotNoLiteralAfterAName
Scenario: no literal starts just after a name's character, narrow or astral
  Given a"x" read at unit 1, 𝑥"x" and 😀"x" read at unit 2, with their name and wide tables
  When  the literal reader reads them
  Then  they end at units 1, 2 and 5
```

</details>

<details>
<summary>Scenario: a literal starts after an astral name's character</summary>

```gherkin
@test @refuted @refuteLiteralAfterAnAstralNameCharacter
Scenario: a literal starts after an astral name's character
  Given a"x" read at unit 1, 𝑥"x" and 😀"x" read at unit 2, with their name and wide tables
  When  the literal reader reads them
  Then  Lean can't prove they end at units 1, 5 and 5
```

</details>

</details>

<details>
<summary>A quote and a run of name's characters is a lifetime or a label, raw after r#, whether or not its first can start a name</summary>

```mermaid
flowchart LR
  A["' at at"] --> R{"r# and a name's character after it"}
  R -->|"yes"| S3["name from at + 3"]
  R -->|"no"| S1["name from at + 1"]
  S3 --> E["just past the run of name's characters"]
  S1 --> C{"a name's character there"}
  C -->|"yes"| E
  C -->|"no"| N["at: no lifetime"]
```

**Caption:** The lifetime reader takes a quote and the run of name's characters after it, raw after r#; the scanner reads a literal first, so a char literal is never one. Value domain: units is ASCII, one character per UTF-16 code unit of the text, an astral character as ~~ and a lone surrogate as ~; units are compared only with ASCII literals, never with ~.

**Formal spec**

[`rust-lex-rules.ts:456-459`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L456-L459)

```typescript
export function rustLifetimeEnd(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  // A quote and a run of name's characters is a lifetime or a label, raw after r#, whether or not its first can start a name
  //@ ensures \result === lifetimeRule(units, nameAt, wide, at)
```

[`rust-lex-rules.ts:179-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L179-L185)

```typescript
export function lifetimeRule(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) !== "'") return at;
  const name = unitAt(units, at + 1) === "r" && unitAt(units, at + 2) === "#" && flagAt(nameAt, at + 3) ? at + 3 : at + 1;
  if (!flagAt(nameAt, name)) return at;
  return nameEndFrom(nameAt, wide, name);
}
```

[`rust-lex-rules.ts:120-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L120-L126)

```typescript
function nameEndFrom(nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  //@ decreases nameAt.length - at
  if (at >= nameAt.length || !flagAt(nameAt, at)) return at;
  if (flagAt(wide, at)) return nameEndFrom(nameAt, wide, at + 2);
  return nameEndFrom(nameAt, wide, at + 1);
}
```

**Tests**

<details>
<summary>Scenario: a quote and a name is a lifetime</summary>

```gherkin
@test @proved @spotLifetime
Scenario: a quote and a name is a lifetime
  Given the units of 'ab: with a and b name's characters
  When  the lifetime reader reads at unit 0
  Then  it ends at unit 3
```

</details>

<details>
<summary>Scenario: a lifetime is one character</summary>

```gherkin
@test @refuted @refuteLifetimeIsOneCharacter
Scenario: a lifetime is one character
  Given the units of 'ab: with a and b name's characters
  When  the lifetime reader reads at unit 0
  Then  Lean can't prove it ends at unit 2
```

</details>

<details>
<summary>Scenario: 'r#a is a raw lifetime, 'r#+ the lifetime 'r, and ' a none</summary>

```gherkin
@test @proved @spotRawLifetime
Scenario: 'r#a is a raw lifetime, 'r#+ the lifetime 'r, and ' a none
  Given the units of 'r#a , 'r#+ and ' a
  When  the lifetime reader reads at unit 0
  Then  they end at units 4, 2 and 0
```

</details>

<details>
<summary>Scenario: 'r# with no name after it is taken whole</summary>

```gherkin
@test @refuted @refuteRawPrefixWithoutANameIsTaken
Scenario: 'r# with no name after it is taken whole
  Given the units of 'r#a , 'r#+ and ' a
  When  the lifetime reader reads at unit 0
  Then  Lean can't prove they end at units 4, 3 and 0
```

</details>

</details>

<details>
<summary>A number runs over its base prefix, digit run, fraction, exponent and any name after them as its suffix, never a range's dots or a method's name</summary>

```mermaid
flowchart LR
  A["digit at at"] --> D["digit run: after 0b or 0o, after 0x with hex digits, else from at + 1"]
  D --> F{". not before . or a name"}
  F -->|"yes"| FR["the dot, digits and an exponent if digits follow"]
  F -->|"no"| X{"e or E"}
  X -->|"yes"| EX["sign and digits"]
  X -->|"no"| END["end"]
  FR --> SUF{"a name can start there"}
  EX --> SUF
  END --> SUF
  SUF -->|"yes"| NAME["past the name"]
  SUF -->|"no"| STOP["there"]
```

**Caption:** The number reader takes a digit run, a fraction that is no range or method call, an exponent, and a name after them as the suffix. Value domain: units is ASCII, one character per UTF-16 code unit of the text, an astral character as ~~ and a lone surrogate as ~; units are compared only with ASCII literals, never with ~.

**Formal spec**

[`rust-lex-rules.ts:474-477`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L474-L477)

```typescript
export function rustNumberEnd(units: string, nameAt: string, startAt: string, wide: string, at: number): Offset {
  //@ type at nat
  // A number runs over its base prefix, digit run, fraction, exponent and any name after them as its suffix, never a range's dots or a method's name
  //@ ensures \result === numberRule(units, nameAt, startAt, wide, at)
```

[`rust-lex-rules.ts:223-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L223-L228)

```typescript
export function numberRule(units: string, nameAt: string, startAt: string, wide: string, at: number): Offset {
  //@ type at nat
  if (!isDigit(unitAt(units, at))) return at;
  const stop = fractionRule(units, startAt, integerRule(units, at));
  return flagAt(startAt, stop) ? nameEndFrom(nameAt, wide, stop) : stop;
}
```

[`rust-lex-rules.ts:215-220`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L215-L220)

```typescript
function integerRule(units: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) === "0" && (unitAt(units, at + 1) === "b" || unitAt(units, at + 1) === "o")) return digitsEndFrom(units, at + 2, false);
  if (unitAt(units, at) === "0" && unitAt(units, at + 1) === "x") return digitsEndFrom(units, at + 2, true);
  return digitsEndFrom(units, at + 1, false);
}
```

[`rust-lex-rules.ts:199-209`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L199-L209)

```typescript
function fractionRule(units: string, startAt: string, digits: number): Offset {
  //@ type digits nat
  if (unitAt(units, digits) === "." && unitAt(units, digits + 1) !== "." && !flagAt(startAt, digits + 1)) {
    if (!isDigit(unitAt(units, digits + 1))) return digits + 1;
    const stop = digitsEndFrom(units, digits + 1, false);
    if (unitAt(units, stop) === "e" || unitAt(units, stop) === "E") return exponentRule(units, stop);
    return stop;
  }
  if (unitAt(units, digits) === "e" || unitAt(units, digits) === "E") return exponentRule(units, digits);
  return digits;
}
```

[`rust-lex-rules.ts:188-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L188-L192)

```typescript
function exponentRule(units: string, e: number): Offset {
  //@ type e nat
  if (unitAt(units, e + 1) === "+" || unitAt(units, e + 1) === "-") return digitsEndFrom(units, e + 2, false);
  return digitsEndFrom(units, e + 1, false);
}
```

[`rust-lex-rules.ts:112-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L112-L117)

```typescript
function digitsEndFrom(units: string, at: number, hex: boolean): Offset {
  //@ type at nat
  //@ decreases units.length - at
  if (at >= units.length || !isDigitRun(unitAt(units, at), hex)) return at;
  return digitsEndFrom(units, at + 1, hex);
}
```

[`rust-lex-rules.ts:37-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/rust-lex-rules.ts#L37-L40)

```typescript
function isDigitRun(u: string, hex: boolean): boolean {
  return isDigit(u) || u === "_" || (hex && (u === "a" || u === "b" || u === "c" || u === "d" || u === "e" || u === "f" || u === "A"
    || u === "B" || u === "C" || u === "D" || u === "E" || u === "F"));
}
```

**Tests**

<details>
<summary>Scenario: a number runs over every digit and _</summary>

```gherkin
@test @proved @spotDecimalDigits
Scenario: a number runs over every digit and _
  Given the units of 1234567890_;
  When  the number reader reads at unit 0
  Then  it ends at unit 11
```

</details>

<details>
<summary>Scenario: _ ends a number</summary>

```gherkin
@test @refuted @refuteUnderscoreEndsANumber
Scenario: _ ends a number
  Given the units of 1234567890_;
  When  the number reader reads at unit 0
  Then  Lean can't prove it ends at unit 10
```

</details>

<details>
<summary>Scenario: a hex number runs over every hex digit and stops at g</summary>

```gherkin
@test @proved @spotHexDigits
Scenario: a hex number runs over every hex digit and stops at g
  Given the units of 0x0123456789abcdefABCDEF_g
  When  the number reader reads at unit 0
  Then  it ends at unit 25
```

</details>

<details>
<summary>Scenario: a hex number stops at its first letter</summary>

```gherkin
@test @refuted @refuteHexNumberStopsAtALetter
Scenario: a hex number stops at its first letter
  Given the units of 0x0123456789abcdefABCDEF_g
  When  the number reader reads at unit 0
  Then  Lean can't prove it ends at unit 12
```

</details>

<details>
<summary>Scenario: 0b and 0o take their digits, and a decimal number stops its run before a hex letter</summary>

```gherkin
@test @proved @spotBasePrefixes
Scenario: 0b and 0o take their digits, and a decimal number stops its run before a hex letter
  Given the units of 0b12; and 0o7; and 1ab.5, with a and b name's characters
  When  the number reader reads at unit 0
  Then  they end at units 4, 3 and 3
```

</details>

<details>
<summary>Scenario: a decimal number takes hex letters into its digits</summary>

```gherkin
@test @refuted @refuteDecimalNumberTakesHexLetters
Scenario: a decimal number takes hex letters into its digits
  Given the units of 0b12; and 0o7; and 1ab.5, with a and b name's characters
  When  the number reader reads at unit 0
  Then  Lean can't prove they end at units 4, 3 and 5
```

</details>

<details>
<summary>Scenario: 1.5 and 2. are numbers, and 1..3, 1.max and 2._x stop at their dot</summary>

```gherkin
@test @proved @spotFractions
Scenario: 1.5 and 2. are numbers, and 1..3, 1.max and 2._x stop at their dot
  Given the units of 1.5; 2.  1..3 1.max 2._x, with their name tables
  When  the number reader reads at unit 0
  Then  they end at units 3, 2, 1, 1 and 1
```

</details>

<details>
<summary>Scenario: a range's dots are a fraction</summary>

```gherkin
@test @refuted @refuteRangeDotsAreAFraction
Scenario: a range's dots are a fraction
  Given the units of 1.5; 2.  1..3 1.max 2._x, with their name tables
  When  the number reader reads at unit 0
  Then  Lean can't prove they end at units 3, 2, 2, 1 and 1
```

</details>

<details>
<summary>Scenario: an exponent takes its sign and digits</summary>

```gherkin
@test @proved @spotExponents
Scenario: an exponent takes its sign and digits
  Given the units of 1e-3; 1.5E+2 and 1e;
  When  the number reader reads at unit 0
  Then  they end at units 4, 6 and 2
```

</details>

<details>
<summary>Scenario: an exponent's sign ends the number</summary>

```gherkin
@test @refuted @refuteExponentSignEndsTheNumber
Scenario: an exponent's sign ends the number
  Given the units of 1e-3; 1.5E+2 and 1e;
  When  the number reader reads at unit 0
  Then  Lean can't prove they end at units 2, 6 and 2
```

</details>

<details>
<summary>Scenario: a name after a number is its suffix</summary>

```gherkin
@test @proved @spotSuffixes
Scenario: a name after a number is its suffix
  Given the units of 1u32 and 1.5f64;, with their name tables
  When  the number reader reads at unit 0
  Then  they end at units 4 and 6
```

</details>

<details>
<summary>Scenario: a suffix is a token of its own</summary>

```gherkin
@test @refuted @refuteSuffixIsASeparateToken
Scenario: a suffix is a token of its own
  Given the units of 1u32 and 1.5f64;, with their name tables
  When  the number reader reads at unit 0
  Then  Lean can't prove they end at units 1 and 6
```

</details>

<details>
<summary>Scenario: no number starts at a letter or a dot</summary>

```gherkin
@test @proved @spotNoDigitNoNumber
Scenario: no number starts at a letter or a dot
  Given the units of a1 and .5
  When  the number reader reads at unit 0
  Then  both end at unit 0
```

</details>

<details>
<summary>Scenario: a dot starts a number</summary>

```gherkin
@test @refuted @refuteDotStartsANumber
Scenario: a dot starts a number
  Given the units of a1 and .5
  When  the number reader reads at unit 0
  Then  Lean can't prove they end at units 0 and 2
```

</details>

</details>

<details>
<summary>A mutant's outcome reads its check's end: processes left running, then its timeout, an abnormal end or an exit of 128 or more, then 0 as survived, 125 as unviable, any other exit as killed</summary>

```mermaid
flowchart LR
  A["timed out"] --> T["timeout"]
  B["signal, or exit >= 128"] --> E["error"]
  C["exit 0"] --> S["survived"]
  D["exit 125"] --> U["unviable"]
  F["any other exit"] --> K["killed"]
```

**Caption:** A check's end becomes its mutant's outcome: a timeout first, then an abnormal end, then the exit code. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal spec**

[`mutate-job-rules.ts:17-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L17-L29)

```typescript
/**
 * The outcome of a check that `leftRunning` processes its timeout couldn't be seen to end, which may have read the next
 * mutant's files; else that `timedOut`, or ended `abnormally` (it couldn't start, or a signal ended it, so it has no exit
 * code), or else exited with `exit`.
 */
export function checkOutcome(leftRunning: boolean, timedOut: boolean, abnormally: boolean, exit: number): Outcome {
  // A mutant's outcome reads its check's end: processes left running, then its timeout, an abnormal end or an exit of 128 or more, then 0 as survived, 125 as unviable, any other exit as killed
  //@ ensures leftRunning ==> \result === "error"
  //@ ensures (!leftRunning && timedOut) ==> \result === "timeout"
  //@ ensures (!leftRunning && !timedOut && (abnormally || exit >= 128)) ==> \result === "error"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit === 0) ==> \result === "survived"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit === 125) ==> \result === "unviable"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit < 128 && exit !== 0 && exit !== 125) ==> \result === "killed"
```

**Tests**

<details>
<summary>Scenario: a check that exits 0 lets its mutant survive.</summary>

```gherkin
@test @proved @spotExitZeroSurvives
Scenario: a check that exits 0 lets its mutant survive.
  Given a check that exited 0, not timed out, not ended abnormally
  When  checkOutcome(false, false, false, 0) runs
  Then  it returns "survived"
```

</details>

<details>
<summary>Scenario: exit zero kills: refuted</summary>

```gherkin
@test @refuted @refuteExitZeroSurvives
Scenario: exit zero kills: refuted
  Given a check that exited 0
  When  checkOutcome(false, false, false, 0) runs
  Then  Lean can't prove it returns "killed"
```

</details>

<details>
<summary>Scenario: a check that exits 125 couldn't judge its mutant.</summary>

```gherkin
@test @proved @spotExit125Unviable
Scenario: a check that exits 125 couldn't judge its mutant.
  Given a check that exited 125
  When  checkOutcome(false, false, false, 125) runs
  Then  it returns "unviable"
```

</details>

<details>
<summary>Scenario: exit 125 kills: refuted</summary>

```gherkin
@test @refuted @refuteExit125Unviable
Scenario: exit 125 kills: refuted
  Given a check that exited 125
  When  checkOutcome(false, false, false, 125) runs
  Then  Lean can't prove it returns "killed"
```

</details>

<details>
<summary>Scenario: a check that exits 1 kills its mutant.</summary>

```gherkin
@test @proved @spotExitOneKills
Scenario: a check that exits 1 kills its mutant.
  Given a check that exited 1
  When  checkOutcome(false, false, false, 1) runs
  Then  it returns "killed"
```

</details>

<details>
<summary>Scenario: a check a signal ended, with no exit code, ended abnormally.</summary>

```gherkin
@test @proved @spotSignalIsError
Scenario: a check a signal ended, with no exit code, ended abnormally.
  Given a check a signal ended, with no exit code (read as 0)
  When  checkOutcome(false, false, true, 0) runs
  Then  it returns "error"
```

</details>

<details>
<summary>Scenario: a check that exits 137, as a killed shell's child does, ended abnormally.</summary>

```gherkin
@test @proved @spotExit137IsError
Scenario: a check that exits 137, as a killed shell's child does, ended abnormally.
  Given a check that exited 137, as a killed shell's child does
  When  checkOutcome(false, false, false, 137) runs
  Then  it returns "error"
```

</details>

<details>
<summary>Scenario: exit 137 kills: refuted</summary>

```gherkin
@test @refuted @refuteExit137IsError
Scenario: exit 137 kills: refuted
  Given a check that exited 137
  When  checkOutcome(false, false, false, 137) runs
  Then  Lean can't prove it returns "killed"
```

</details>

<details>
<summary>Scenario: a check that exits 128 ended abnormally, as every exit from 128 up does.</summary>

```gherkin
@test @proved @spotExit128IsError
Scenario: a check that exits 128 ended abnormally, as every exit from 128 up does.
  Given a check that exited 128
  When  checkOutcome(false, false, false, 128) runs
  Then  it returns "error"
```

</details>

<details>
<summary>Scenario: exit 128 kills: refuted</summary>

```gherkin
@test @refuted @refuteExit128IsError
Scenario: exit 128 kills: refuted
  Given a check that exited 128
  When  checkOutcome(false, false, false, 128) runs
  Then  Lean can't prove it returns "killed"
```

</details>

<details>
<summary>Scenario: a check that exits 127, as sh does for a command it can't find, kills its mutant.</summary>

```gherkin
@test @proved @spotExit127Kills
Scenario: a check that exits 127, as sh does for a command it can't find, kills its mutant.
  Given a check that exited 127, as sh does for a command it can't find
  When  checkOutcome(false, false, false, 127) runs
  Then  it returns "killed"
```

</details>

<details>
<summary>Scenario: exit 127 is abnormal: refuted</summary>

```gherkin
@test @refuted @refuteExit127Kills
Scenario: exit 127 is abnormal: refuted
  Given a check that exited 127
  When  checkOutcome(false, false, false, 127) runs
  Then  Lean can't prove it returns "error"
```

</details>

<details>
<summary>Scenario: a check whose timeout left processes running ended abnormally, though it timed out.</summary>

```gherkin
@test @proved @spotLeftRunningIsError
Scenario: a check whose timeout left processes running ended abnormally, though it timed out.
  Given a check whose timeout left processes running, with exit 1
  When  checkOutcome(true, true, false, 1) runs
  Then  it returns "error"
```

</details>

<details>
<summary>Scenario: left running is a timeout: refuted</summary>

```gherkin
@test @refuted @refuteLeftRunningIsError
Scenario: left running is a timeout: refuted
  Given a check whose timeout left processes running
  When  checkOutcome(true, true, false, 1) runs
  Then  Lean can't prove it returns "timeout"
```

</details>

<details>
<summary>Scenario: a check that timed out timed out, whatever else ended it.</summary>

```gherkin
@test @proved @spotTimeoutFirst
Scenario: a check that timed out timed out, whatever else ended it.
  Given a check that timed out and ended abnormally, with exit 1
  When  checkOutcome(false, true, true, 1) runs
  Then  it returns "timeout"
```

</details>

<details>
<summary>Scenario: abnormal end hides timeout: refuted</summary>

```gherkin
@test @refuted @refuteTimeoutFirst
Scenario: abnormal end hides timeout: refuted
  Given a check that timed out and ended abnormally
  When  checkOutcome(false, true, true, 1) runs
  Then  Lean can't prove it returns "error"
```

</details>

</details>

<details>
<summary>A mutant runs again alone only in a run of more than one worker, where others may have run beside it, and only when it timed out or ended abnormally</summary>

```mermaid
flowchart LR
  A["timeout or error, more than one worker"] --> R["runs again alone in tree 1"]
  B["killed, survived or unviable"] --> K["kept"]
  C["one worker"] --> K
```

**Caption:** Only an unsettled outcome from a run with more than one worker runs again alone. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal spec**

[`mutate-job-rules.ts:45-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L45-L51)

```typescript
/**
 * Whether a mutant whose check gave `outcome` runs again alone, in a run of `workers` workers. The rule reads the run's
 * worker count, not whether another check ran beside this one: with more than one worker, any might have.
 */
export function rerunsAlone(workers: number, outcome: Outcome): boolean {
  // A mutant runs again alone only in a run of more than one worker, where others may have run beside it, and only when it timed out or ended abnormally
  //@ ensures \result <==> (workers > 1 && (outcome === "timeout" || outcome === "error"))
```

[`mutate-job-rules.ts:38-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L38-L41)

```typescript
/** Whether `outcome` is one a check gives the same way however many run beside it: killed, survived or unviable. */
export function settledOutcome(outcome: Outcome): boolean {
  // Note: a settled outcome is the cache's and the rerun's dividing line.
  //@ ensures \result <==> (outcome === "killed" || outcome === "survived" || outcome === "unviable")
```

**Tests**

<details>
<summary>Scenario: beside other checks, a timed-out mutant runs again alone.</summary>

```gherkin
@test @proved @spotRerunTimeout
Scenario: beside other checks, a timed-out mutant runs again alone.
  Given a run of 4 workers and a mutant that timed out
  When  rerunsAlone(4, "timeout") runs
  Then  it returns true
```

</details>

<details>
<summary>Scenario: a mutant that timed out running alone isn't run again.</summary>

```gherkin
@test @proved @spotNoRerunWhenAlone
Scenario: a mutant that timed out running alone isn't run again.
  Given a run of 1 worker and a mutant that timed out
  When  rerunsAlone(1, "timeout") runs
  Then  it returns false
```

</details>

<details>
<summary>Scenario: alone timeout runs again: refuted</summary>

```gherkin
@test @refuted @refuteNoRerunWhenAlone
Scenario: alone timeout runs again: refuted
  Given a run of 1 worker and a mutant that timed out
  When  rerunsAlone(1, "timeout") runs
  Then  Lean can't prove it returns true
```

</details>

<details>
<summary>Scenario: a killed mutant isn't run again.</summary>

```gherkin
@test @proved @spotNoRerunKilled
Scenario: a killed mutant isn't run again.
  Given a run of 4 workers and a killed mutant
  When  rerunsAlone(4, "killed") runs
  Then  it returns false
```

</details>

<details>
<summary>Scenario: killed runs again: refuted</summary>

```gherkin
@test @refuted @refuteNoRerunKilled
Scenario: killed runs again: refuted
  Given a run of 4 workers and a killed mutant
  When  rerunsAlone(4, "killed") runs
  Then  Lean can't prove it returns true
```

</details>

</details>

<details>
<summary>Mutate runs as many workers as the jobs asked for or the mutants left to run, whichever is fewer, and at least one</summary>

```mermaid
flowchart LR
  A["8 jobs, 3 left"] --> A1["3 workers"]
  B["2 jobs, 10 left"] --> B1["2 workers"]
  C["4 jobs, 0 left"] --> C1["1 worker"]
```

**Caption:** Workers are the fewer of the jobs and the mutants left to run, and at least one. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal spec**

[`mutate-job-rules.ts:55-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L55-L60)

```typescript
/** How many workers run `tried` mutants when `jobs` may run at once and `reused` outcomes come from the cache. */
export function workerCount(jobs: number, tried: number, reused: number): number {
  // Mutate runs as many workers as the jobs asked for or the mutants left to run, whichever is fewer, and at least one
  //@ ensures (jobs >= 1 && jobs <= tried - reused) ==> \result === jobs
  //@ ensures (tried - reused >= 1 && tried - reused < jobs) ==> \result === tried - reused
  //@ ensures (jobs < 1 || tried - reused < 1) ==> \result === 1
```

**Tests**

<details>
<summary>Scenario: eight jobs for five mutants, two of them cached, run three workers.</summary>

```gherkin
@test @proved @spotWorkersLeft
Scenario: eight jobs for five mutants, two of them cached, run three workers.
  Given 8 jobs, 5 mutants, 2 of them cached
  When  workerCount(8, 5, 2) runs
  Then  it returns 3
```

</details>

<details>
<summary>Scenario: cached mutants get workers: refuted</summary>

```gherkin
@test @refuted @refuteWorkersLeft
Scenario: cached mutants get workers: refuted
  Given 8 jobs, 5 mutants, 2 of them cached
  When  workerCount(8, 5, 2) runs
  Then  Lean can't prove it returns 5
```

</details>

<details>
<summary>Scenario: jobs and mutants ignored: refuted</summary>

```gherkin
@test @refuted @refuteWorkersLeftOne
Scenario: jobs and mutants ignored: refuted
  Given 8 jobs, 5 mutants, 2 of them cached
  When  workerCount(8, 5, 2) runs
  Then  Lean can't prove it returns 1
```

</details>

<details>
<summary>Scenario: with every mutant cached, one worker still runs.</summary>

```gherkin
@test @proved @spotWorkersAtLeastOne
Scenario: with every mutant cached, one worker still runs.
  Given 4 jobs, 3 mutants, all 3 cached
  When  workerCount(4, 3, 3) runs
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: one job for five mutants runs one worker.</summary>

```gherkin
@test @proved @spotOneJobOneWorker
Scenario: one job for five mutants runs one worker.
  Given 1 job, 5 mutants, none cached
  When  workerCount(1, 5, 0) runs
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: one job runs every mutant: refuted</summary>

```gherkin
@test @refuted @refuteOneJobOneWorker
Scenario: one job runs every mutant: refuted
  Given 1 job, 5 mutants, none cached
  When  workerCount(1, 5, 0) runs
  Then  Lean can't prove it returns 5
```

</details>

<details>
<summary>Scenario: four jobs with one mutant left, the other two cached, run one worker.</summary>

```gherkin
@test @proved @spotOneMutantLeftOneWorker
Scenario: four jobs with one mutant left, the other two cached, run one worker.
  Given 4 jobs, 3 mutants, 2 of them cached
  When  workerCount(4, 3, 2) runs
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: one mutant left gets every job: refuted</summary>

```gherkin
@test @refuted @refuteOneMutantLeftOneWorker
Scenario: one mutant left gets every job: refuted
  Given 4 jobs, 3 mutants, 2 of them cached
  When  workerCount(4, 3, 2) runs
  Then  Lean can't prove it returns 4
```

</details>

<details>
<summary>Scenario: three jobs for three mutants left run three workers.</summary>

```gherkin
@test @proved @spotJobsEqualMutants
Scenario: three jobs for three mutants left run three workers.
  Given 3 jobs, 3 mutants, none cached
  When  workerCount(3, 3, 0) runs
  Then  it returns 3
```

</details>

<details>
<summary>Scenario: jobs equal to mutants run one: refuted</summary>

```gherkin
@test @refuted @refuteJobsEqualMutants
Scenario: jobs equal to mutants run one: refuted
  Given 3 jobs, 3 mutants, none cached
  When  workerCount(3, 3, 0) runs
  Then  Lean can't prove it returns 1
```

</details>

<details>
<summary>Scenario: two jobs for ten mutants run two workers.</summary>

```gherkin
@test @proved @spotWorkersJobs
Scenario: two jobs for ten mutants run two workers.
  Given 2 jobs, 10 mutants, none cached
  When  workerCount(2, 10, 0) runs
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: more workers than jobs: refuted</summary>

```gherkin
@test @refuted @refuteWorkersJobs
Scenario: more workers than jobs: refuted
  Given 2 jobs, 10 mutants, none cached
  When  workerCount(2, 10, 0) runs
  Then  Lean can't prove it returns 10
```

</details>

</details>

<details>
<summary>A worker takes a mutant only while one is left, before an iteration run's first survivor, within the budget and before the run is cancelled</summary>

```mermaid
flowchart LR
  A["next position"] --> B{"left, before the survivor, budget left, not cancelled?"}
  B -->|"yes"| C["take it"]
  B -->|"no"| D["the worker's loop ends"]
```

**Caption:** A worker takes the cursor's next mutant only while all four conditions hold. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal spec**

[`mutate-job-rules.ts:66-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L66-L72)

```typescript
/**
 * Whether a worker takes the mutant at `position` of the `tried` ones: none past an iteration run's first survivor
 * (`stopAt`, when `stopping`), none once the budget ran out (`timeUp`) or the caller cancelled the run (`cancelled`).
 */
export function takesNext(position: number, tried: number, stopping: boolean, stopAt: number, timeUp: boolean, cancelled: boolean): boolean {
  // A worker takes a mutant only while one is left, before an iteration run's first survivor, within the budget and before the run is cancelled
  //@ ensures \result <==> (position < tried && (!stopping || position < stopAt) && !timeUp && !cancelled)
```

**Tests**

<details>
<summary>Scenario: after the caller cancels, a worker takes no mutant.</summary>

```gherkin
@test @proved @spotNoTakeAfterCancel
Scenario: after the caller cancels, a worker takes no mutant.
  Given position 0 of 5, no survivor, budget left, the caller cancelled
  When  takesNext(0, 5, false, 0, false, true) runs
  Then  it returns false
```

</details>

<details>
<summary>Scenario: cancelled run takes another: refuted</summary>

```gherkin
@test @refuted @refuteNoTakeAfterCancel
Scenario: cancelled run takes another: refuted
  Given position 0 of 5, the caller cancelled
  When  takesNext(0, 5, false, 0, false, true) runs
  Then  Lean can't prove it returns true
```

</details>

<details>
<summary>Scenario: no worker takes a mutant past an iteration run's first survivor.</summary>

```gherkin
@test @proved @spotNoTakePastSurvivor
Scenario: no worker takes a mutant past an iteration run's first survivor.
  Given position 3 of 5 in an iteration run whose first survivor is at 2
  When  takesNext(3, 5, true, 2, false, false) runs
  Then  it returns false
```

</details>

<details>
<summary>Scenario: run continues past survivor: refuted</summary>

```gherkin
@test @refuted @refuteNoTakePastSurvivor
Scenario: run continues past survivor: refuted
  Given position 3 of 5, first survivor at 2
  When  takesNext(3, 5, true, 2, false, false) runs
  Then  Lean can't prove it returns true
```

</details>

<details>
<summary>Scenario: a worker takes a mutant before the first survivor.</summary>

```gherkin
@test @proved @spotTakesBeforeSurvivor
Scenario: a worker takes a mutant before the first survivor.
  Given position 1 of 5, first survivor at 2
  When  takesNext(1, 5, true, 2, false, false) runs
  Then  it returns true
```

</details>

<details>
<summary>Scenario: no worker takes a mutant once the budget ran out.</summary>

```gherkin
@test @proved @spotNoTakeAfterBudget
Scenario: no worker takes a mutant once the budget ran out.
  Given position 1 of 5, the budget ran out
  When  takesNext(1, 5, false, 0, true, false) runs
  Then  it returns false
```

</details>

</details>

<details>
<summary>The report lists the longest run of the first mutants tried that have an outcome, ending at an iteration run's first survivor; this is which it lists, not their order</summary>

```mermaid
flowchart LR
  A["killed, none, killed"] --> A1["lists 1"]
  B["killed, survived, killed, iterating"] --> B1["lists 2"]
  C["killed, survived, killed, full run"] --> C1["lists 3"]
```

**Caption:** The report lists the longest prefix with outcomes, ending at an iteration run's first survivor. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal spec**

[`mutate-job-rules.ts:76-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L76-L88)

```typescript
/**
 * How many mutants the report lists: the first ones tried, while each has an outcome, up to the first that has none, and
 * in an iteration run up to its first survivor, which it lists. This says which mutants the report lists, not in what
 * order: the report then lists them by their place in the files.
 */
export function reportedLength(outcomes: Outcome[], has: boolean[], iterating: boolean): number {
  //@ type k nat
  //@ requires has.length === outcomes.length
  // The report lists the longest run of the first mutants tried that have an outcome, ending at an iteration run's first survivor; this is which it lists, not their order
  //@ ensures \result >= 0 && \result <= has.length
  //@ ensures forall(j: nat, j < \result ==> has[j])
  //@ ensures \result === has.length || !has[\result] || (iterating && \result > 0 && outcomes[\result - 1] === "survived")
  //@ ensures iterating ==> forall(j: nat, j + 1 < \result ==> outcomes[j] !== "survived")
```

**Tests**

<details>
<summary>Scenario: the report stops at the first mutant with no outcome.</summary>

```gherkin
@test @proved @spotReportStopsAtGap
Scenario: the report stops at the first mutant with no outcome.
  Given outcomes for positions 0 and 2 but not 1, in a full run
  When  reportedLength(["killed", "killed", "killed"], [true, false, true], false) runs
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: report skips a gap: refuted</summary>

```gherkin
@test @refuted @refuteReportStopsAtGap
Scenario: report skips a gap: refuted
  Given outcomes for positions 0 and 2 but not 1
  When  reportedLength(["killed", "killed", "killed"], [true, false, true], false) runs
  Then  Lean can't prove it returns 2
```

</details>

<details>
<summary>Scenario: an iteration run's report ends with its first survivor.</summary>

```gherkin
@test @proved @spotReportStopsAfterSurvivor
Scenario: an iteration run's report ends with its first survivor.
  Given killed, survived, killed in an iteration run
  When  reportedLength(["killed", "survived", "killed"], [true, true, true], true) runs
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: report drops the survivor: refuted</summary>

```gherkin
@test @refuted @refuteReportStopsAfterSurvivor
Scenario: report drops the survivor: refuted
  Given killed, survived, killed in an iteration run
  When  reportedLength(["killed", "survived", "killed"], [true, true, true], true) runs
  Then  Lean can't prove it returns 1
```

</details>

<details>
<summary>Scenario: a full run reports past a survivor.</summary>

```gherkin
@test @proved @spotReportFullRun
Scenario: a full run reports past a survivor.
  Given killed, survived, killed in a full run
  When  reportedLength(["killed", "survived", "killed"], [true, true, true], false) runs
  Then  it returns 3
```

</details>

</details>

<details>
<summary>A run is partial exactly when it reports fewer mutants than it planned, and then it names why: a survivor first, then its budget, else its sample</summary>

```mermaid
flowchart LR
  A{"fewer reported than planned?"} -->|"no"| N["none"]
  A -->|"yes"| B{"a survivor?"}
  B -->|"yes"| S["survivor"]
  B -->|"no"| C{"budget spent?"}
  C -->|"yes"| G["budget"]
  C -->|"no"| P["sample"]
```

**Caption:** A partial run names a survivor first, then its budget, else its sample. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal spec**

[`mutate-job-rules.ts:106-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/mutate-job-rules.ts#L106-L115)

```typescript
/**
 * Why a run reported fewer mutants than it planned: its first survivor, its budget, or its sample's size; "none" when it
 * reported them all.
 */
export function stoppedReason(reported: number, planned: number, survivors: number, budgetOut: boolean): StopReason {
  // A run is partial exactly when it reports fewer mutants than it planned, and then it names why: a survivor first, then its budget, else its sample
  //@ ensures reported >= planned ==> \result === "none"
  //@ ensures (reported < planned && survivors > 0) ==> \result === "survivor"
  //@ ensures (reported < planned && survivors <= 0 && budgetOut) ==> \result === "budget"
  //@ ensures (reported < planned && survivors <= 0 && !budgetOut) ==> \result === "sample"
```

**Tests**

<details>
<summary>Scenario: a partial run with a survivor stopped at it, even with its budget spent.</summary>

```gherkin
@test @proved @spotStopSurvivor
Scenario: a partial run with a survivor stopped at it, even with its budget spent.
  Given 2 of 5 reported, 1 survivor, the budget spent
  When  stoppedReason(2, 5, 1, true) runs
  Then  it returns "survivor"
```

</details>

<details>
<summary>Scenario: budget named before survivor: refuted</summary>

```gherkin
@test @refuted @refuteStopSurvivor
Scenario: budget named before survivor: refuted
  Given 2 of 5 reported, 1 survivor, the budget spent
  When  stoppedReason(2, 5, 1, true) runs
  Then  Lean can't prove it returns "budget"
```

</details>

<details>
<summary>Scenario: a partial run with no survivor and its budget spent stopped for the budget.</summary>

```gherkin
@test @proved @spotStopBudget
Scenario: a partial run with no survivor and its budget spent stopped for the budget.
  Given 2 of 5 reported, no survivor, the budget spent
  When  stoppedReason(2, 5, 0, true) runs
  Then  it returns "budget"
```

</details>

<details>
<summary>Scenario: a partial run with no survivor and budget left stopped at its sample's size.</summary>

```gherkin
@test @proved @spotStopSample
Scenario: a partial run with no survivor and budget left stopped at its sample's size.
  Given 2 of 5 reported, no survivor, budget left
  When  stoppedReason(2, 5, 0, false) runs
  Then  it returns "sample"
```

</details>

<details>
<summary>Scenario: a run that reports every mutant it planned didn't stop.</summary>

```gherkin
@test @proved @spotNotStopped
Scenario: a run that reports every mutant it planned didn't stop.
  Given 5 of 5 reported, 1 survivor, the budget spent
  When  stoppedReason(5, 5, 1, true) runs
  Then  it returns "none"
```

</details>

</details>

<details>
<summary>A tree works exactly while its worker prepares or checks a mutant in it, and the reruns use tree 1 only once every worker has stopped, so no two checks ever share a tree</summary>

```mermaid
flowchart LR
  A["worker w idle"] --> B["refresh tree-w, write the mutant"]
  B --> C["check runs in tree-w"]
  C --> D["settled: tree-w free"]
  D --> A
  E["every worker done"] --> F["reruns in tree-1"]
```

**Caption:** Each tree has one worker, which refreshes it only between its own checks; reruns use tree 1 after every worker ends. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal model**

[`SpecQualityJobsSpec.tla:39-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L39-L44)

```tla
\* A worker refreshes its tree only while no check of its runs there, and the reruns wait for every worker to stop
RefreshesOnlyFree == \A w \in Workers : Starts(w) => ~treeWork[w]
RerunsAfterWorkers == phase \in {"rerun", "report", "done"} => \A w \in Workers : wst[w] = "done" /\ ~treeWork[w]
TreeWorksWhileUsed == \A w \in Workers : treeWork[w] <=> wst[w] \in {"prep", "running"}
\* A tree works exactly while its worker prepares or checks a mutant in it, and the reruns use tree 1 only once every worker has stopped, so no two checks ever share a tree
TreeFreeBeforeRefresh == [][RefreshesOnlyFree]_vars /\ []RerunsAfterWorkers /\ []TreeWorksWhileUsed
```

**Tests**

<details>
<summary>Scenario: TLC checks TreeFreeBeforeRefresh over every behavior of the five configurations</summary>

```gherkin
@test @checked @TreeFreeBeforeRefresh
Scenario: TLC checks TreeFreeBeforeRefresh over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  TreeFreeBeforeRefresh holds in every behavior
```

</details>

<details>
<summary>Scenario: RefreshesOnlyFree rejects a broken behavior (refreshWhileChecking): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullRefreshWhileChecking
Scenario: RefreshesOnlyFree rejects a broken behavior (refreshWhileChecking): refuted
  Given the fixed behavior refreshWhileChecking of SpecQualityJobsBad.tla
  When  TLC checks RefreshesOnlyFree on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: TreeWorksWhileUsed rejects a broken behavior (treeIdleWhilePreparing): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullTreeIdleWhilePreparing
Scenario: TreeWorksWhileUsed rejects a broken behavior (treeIdleWhilePreparing): refuted
  Given the fixed behavior treeIdleWhilePreparing of SpecQualityJobsBad.tla
  When  TLC checks TreeWorksWhileUsed on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: RerunsAfterWorkers rejects a broken behavior (rerunBeforeWorkersEnd): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullRerunBeforeWorkersEnd
Scenario: RerunsAfterWorkers rejects a broken behavior (rerunBeforeWorkersEnd): refuted
  Given the fixed behavior rerunBeforeWorkersEnd of SpecQualityJobsBad.tla
  When  TLC checks RerunsAfterWorkers on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

Still open: A process a check leaves running outside its process group after its leader exits is outside the model.

</details>

<details>
<summary>Each mutant starts at most once, none after a published survivor before it, the budget or a cancel; no check starts once a signal for it fired; no rerun begins after either</summary>

```mermaid
flowchart LR
  A["survivor at p, cached"] --> B["stopAt = p, published"]
  B --> C["later running checks stopped"]
  B --> D["no worker takes a later mutant"]
```

**Caption:** A survivor's stop reaches every later running check once its outcome is cached; no mutant starts twice or past a limit. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal model**

[`SpecQualityJobsSpec.tla:46-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L46-L57)

```tla
\* In each step, a worker starts only a mutant not yet started, before the stop, the budget and a cancel; a check, only before its stop, the budget and a cancel; a rerun, before the last two
StartsWithinLimits ==
    /\ \A w \in Workers :
        /\ Starts(w) => (wpos'[w] \notin started /\ wpos'[w] < stopAt /\ ~timeUp /\ ~cancelled)
        /\ ChecksStart(w) => (~stop[w] /\ ~timeUp /\ ~cancelled)
    /\ (~rerunning /\ rerunning') => (~timeUp /\ ~cancelled)
\* Each mutant starts at most once, none after a published survivor before it, the budget or a cancel; no check starts once a signal for it fired; no rerun begins after either
StartsOnceWithinLimits == [][StartsWithinLimits]_vars

\* A survivor's published stop reaches every worker then preparing or checking a later mutant
StopReachesLater == stopAt' # stopAt => \A w \in Workers : (wst'[w] \in {"prep", "running"} /\ wpos'[w] > stopAt') => stop'[w]
SurvivorStopsLaterMutants == [][StopReachesLater]_vars
```

**Tests**

<details>
<summary>Scenario: TLC checks StartsOnceWithinLimits over every behavior of the five configurations</summary>

```gherkin
@test @checked @StartsOnceWithinLimits
Scenario: TLC checks StartsOnceWithinLimits over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  StartsOnceWithinLimits holds in every step of every behavior
```

</details>

<details>
<summary>Scenario: TLC checks SurvivorStopsLaterMutants over every behavior of the five configurations</summary>

```gherkin
@test @checked @SurvivorStopsLaterMutants
Scenario: TLC checks SurvivorStopsLaterMutants over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  SurvivorStopsLaterMutants holds in every step of every behavior
```

</details>

<details>
<summary>Scenario: an iteration run's survivor stops the later check still running</summary>

```gherkin
@test @checked @SpotSurvivorStopsLaterCheck
Scenario: an iteration run's survivor stops the later check still running
  Given an iteration run of three mutants on two workers, with a budget; the third mutant's check never ends on its own
  When  the second mutant survives
  Then  the report lists killed, survived
```

</details>

<details>
<summary>Scenario: an iteration run reports past its survivor: refuted</summary>

```gherkin
@test @refuted @RefutedIteratingReportsPastSurvivor
Scenario: an iteration run reports past its survivor: refuted
  Given an iteration run of three mutants on two workers, with a budget
  When  the second mutant survives
  Then  TLC refutes that the report lists three mutants
```

</details>

<details>
<summary>Scenario: StartsWithinLimits rejects a broken behavior (startsTwice): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullStartsTwice
Scenario: StartsWithinLimits rejects a broken behavior (startsTwice): refuted
  Given the fixed behavior startsTwice of SpecQualityJobsBad.tla
  When  TLC checks StartsWithinLimits on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: StartsWithinLimits rejects a broken behavior (startAfterCancel): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullStartAfterCancel
Scenario: StartsWithinLimits rejects a broken behavior (startAfterCancel): refuted
  Given the fixed behavior startAfterCancel of SpecQualityJobsBad.tla
  When  TLC checks StartsWithinLimits on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: StartsWithinLimits rejects a broken behavior (checkAfterStop): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullCheckAfterStop
Scenario: StartsWithinLimits rejects a broken behavior (checkAfterStop): refuted
  Given the fixed behavior checkAfterStop of SpecQualityJobsBad.tla
  When  TLC checks StartsWithinLimits on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: StartsWithinLimits rejects a broken behavior (startsAtSurvivor): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullStartsAtSurvivor
Scenario: StartsWithinLimits rejects a broken behavior (startsAtSurvivor): refuted
  Given the fixed behavior startsAtSurvivor of SpecQualityJobsBad.tla
  When  TLC checks StartsWithinLimits on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: StartsWithinLimits rejects a broken behavior (rerunAfterCancel): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullRerunAfterCancel
Scenario: StartsWithinLimits rejects a broken behavior (rerunAfterCancel): refuted
  Given the fixed behavior rerunAfterCancel of SpecQualityJobsBad.tla
  When  TLC checks StartsWithinLimits on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: StartsWithinLimits rejects a broken behavior (rerunAfterBudget): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullRerunAfterBudget
Scenario: StartsWithinLimits rejects a broken behavior (rerunAfterBudget): refuted
  Given the fixed behavior rerunAfterBudget of SpecQualityJobsBad.tla
  When  TLC checks StartsWithinLimits on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: StopReachesLater rejects a broken behavior (survivorMissesLater): refuted</summary>

```gherkin
@test @refuted @RefutedSpecIteratingSurvivorMissesLater
Scenario: StopReachesLater rejects a broken behavior (survivorMissesLater): refuted
  Given the fixed behavior survivorMissesLater of SpecQualityJobsBad.tla
  When  TLC checks StopReachesLater on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: the trace replay: 100 generated mutate runs and 13 edge cases, each with a check that logs its starts, SIGINT, budgets, samples and a reused cache, each taken by the model</summary>

```gherkin
@integration @passed
Scenario: the trace replay: 100 generated mutate runs and 13 edge cases, each with a check that logs its starts, SIGINT, budgets, samples and a reused cache, each taken by the model
  Given the real `pdd-kit tool lemmascript mutate` on a TypeScript file, with a check that ends as each trace's plan says
  When  pdd-kit tool tla differential replays each run's starts and end into TLC
  Then  0 disagreements, with every line of the scheduling from runMutant to the report's write executed
```

</details>

</details>

<details>
<summary>A recorded outcome changes only in the alone-rerun loop, for the mutant it is at, and only from a timeout or an abnormal end: to its rerun's outcome, or to none once the budget ran out</summary>

```mermaid
flowchart LR
  A["timeout or error, W > 1"] --> B{"budget left?"}
  B -->|"yes"| C["rerun alone: new outcome"]
  B -->|"no"| D["no outcome: the report stops before it"]
  E["killed, survived, unviable"] --> F["kept"]
```

**Caption:** Only the alone-rerun loop changes an outcome, and only an unsettled one: to its rerun's outcome, or to none when the budget is spent. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal model**

[`SpecQualityJobsSpec.tla:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L59-L66)

```tla
\* In each step, an outcome changes only in a rerun of a run of more than one worker, at the loop's mutant, from one not settled, and to none only once the budget ran out
OnlyRerunChanges ==
    \A p \in Positions : (results[p] # "none" /\ results'[p] # results[p]) =>
        /\ phase = "rerun" /\ W > 1 /\ results[p] \notin Settled
        /\ rerunI <= Len(rerunList) /\ p = rerunList[rerunI]
        /\ results'[p] = "none" => timeUp
\* A recorded outcome changes only in the alone-rerun loop, for the mutant it is at, and only from a timeout or an abnormal end: to its rerun's outcome, or to none once the budget ran out
OutcomesKeptButUnsettled == [][OnlyRerunChanges]_vars
```

**Tests**

<details>
<summary>Scenario: TLC checks OutcomesKeptButUnsettled over every behavior of the five configurations</summary>

```gherkin
@test @checked @OutcomesKeptButUnsettled
Scenario: TLC checks OutcomesKeptButUnsettled over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  OutcomesKeptButUnsettled holds in every step of every behavior
```

</details>

<details>
<summary>Scenario: a mutant that timed out beside others and is killed alone is reported killed</summary>

```gherkin
@test @checked @SpotTimeoutRunsAgainAlone
Scenario: a mutant that timed out beside others and is killed alone is reported killed
  Given a full run of three mutants on two workers; the first mutant times out beside the others and is killed alone
  When  the run ends
  Then  the report lists killed, killed, killed
```

</details>

<details>
<summary>Scenario: the timeout is kept: refuted</summary>

```gherkin
@test @refuted @RefutedFullKeepsTimeout
Scenario: the timeout is kept: refuted
  Given a full run of three mutants on two workers; the first mutant times out beside the others and is killed alone
  When  the run ends
  Then  TLC refutes that the report lists timeout, killed, killed
```

</details>

<details>
<summary>Scenario: a mutant that ends abnormally alone too keeps its error</summary>

```gherkin
@test @checked @SpotErrorAloneKept
Scenario: a mutant that ends abnormally alone too keeps its error
  Given a full run of three mutants on two workers; the first mutant ends abnormally beside the others and alone
  When  the run ends
  Then  the report lists error, killed, killed
```

</details>

<details>
<summary>Scenario: a rerun the budget cuts leaves its mutant with no outcome</summary>

```gherkin
@test @checked @SpotBudgetCutsRerun
Scenario: a rerun the budget cuts leaves its mutant with no outcome
  Given an iteration run of three mutants on two workers, with a budget; the first mutant times out, and its rerun never ends on its own
  When  the budget runs out during the rerun
  Then  the report lists no mutant
```

</details>

<details>
<summary>Scenario: the cut rerun's timeout is kept: refuted</summary>

```gherkin
@test @refuted @RefutedIteratingBudgetKeepsTimeout
Scenario: the cut rerun's timeout is kept: refuted
  Given an iteration run of three mutants on two workers, with a budget; the first mutant's rerun is cut by the budget
  When  the run ends
  Then  TLC refutes that the report lists timeout, killed, killed
```

</details>

<details>
<summary>Scenario: with one worker a timeout is final</summary>

```gherkin
@test @checked @SpotAloneTimeoutKept
Scenario: with one worker a timeout is final
  Given a full run of three mutants on one worker; the first times out
  When  the run ends
  Then  the report lists timeout, killed, killed
```

</details>

<details>
<summary>Scenario: one worker reruns the timeout: refuted</summary>

```gherkin
@test @refuted @RefutedOneRerunsTimeout
Scenario: one worker reruns the timeout: refuted
  Given a full run of three mutants on one worker; the first times out
  When  the run ends
  Then  TLC refutes that the report lists error, killed, killed
```

</details>

<details>
<summary>Scenario: OnlyRerunChanges rejects a broken behavior (lastOutcomeChanged): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullLastOutcomeChanged
Scenario: OnlyRerunChanges rejects a broken behavior (lastOutcomeChanged): refuted
  Given the fixed behavior lastOutcomeChanged of SpecQualityJobsBad.tla
  When  TLC checks OnlyRerunChanges on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OnlyRerunChanges rejects a broken behavior (settledRerun): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullSettledRerun
Scenario: OnlyRerunChanges rejects a broken behavior (settledRerun): refuted
  Given the fixed behavior settledRerun of SpecQualityJobsBad.tla
  When  TLC checks OnlyRerunChanges on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OnlyRerunChanges rejects a broken behavior (otherThanCurrent): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullOtherThanCurrent
Scenario: OnlyRerunChanges rejects a broken behavior (otherThanCurrent): refuted
  Given the fixed behavior otherThanCurrent of SpecQualityJobsBad.tla
  When  TLC checks OnlyRerunChanges on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OnlyRerunChanges rejects a broken behavior (droppedWithBudgetLeft): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullDroppedWithBudgetLeft
Scenario: OnlyRerunChanges rejects a broken behavior (droppedWithBudgetLeft): refuted
  Given the fixed behavior droppedWithBudgetLeft of SpecQualityJobsBad.tla
  When  TLC checks OnlyRerunChanges on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: OnlyRerunChanges rejects a broken behavior (oneWorkerReruns): refuted</summary>

```gherkin
@test @refuted @RefutedSpecOneWorkerReruns
Scenario: OnlyRerunChanges rejects a broken behavior (oneWorkerReruns): refuted
  Given the fixed behavior oneWorkerReruns of SpecQualityJobsBad.tla
  When  TLC checks OnlyRerunChanges on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

</details>

<details>
<summary>The report lists the first mutants tried, each with its outcome, up to the first with none, the last mutant, or an iteration run's first survivor</summary>

```mermaid
flowchart LR
  A["outcomes in the order tried"] --> B["longest prefix with outcomes"]
  B --> C["iterating: cut after the first survivor"]
  C --> D["listed by place in the files"]
```

**Caption:** The report is the longest prefix with outcomes, cut after an iteration run's first survivor, then ordered by place. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal model**

[`SpecQualityJobsSpec.tla:68-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L68-L76)

```tla
\* The report lists the first mutants tried, each with its outcome, up to the first with none, the last mutant, or an iteration run's first survivor
ReportListsTheOrderedPrefix ==
    phase = "done" =>
        /\ Len(report) <= N
        /\ \A i \in 1..Len(report) : report[i] # "none" /\ report[i] = results[i - 1]
        /\ Iterating => \A i \in 1..(Len(report) - 1) : report[i] # "survived"
        /\ \/ Len(report) = N
           \/ results[Len(report)] = "none"
           \/ Iterating /\ Len(report) > 0 /\ report[Len(report)] = "survived"
```

**Tests**

<details>
<summary>Scenario: TLC checks ReportListsTheOrderedPrefix over every behavior of the five configurations</summary>

```gherkin
@test @checked @ReportListsTheOrderedPrefix
Scenario: TLC checks ReportListsTheOrderedPrefix over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  ReportListsTheOrderedPrefix holds in every reachable state
```

</details>

<details>
<summary>Scenario: a full run with every mutant killed reports all three</summary>

```gherkin
@test @checked @SpotAllKilledReported
Scenario: a full run with every mutant killed reports all three
  Given a full run of three mutants on two workers; every check exits 1
  When  the run ends
  Then  the report lists killed, killed, killed
```

</details>

<details>
<summary>Scenario: a full run reports past a survivor</summary>

```gherkin
@test @checked @SpotFullRunReportsPastSurvivor
Scenario: a full run reports past a survivor
  Given a full run of three mutants on two workers; the second mutant survives
  When  the run ends
  Then  the report lists killed, survived, killed
```

</details>

<details>
<summary>Scenario: a full run stops at its survivor: refuted</summary>

```gherkin
@test @refuted @RefutedFullStopsAtSurvivor
Scenario: a full run stops at its survivor: refuted
  Given a full run of three mutants on two workers; the second mutant survives
  When  the run ends
  Then  TLC refutes that the report lists killed, survived
```

</details>

<details>
<summary>Scenario: a budget that stops the first mutant's check leaves an empty report</summary>

```gherkin
@test @checked @SpotBudgetLeavesNoOutcome
Scenario: a budget that stops the first mutant's check leaves an empty report
  Given an iteration run of three mutants on two workers, with a budget; the first mutant's check never ends on its own
  When  the budget runs out while it runs
  Then  the report lists no mutant
```

</details>

<details>
<summary>Scenario: the report lists the later mutants: refuted</summary>

```gherkin
@test @refuted @RefutedIteratingBudgetKeepsLater
Scenario: the report lists the later mutants: refuted
  Given an iteration run of three mutants on two workers, with a budget; the budget stops the first mutant's check
  When  the run ends
  Then  TLC refutes that the report lists any mutant
```

</details>

<details>
<summary>Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportDiffers): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullReportDiffers
Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportDiffers): refuted
  Given the fixed behavior reportDiffers of SpecQualityJobsBad.tla
  When  TLC checks ReportListsTheOrderedPrefix on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportListsNone): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullReportListsNone
Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportListsNone): refuted
  Given the fixed behavior reportListsNone of SpecQualityJobsBad.tla
  When  TLC checks ReportListsTheOrderedPrefix on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportShort): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullReportShort
Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportShort): refuted
  Given the fixed behavior reportShort of SpecQualityJobsBad.tla
  When  TLC checks ReportListsTheOrderedPrefix on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportPastSurvivor): refuted</summary>

```gherkin
@test @refuted @RefutedSpecIteratingReportPastSurvivor
Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (reportPastSurvivor): refuted
  Given the fixed behavior reportPastSurvivor of SpecQualityJobsBad.tla
  When  TLC checks ReportListsTheOrderedPrefix on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (iterationReportEmpty): refuted</summary>

```gherkin
@test @refuted @RefutedSpecIteratingReportEmpty
Scenario: ReportListsTheOrderedPrefix rejects a broken behavior (iterationReportEmpty): refuted
  Given the fixed behavior iterationReportEmpty of SpecQualityJobsBad.tla
  When  TLC checks ReportListsTheOrderedPrefix on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: the trace replay: 100 generated mutate runs and 13 edge cases, each with a check that logs its starts, SIGINT, budgets, samples and a reused cache, each taken by the model</summary>

```gherkin
@integration @passed
Scenario: the trace replay: 100 generated mutate runs and 13 edge cases, each with a check that logs its starts, SIGINT, budgets, samples and a reused cache, each taken by the model
  Given the real `pdd-kit tool lemmascript mutate` on a TypeScript file, with a check that ends as each trace's plan says
  When  pdd-kit tool tla differential replays each run's starts and end into TLC
  Then  0 disagreements, with every line of the scheduling from runMutant to the report's write executed
```

</details>

Still open: The written report lists the mutants by their place in the files (spec-quality-tools.ts sorts them by site); the model covers which it lists, not that order.

</details>

<details>
<summary>A run the caller cancels before its last look fails and writes no report, even when no check was running to reject</summary>

```mermaid
flowchart LR
  A["checks and reruns end"] --> B{"cancelled? (the last look)"}
  B -->|"yes"| C["run fails, no report"]
  B -->|"no"| D["report written"]
  E["cancel while a check runs"] --> C
```

**Caption:** A run cancelled before its last look fails with no report, whether or not a check was running. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal model**

[`SpecQualityJobsSpec.tla:78-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L78-L82)

```tla
\* A run fails only when the caller cancelled it, and then writes no report
FailsOnlyWhenCancelled == phase = "failed" => cancelled /\ report = <<>>

\* A run the caller cancels before its last look fails and writes no report, even when no check was running to reject
CancelledRunWritesNoReport == [](cancelled /\ phase \in {"parallel", "rerun"} => [](phase # "done"))
```

**Tests**

<details>
<summary>Scenario: TLC checks FailsOnlyWhenCancelled over every behavior of the five configurations</summary>

```gherkin
@test @checked @FailsOnlyWhenCancelled
Scenario: TLC checks FailsOnlyWhenCancelled over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  FailsOnlyWhenCancelled holds in every reachable state
```

</details>

<details>
<summary>Scenario: TLC checks CancelledRunWritesNoReport over every behavior of the five configurations</summary>

```gherkin
@test @checked @CancelledRunWritesNoReport
Scenario: TLC checks CancelledRunWritesNoReport over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  CancelledRunWritesNoReport holds in every behavior
```

</details>

<details>
<summary>Scenario: a cancel while a check runs fails the run with no report</summary>

```gherkin
@test @checked @SpotCancelWhileCheckingFails
Scenario: a cancel while a check runs fails the run with no report
  Given a full run of three mutants on two workers; the first mutant's check never ends on its own
  When  the caller cancels while it runs
  Then  the run fails and writes no report
```

</details>

<details>
<summary>Scenario: the cancelled run reports a mutant: refuted</summary>

```gherkin
@test @refuted @RefutedFullCancelledCheckReported
Scenario: the cancelled run reports a mutant: refuted
  Given a full run of three mutants on two workers; the caller cancels while the first check runs
  When  the run ends
  Then  TLC refutes that the report lists any mutant
```

</details>

<details>
<summary>Scenario: a cancel while no check runs, as the last outcome is cached, fails the run with no report</summary>

```gherkin
@test @checked @SpotCancelBetweenChecksFails
Scenario: a cancel while no check runs, as the last outcome is cached, fails the run with no report
  Given a full run of three mutants on two workers; every check exits 1
  When  the caller cancels while the last outcome is written to the cache
  Then  the run fails and writes no report
```

</details>

<details>
<summary>Scenario: the run cancelled between checks writes its report: refuted</summary>

```gherkin
@test @refuted @RefutedFullCancelledRunReports
Scenario: the run cancelled between checks writes its report: refuted
  Given a full run of three mutants on two workers; the caller cancels while the last outcome is cached
  When  the run ends
  Then  TLC refutes that the run writes a report
```

</details>

<details>
<summary>Scenario: a cancel once every worker's loop has returned, before the first rerun, fails the run with no rerun begun</summary>

```gherkin
@test @checked @SpotCancelBeforeRerunFails
Scenario: a cancel once every worker's loop has returned, before the first rerun, fails the run with no rerun begun
  Given a full run of three mutants on two workers; the first mutant times out beside the others
  When  the caller cancels once every worker's loop has returned, before the first rerun begins
  Then  the run fails, writes no report, and no rerun begins
```

</details>

<details>
<summary>Scenario: a rerun begins after the cancel: refuted</summary>

```gherkin
@test @refuted @RefutedFullRerunAfterCancel
Scenario: a rerun begins after the cancel: refuted
  Given a full run of three mutants on two workers; the caller cancels before the first rerun begins
  When  the run ends
  Then  TLC refutes that a rerun begins
```

</details>

<details>
<summary>Scenario: FailsOnlyWhenCancelled rejects a broken behavior (failedWithReport): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullFailedWithReport
Scenario: FailsOnlyWhenCancelled rejects a broken behavior (failedWithReport): refuted
  Given the fixed behavior failedWithReport of SpecQualityJobsBad.tla
  When  TLC checks FailsOnlyWhenCancelled on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: FailsOnlyWhenCancelled rejects a broken behavior (failedUncancelled): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullFailedUncancelled
Scenario: FailsOnlyWhenCancelled rejects a broken behavior (failedUncancelled): refuted
  Given the fixed behavior failedUncancelled of SpecQualityJobsBad.tla
  When  TLC checks FailsOnlyWhenCancelled on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: CancelledRunWritesNoReport rejects a broken behavior (cancelledReports): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullCancelledReports
Scenario: CancelledRunWritesNoReport rejects a broken behavior (cancelledReports): refuted
  Given the fixed behavior cancelledReports of SpecQualityJobsBad.tla
  When  TLC checks CancelledRunWritesNoReport on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

Still open: A cancel after the run's last look, while it writes its report, leaves the report to be written; pdd-kit still exits with the signal's status. A failed copy, cache or report write rejects the run too, which the model leaves out.

</details>

<details>
<summary>Every run ends, by writing its report or failing, and a failed one leaves no worker working in a tree and no rerun under way</summary>

```mermaid
flowchart LR
  A["parallel"] --> B["reruns, last look"]
  B --> C["report"]
  A -.->|"cancel"| F["failed"]
  B -.->|"cancel"| F
  F --> G["every worker done, no tree in use"]
```

**Caption:** Every run writes its report or fails, and a failed run's workers all stop and leave their trees. Value domain: exit codes are whole numbers from 0 to 2^32 - 1, --jobs at least 1, counts and positions whole numbers from 0, and stopAt Infinity until an iteration run has a survivor, when takesNext's stopping is false and it reads no stopAt; packages/core/test/mutate-job-rules-domain.test.ts checks each rule at those edges against the inline code it replaced. The committed test: [`mutate-job-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/mutate-job-rules-domain.test.ts#L1-L62).

**Formal model**

[`SpecQualityJobsSpec.tla:84-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L84-L88)

```tla
\* Every run ends, by writing its report or failing, and a failed one leaves no worker working in a tree and no rerun under way
RunEnds ==
    /\ <>(phase \in {"done", "failed"})
    /\ phase = "failed" ~> (\A w \in Workers : wst[w] = "done" /\ ~treeWork[w]) /\ ~rerunning
=============================================================================
```

**Tests**

<details>
<summary>Scenario: TLC checks RunEnds over every behavior of the five configurations</summary>

```gherkin
@test @checked @RunEnds
Scenario: TLC checks RunEnds over every behavior of the five configurations
  Given any interleaving of the workers' steps, the budget's timer and the caller's cancel
  When  TLC explores every reachable state of the five MCSpecQualityJobs configurations (one to three workers, full and iteration runs, budgets, a cached killed or survived mutant)
  Then  RunEnds holds in every fair behavior
```

</details>

<details>
<summary>Scenario: RunEnds rejects a broken behavior (failedWorkerStays): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullFailedWorkerStays
Scenario: RunEnds rejects a broken behavior (failedWorkerStays): refuted
  Given the fixed behavior failedWorkerStays of SpecQualityJobsBad.tla
  When  TLC checks RunEnds on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: RunEnds rejects a broken behavior (neverEnds): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullNeverEnds
Scenario: RunEnds rejects a broken behavior (neverEnds): refuted
  Given the fixed behavior neverEnds of SpecQualityJobsBad.tla
  When  TLC checks RunEnds on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: RunEnds rejects a broken behavior (failedRerunStays): refuted</summary>

```gherkin
@test @refuted @RefutedSpecFullFailedRerunStays
Scenario: RunEnds rejects a broken behavior (failedRerunStays): refuted
  Given the fixed behavior failedRerunStays of SpecQualityJobsBad.tla
  When  TLC checks RunEnds on it (BadSpec)
  Then  TLC gives a counterexample
```

</details>

<details>
<summary>Scenario: every property of SpecQualityJobsSpec accepts the good behaviors</summary>

```gherkin
@test @checked @SpotSpecAcceptsGood
Scenario: every property of SpecQualityJobsSpec accepts the good behaviors
  Given five good behaviors: a full run, a timeout fixed alone, a rerun the budget cut, a cancelled run, an iteration run stopped at its survivor
  When  TLC checks every property on them (BadSpec)
  Then  each holds
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
