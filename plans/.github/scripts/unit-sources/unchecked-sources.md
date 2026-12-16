Status: draft

# `CI source check` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `TypeScript`, `LemmaScript`, `test selection`, `Lean` |

# Summary

- **What it does:** Lists tracked sources that lack the generated definitions this repository needs to check them.
- **Entrypoints:**
  - `CI source check` → `uncheckedSources`: Lists tracked sources that lack the generated definitions this repository needs to check them.

[Module](__plan__.md) · [Research](../../../../research/.github/scripts/unit-sources/unchecked-sources.md) · [Proof strategy](../../../../research/.github/scripts/unit-sources/unchecked-sources.md#proof-strategy) · [Source](../../../../.github/scripts/unit-sources.ts)

[LemmaScript test file selection scope and limits](../../../../research/test-selection.md)

**Conditions and security:** Check tracked sources before partitioning CI work. An ungenerated marked test cannot disappear from the inventory.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`selectSpotFiles`](../../../packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md), [`LemmaScript check and prove`](../../../packages/core/backends/lemmascript/generate-and-build.md).

## Decisions

[Review: LemmaScript test file selection](../../../../research/test-selection.md#intent-review).

# Entrypoints

## 1. `CI source check` → [`uncheckedSources`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L78)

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

[Glossary](../../../test-selection-glossary.md)
