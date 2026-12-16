Status: draft

# `ast_grep` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Searches code by its syntax tree, in 62 grammars, for agents with a PDD Kit extension and through pdd-kit mcp.
- **Entrypoints:**
  - `ast_grep` → `runAstGrep`, `nextPageSkip`, `limitLine`, `validSkip`, `byteWindow`, `byteSpan`, `blankedBytes`, `compareBytes`: Searches code by its syntax tree, in 62 grammars, for agents with a PDD Kit extension and through pdd-kit mcp.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/tools/ast-grep/ast-grep.md) · [Proof strategy](../../../../../research/packages/core/tools/ast-grep/ast-grep.md#proof-strategy) · [Source](../../../../../packages/core/src/tools/ast-grep.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md) · [AstGrepPaging correspondence](../../../../../research/packages/paging-order-model.md)

**Conditions and security:** Respect the effective roots and skip. Return ordered matches with explicit diagnostics instead of treating unreadable input as a clean search. Keep a stable result set across pages.

Related operations: [`pdd-kit mcp`](../../mcp/server/mcp.md), [`astGrep`](../../../natives/ast/ast-grep.md).

## Decisions

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `ast_grep` → [`runAstGrep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L257-L276), [`nextPageSkip`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L12-L14), `limitLine`, `validSkip`, `byteWindow`, `byteSpan`, `blankedBytes`, `compareBytes`

- **Description:** Searches code by its syntax tree, in 62 grammars, for agents with a PDD Kit extension and through pdd-kit mcp.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`ast-grep-paging.ts:12-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L12-L14)

```typescript
export function nextPageSkip(skip: number, shown: number, total: number): number {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === skip + shown
```

[`ast-grep-paging.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L23-L25)

```typescript
export function limitLine(skip: number, shown: number, total: number): string {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === "Result limit reached: matches " + decimal(skip + 1) + "-" + decimal(skip + shown) + " of " + decimal(total) + " shown. Page with skip: " + decimal(skip + shown) + ", or narrow paths."
```

[`ast-grep-paging.ts:4-8`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L4-L8)

```typescript
export function validSkip(value: number): boolean {
  // The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page
  //@ ensures value > 4294967295 ==> !\result
  //@ ensures value < 0 ==> !\result
  //@ ensures value >= 0 && value <= 4294967295 ==> \result
```

[`byte-rules.ts:24-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L24-L35)

```typescript
export function byteWindow(length: bigint, start: bigint, end: bigint): ByteWindow {
  //@ requires length >= 0
  // The byte window takes the bytes from the start offset up to the end offset, cut to the file, and no bytes when the end comes before the start
  //@ ensures 0 <= start && start <= length ==> \result.from === start
  //@ ensures start > length ==> \result.from === length
  //@ ensures start < 0 && length + start >= 0 ==> \result.from === length + start
  //@ ensures start < 0 && length + start < 0 ==> \result.from === 0
  //@ ensures 0 <= end && end <= length && end >= \result.from ==> \result.to === end
  //@ ensures end > length ==> \result.to === length
  //@ ensures end < 0 && length + end >= \result.from ==> \result.to === length + end
  //@ ensures 0 <= end && end < \result.from ==> \result.to === \result.from
  //@ ensures end < 0 && length + end < \result.from ==> \result.to === \result.from
```

[`byte-rules.ts:51-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L51-L59)

```typescript
export function byteSpan(length: bigint, start: bigint, end: bigint): ByteWindow {
  //@ requires length >= 0
  // The byte span keeps the bytes of a range that lie in the file: from the start offset, or the file's first byte, up to the end offset, or the file's end
  //@ ensures 0 <= start && start <= length ==> \result.from === start
  //@ ensures start < 0 ==> \result.from === 0
  //@ ensures start > length ==> \result.from === length
  //@ ensures 0 <= end && end <= length && end >= \result.from ==> \result.to === end
  //@ ensures end > length ==> \result.to === length
  //@ ensures end < \result.from ==> \result.to === \result.from
```

[`byte-rules.ts:66-70`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L66-L70)

```typescript
export function blankedBytes(bytes: number[]): number[] {
  // Blanking makes each byte a space unless it is a line feed or carriage return, and keeps the byte count
  //@ ensures \result.length === bytes.length
  //@ ensures forall(i: nat, i < bytes.length && bytes[i] !== 10 && bytes[i] !== 13 ==> \result[i] === 32)
  //@ ensures forall(i: nat, i < bytes.length && (bytes[i] === 10 || bytes[i] === 13) ==> \result[i] === bytes[i])
```

[`byte-rules.ts:89-93`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L89-L93)

```typescript
export function compareBytes(a: bigint, b: bigint): number {
  // The byte comparator returns -1 when the first offset is smaller, 0 when the two are equal, and 1 when the first is larger
  //@ ensures a < b ==> \result === -1
  //@ ensures a === b ==> \result === 0
  //@ ensures a > b ==> \result === 1
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`AstGrepPagingSpec.tla:18-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/AstGrepPagingSpec.tla#L18-L33)

```tla
Ascending(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295
ExactlyOnceInOrder ==
    /\ Len(shown) <= Cardinality(keys)
    /\ shown = SubSeq(Ascending(keys), 1, Len(shown))
    /\ done /\ ~refused => Len(shown) = Cardinality(keys)

\* Asking a skip again shows the page it showed before.
StableCursor == stable

\* Every skip the limit line names is one the skip rule takes, so paging never stops on a refusal.
NamedSkipTaken == ~refused /\ skip <= MaxSkip

\* Following the skips the limit line names comes to a page without one.
PagingEnds == <>done
```

[`AstGrepPaging.tla:38-63`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/AstGrepPaging.tla#L38-L63)

```tla
\* page_start and page_end in natives/kernel/src/paging.rs.
PageStart(total, offset) == IF offset <= total THEN offset ELSE total
PageEnd(total, offset, size) ==
    IF PageStart(total, offset) + size <= total THEN PageStart(total, offset) + size ELSE total

\* page_size in natives/kernel/src/paging.rs.
PageSize(l) == IF l = 0 THEN 1 ELSE l

\* validSkip and nextPageSkip in packages/core/src/tools/ast-grep-paging.ts.
ValidSkip(v) == v >= 0 /\ v <= MaxSkip
NextPageSkip(s, n) == s + n

Range(seq) == {seq[i] : i \in DOMAIN seq}

\* The orders a walk of the files can find a set of matches in.
Walks(S) == {w \in [1..Cardinality(S) -> S] : Range(w) = S}

\* A set of keys in ascending order, as the native search sorts its matches.
Sorted(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* The page the native search returns for a walk: its matches sorted, then sliced.
Page(walk, offset, size) ==
    LET all == Sorted(Range(walk))
    IN SubSeq(all, PageStart(Len(all), offset) + 1, PageEnd(Len(all), offset, size))

LimitReached(total, offset, size) == PageEnd(total, offset, size) < total
```

[`AstGrepPaging.tla:75-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/AstGrepPaging.tla#L75-L102)

```tla
\* The client asks for the page the limit line named (skip 0 first).
Follow ==
    /\ ~done
    /\ IF ~ValidSkip(skip)
       THEN /\ refused' = TRUE
            /\ done' = TRUE
            /\ UNCHANGED <<keys, limit, skip, shown, asked, stable>>
       ELSE \E walk \in Walks(keys) :
              LET page == Page(walk, skip, PageSize(limit))
              IN /\ shown' = shown \o page
                 /\ asked' = asked \cup {<<skip, page>>}
                 /\ IF LimitReached(Cardinality(keys), skip, PageSize(limit))
                    THEN skip' = NextPageSkip(skip, Len(page)) /\ done' = done
                    ELSE done' = TRUE /\ skip' = skip
                 /\ UNCHANGED <<keys, limit, stable, refused>>

\* The client asks a skip it asked before again, and compares the page with the one it got then.
AskAgain ==
    \E s \in {a[1] : a \in asked}, walk \in Walks(keys) :
        /\ stable' = (stable /\ <<s, Page(walk, s, PageSize(limit))>> \in asked)
        /\ UNCHANGED <<keys, limit, skip, shown, done, asked, refused>>

Next == Follow \/ AskAgain

\* The client keeps following the skips the limit line names; asking again is its choice.
Fairness == WF_vars(Follow)

Spec == Init /\ [][Next]_vars /\ Fairness
```

[`MCAstGrepPaging.cfg:1-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/MCAstGrepPaging.cfg#L1-L17)

```tla
\* Constants: up to five matches, which three pages of two or five pages of one cover, and the limit arguments 0
\* (page_size takes it as 1), 1, 2 and 3; MaxSkip, 5, stands for 4294967295, the largest skip the skip rule takes.
\* Fairness the temporal property rests on: Spec's Fairness, weak fairness on Follow, the client asking the skip the
\* limit line named; none on AskAgain
CONSTANTS
    MaxTotal = 5
    Limits = {0, 1, 2, 3}
    MaxSkip = 5
SPECIFICATION Spec
INVARIANTS
    TypeOK
    ExactlyOnceInOrder
    StableCursor
    NamedSkipTaken
PROPERTIES
    PagingEnds
CHECK_DEADLOCK TRUE
```

</details>

### Invariants

<details>
<summary>When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown</summary>

```mermaid
flowchart LR
    page["skip 50, 50 shown of 130"] --> line["matches 51-100 of 130 shown. Page with skip: 100"]
```

**Caption:** With skip 50 and 50 matches shown of 130, the line names skip 100, the first match not yet shown. Value domain: numbers are whole numbers from 0 to 4294967295: ast_grep's boundary refuses any skip that is not finite or that the skip rule refuses, and floors the rest; shown and total are the native search's u32 counts, so every sum the limit line names stays below 2^33, exact in a double; the only string is the ASCII limit line, the same in Lean's characters and Node's UTF-16 units.

**Formal specs**

[`ast-grep-paging.ts:12-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L12-L14)

```typescript
export function nextPageSkip(skip: number, shown: number, total: number): number {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === skip + shown
```

[`ast-grep-paging.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L23-L25)

```typescript
export function limitLine(skip: number, shown: number, total: number): string {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === "Result limit reached: matches " + decimal(skip + 1) + "-" + decimal(skip + shown) + " of " + decimal(total) + " shown. Page with skip: " + decimal(skip + shown) + ", or narrow paths."
```

[`ast-grep-paging.ts:18-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L18-L21)

```typescript
//@ pure
export function decimal(value: number): string {
  return `${value}`;
}
```

[`ast-grep-paging.proof.lean:11-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.proof.lean#L11-L16)

```lean
/-- While the native page lies inside a total that fits a u32, the next page's skip is one the skip rule takes. -/
theorem nextPageSkip_taken_by_skip_rule (skip shown total : Int) (h_skip : skip ≥ 0) (h_shown : shown ≥ 0)
    (h_inside : skip + shown < total) (h_total : total ≤ 4294967295) :
    Pure.validSkip (Pure.nextPageSkip skip shown total) = true := by
  simp [Pure.validSkip, Pure.nextPageSkip]
  omega
```

**Tests**

<details>
<summary>Scenario: the first page of 50 matches names skip 50 for the second</summary>

```gherkin
@test @proved @spotFirstPageNamesSecond
Scenario: the first page of 50 matches names skip 50 for the second
  Given skip 0, 50 matches shown, 155 in all
  When  the next page's skip is computed
  Then  it is 50
```

</details>

<details>
<summary>Scenario: the second page of 50 matches names skip 100 for the third</summary>

```gherkin
@test @proved @spotSecondPageNamesThird
Scenario: the second page of 50 matches names skip 100 for the third
  Given skip 50, 50 matches shown, 155 in all
  When  the next page's skip is computed
  Then  it is 100
```

</details>

<details>
<summary>Scenario: the next skip can't be the matches shown alone</summary>

```gherkin
@test @refuted @refuteNextSkipIsTheMatchesShownAlone
Scenario: the next skip can't be the matches shown alone
  Given skip 50, 50 matches shown, 155 in all
  When  a proof claims the next skip is 50
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the next skip can't pass over a match</summary>

```gherkin
@test @refuted @refuteNextSkipPassesOneMatch
Scenario: the next skip can't pass over a match
  Given skip 50, 50 matches shown, 155 in all
  When  a proof claims the next skip is 101
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the next skip can't show the last match again</summary>

```gherkin
@test @refuted @refuteNextSkipRepeatsTheLastMatch
Scenario: the next skip can't show the last match again
  Given skip 50, 50 matches shown, 155 in all
  When  a proof claims the next skip is 99
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page</summary>

```mermaid
flowchart LR
    s["skip 4294967296"] --> r{"at most 4294967295?"}
    r -- no --> err["refused: skip must be 0 to 4294967295"]
    r -- yes --> ok["used"]
```

**Caption:** A skip one past the native search's u32 offset is refused rather than read as 0. Value domain: numbers are whole numbers from 0 to 4294967295: ast_grep's boundary refuses any skip that is not finite or that the skip rule refuses, and floors the rest; shown and total are the native search's u32 counts, so every sum the limit line names stays below 2^33, exact in a double; the only string is the ASCII limit line, the same in Lean's characters and Node's UTF-16 units.

**Formal spec**

[`ast-grep-paging.ts:4-8`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L4-L8)

```typescript
export function validSkip(value: number): boolean {
  // The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page
  //@ ensures value > 4294967295 ==> !\result
  //@ ensures value < 0 ==> !\result
  //@ ensures value >= 0 && value <= 4294967295 ==> \result
```

**Tests**

<details>
<summary>Scenario: zero, the first page, is a skip the rule takes</summary>

```gherkin
@test @proved @spotTakesZeroSkip
Scenario: zero, the first page, is a skip the rule takes
  Given the skip 0
  When  the skip rule checks it
  Then  it takes it
```

</details>

<details>
<summary>Scenario: the largest u32 is a skip the rule takes</summary>

```gherkin
@test @proved @spotTakesLargestSkip
Scenario: the largest u32 is a skip the rule takes
  Given the skip 4294967295
  When  the skip rule checks it
  Then  it takes it
```

</details>

<details>
<summary>Scenario: one past the largest u32, which the native offset would wrap to 0, is refused</summary>

```gherkin
@test @proved @spotRefusesWrappingSkip
Scenario: one past the largest u32, which the native offset would wrap to 0, is refused
  Given the skip 4294967296
  When  the skip rule checks it
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: a negative skip is refused</summary>

```gherkin
@test @proved @spotRefusesNegativeSkip
Scenario: a negative skip is refused
  Given the skip -1
  When  the skip rule checks it
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: the rule can't take 4294967296</summary>

```gherkin
@test @refuted @refuteWrappingSkipIsTaken
Scenario: the rule can't take 4294967296
  Given the skip 4294967296
  When  a proof claims the rule takes it
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the rule can't refuse 0</summary>

```gherkin
@test @refuted @refuteZeroSkipIsRefused
Scenario: the rule can't refuse 0
  Given the skip 0
  When  a proof claims the rule refuses it
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>ast_grep refuses every skip the skip rule refuses, and every skip that isn't a finite number, and floors a fractional skip it takes</summary>

```mermaid
flowchart LR
    s["skip 2.7, NaN, -1, 4294967296"] --> r{"finite and the skip rule takes it?"}
    r -- "2.7: yes" --> fl["searched from skip 2"]
    r -- "NaN, -1, 4294967296: no" --> err["refused"]
```

**Caption:** A fractional skip is floored after the rule takes it; NaN, a negative and a wrapping skip are refused.

**Tests**

<details>
<summary>Scenario: validates pattern, skip, path entries, invalid globs, and external URLs</summary>

```gherkin
@integration @passed
Scenario: validates pattern, skip, path entries, invalid globs, and external URLs
  Given lib.rs with 2 matching functions
  When  ast_grep runs with skip -1, Infinity, 4294967296, 4294967295.5 and NaN
  Then  each is refused: skip must be a number from 0 to 4294967295
  And   skip 4294967295 gives "2 matches in 1 file; nothing at skip 4294967295"
  And   skip 0.9 shows the 2 matches
```

</details>

</details>

<details>
<summary>ast_grep shows the limit line exactly when the native search reports more matches</summary>

```mermaid
flowchart LR
    native["native search: limitReached true"] --> text["result text ends with the limit line"]
```

**Caption:** The limit line follows the native search's own flag.

**Tests**

<details>
<summary>Scenario: uses exact no-match and result-limit messages</summary>

```gherkin
@integration @passed
Scenario: uses exact no-match and result-limit messages
  Given 55 matches of "1" in one file
  When  ast_grep runs with no skip, with skip 3 and with skip 50
  Then  the text ends with "matches 1-50 of 55 shown. Page with skip: 50, or narrow paths."
  And   at skip 3 it ends with "matches 4-53 of 55 shown. Page with skip: 53, or narrow paths."
  And   at skip 50 it has no limit line
```

</details>

</details>

<details>
<summary>Every agent gets ast_grep with the same name, description and parameters, natively or through pdd-kit mcp</summary>

```mermaid
flowchart LR
    core["astGrepTool"] --> native["Atomic, Pi, OpenCode, Amp"]
    core --> mcp["pdd-kit mcp: Claude Code, Copilot CLI, ..."]
```

**Caption:** One tool definition reaches every agent unchanged.

**Tests**

<details>
<summary>Scenario: offers ast_grep with the native tool's name, description and parameters, and its guidance as instructions</summary>

```gherkin
@integration @passed
Scenario: offers ast_grep with the native tool's name, description and parameters, and its guidance as instructions
  Given a client of pdd-kit mcp
  When  it lists tools
  Then  ast_grep has the native tool's name, description and parameters
```

</details>

<details>
<summary>Scenario: the plugin registers ast_grep with the core's text and parameters</summary>

```gherkin
@integration @passed
Scenario: the plugin registers ast_grep with the core's text and parameters
  Given the Amp plugin
  When  it loads
  Then  ast_grep has the core's name, description and parameters
```

</details>

<details>
<summary>Scenario: OpenCode 1: ast_grep has the core's description and parameters</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1: ast_grep has the core's description and parameters
  Given the OpenCode plugin
  When  it loads
  Then  ast_grep has the core's description and parameters
```

</details>

</details>

<details>
<summary>The byte window takes the bytes from the start offset up to the end offset, cut to the file, and no bytes when the end comes before the start</summary>

```mermaid
flowchart LR
  F["a file of 10 bytes"] --> A["start 2, end 7"]
  F --> B["start 3, end 203"]
  F --> C["start 7, end 3"]
  F --> D["start -3, end 10"]
  A -->|window| A1["bytes 2 up to 7"]
  B -->|cut to the file| B1["bytes 3 up to 10"]
  C -->|end before start| C1["no bytes, at 7"]
  D -->|counts from the end| D1["bytes 7 up to 10"]
```

**Caption:** In a file of 10 bytes, the window from 2 to 7 takes bytes 2 up to 7, and 3 to 203 stops at the file's end. 7 to 3 takes no bytes, and a start of -3 counts back from the end, as Buffer.subarray does.

**Formal spec**

[`byte-rules.ts:24-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L24-L35)

```typescript
export function byteWindow(length: bigint, start: bigint, end: bigint): ByteWindow {
  //@ requires length >= 0
  // The byte window takes the bytes from the start offset up to the end offset, cut to the file, and no bytes when the end comes before the start
  //@ ensures 0 <= start && start <= length ==> \result.from === start
  //@ ensures start > length ==> \result.from === length
  //@ ensures start < 0 && length + start >= 0 ==> \result.from === length + start
  //@ ensures start < 0 && length + start < 0 ==> \result.from === 0
  //@ ensures 0 <= end && end <= length && end >= \result.from ==> \result.to === end
  //@ ensures end > length ==> \result.to === length
  //@ ensures end < 0 && length + end >= \result.from ==> \result.to === length + end
  //@ ensures 0 <= end && end < \result.from ==> \result.to === \result.from
  //@ ensures end < 0 && length + end < \result.from ==> \result.to === \result.from
```

**Tests**

<details>
<summary>Scenario: a window inside the file takes exactly the bytes it names</summary>

```gherkin
@test @proved @spotWindowInsideFile
Scenario: a window inside the file takes exactly the bytes it names
  Given a file 10 bytes long
  When  the window runs from 2 to 7
  Then  the result.from === 2 && the result.to === 7
```

</details>

<details>
<summary>Scenario: a window that runs past the file, as 200 bytes after a match near its end does, stops at the file's end</summary>

```gherkin
@test @proved @spotWindowStopsAtFileEnd
Scenario: a window that runs past the file, as 200 bytes after a match near its end does, stops at the file's end
  Given a file 10 bytes long
  When  the window runs from 3 to 203
  Then  the result.from === 3 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a window whose end comes before its start takes no bytes</summary>

```gherkin
@test @proved @spotReversedWindowIsEmpty
Scenario: a window whose end comes before its start takes no bytes
  Given a file 10 bytes long
  When  the window runs from 7 to 3
  Then  the result.from === 7 && the result.to === 7
```

</details>

<details>
<summary>Scenario: a window that starts past the file takes no bytes, at the file's end</summary>

```gherkin
@test @proved @spotWindowPastFileIsEmpty
Scenario: a window that starts past the file takes no bytes, at the file's end
  Given a file 10 bytes long
  When  the window runs from 12 to 20
  Then  the result.from === 10 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a window from the file's first byte to its length takes the whole file</summary>

```gherkin
@test @proved @spotWholeFile
Scenario: a window from the file's first byte to its length takes the whole file
  Given a file 10 bytes long
  When  the window runs from 0 to 10
  Then  the result.from === 0 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a window from byte 0 to byte 0 takes no bytes, at the file's start</summary>

```gherkin
@test @proved @spotEmptyWindowAtFileStart
Scenario: a window from byte 0 to byte 0 takes no bytes, at the file's start
  Given a file 10 bytes long
  When  the window runs from 0 to 0
  Then  the result.from === 0 && the result.to === 0
```

</details>

<details>
<summary>Scenario: a window that starts at the file's end takes no bytes, there</summary>

```gherkin
@test @proved @spotWindowStartingAtFileEnd
Scenario: a window that starts at the file's end takes no bytes, there
  Given a file 10 bytes long
  When  the window runs from 10 to 12
  Then  the result.from === 10 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a window that ends where it starts takes no bytes</summary>

```gherkin
@test @proved @spotWindowEndingWhereItStarts
Scenario: a window that ends where it starts takes no bytes
  Given a file 10 bytes long
  When  the window runs from 4 to 4
  Then  the result.from === 4 && the result.to === 4
```

</details>

<details>
<summary>Scenario: an end of 0 after a later start takes no bytes, at the start</summary>

```gherkin
@test @proved @spotZeroEndBeforeStart
Scenario: an end of 0 after a later start takes no bytes, at the start
  Given a file 10 bytes long
  When  the window runs from 5 to 0
  Then  the result.from === 5 && the result.to === 5
```

</details>

<details>
<summary>Scenario: a negative start counts back from the file's end</summary>

```gherkin
@test @proved @spotNegativeStartCountsFromEnd
Scenario: a negative start counts back from the file's end
  Given a file 10 bytes long
  When  the window runs from -3 to 10
  Then  the result.from === 7 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a start exactly the file's length back is the file's first byte</summary>

```gherkin
@test @proved @spotStartOneFileBackIsFileStart
Scenario: a start exactly the file's length back is the file's first byte
  Given a file 10 bytes long
  When  the window runs from -10 to 5
  Then  the result.from === 0 && the result.to === 5
```

</details>

<details>
<summary>Scenario: a start further back than the file is the file's first byte</summary>

```gherkin
@test @proved @spotStartBeforeFileIsFileStart
Scenario: a start further back than the file is the file's first byte
  Given a file 10 bytes long
  When  the window runs from -12 to 5
  Then  the result.from === 0 && the result.to === 5
```

</details>

<details>
<summary>Scenario: a negative end counts back from the file's end</summary>

```gherkin
@test @proved @spotNegativeEndCountsFromEnd
Scenario: a negative end counts back from the file's end
  Given a file 10 bytes long
  When  the window runs from 2 to -3
  Then  the result.from === 2 && the result.to === 7
```

</details>

<details>
<summary>Scenario: a negative end that counts back to the start takes no bytes</summary>

```gherkin
@test @proved @spotNegativeEndAtStartIsEmpty
Scenario: a negative end that counts back to the start takes no bytes
  Given a file 10 bytes long
  When  the window runs from 7 to -3
  Then  the result.from === 7 && the result.to === 7
```

</details>

<details>
<summary>Scenario: a negative end that counts back before the start takes no bytes, at the start</summary>

```gherkin
@test @proved @spotNegativeEndBeforeStartIsEmpty
Scenario: a negative end that counts back before the start takes no bytes, at the start
  Given a file 10 bytes long
  When  the window runs from 8 to -5
  Then  the result.from === 8 && the result.to === 8
```

</details>

<details>
<summary>Scenario: in an empty file, every window is empty</summary>

```gherkin
@test @proved @spotEmptyFile
Scenario: in an empty file, every window is empty
  Given a file 0 bytes long
  When  the window runs from 0 to 5
  Then  the result.from === 0 && the result.to === 0
```

</details>

<details>
<summary>Scenario: window runs past file end</summary>

```gherkin
@test @refuted @refuteWindowRunsPastFileEnd
Scenario: window runs past file end
  Given a file 10 bytes long
  When  the window runs from 3 to 203
  Then  the result.to === 203 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: reversed window is swapped</summary>

```gherkin
@test @refuted @refuteReversedWindowIsSwapped
Scenario: reversed window is swapped
  Given a file 10 bytes long
  When  the window runs from 7 to 3
  Then  the result.from === 3 && the result.to === 7 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: negative start clamped to zero</summary>

```gherkin
@test @refuted @refuteNegativeStartClampedToZero
Scenario: negative start clamped to zero
  Given a file 10 bytes long
  When  the window runs from -3 to 10
  Then  the result.from === 0 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: window inside file includes end</summary>

```gherkin
@test @refuted @refuteWindowInsideFileIncludesEnd
Scenario: window inside file includes end
  Given a file 10 bytes long
  When  the window runs from 2 to 7
  Then  the result.to === 8 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: window past file keeps start</summary>

```gherkin
@test @refuted @refuteWindowPastFileKeepsStart
Scenario: window past file keeps start
  Given a file 10 bytes long
  When  the window runs from 12 to 20
  Then  the result.from === 12 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: whole file drops last byte</summary>

```gherkin
@test @refuted @refuteWholeFileDropsLastByte
Scenario: whole file drops last byte
  Given a file 10 bytes long
  When  the window runs from 0 to 10
  Then  the result.to === 9 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: empty window takes first byte</summary>

```gherkin
@test @refuted @refuteEmptyWindowTakesFirstByte
Scenario: empty window takes first byte
  Given a file 10 bytes long
  When  the window runs from 0 to 0
  Then  the result.to === 1 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: window starting at file end runs on</summary>

```gherkin
@test @refuted @refuteWindowStartingAtFileEndRunsOn
Scenario: window starting at file end runs on
  Given a file 10 bytes long
  When  the window runs from 10 to 12
  Then  the result.to === 12 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: window ending where it starts takes one</summary>

```gherkin
@test @refuted @refuteWindowEndingWhereItStartsTakesOne
Scenario: window ending where it starts takes one
  Given a file 10 bytes long
  When  the window runs from 4 to 4
  Then  the result.to === 5 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: zero end read as file end</summary>

```gherkin
@test @refuted @refuteZeroEndReadAsFileEnd
Scenario: zero end read as file end
  Given a file 10 bytes long
  When  the window runs from 5 to 0
  Then  the result.to === 10 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: start one file back is file end</summary>

```gherkin
@test @refuted @refuteStartOneFileBackIsFileEnd
Scenario: start one file back is file end
  Given a file 10 bytes long
  When  the window runs from -10 to 5
  Then  the result.from === 10 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: start before file wraps</summary>

```gherkin
@test @refuted @refuteStartBeforeFileWraps
Scenario: start before file wraps
  Given a file 10 bytes long
  When  the window runs from -12 to 5
  Then  the result.from === 8 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: negative end clamped to zero</summary>

```gherkin
@test @refuted @refuteNegativeEndClampedToZero
Scenario: negative end clamped to zero
  Given a file 10 bytes long
  When  the window runs from 2 to -3
  Then  the result.to === 2 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: negative end at start takes one</summary>

```gherkin
@test @refuted @refuteNegativeEndAtStartTakesOne
Scenario: negative end at start takes one
  Given a file 10 bytes long
  When  the window runs from 7 to -3
  Then  the result.to === 8 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: negative end before start swapped</summary>

```gherkin
@test @refuted @refuteNegativeEndBeforeStartSwapped
Scenario: negative end before start swapped
  Given a file 10 bytes long
  When  the window runs from 8 to -5
  Then  the result.from === 5 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: empty file runs to end</summary>

```gherkin
@test @refuted @refuteEmptyFileRunsToEnd
Scenario: empty file runs to end
  Given a file 0 bytes long
  When  the window runs from 0 to 5
  Then  the result.to === 5 would hold, which the contract refutes
```

</details>

</details>

<details>
<summary>The byte span keeps the bytes of a range that lie in the file: from the start offset, or the file's first byte, up to the end offset, or the file's end</summary>

```mermaid
flowchart LR
  F["a file of 10 bytes"] --> A["range 2 to 7"]
  F --> B["range -3 to 4"]
  F --> C["range 3 to 203"]
  F --> D["range 2 to -3"]
  A -->|span| A1["bytes 2 up to 7"]
  B -->|starts at the first byte| B1["bytes 0 up to 4"]
  C -->|stops at the file end| C1["bytes 3 up to 10"]
  D -->|ends before it starts| D1["no bytes"]
```

**Caption:** In a file of 10 bytes, the span of 2 to 7 keeps bytes 2 up to 7, and -3 to 4 starts at the file's first byte rather than counting back from the end. 3 to 203 stops at the file's end, and 2 to -3 keeps no bytes.

**Formal spec**

[`byte-rules.ts:51-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L51-L59)

```typescript
export function byteSpan(length: bigint, start: bigint, end: bigint): ByteWindow {
  //@ requires length >= 0
  // The byte span keeps the bytes of a range that lie in the file: from the start offset, or the file's first byte, up to the end offset, or the file's end
  //@ ensures 0 <= start && start <= length ==> \result.from === start
  //@ ensures start < 0 ==> \result.from === 0
  //@ ensures start > length ==> \result.from === length
  //@ ensures 0 <= end && end <= length && end >= \result.from ==> \result.to === end
  //@ ensures end > length ==> \result.to === length
  //@ ensures end < \result.from ==> \result.to === \result.from
```

**Tests**

<details>
<summary>Scenario: a range inside the file keeps exactly its bytes</summary>

```gherkin
@test @proved @spotSpanInsideFile
Scenario: a range inside the file keeps exactly its bytes
  Given a file 10 bytes long
  When  the span runs from 2 to 7
  Then  the result.from === 2 && the result.to === 7
```

</details>

<details>
<summary>Scenario: a range over the whole file keeps it all</summary>

```gherkin
@test @proved @spotSpanWholeFile
Scenario: a range over the whole file keeps it all
  Given a file 10 bytes long
  When  the span runs from 0 to 10
  Then  the result.from === 0 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a range past the file's end stops there</summary>

```gherkin
@test @proved @spotSpanStopsAtFileEnd
Scenario: a range past the file's end stops there
  Given a file 10 bytes long
  When  the span runs from 3 to 203
  Then  the result.from === 3 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a range that starts before the file starts at its first byte, never counting from its end</summary>

```gherkin
@test @proved @spotSpanNegativeStartIsFileStart
Scenario: a range that starts before the file starts at its first byte, never counting from its end
  Given a file 10 bytes long
  When  the span runs from -3 to 4
  Then  the result.from === 0 && the result.to === 4
```

</details>

<details>
<summary>Scenario: a range past the file is empty, at its end</summary>

```gherkin
@test @proved @spotSpanPastFileIsEmpty
Scenario: a range past the file is empty, at its end
  Given a file 10 bytes long
  When  the span runs from 12 to 20
  Then  the result.from === 10 && the result.to === 10
```

</details>

<details>
<summary>Scenario: a range that ends before it starts is empty, at its start</summary>

```gherkin
@test @proved @spotSpanReversedIsEmpty
Scenario: a range that ends before it starts is empty, at its start
  Given a file 10 bytes long
  When  the span runs from 7 to 3
  Then  the result.from === 7 && the result.to === 7
```

</details>

<details>
<summary>Scenario: a range that ends before the file is empty, never counting from its end</summary>

```gherkin
@test @proved @spotSpanNegativeEndIsEmpty
Scenario: a range that ends before the file is empty, never counting from its end
  Given a file 10 bytes long
  When  the span runs from 2 to -3
  Then  the result.from === 2 && the result.to === 2
```

</details>

<details>
<summary>Scenario: a range that ends where it starts is empty</summary>

```gherkin
@test @proved @spotSpanEndingWhereItStartsIsEmpty
Scenario: a range that ends where it starts is empty
  Given a file 10 bytes long
  When  the span runs from 4 to 4
  Then  the result.from === 4 && the result.to === 4
```

</details>

<details>
<summary>Scenario: a range from byte 0 to byte 0 keeps no bytes, at the file's start</summary>

```gherkin
@test @proved @spotSpanEmptyAtFileStart
Scenario: a range from byte 0 to byte 0 keeps no bytes, at the file's start
  Given a file 10 bytes long
  When  the span runs from 0 to 0
  Then  the result.from === 0 && the result.to === 0
```

</details>

<details>
<summary>Scenario: in an empty file every span is empty</summary>

```gherkin
@test @proved @spotSpanEmptyFile
Scenario: in an empty file every span is empty
  Given a file 0 bytes long
  When  the span runs from 0 to 5
  Then  the result.from === 0 && the result.to === 0
```

</details>

<details>
<summary>Scenario: span inside file includes end</summary>

```gherkin
@test @refuted @refuteSpanInsideFileIncludesEnd
Scenario: span inside file includes end
  Given a file 10 bytes long
  When  the span runs from 2 to 7
  Then  the result.to === 8 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span whole file drops last byte</summary>

```gherkin
@test @refuted @refuteSpanWholeFileDropsLastByte
Scenario: span whole file drops last byte
  Given a file 10 bytes long
  When  the span runs from 0 to 10
  Then  the result.to === 9 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span runs past file end</summary>

```gherkin
@test @refuted @refuteSpanRunsPastFileEnd
Scenario: span runs past file end
  Given a file 10 bytes long
  When  the span runs from 3 to 203
  Then  the result.to === 203 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span negative start counts from end</summary>

```gherkin
@test @refuted @refuteSpanNegativeStartCountsFromEnd
Scenario: span negative start counts from end
  Given a file 10 bytes long
  When  the span runs from -3 to 4
  Then  the result.from === 7 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span past file keeps start</summary>

```gherkin
@test @refuted @refuteSpanPastFileKeepsStart
Scenario: span past file keeps start
  Given a file 10 bytes long
  When  the span runs from 12 to 20
  Then  the result.from === 12 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span reversed is swapped</summary>

```gherkin
@test @refuted @refuteSpanReversedIsSwapped
Scenario: span reversed is swapped
  Given a file 10 bytes long
  When  the span runs from 7 to 3
  Then  the result.from === 3 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span negative end counts from end</summary>

```gherkin
@test @refuted @refuteSpanNegativeEndCountsFromEnd
Scenario: span negative end counts from end
  Given a file 10 bytes long
  When  the span runs from 2 to -3
  Then  the result.to === 7 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span ending where it starts takes one</summary>

```gherkin
@test @refuted @refuteSpanEndingWhereItStartsTakesOne
Scenario: span ending where it starts takes one
  Given a file 10 bytes long
  When  the span runs from 4 to 4
  Then  the result.to === 5 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span empty at file start takes first byte</summary>

```gherkin
@test @refuted @refuteSpanEmptyAtFileStartTakesFirstByte
Scenario: span empty at file start takes first byte
  Given a file 10 bytes long
  When  the span runs from 0 to 0
  Then  the result.to === 1 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: span empty file runs to end</summary>

```gherkin
@test @refuted @refuteSpanEmptyFileRunsToEnd
Scenario: span empty file runs to end
  Given a file 0 bytes long
  When  the span runs from 0 to 5
  Then  the result.to === 5 would hold, which the contract refutes
```

</details>

</details>

<details>
<summary>Blanking makes each byte a space unless it is a line feed or carriage return, and keeps the byte count</summary>

```mermaid
flowchart LR
  I["97 a, 10 LF, 98 b, 13 CR, 120 x"] -->|blank| O["32, 10, 32, 13, 32"]
  O --> N["5 bytes in, 5 bytes out"]
```

**Caption:** Blanking 97, 10, 98, 13 and 120 gives 32, 10, 32, 13 and 32: the letters become spaces, and the line feed and carriage return stay. The count stays at 5.

**Formal spec**

[`byte-rules.ts:66-70`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L66-L70)

```typescript
export function blankedBytes(bytes: number[]): number[] {
  // Blanking makes each byte a space unless it is a line feed or carriage return, and keeps the byte count
  //@ ensures \result.length === bytes.length
  //@ ensures forall(i: nat, i < bytes.length && bytes[i] !== 10 && bytes[i] !== 13 ==> \result[i] === 32)
  //@ ensures forall(i: nat, i < bytes.length && (bytes[i] === 10 || bytes[i] === 13) ==> \result[i] === bytes[i])
```

**Tests**

<details>
<summary>Scenario: blanking makes letters spaces and keeps a line feed</summary>

```gherkin
@test @proved @spotBlankingKeepsLineFeed
Scenario: blanking makes letters spaces and keeps a line feed
  Given the bytes [97, 10, 98]
  When  they are blanked
  Then  the result.length === 3 && the result[0] === 32 && the result[1] === 10 && the result[2] === 32
```

</details>

<details>
<summary>Scenario: blanking keeps a carriage return and a line feed</summary>

```gherkin
@test @proved @spotBlankingKeepsCarriageReturn
Scenario: blanking keeps a carriage return and a line feed
  Given the bytes [13, 10, 120]
  When  they are blanked
  Then  the result.length === 3 && the result[0] === 13 && the result[1] === 10 && the result[2] === 32
```

</details>

<details>
<summary>Scenario: blanking makes a tab and a byte of a multibyte character spaces, and keeps a space</summary>

```gherkin
@test @proved @spotBlankingTabAndHighByte
Scenario: blanking makes a tab and a byte of a multibyte character spaces, and keeps a space
  Given the bytes [9, 195, 32]
  When  they are blanked
  Then  the result.length === 3 && the result[0] === 32 && the result[1] === 32 && the result[2] === 32
```

</details>

<details>
<summary>Scenario: blanking no bytes gives no bytes</summary>

```gherkin
@test @proved @spotBlankingNothing
Scenario: blanking no bytes gives no bytes
  Given the bytes []
  When  they are blanked
  Then  the result.length === 0
```

</details>

<details>
<summary>Scenario: blanking drops line feed</summary>

```gherkin
@test @refuted @refuteBlankingDropsLineFeed
Scenario: blanking drops line feed
  Given the bytes [97, 10, 98]
  When  they are blanked
  Then  the result[1] === 32 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: blanking drops carriage return</summary>

```gherkin
@test @refuted @refuteBlankingDropsCarriageReturn
Scenario: blanking drops carriage return
  Given the bytes [13, 10, 120]
  When  they are blanked
  Then  the result[0] === 32 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: blanking keeps tab</summary>

```gherkin
@test @refuted @refuteBlankingKeepsTab
Scenario: blanking keeps tab
  Given the bytes [9, 195, 32]
  When  they are blanked
  Then  the result[0] === 9 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: blanking nothing adds a byte</summary>

```gherkin
@test @refuted @refuteBlankingNothingAddsAByte
Scenario: blanking nothing adds a byte
  Given the bytes []
  When  they are blanked
  Then  the result.length === 1 would hold, which the contract refutes
```

</details>

</details>

<details>
<summary>The byte comparator returns -1 when the first offset is smaller, 0 when the two are equal, and 1 when the first is larger</summary>

```mermaid
flowchart LR
  A["offsets 4 and 9"] -->|compareBytes| A1["-1, 4 sorts first"]
  B["offsets 9 and 9"] -->|compareBytes| B1["0, a tie"]
  C["offsets 9 and 4"] -->|compareBytes| C1["1, 9 sorts last"]
```

**Caption:** compareBytes gives -1 for offsets 4 and 9, 0 for 9 and 9, and 1 for 9 and 4, which is the order a sort needs.

**Formal spec**

[`byte-rules.ts:89-93`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/byte-rules.ts#L89-L93)

```typescript
export function compareBytes(a: bigint, b: bigint): number {
  // The byte comparator returns -1 when the first offset is smaller, 0 when the two are equal, and 1 when the first is larger
  //@ ensures a < b ==> \result === -1
  //@ ensures a === b ==> \result === 0
  //@ ensures a > b ==> \result === 1
```

**Tests**

<details>
<summary>Scenario: an earlier offset sorts first</summary>

```gherkin
@test @proved @spotEarlierOffsetFirst
Scenario: an earlier offset sorts first
  Given offsets 4 and 9
  When  they are compared
  Then  the result === -1
```

</details>

<details>
<summary>Scenario: equal offsets compare equal</summary>

```gherkin
@test @proved @spotEqualOffsetsTie
Scenario: equal offsets compare equal
  Given offsets 9 and 9
  When  they are compared
  Then  the result === 0
```

</details>

<details>
<summary>Scenario: a later offset sorts last</summary>

```gherkin
@test @proved @spotLaterOffsetLast
Scenario: a later offset sorts last
  Given offsets 9 and 4
  When  they are compared
  Then  the result === 1
```

</details>

<details>
<summary>Scenario: earlier offset last</summary>

```gherkin
@test @refuted @refuteEarlierOffsetLast
Scenario: earlier offset last
  Given offsets 4 and 9
  When  they are compared
  Then  the result === 1 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: equal offsets sort first</summary>

```gherkin
@test @refuted @refuteEqualOffsetsSortFirst
Scenario: equal offsets sort first
  Given offsets 9 and 9
  When  they are compared
  Then  the result === -1 would hold, which the contract refutes
```

</details>

<details>
<summary>Scenario: comparator reversed</summary>

```gherkin
@test @refuted @refuteComparatorReversed
Scenario: comparator reversed
  Given offsets 9 and 4
  When  they are compared
  Then  the result === -1 would hold, which the contract refutes
```

</details>

</details>

<details>
<summary>While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295</summary>

```mermaid
flowchart LR
    p1["skip 0: matches 1-50"] --> p2["skip 50: matches 51-100"] --> p3["skip 100: matches 101-130"]
```

**Caption:** 130 matches in three pages, each starting where the last ended, while the pattern, its options, the effective roots and the searched files, and so the ordered matches, are unchanged between calls. Value domain: numbers are whole numbers from 0 to 4294967295: ast_grep's boundary refuses any skip that is not finite or that the skip rule refuses, and floors the rest; shown and total are the native search's u32 counts, so every sum the limit line names stays below 2^33, exact in a double; the only string is the ASCII limit line, the same in Lean's characters and Node's UTF-16 units.

**Formal models**

[`AstGrepPagingSpec.tla:18-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/AstGrepPagingSpec.tla#L18-L33)

```tla
Ascending(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295
ExactlyOnceInOrder ==
    /\ Len(shown) <= Cardinality(keys)
    /\ shown = SubSeq(Ascending(keys), 1, Len(shown))
    /\ done /\ ~refused => Len(shown) = Cardinality(keys)

\* Asking a skip again shows the page it showed before.
StableCursor == stable

\* Every skip the limit line names is one the skip rule takes, so paging never stops on a refusal.
NamedSkipTaken == ~refused /\ skip <= MaxSkip

\* Following the skips the limit line names comes to a page without one.
PagingEnds == <>done
```

[`AstGrepPaging.tla:38-63`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/AstGrepPaging.tla#L38-L63)

```tla
\* page_start and page_end in natives/kernel/src/paging.rs.
PageStart(total, offset) == IF offset <= total THEN offset ELSE total
PageEnd(total, offset, size) ==
    IF PageStart(total, offset) + size <= total THEN PageStart(total, offset) + size ELSE total

\* page_size in natives/kernel/src/paging.rs.
PageSize(l) == IF l = 0 THEN 1 ELSE l

\* validSkip and nextPageSkip in packages/core/src/tools/ast-grep-paging.ts.
ValidSkip(v) == v >= 0 /\ v <= MaxSkip
NextPageSkip(s, n) == s + n

Range(seq) == {seq[i] : i \in DOMAIN seq}

\* The orders a walk of the files can find a set of matches in.
Walks(S) == {w \in [1..Cardinality(S) -> S] : Range(w) = S}

\* A set of keys in ascending order, as the native search sorts its matches.
Sorted(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* The page the native search returns for a walk: its matches sorted, then sliced.
Page(walk, offset, size) ==
    LET all == Sorted(Range(walk))
    IN SubSeq(all, PageStart(Len(all), offset) + 1, PageEnd(Len(all), offset, size))

LimitReached(total, offset, size) == PageEnd(total, offset, size) < total
```

[`AstGrepPaging.tla:75-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/AstGrepPaging.tla#L75-L102)

```tla
\* The client asks for the page the limit line named (skip 0 first).
Follow ==
    /\ ~done
    /\ IF ~ValidSkip(skip)
       THEN /\ refused' = TRUE
            /\ done' = TRUE
            /\ UNCHANGED <<keys, limit, skip, shown, asked, stable>>
       ELSE \E walk \in Walks(keys) :
              LET page == Page(walk, skip, PageSize(limit))
              IN /\ shown' = shown \o page
                 /\ asked' = asked \cup {<<skip, page>>}
                 /\ IF LimitReached(Cardinality(keys), skip, PageSize(limit))
                    THEN skip' = NextPageSkip(skip, Len(page)) /\ done' = done
                    ELSE done' = TRUE /\ skip' = skip
                 /\ UNCHANGED <<keys, limit, stable, refused>>

\* The client asks a skip it asked before again, and compares the page with the one it got then.
AskAgain ==
    \E s \in {a[1] : a \in asked}, walk \in Walks(keys) :
        /\ stable' = (stable /\ <<s, Page(walk, s, PageSize(limit))>> \in asked)
        /\ UNCHANGED <<keys, limit, skip, shown, done, asked, refused>>

Next == Follow \/ AskAgain

\* The client keeps following the skips the limit line names; asking again is its choice.
Fairness == WF_vars(Follow)

Spec == Init /\ [][Next]_vars /\ Fairness
```

[`MCAstGrepPaging.cfg:1-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/AstGrepPaging/MCAstGrepPaging.cfg#L1-L17)

```tla
\* Constants: up to five matches, which three pages of two or five pages of one cover, and the limit arguments 0
\* (page_size takes it as 1), 1, 2 and 3; MaxSkip, 5, stands for 4294967295, the largest skip the skip rule takes.
\* Fairness the temporal property rests on: Spec's Fairness, weak fairness on Follow, the client asking the skip the
\* limit line named; none on AskAgain
CONSTANTS
    MaxTotal = 5
    Limits = {0, 1, 2, 3}
    MaxSkip = 5
SPECIFICATION Spec
INVARIANTS
    TypeOK
    ExactlyOnceInOrder
    StableCursor
    NamedSkipTaken
PROPERTIES
    PagingEnds
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: TLC checks ExactlyOnceInOrder over every behavior of up to five matches and the limit arguments 0 to 3: the pages shown are the first matches in order, each once</summary>

```gherkin
@test @checked @ExactlyOnceInOrder
Scenario: TLC checks ExactlyOnceInOrder over every behavior of up to five matches and the limit arguments 0 to 3: the pages shown are the first matches in order, each once
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  the pages shown are the first matches in order, each once, and every match when it stops
```

</details>

<details>
<summary>Scenario: TLC checks StableCursor over every behavior of up to five matches and the limit arguments 0 to 3: a skip asked again shows the page it showed before</summary>

```gherkin
@test @checked @StableCursor
Scenario: TLC checks StableCursor over every behavior of up to five matches and the limit arguments 0 to 3: a skip asked again shows the page it showed before
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  a skip asked again shows the page it showed before
```

</details>

<details>
<summary>Scenario: TLC checks NamedSkipTaken over every behavior of up to five matches and the limit arguments 0 to 3: every skip the limit line names is one the skip rule takes</summary>

```gherkin
@test @checked @NamedSkipTaken
Scenario: TLC checks NamedSkipTaken over every behavior of up to five matches and the limit arguments 0 to 3: every skip the limit line names is one the skip rule takes
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  every skip the limit line names is one the skip rule takes
```

</details>

<details>
<summary>Scenario: TLC checks PagingEnds over every behavior of up to five matches and the limit arguments 0 to 3: paging comes to a page without a limit line</summary>

```gherkin
@test @checked @PagingEnds
Scenario: TLC checks PagingEnds over every behavior of up to five matches and the limit arguments 0 to 3: paging comes to a page without a limit line
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  paging comes to a page without a limit line
```

</details>

<details>
<summary>Scenario: while the files don't change, following each skip the limit line names shows every match exactly once, in order, through the tool the extensions call and through pdd-kit mcp</summary>

```gherkin
@integration @passed
Scenario: while the files don't change, following each skip the limit line names shows every match exactly once, in order, through the tool the extensions call and through pdd-kit mcp
  Given 130 matches of "1" in a.py, b/c.py and d.py
  When  runAstGrep and pdd-kit mcp's ast_grep each page from skip 0 with each skip the limit line names, asking each skip twice
  Then  the skips are 0, 50 and 100
  And   every match shows once, in path and offset order
  And   a skip asked again shows the same text, and the two surfaces page the same way
```

</details>

Still open: the native page is proved by Verus and the limit line by LemmaScript, with the napi conversion of a skip to the native u32 offset trusted. The model checks their composition for small bounds: keys and limit fixed, each match a distinct sort key, and at most MaxTotal matches with MaxTotal no more than MaxSkip. nextPageSkip_taken_by_skip_rule proves only that a named skip is one the skip rule takes when the total is at most 4294967295; it doesn't extend the exactly-once check to that range. A test pages a real search of 130 matches end to end through both surfaces. Should a page say when the results changed since the first page, for example by its total? Until someone answers, the plan assumes the pattern, its options, the effective roots and the searched files, and so the ordered matches, are unchanged between calls, and that the total fits a u32: a change between calls can repeat or skip a match.

</details>

# Glossary

[Glossary](../../../../glossary.md)
