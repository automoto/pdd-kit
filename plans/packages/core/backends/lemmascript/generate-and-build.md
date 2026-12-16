Status: draft

# `LemmaScript check and prove` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `TypeScript`, `LemmaScript`, `test selection`, `Lean` |

# Summary

- **What it does:** Builds marked test files and checks their wrong claims even when no positive test shares the file.
- **Entrypoints:**
  - `LemmaScript check and prove` → `generateAndBuild`: Builds marked test files and checks their wrong claims even when no positive test shares the file.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/lemmascript/generate-and-build.md) · [Proof strategy](../../../../../research/packages/core/backends/lemmascript/generate-and-build.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/lemmascript/index.ts)

[LemmaScript test file selection scope and limits](../../../../../research/test-selection.md)

**Conditions and security:** A file with only a refuted claim must still reach the check.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related operations: [`selectSpotFiles`](spot-file-rules/select-spot-files.md), [`CI source check`](../../../../.github/scripts/unit-sources/unchecked-sources.md), [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

[Review: LemmaScript test file selection](../../../../../research/test-selection.md#intent-review).

# Entrypoints

## 1. `LemmaScript check and prove` → [`generateAndBuild`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L205-L249)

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

# Glossary

[Glossary](../../../../test-selection-glossary.md)
