Status: draft

# `pdd-kit tool lemmascript report` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Reports the TypeScript contracts lsc extracts, translation warnings, generated Lean changes and proof markers.
- **Entrypoints:**
  - `pdd-kit tool lemmascript report` → `report`, `markedTexts`, `reasonOf`, `driftedNames`: Reports the TypeScript contracts lsc extracts, translation warnings, generated Lean changes and proof markers.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/lemmascript/tools/report.md) · [Proof strategy](../../../../../../research/packages/core/backends/lemmascript/tools/report.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/lemmascript/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** Finding a prove_correct marker is a text check, not a kernel verdict. Even a declaration with an unfinished body can contain that marker.

**Boundary case:** Given lsc extracts clamp from src/clamp.ts but src/clamp.proof.lean contains only prove_correct clampy by, I run pdd-kit tool lemmascript report src/clamp.ts. The required outcome: the report says NO PROOF clamp and names clamp.proof.lean.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool lemmascript report` → [`report`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/lemmascript/tools.ts#L58), [`markedTexts`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L94-L96), `reasonOf`, `driftedNames`

- **Description:** Reports the TypeScript contracts lsc extracts, translation warnings, generated Lean changes and proof markers.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`drift-rules.ts:94-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L94-L96)

```typescript
export function markedTexts(lines: string[], marker: string): string[] {
  // Each line of lsc's output that begins with the marker once trimmed is reported once, in order, with the trimmed text after the marker, and no other line is
  //@ ensures \result === markedFrom(lines, marker, 0)
```

