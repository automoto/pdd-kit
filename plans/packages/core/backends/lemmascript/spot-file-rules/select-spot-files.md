Status: draft

# `selectSpotFiles` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `TypeScript`, `LemmaScript`, `test selection`, `Lean` |

# Summary

- **What it does:** Selects paths for the check of wrong claims from the file information the caller supplies.
- **Entrypoints:**
  - `selectSpotFiles`: Selects paths for the check of wrong claims from the file information the caller supplies.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md) · [Proof strategy](../../../../../../research/packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/lemmascript/spot-file-rules.ts)

[LemmaScript test file selection scope and limits](../../../../../../research/test-selection.md)

**Conditions and security:** Select present unit paths and eligible neighboring tests once, including negative-only files.

Related operations: [`LemmaScript check and prove`](../generate-and-build.md), [`CI source check`](../../../../../.github/scripts/unit-sources/unchecked-sources.md), [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

[Review: LemmaScript test file selection](../../../../../../research/test-selection.md#intent-review).

# Entrypoints

## 1. [`selectSpotFiles`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L15-L56)

- **Description:** Selects paths for the check of wrong claims from the file information the caller supplies.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`spot-file-rules.ts:15-24`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L15-L24)

```typescript
export function selectSpotFiles(found: Found[]): string[] {
  //@ type i nat
  //@ type j nat
  // Every unit file that is there is read, and so is each beside file that holds a SPOT marker and isn't a unit file
  //@ ensures forall(x: nat, x < found.length && found[x].present ==> exists(k: nat, k < \result.length && \result[k] === found[x].file))
  //@ ensures forall(x: nat, x < found.length && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) ==> exists(k: nat, k < \result.length && \result[k] === found[x].beside))
  // Nothing else is read: each file read is a unit file that is there, or a beside file that holds a marker and isn't a unit file
  //@ ensures forall(k: nat, k < \result.length ==> exists(x: nat, x < found.length && ((found[x].present && \result[k] === found[x].file) || (found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) && \result[k] === found[x].beside))))
  // Each file is read once
  //@ ensures forall(a: nat, a < \result.length ==> forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
```

</details>

### Invariants

<details>
<summary>Every unit file that is there is read, and so is each beside file that holds a SPOT marker and isn't a unit file</summary>

```mermaid
flowchart LR
    unit["a.ts: present"] --> selected["Select a.ts"]
    beside["a.test.ts: marked"] --> listed{"Listed as a unit?"}
    listed -- No --> include["Select a.test.ts"]
    listed -- Yes --> other["Use its unit record"]
```

**Caption:** The caller lists only a.ts as a unit. A marker for a wrong claim suffices to include a.test.ts.

**Formal spec**

[`spot-file-rules.ts:15-24`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L15-L24)

```typescript
export function selectSpotFiles(found: Found[]): string[] {
  //@ type i nat
  //@ type j nat
  // Every unit file that is there is read, and so is each beside file that holds a SPOT marker and isn't a unit file
  //@ ensures forall(x: nat, x < found.length && found[x].present ==> exists(k: nat, k < \result.length && \result[k] === found[x].file))
  //@ ensures forall(x: nat, x < found.length && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) ==> exists(k: nat, k < \result.length && \result[k] === found[x].beside))
  //@ ensures forall(k: nat, k < \result.length ==> exists(x: nat, x < found.length && ((found[x].present && \result[k] === found[x].file) || (found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) && \result[k] === found[x].beside))))
  //@ ensures forall(a: nat, a < \result.length ==> forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
```

**Tests**

<details>
<summary>Scenario: a marked beside file qualifies</summary>

```gherkin
@test @proved @spotRefutesOnly
Scenario: a marked beside file qualifies
  Given a.ts is the only unit and is present
  And the caller marks a.test.ts
  When selectSpotFiles selects paths
  Then the result contains a.test.ts
```

</details>

<details>
<summary>Scenario: a present unit qualifies without a marked beside file</summary>

```gherkin
@test @proved @spotUnitThere
Scenario: a present unit qualifies without a marked beside file
  Given a.ts is present and a.test.ts is unmarked
  When selectSpotFiles selects paths for that unit
  Then the result contains a.ts
```

</details>

<details>
<summary>Scenario: the marked beside file cannot be absent</summary>

```gherkin
@test @refuted @refuteRefutesOnly
Scenario: the marked beside file cannot be absent
  Given a.ts is the only unit and is present
  And the caller marks a.test.ts
  When a test claims that the result omits a.test.ts
  Then LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Nothing else is read: each file read is a unit file that is there, or a beside file that holds a marker and isn't a unit file</summary>

```mermaid
flowchart LR
    path["a.test.ts: marked beside a.ts"] --> listed{"Also a unit?"}
    listed -- Yes --> present{"Present as a unit?"}
    present -- No --> exclude["Omit a.test.ts"]
    present -- Yes --> include["Select a.test.ts"]
    listed -- No --> include
```

**Caption:** Listing a.test.ts as a missing unit excludes it even when another record marks it.

**Formal spec**

[`spot-file-rules.ts:15-24`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L15-L24)

```typescript
export function selectSpotFiles(found: Found[]): string[] {
  //@ type i nat
  //@ type j nat
  //@ ensures forall(x: nat, x < found.length && found[x].present ==> exists(k: nat, k < \result.length && \result[k] === found[x].file))
  //@ ensures forall(x: nat, x < found.length && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) ==> exists(k: nat, k < \result.length && \result[k] === found[x].beside))
  // Nothing else is read: each file read is a unit file that is there, or a beside file that holds a marker and isn't a unit file
  //@ ensures forall(k: nat, k < \result.length ==> exists(x: nat, x < found.length && ((found[x].present && \result[k] === found[x].file) || (found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) && \result[k] === found[x].beside))))
  //@ ensures forall(a: nat, a < \result.length ==> forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
```

**Tests**

<details>
<summary>Scenario: an unmarked beside file does not qualify</summary>

```gherkin
@test @proved @spotUnmarked
Scenario: an unmarked beside file does not qualify
  Given a.ts is the only unit and is present
  And a.test.ts is unmarked
  When selectSpotFiles selects paths
  Then the result excludes a.test.ts
```

</details>

<details>
<summary>Scenario: a missing unit does not qualify</summary>

```gherkin
@test @proved @spotUnitMissing
Scenario: a missing unit does not qualify
  Given a.ts is the only unit and is missing
  And a.test.ts is unmarked
  When selectSpotFiles selects paths
  Then the result excludes a.ts
```

</details>

<details>
<summary>Scenario: a missing unit takes precedence over a marker</summary>

```gherkin
@test @proved @spotBesideListed
Scenario: a missing unit takes precedence over a marker
  Given a.ts is present with a.test.ts marked
  And the caller also lists a.test.ts as missing with a.test.test.ts unmarked
  When selectSpotFiles selects paths for these two records
  Then the result excludes a.test.ts
```

</details>

<details>
<summary>Scenario: an unmarked beside file cannot enter the result</summary>

```gherkin
@test @refuted @refuteUnmarked
Scenario: an unmarked beside file cannot enter the result
  Given a.ts is the only unit and is present with a.test.ts unmarked
  When a test claims the result contains a.test.ts
  Then LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the missing unit cannot enter the result</summary>

```gherkin
@test @refuted @refuteUnitMissing
Scenario: the missing unit cannot enter the result
  Given a.ts is the only unit and is missing with a.test.ts unmarked
  When a test claims the result contains a.ts
  Then LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a marker cannot restore a missing unit</summary>

```gherkin
@test @refuted @refuteBesideListed
Scenario: a marker cannot restore a missing unit
  Given a.ts is present with a.test.ts marked
  And the caller also lists a.test.ts as missing with a.test.test.ts unmarked
  When a test claims that these two records select a.test.ts
  Then LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Each file is read once</summary>

```mermaid
flowchart LR
    a["a.ts"] --> shared["a.test.ts: marked"]
    b["a.mts"] --> shared
    shared --> result["One a.test.ts entry"]
```

**Caption:** Two unit records name a.test.ts. Its path occurs once in the result, regardless of the number of disk reads.

**Formal spec**

[`spot-file-rules.ts:15-24`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L15-L24)

```typescript
export function selectSpotFiles(found: Found[]): string[] {
  //@ type i nat
  //@ type j nat
  //@ ensures forall(x: nat, x < found.length && found[x].present ==> exists(k: nat, k < \result.length && \result[k] === found[x].file))
  //@ ensures forall(x: nat, x < found.length && found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) ==> exists(k: nat, k < \result.length && \result[k] === found[x].beside))
  //@ ensures forall(k: nat, k < \result.length ==> exists(x: nat, x < found.length && ((found[x].present && \result[k] === found[x].file) || (found[x].marked && forall(m: nat, m < found.length ==> found[m].file !== found[x].beside) && \result[k] === found[x].beside))))
  // Each file is read once
  //@ ensures forall(a: nat, a < \result.length ==> forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
```

**Tests**

<details>
<summary>Scenario: two units share one marked beside file</summary>

```gherkin
@test @proved @spotSharedBeside
Scenario: two units share one marked beside file
  Given a.ts and a.mts are present
  And both records mark a.test.ts
  When selectSpotFiles selects paths
  Then no two positions contain the same path
```

</details>

<details>
<summary>Scenario: a shared beside file cannot cause duplicate paths</summary>

```gherkin
@test @refuted @refuteSharedBeside
Scenario: a shared beside file cannot cause duplicate paths
  Given a.ts and a.mts are present and both records mark a.test.ts
  When a test claims some path occurs at two different positions
  Then LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The running selector lists present units first, then eligible beside files, in first qualifying order within each group</summary>

```mermaid
flowchart LR
    inputs["a.ts and a.mts share a.test.ts"] --> units["a.ts, a.mts"] --> complete["a.ts, a.mts, a.test.ts"]
```

**Caption:** Node returns the two unit paths before a.test.ts. The four clauses also permit other orders.

**Tests**

<details>
<summary>Scenario: the running examples return the expected lists</summary>

```gherkin
@unit @passed
Scenario: the running examples return the expected lists
  Given the six examples for a.ts
  When Node runs the examples and compares whole lists
  Then the marked example returns a.ts followed by a.test.ts
  And the shared example returns a.ts, a.mts, a.test.ts in that order
  And the missing unit alone returns an empty list
  And each remaining example returns only a.ts
```

</details>

<details>
<summary>Scenario: seeded lists keep the previous selection order</summary>

```gherkin
@differential @passed
Scenario: seeded lists keep the previous selection order
  Given 100000 lists of zero to five records from seed 109
  When Node compares selectSpotFiles with the previous selection rule using the same marker flags
  Then every ordered result agrees
  And more than 10000 lists select a beside file outside the unit paths
```

</details>

</details>

# Glossary

[Glossary](../../../../../test-selection-glossary.md)
