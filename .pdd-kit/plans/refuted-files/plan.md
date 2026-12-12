# LemmaScript test file selection Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `TypeScript`, `LemmaScript`, `test selection`, `Lean` |

# Summary

- **What it does:** Includes test files that contain only wrong claims. Lean checked which paths the selector returns, not how often the caller reads disk.
- **Entrypoints:**
  - `selectSpotFiles`: Selects paths for the check of wrong claims from the file information the caller supplies.
  - `LemmaScript check and prove` → `generateAndBuild`, `checkStep`: Builds marked test files and checks their wrong claims even when no positive test shares the file.
  - `CI source check` → `uncheckedSources`: Lists tracked sources that lack the generated definitions this repository needs to check them.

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

## 2. `LemmaScript check and prove` → [`generateAndBuild`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L205-L249), [`checkStep`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L260-L285)

- **Description:** Builds marked test files and checks their wrong claims even when no positive test shares the file.

### Invariants

<details>
<summary>The local commands check a wrong claim in a beside file with only the pdd_refute marker</summary>

```mermaid
flowchart LR
    test["pddrefutes.test.ts: pdd_refute only"] --> gen["Generate and build"]
    gen --> prove["Prove: check wrong claim"]
    gen --> step["Check: inspect clauses, then check wrong claim"]
```

**Caption:** The test claims 11 is in range. Both checks must fail if a changed rule and contract make that claim true.

**Tests**

<details>
<summary>Scenario: changing the limit makes a wrong claim provable</summary>

```gherkin
@integration @passed
Scenario: changing the limit makes a wrong claim provable
  Given pddrefutes.test.ts contains only a wrong claim that 11 is in range
  When the limit is 10
  Then prove and the check step both report the claim as refuted and exit 0
  When the rule and contract change the limit to 11
  Then both report NOT REFUTED and exit 1
```

</details>

<details>
<summary>Scenario: the same wrong claim fails beside a positive test</summary>

```gherkin
@integration @passed
Scenario: the same wrong claim fails beside a positive test
  Given pddlimit.test.ts also tests that 10 is in range
  When the rule and contract raise the limit from 10 to 11
  Then prove and the check step change from success to failure on the claim about 11
```

</details>

<details>
<summary>Scenario: the check step reports a missing Lake package</summary>

```gherkin
@integration @passed
Scenario: the check step reports a missing Lake package
  Given clamp.ts has no Lake package
  When clamp.test.ts contains a wrong claim alone or beside a positive test
  Then the check step names clamp.test.ts and exits 125
  When the file is absent, unmarked or contains only a positive test
  Then the step exits 0 without output
```

</details>

</details>

## 3. `CI source check` → [`uncheckedSources`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L78)

- **Description:** Lists tracked sources that lack the generated definitions this repository needs to check them.

### Invariants

<details>
<summary>The source check reports a missing definition for a marked test beside a committed unit before CI divides the files among runners</summary>

```mermaid
flowchart LR
    test["spot-file-rules.test.ts: pdd_refute only"] --> tracked{"Test definition tracked?"}
    tracked -- No --> stop["Name the missing definition"]
    tracked -- Yes --> continueCheck["Continue checking other sources"]
```

**Caption:** A test file with no positive example still needs spot-file-rules.test.def.lean. Its presence alone does not prove any claim.

**Tests**

<details>
<summary>Scenario: the source check runs before partitioning</summary>

```gherkin
@integration @passed
Scenario: the source check runs before partitioning
  Given the LemmaScript job in test.yml
  When each runner reaches the source check
  Then no condition skips the check
  And the check precedes the first step that divides units among runners
```

</details>

<details>
<summary>Scenario: both test markers trigger the missing definition check</summary>

```gherkin
@unit @passed
Scenario: both test markers trigger the missing definition check
  Given a tracked definition for size-rules.ts
  When size-rules.test.ts has only a wrong claim and no generated definition
  Then the check names size-rules.test.def.lean
  And adding that definition removes the report
  And a positive test in size-rules.test.mts beside size-rules.mts needs size-rules.test.mts.def.lean
```

</details>

<details>
<summary>Scenario: the tracked tree includes both definitions</summary>

```gherkin
@integration @passed
Scenario: the tracked tree includes both definitions
  Given the tracked TypeScript files in the tracked tree
  When the source check reads the files
  Then it reports no missing definition
  And the unit list pairs spot-file-rules.ts with spot-file-rules.test.ts
```

</details>

<details>
<summary>Scenario: removing the test definition exposes the gap</summary>

```gherkin
@integration @passed
Scenario: removing the test definition exposes the gap
  Given the same list without spot-file-rules.test.def.lean in memory
  When uncheckedSources reads the list
  Then it reports spot-file-rules.test.ts and the missing spot-file-rules.test.def.lean
```

</details>

</details>

<details>
<summary>Outside the two fixture folders, the separate clause check reports a missing generated definition even without a matching unit</summary>

```mermaid
flowchart LR
    file["a.test.ts beside a.mts"] --> match{"Line comment starting with //@?"}
    match -- Yes --> needed["Require a.test.def.lean"]
    match -- No --> none["No report from the clause scan"]
```