[`drift-rules.ts:110-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L110-L113)

```typescript
export function reasonOf(errors: string[], fallback: string): string {
  // A failed run's reason is what its error lines say, joined with semicolons, or how the process ended when it printed none
  //@ ensures errors.length === 0 ==> \result === fallback
  //@ ensures errors.length !== 0 ==> \result === errors.join("; ")
```

[`drift-rules.ts:130-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L130-L132)

```typescript
export function driftedNames(files: GeneratedFile[]): string[] {
  // Drift is reported once, in order, for each generated Lean file the project lacks or holds with other text, and for no other file
  //@ ensures \result === driftedFrom(files, 0)
```

</details>

### Invariants

<details>
<summary>A prove_correct marker for a longer name does not match its prefix when the next character is an ASCII letter, digit, underscore or dollar sign.</summary>

```mermaid
flowchart LR
    before["lsc extracts clamp from src/clamp.ts but src/clamp.proof.lean contains only prove_correct clampy by"] --> call["I run pdd-kit tool lemmascript report src/clamp.ts"] --> result["the report says NO PROOF clamp and names clamp.proof.lean"]
```

**Caption:** A prove_correct marker for a longer name does not match its prefix when the next character is an ASCII letter, digit, underscore or dollar sign.

**Tests**

<details>
<summary>Scenario: the report says NO PROOF clamp and names clamp.proof.lean</summary>

```gherkin
@integration @planned
Scenario: the report says NO PROOF clamp and names clamp.proof.lean
  Given lsc extracts clamp from src/clamp.ts but src/clamp.proof.lean contains only prove_correct clampy by
  When I run pdd-kit tool lemmascript report src/clamp.ts
  Then the report says NO PROOF clamp and names clamp.proof.lean
```

</details>

</details>

<details>
<summary>Each line of lsc's output that begins with the marker once trimmed is reported once, in order, with the trimmed text after the marker, and no other line is</summary>

```mermaid
flowchart LR
  O["stderr + newline + stdout"] --> L["lines"] --> T["trimmed: the 25 characters trim removes"] --> M{"begins with WARNING:"}
  M -- yes --> R["reported: trimmed text after the marker"]
  M -- no --> N["not reported"]
```

**Caption:** Each line is trimmed as String.prototype.trim does; each line that then begins with the marker adds the trimmed text after it, in order, and no other line adds anything. Value domain: well-formed strings agree because every trimmed character is one BMP code unit and no surrogate; lone and out-of-order surrogates are checked in Node. No numbers cross the boundary.

**Formal spec**

[`drift-rules.ts:94-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L94-L96)

```typescript
export function markedTexts(lines: string[], marker: string): string[] {
  // Each line of lsc's output that begins with the marker once trimmed is reported once, in order, with the trimmed text after the marker, and no other line is
  //@ ensures \result === markedFrom(lines, marker, 0)
```

[`drift-rules.ts:42-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L42-L43)

```typescript
export function trimText(text: string): string {
  //@ ensures \result === trimmed(text)
```

**Tests**

<details>
<summary>Scenario: an indented warning and one after a byte order mark are reported, in order</summary>

```gherkin
@test @proved @spotWarningsReported
Scenario: an indented warning and one after a byte order mark are reported, in order
  Given the lines "note: fine", "  WARNING:   === on objects  " and U+FEFF then "WARNING:x"
  When  markedTexts reads them with the marker "WARNING:"
  Then  it returns exactly ["=== on objects", "x"]
```

</details>

<details>
<summary>Scenario: refuted: the two warnings reordered</summary>

```gherkin
@test @refuted @refuteWarningsReported
Scenario: refuted: the two warnings reordered
  Given the same lines
  When  markedTexts reads them
  Then  the first would be "x", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: two equal warnings with another between them are each reported, in order</summary>

```gherkin
@test @proved @spotWarningsInOrder
Scenario: two equal warnings with another between them are each reported, in order
  Given "WARNING: a", "note", "WARNING: b" and "  WARNING:a "
  When  markedTexts reads them with "WARNING:"
  Then  it returns exactly ["a", "b", "a"]
```

</details>

<details>
<summary>Scenario: refuted: the repeated warning merged</summary>

```gherkin
@test @refuted @refuteWarningsInOrder
Scenario: refuted: the repeated warning merged
  Given the same lines
  When  markedTexts reads them
  Then  it would return two texts, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the warnings sorted</summary>

```gherkin
@test @refuted @refuteWarningsInOrderWarningsSorted
Scenario: refuted: the warnings sorted
  Given the same lines
  When  markedTexts reads them
  Then  the second would be "a", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a lower-case warning, a marker after other text and a marker without its colon are not warnings</summary>

```gherkin
@test @proved @spotNotWarnings
Scenario: a lower-case warning, a marker after other text and a marker without its colon are not warnings
  Given "warning: lower case", "a WARNING: later" and "WARNING"
  When  markedTexts reads them with "WARNING:"
  Then  it returns nothing
```

</details>

<details>
<summary>Scenario: refuted: one of them is read as a warning</summary>

```gherkin
@test @refuted @refuteNotWarnings
Scenario: refuted: one of them is read as a warning
  Given the same lines
  When  markedTexts reads them
  Then  something would be returned, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a warning with nothing after the marker is reported as empty</summary>

```gherkin
@test @proved @spotEmptyWarning
Scenario: a warning with nothing after the marker is reported as empty
  Given the line "WARNING:   "
  When  markedTexts reads it
  Then  it returns exactly [""]
```

</details>

<details>
<summary>Scenario: refuted: the empty warning is dropped</summary>

```gherkin
@test @refuted @refuteEmptyWarning
Scenario: refuted: the empty warning is dropped
  Given "WARNING:   "
  When  markedTexts reads it
  Then  it would return nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: trim removes each of its 25 characters from both ends</summary>

```gherkin
@test @proved @spotTrimmedCharacters
Scenario: trim removes each of its 25 characters from both ends
  Given the 25 characters, then x, then the 25 in reverse
  When  trimText trims it
  Then  it is "x"
```

</details>

<details>
<summary>Scenario: refuted: a character is kept</summary>

```gherkin
@test @refuted @refuteTrimmedCharacters
Scenario: refuted: a character is kept
  Given the same text
  When  trimText trims it
  Then  it would be " x", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: trim keeps U+0085, U+200B, U+2060 and U+180E</summary>

```gherkin
@test @proved @spotKeptCharacters
Scenario: trim keeps U+0085, U+200B, U+2060 and U+180E
  Given those four, a, and those four again
  When  trimText trims it
  Then  all 9 code units are kept
```

</details>

<details>
<summary>Scenario: refuted: they are trimmed</summary>

```gherkin
@test @refuted @refuteKeptCharacters
Scenario: refuted: they are trimmed
  Given the same text
  When  trimText trims it
  Then  one would be left, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: trim removes tabs, spaces and a carriage return from both ends</summary>

```gherkin
@test @proved @spotTrimmedLine
Scenario: trim removes tabs, spaces and a carriage return from both ends
  Given tab, space, "WARNING: x y", space, CR
  When  trimText trims it
  Then  it is "WARNING: x y"
```

</details>

<details>
<summary>Scenario: refuted: a leading space is kept</summary>

```gherkin
@test @refuted @refuteTrimmedLine
Scenario: refuted: a leading space is kept
  Given the same line
  When  trimText trims it
  Then  it would be " WARNING: x y", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a line of nothing but trimmed characters trims to nothing</summary>

```gherkin
@test @proved @spotTrimmedBlank
Scenario: a line of nothing but trimmed characters trims to nothing
  Given space, tab, U+3000, CR, space
  When  trimText trims it
  Then  it is ""
```

</details>

<details>
<summary>Scenario: refuted: something is left</summary>

```gherkin
@test @refuted @refuteTrimmedBlank
Scenario: refuted: something is left
  Given the same line
  When  trimText trims it
  Then  something would be left, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: isTrimmed takes exactly the code units String.prototype.trim removes</summary>

```gherkin
@integration @passed
Scenario: isTrimmed takes exactly the code units String.prototype.trim removes
  Given all 65,536 UTF-16 code units
  When  isTrimmed reads each
  Then  it holds exactly when trim leaves nothing
```

</details>

<details>
<summary>Scenario: trimText and trimmed are String.prototype.trim on every string, and on well-formed strings the character trim the proof reads</summary>

```gherkin
@integration @passed
Scenario: trimText and trimmed are String.prototype.trim on every string, and on well-formed strings the character trim the proof reads
  Given 648 strings of astral characters, lone surrogates and trimmed characters
  When  trimText and trimmed run
  Then  each equals trim, and on well-formed strings the character-by-character trim
```

</details>

<details>
<summary>Scenario: padding of any length is trimmed: lsc's readers loop rather than recurse</summary>

```gherkin
@integration @passed
Scenario: padding of any length is trimmed: lsc's readers loop rather than recurse
  Given a million spaces of leading, trailing and blank padding, and a warning with 20,000 spaces on either end
  When  trimText, lscWarnings and markedTexts read them
  Then  they return the trimmed texts instead of exhausting the stack
```

</details>

<details>
<summary>Scenario: markedTexts reads lsc's output lines as Node's trim and startsWith do, with astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: markedTexts reads lsc's output lines as Node's trim and startsWith do, with astral characters and lone surrogates
  Given 1,296 three-line outputs and the markers WARNING: and ERROR:
  When  markedTexts and reasonOf run
  Then  they give what lsc.ts computed before the rule moved
```

</details>

</details>

<details>
<summary>A failed run's reason is what its error lines say, joined with semicolons, or how the process ended when it printed none</summary>

```mermaid
flowchart LR
  E["error texts"] --> Q{"any?"}
  Q -- yes --> J["joined with ; and a space"]
  Q -- no --> B["how the process ended"]
```

**Caption:** A failed run's reason is its error texts joined with semicolons, or how the process ended when there are none. Value domain: well-formed strings agree because every trimmed character is one BMP code unit and no surrogate; lone and out-of-order surrogates are checked in Node. No numbers cross the boundary.

**Formal spec**

[`drift-rules.ts:110-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L110-L113)

```typescript
export function reasonOf(errors: string[], fallback: string): string {
  // A failed run's reason is what its error lines say, joined with semicolons, or how the process ended when it printed none
  //@ ensures errors.length === 0 ==> \result === fallback
  //@ ensures errors.length !== 0 ==> \result === errors.join("; ")
```

**Tests**

<details>
<summary>Scenario: error lines are joined with semicolons</summary>

```gherkin
@test @proved @spotErrorsJoined
Scenario: error lines are joined with semicolons
  Given the error texts "a" and "b"
  When  the reason is read, with the fallback "exited 1"
  Then  it is "a; b"
```

</details>

<details>
<summary>Scenario: refuted: joined without a space</summary>

```gherkin
@test @refuted @refuteErrorsJoined
Scenario: refuted: joined without a space
  Given the same texts
  When  the reason is read
  Then  it would be "a;b", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: one error line is the reason alone</summary>

```gherkin
@test @proved @spotOneError
Scenario: one error line is the reason alone
  Given the error text "a"
  When  the reason is read, with the fallback "exited 1"
  Then  it is "a"
```

</details>

<details>
<summary>Scenario: refuted: one error falls back</summary>

```gherkin
@test @refuted @refuteOneError
Scenario: refuted: one error falls back
  Given "a"
  When  the reason is read
  Then  it would be "exited 1", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: no error line gives the fallback</summary>

```gherkin
@test @proved @spotReasonFallback
Scenario: no error line gives the fallback
  Given no error text
  When  the reason is read with the fallback "exited 1"
  Then  it is "exited 1"
```

</details>

<details>
<summary>Scenario: refuted: the fallback is ignored</summary>

```gherkin
@test @refuted @refuteReasonFallback
Scenario: refuted: the fallback is ignored
  Given no error text
  When  the reason is read
  Then  it would be "", which Lean doesn't prove
```

</details>

</details>

<details>
<summary>Drift is reported once, in order, for each generated Lean file the project lacks or holds with other text, and for no other file</summary>

```mermaid
flowchart LR
  G["file lsc gen wrote"] --> C{"project held it?"}
  C -- no --> D["drift"]
  C -- yes --> S{"same text?"}
  S -- no --> D
  S -- yes --> K["no drift"]
```

**Caption:** A generated file drifts when the project lacks it or holds other text; each drifting file adds its name, in order, and driftOf sorts them. Value domain: well-formed strings agree because every trimmed character is one BMP code unit and no surrogate; lone and out-of-order surrogates are checked in Node. No numbers cross the boundary.

**Formal spec**

[`drift-rules.ts:130-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/drift-rules.ts#L130-L132)

```typescript
export function driftedNames(files: GeneratedFile[]): string[] {
  // Drift is reported once, in order, for each generated Lean file the project lacks or holds with other text, and for no other file
  //@ ensures \result === driftedFrom(files, 0)
```

**Tests**

<details>
<summary>Scenario: missing files drift even with the generated text, an edited file drifts, a file held as generated doesn't, and a repeated name is reported twice, in order</summary>

```gherkin
@test @proved @spotDrifted
Scenario: missing files drift even with the generated text, an edited file drifts, a file held as generated doesn't, and a repeated name is reported twice, in order
  Given a.def.lean "x" not committed (committed text "x"), b.def.lean "x" committed as "x", a.types.lean "x" committed as "x ", and a.def.lean "" not committed
  When  drift is read
  Then  it returns exactly ["a.def.lean", "a.types.lean", "a.def.lean"]
```

</details>

<details>
<summary>Scenario: refuted: the repeated name reported once</summary>

```gherkin
@test @refuted @refuteDrifted
Scenario: refuted: the repeated name reported once
  Given the same files
  When  drift is read
  Then  it would return two names, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: a missing file with the generated text doesn't drift</summary>

```gherkin
@test @refuted @refuteDriftedMissingFile
Scenario: refuted: a missing file with the generated text doesn't drift
  Given the same files
  When  drift is read
  Then  the first name would be "a.types.lean", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: files the project holds with the same text don't drift, empty text included</summary>

```gherkin
@test @proved @spotNotDrifted
Scenario: files the project holds with the same text don't drift, empty text included
  Given a.def.lean "x" committed as "x" and a.types.lean "" committed as ""
  When  drift is read
  Then  it returns nothing
```

</details>

<details>
<summary>Scenario: refuted: they drift</summary>

```gherkin
@test @refuted @refuteNotDrifted
Scenario: refuted: they drift
  Given the same files
  When  drift is read
  Then  something would be returned, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: driftedNames reports a file the project lacks or holds with other text, compared by UTF-16 units, lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: driftedNames reports a file the project lacks or holds with other text, compared by UTF-16 units, lone surrogates included
  Given 128 files over eight texts, committed or not
  When  driftedNames runs
  Then  it reports exactly those lacking or differing
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