**Caption:** CI pairs a.mts with a.test.mts. A clause in a.test.ts gives the separate scan a reason to check it too.

**Tests**

<details>
<summary>Scenario: a named module changes the required definition</summary>

```gherkin
@unit @passed
Scenario: a named module changes the required definition
  Given src/size-rules.ts names its Lean module SizeRules
  When the source check finds a clause but no generated definition
  Then it reports src/SizeRules.def.lean
  And the scan excludes copies in packages/core/test/fixtures and scripts/tools/lean/smoke
```

</details>

<details>
<summary>Scenario: the parser distinguishes a clause from text</summary>

```gherkin
@unit @passed
Scenario: the parser distinguishes a clause from text
  Given a.ts contains the characters //@ only inside a string
  When the parser checks the comments
  Then it finds no clause
  When the last line is the comment //@ verify
  Then the parser finds a clause
```

</details>

<details>
<summary>Scenario: local and CI names differ for module extensions</summary>

```gherkin
@integration @passed
Scenario: local and CI names differ for module extensions
  Given a.mts has a tracked definition and a.test.ts has only the marker comment pdd_refute
  When the source check looks for a.test.mts and scans for clauses
  Then it reports nothing for a.test.ts
  When a.test.ts contains the selector's actual wrong claims with skip clauses instead
  Then the clause scan reports the missing a.test.def.lean
  And the same results hold beside a.cts
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## File selection

**Unit file**:
A path in the input's `file` field, such as a.ts. The `present` flag records whether the caller found it.
_Avoid_: test only

**Beside file**:
The candidate test path in `beside`, such as a.test.ts. The caller sets `marked` when it reads a marker in that file.
_Avoid_: every test in the package

**SPOT marker**:
The text `pdd_spot` or `pdd_refute`. The caller searches for either substring, not a parsed test declaration.
_Avoid_: proof

**Found**:
[One observation](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L11-L12) with `file`, `present`, `beside` and `marked`. The contract places no condition on agreement among records.
_Avoid_: filesystem snapshot

**selectSpotFiles**:
The [selector](#1-selectspotfiles) from an array of **Found** records to a list of path strings. A marked path can qualify even when its own unit is missing.
_Avoid_: file reader

**CI source check**:
A [check of tracked files](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L78) before continuous integration divides the units. A committed unit has a tracked generated definition.
_Avoid_: proof of the selector

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

**Checker**:
Lean checks the [proofs](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.proof.lean#L7-L116) of the selector and six examples on LemmaScript's translation. Node tests run the TypeScript.
_Avoid_: test runner for both

**Refuted test**:
A wrong claim that Lean did not prove with the gate's proof attempts after removing `//@ skip`. Failure to find a proof alone does not prove the opposite.
_Avoid_: exhaustive proof search

**Differential test**:
A comparison of two results on the same input, such as the [ordered lists](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/test/spot-file-rules-domain.test.ts#L12-L33) from seed 109.
_Avoid_: proof for all inputs

**ensures**:
A statement about `\result`, the array the [selector](#1-selectspotfiles) returns. The operator `==>` means “if the left side holds, the right side holds.”
_Avoid_: caller requirement

**nat**:
A nonnegative integer, such as index 0. The `type` annotations give the loop counters this type.
_Avoid_: arbitrary JavaScript number

**forall**:
A condition for every value, such as every index less than the array length.
_Avoid_: one example

**exists**:
A condition that at least one value meets, such as the index of a.ts in the result.
_Avoid_: exactly one

## Relationships

- Each **Found** record names one **unit file** and one **beside file**.
- Zero or more records can name the same path. At most one entry in the result names it.
- A path listed as a unit qualifies if any record lists that unit as present. A marker alone cannot qualify that path.

## Flagged ambiguities

- “Read once” means one entry per selected string. Discovery can read a shared file twice before calling the selector.
- “Same file” means equal path strings. Different spellings or links to one file need not match.
- “Marked” includes a file with only wrong claims. A read exception leaves the flag false.
- Local commands look for a.test.ts beside a.mts or a.cts. The [CI pairing rule](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L26-L32) instead keeps the extension. A separate scan checks files with `//@` line comments outside two fixture folders.

## Trusted Computing Base

**Translation and values** *(assumed)*:
LemmaScript translates the TypeScript faithfully for plain, dense arrays of data records and unchanged built-ins. The comparison with Node assumes safe integer arithmetic, representable array sizes and strings within the Basic Multilingual Plane. → [`spot-file-rules.ts:12-56`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L12-L56)

**File discovery** *(assumed)*:
For the checks to cover real files, the caller must supply correct paths and flags. The proof does not check read failures or concurrent changes. → [`index.ts:309-322`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L309-L322)

**Local build and check** *(assumed)*:
The local build must find the marked file. The check step must pass the selected paths to the checker and report its result. Tests cover these calls, not a proof. → [`index.ts:225-246`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L225-L246), [`index.ts:295-326`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L295-L326)

**CI file discovery** *(assumed)*:
CI must read the complete tracked list and match each source to its generated file. This check does not inspect untracked files. → [`unit-sources.ts:59-94`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L94)

</details>
