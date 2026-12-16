Status: draft

# `pdd-kit tool plan check` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Checks that a plan has the readable plan's shape and that its scenarios match the unit's tests.
- **Entrypoints:**
  - `pdd-kit tool plan check` → `checkPlan`, `readFrom`, `cutsOf`, `bestIndex`, `commentCut`, `isSpaceIn`, `isWordChar`, `decodeEntities`, `readTag`, `planVerdict`, `mergeUnread`, `boldLabelText`, `groupKindOf`, `groupLabelOf`, `sectionReferenceOf`, `isRefutedTestName`, `isTestNameText`, `numberedTitle`, `runEndFrom`, `numberIs`, `decimalOf`, `inClass`, `subsectionOrder`, `outOfOrder`, `foldKind`, `homeOf`, `linkPinsCommit`, `sameIgnoringCase`, `azureGitLink`, `n`, `devAzure`, `visualStudio`, `isCommitName`, `commitPart`, `treeWord`, `isWord`, `dashFrom`, `lemmaScriptClause`, `itself`, `palClauses`, `runEnd`, `csharpStrings`, `verbatimText`, `takesClauses`, `callReaches`, `the`, `boldTexts`, `explained`, `unexplained`, `a`, `lineKind`, `lineTags`, `readScenarios`, `testNamesOf`, `linkTargetsOf`, `declaresName`, `isUnknownTest`, `isTestsFile`, `isMissingTest`, `isMarkedAbove`, `hostedTail`, `canState`, `nextPlace`, `firstPlace`: Checks that a plan has the readable plan's shape and that its scenarios match the unit's tests.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/plans/plan-check/check-plan.md) · [Proof strategy](../../../../../research/packages/core/plans/plan-check/check-plan.md#proof-strategy) · [Source](../../../../../packages/core/src/plans/plan-check.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md)

**Conditions and security:** Check the named page against its code and tests. Unreadable evidence cannot count as a pass.

## Decisions

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool plan check` → [`checkPlan`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-check.ts#L36-L49), [`readFrom`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L15-L19), `cutsOf`, `bestIndex`, `commentCut`, `isSpaceIn`, `isWordChar`, `decodeEntities`, `readTag`, `planVerdict`, `mergeUnread`, `boldLabelText`, `groupKindOf`, `groupLabelOf`, `sectionReferenceOf`, `isRefutedTestName`, `isTestNameText`, `numberedTitle`, `runEndFrom`, `numberIs`, `decimalOf`, `inClass`, `subsectionOrder`, `outOfOrder`, `foldKind`, `homeOf`, `linkPinsCommit`, `sameIgnoringCase`, `azureGitLink`, `n`, `devAzure`, `visualStudio`, `isCommitName`, `commitPart`, `treeWord`, `isWord`, `dashFrom`, `lemmaScriptClause`, `itself`, `palClauses`, `runEnd`, `csharpStrings`, `verbatimText`, `takesClauses`, `callReaches`, `the`, `boldTexts`, `explained`, `unexplained`, `a`, `lineKind`, `lineTags`, `readScenarios`, `testNamesOf`, `linkTargetsOf`, `declaresName`, `isUnknownTest`, `isTestsFile`, `isMissingTest`, `isMarkedAbove`, `hostedTail`, `canState`, `nextPlace`, `firstPlace`

- **Description:** Checks that a plan has the readable plan's shape and that its scenarios match the unit's tests.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`promise-rules.ts:15-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L15-L19)

```typescript
export function readFrom(from: number[], s: number, row: boolean[]): number[] {
  //@ type e nat
  //@ requires 0 <= s && s < from.length && row.length === from.length
  // A reading goes on from a line only once it reaches that line, and reaches each boundary it hasn't yet through the line's allowed runs
  //@ ensures \result.length === from.length && forall(k: nat, k < from.length ==> \result[k] === (from[k] === -1 && from[s] !== -1 && s < k && row[k] ? s : from[k]))
```

[`promise-rules.ts:39-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L39-L45)

```typescript
export function cutsOf(from: number[], n: number): number[] {
  //@ requires n >= 0 && from.length === n + 1 && from[0] === 0 && from[n] !== -1
  //@ requires forall(k: nat, 0 < k && k <= n && from[k] !== -1 ==> 0 <= from[k] && from[k] < k && from[from[k]] !== -1)
  // The reading rule's runs end at the last line, start at the first, and each starts where its reading reached the boundary it ends at
  //@ ensures \result.length >= 1 && \result[0] === n && \result[\result.length - 1] === 0 && forall(i: nat, i + 1 < \result.length ==> \result[i + 1] === from[\result[i]] && \result[i + 1] < \result[i])
  //@ ensures forall(i: nat, i < \result.length ==> 0 <= \result[i] && \result[i] <= n)
  //@ type j nat
```

[`promise-rules.ts:68-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L68-L73)

```typescript
export function bestIndex(shared: number[], pool: number[]): number {
  //@ requires shared.length === pool.length
  //@ requires forall(i: nat, i < pool.length ==> pool[i] >= 1 && shared[i] >= 0)
  //@ type i nat
  // The nearest-sentence rule names the first candidate whose share of words is the largest
  //@ ensures (shared.length === 0 ==> \result === -1) && (shared.length > 0 ==> 0 <= \result && \result < shared.length && forall(j: nat, j < shared.length ==> shared[j] * pool[\result] <= shared[\result] * pool[j]) && forall(j: nat, j < \result ==> shared[j] * pool[\result] < shared[\result] * pool[j]))
```

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  // A line inside an open block comment is a comment that runs to the block's closer, which closes the block, or to the line's end
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  // Outside a block comment, a //@ line is a comment only when it is a //@ contract line, whose text follows the word contract
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  // Outside a block comment, a line comment's text is what follows its slashes and the exclamation mark after them, if there is one
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  // Outside a block comment, a line opening one reads from after its stars to its closer, or to the line's end, leaving the block open
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  // Outside a block comment, a TLA+ line comment's text is what follows its backslash and stars
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  // Outside a block comment, a line that opens with none of its language's comment marks is code, never a comment
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

[`outline-rules.ts:173-176`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L173-L176)

```typescript
export function decodeEntities(text: string): string {
  //@ type i nat
  // Decoding a plan's text replaces each numeric reference, and each of the six names it supports in any case, with its character in one pass, and keeps every other character as written
  //@ ensures \result === decodedFrom(text, 0)
```

[`outline-rules.ts:282-286`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L282-L286)

```typescript
export function readTag(line: string): TagReading {
  //@ type at nat
  //@ type restFrom nat
  // A tag is read only when it closes within the one line it is given, and a quoted value is read up to its closing quote and then decoded
  //@ ensures \result === tagOf(line)
```

[`plan-verdict-rules.ts:20-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L20-L27)

```typescript
export function planVerdict(misses: number, problems: number, unread: number, testsRead: boolean): string {
  //@ requires misses >= 0 && problems >= 0 && unread >= 0
  // Plan check fails a plan exactly when a contract calls a name the Glossary doesn't explain, or the plan breaks its shape or its tests
  //@ ensures \result === "fails" <==> (misses > 0 || problems > 0)
  // Plan check passes a plan exactly when it finds no problem and read every contract and test the plan names
  //@ ensures \result === "passes" <==> (misses === 0 && problems === 0 && unread === 0 && testsRead)
  // Plan check leaves a plan unchecked when it finds no problem but couldn't read a contract or test the plan names
  //@ ensures misses === 0 && problems === 0 && (unread > 0 || !testsRead) ==> \result === "unchecked"
```

[`plan-verdict-rules.ts:53-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L53-L60)

```typescript
export function mergeUnread(first: UnreadContracts[], second: UnreadContracts[]): UnreadContracts[] {
  // Plan check names every contract either check couldn't read, adding those only the second check names once each, in the order it names them, with the first reason it gave
  //@ ensures \result.length >= first.length
  //@ ensures forall(i: nat, i < first.length ==> \result[i] === first[i])
  //@ ensures forall(j: nat, j < second.length ==> exists(k: nat, k < \result.length && \result[k].contracts === second[j].contracts))
  //@ ensures forall(k: nat, first.length <= k && k < \result.length ==> exists(j: nat, j < second.length && \result[k] === second[j] && forall(m: nat, m < j ==> second[m].contracts !== second[j].contracts)))
  //@ ensures forall(k: nat, first.length <= k && k < \result.length ==> forall(m: nat, m < k ==> \result[m].contracts !== \result[k].contracts))
  //@ ensures forall(m: nat, forall(k: nat, first.length <= m && m < k && k < \result.length ==> forall(j: nat, j < second.length && second[j].contracts === \result[k].contracts ==> exists(i: nat, i < j && second[i].contracts === \result[m].contracts))))
```

[`plan-verdict-rules.ts:82-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L82-L88)

```typescript
export function boldLabelText(paragraph: string): string {
  // The bold label rule takes the text between a paragraph's opening and closing pairs of asterisks when it holds no asterisk, drops one colon that ends a longer text, and allows one colon after the bold
  //@ ensures paragraph.length >= 7 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1 && paragraph.slice(paragraph.length - 4, paragraph.length - 3) === ":" ==> \result === paragraph.slice(2, paragraph.length - 4)
  //@ ensures paragraph.length >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1 && !(paragraph.length >= 7 && paragraph.slice(paragraph.length - 4, paragraph.length - 3) === ":") ==> \result === paragraph.slice(2, paragraph.length - 3)
  //@ ensures paragraph.length >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1 && paragraph.slice(paragraph.length - 3, paragraph.length - 2) === ":" ==> \result === paragraph.slice(2, paragraph.length - 3)
  //@ ensures paragraph.length >= 5 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1 && !(paragraph.length >= 6 && paragraph.slice(paragraph.length - 3, paragraph.length - 2) === ":") ==> \result === paragraph.slice(2, paragraph.length - 2)
  //@ ensures \result !== "" ==> paragraph.length >= 5 && paragraph.slice(0, 2) === "**" && ((paragraph.length >= 6 && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1) || (paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1))
```

[`plan-verdict-rules.ts:102-107`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L102-L107)

```typescript
export function groupKindOf(label: string): string {
  // The group rule reads a label as a group only when it is Tests, Formal spec or Formal model, with an optional s on the last two
  //@ ensures label === "Tests" ==> \result === "tests"
  //@ ensures label === "Formal spec" || label === "Formal specs" ==> \result === "spec"
  //@ ensures label === "Formal model" || label === "Formal models" ==> \result === "model"
  //@ ensures !(label === "Tests" || label === "Formal spec" || label === "Formal specs" || label === "Formal model" || label === "Formal models") ==> \result === ""
```

[`plan-verdict-rules.ts:115-119`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L115-L119)

```typescript
export function groupLabelOf(kind: string, count: number): string {
  // A group's label is Tests, or Formal spec or Formal model with an s when the group holds more than one
  //@ ensures kind === "tests" ==> \result === "Tests"
  //@ ensures kind !== "tests" && count > 1 ==> \result === "Formal " + kind + "s"
  //@ ensures kind !== "tests" && count <= 1 ==> \result === "Formal " + kind
```

[`plan-verdict-rules.ts:126-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L126-L129)

```typescript
export function sectionReferenceOf(title: string): string {
  // A message names a heading that starts with a digit by its § number, and any other heading in double quotes
  //@ ensures title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1 ==> \result === "§" + title
  //@ ensures !(title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1) ==> \result === "\"" + title + "\""
```

[`plan-verdict-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L135-L137)

```typescript
export function isRefutedTestName(name: string): boolean {
  // A test is a claim the checker must refuse exactly when its name starts with refuted_
  //@ ensures \result <==> name.slice(0, 8) === "refuted_"
```

[`plan-verdict-rules.ts:145-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L145-L147)

```typescript
export function isTestNameText(name: string): boolean {
  // A name is a SPOT's when it starts with spot or Spot then _, a capital or a digit, and a refuted SPOT's when it starts with refuted_
  //@ ensures \result <==> ((name.length >= 5 && (name.slice(0, 4) === "spot" || name.slice(0, 4) === "Spot") && (name.slice(4, 5) === "_" || "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(name.slice(4, 5)) !== -1)) || name.slice(0, 8) === "refuted_")
```

[`subsection-rules.ts:80-84`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L80-L84)

```typescript
export function numberedTitle(title: string): NumberedTitle {
  // An entrypoint heading's number is the digits it opens with, read only when a period and white space follow them and its name after them is one line
  //@ ensures numbered(title) ==> \result.digits === title.slice(0, runEndFrom(title, 0, 0)) && \result.name === title.slice(runEndFrom(title, runEndFrom(title, 0, 0) + 1, 1), title.length)
  // A heading that doesn't read as numbered has no number, and its name is the whole heading
  //@ ensures !numbered(title) ==> \result.digits === "" && \result.name === title
```

[`subsection-rules.ts:35-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L35-L43)

```typescript
//@ pure
export function runEndFrom(text: string, at: number, kind: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases text.length - at
  if (at >= text.length) return at;
  if (!inClass(text.slice(at, at + 1), kind)) return at;
  return runEndFrom(text, at + 1, kind);
}
```

[`subsection-rules.ts:107-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L107-L110)

```typescript
export function numberIs(digits: string, place: number): boolean {
  // An entrypoint's number is right exactly when its digits' decimal value is its place counting from 1, so 2 and 02 both number the second
  //@ ensures \result <==> (digits.length > 0 && forall(k: nat, k < digits.length ==> inClass(digits.slice(k, k + 1), 0)) && decimalOf(digits, digits.length) === place)
  //@ type i nat
```

[`subsection-rules.ts:94-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L94-L100)

```typescript
//@ pure
export function decimalOf(digits: string, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return decimalOf(digits, n - 1) * 10 + "0123456789".indexOf(digits.slice(n - 1, n));
}
```

[`subsection-rules.ts:24-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L24-L32)

```typescript
//@ pure
export function inClass(c: string, kind: number): boolean {
  // Note: a call is the class test itself, which the loops below rely on.
  //@ ensures \result === inClass(c, kind)
  if (c.length !== 1) return false;
  if (kind === 0) return "0123456789".indexOf(c) >= 0;
  if (kind === 1) return " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
  return "\n\r\u2028\u2029".indexOf(c) < 0;
}
```

[`subsection-rules.ts:130-135`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L130-L135)

```typescript
export function subsectionOrder(title: string): number {
  // An entrypoint's subsections are Formal Spec, Formal Model and Invariants, in that order, and no other heading is one
  //@ ensures title === "Formal Spec" ==> \result === 0
  //@ ensures title === "Formal Model" ==> \result === 1
  //@ ensures title === "Invariants" ==> \result === 2
  //@ ensures title !== "Formal Spec" && title !== "Formal Model" && title !== "Invariants" ==> \result === -1
```

[`subsection-rules.ts:143-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L143-L146)

```typescript
export function outOfOrder(seen: number[], order: number): boolean {
  // An entrypoint's subsection is out of order exactly when one before it under the same heading comes at or after it, so each comes once and in order
  //@ ensures \result <==> exists(k: nat, k < seen.length && seen[k] >= order)
  //@ type k nat
```

[`subsection-rules.ts:183-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L183-L186)

```typescript
export function foldKind(title: string): string {
  // A fold is an entrypoint's own only when its title is Formal spec or Formal model, maybe with an s, or with of and a one-line name after them
  //@ ensures \result === (title.slice(0, 11) === "Formal spec" ? (kindEnds(title, 11) ? "spec" : "") : title.slice(0, 12) === "Formal model" && kindEnds(title, 12) ? "model" : "")
  //@ type e nat
```

[`subsection-rules.ts:203-207`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L203-L207)

```typescript
export function homeOf(kind: string): number {
  // An entrypoint's formal spec stands under Formal Spec, its formal model under Formal Model, and each invariant's fold under Invariants
  //@ ensures kind === "spec" ==> \result === 0
  //@ ensures kind === "model" ==> \result === 1
  //@ ensures kind !== "spec" && kind !== "model" ==> \result === 2
```

[`commit-link-rules.ts:242-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L242-L249)

```typescript
export function linkPinsCommit(target: string, parsed: boolean, hostname: string, pathname: string, hasVersion: boolean, version: string): boolean {
  // A link to a heading, a root path or a mail address needs no commit, and a link with no scheme, two slashes included, names none
  //@ ensures target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0) ==> \result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && !startsWithScheme(target) ==> !\result
  // An Azure DevOps repository's link names its commit exactly when its version is GC and a commit's hex name, in any case
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && parsed && azureGitLink(hostname, pathname) ==> (\result <==> hasVersion && sameIgnoringCase(version, 0, "gc", 0) && isCommitName(version.slice(2, version.length)))
  // Any other link to a code host's file names its commit exactly when its ref after blob, src, tree or raw is a commit's hex name of 7 to 40 digits
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && !(parsed && azureGitLink(hostname, pathname)) ==> (\result <==> linkRef(target) === "" || isCommitName(linkRef(target)))
```

[`commit-link-rules.ts:45-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L45-L55)

```typescript
//@ pure
export function sameIgnoringCase(s: string, i: number, lower: string, k: number): boolean {
  //@ type i nat
  //@ type k nat
  // Note: a call is the comparison itself, which the rules below rely on; it runs at most as many times as `lower` is long.
  //@ ensures \result === sameIgnoringCase(s, i, lower, k)
  //@ decreases lower.length - k
  if (k >= lower.length) return true;
  if (asciiLower(s.slice(i + k, i + k + 1)) !== lower.slice(k, k + 1)) return false;
  return sameIgnoringCase(s, i, lower, k + 1);
}
```

[`commit-link-rules.ts:223-231`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L223-L231)

```typescript
//@ pure
export function azureGitLink(hostname: string, pathname: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on.
  //@ ensures \result === azureGitLink(hostname, pathname)
  const n = hostname.length;
  const devAzure = n >= 13 && sameIgnoringCase(hostname, n - 13, "dev.azure.com", 0) && (n === 13 || hostname.slice(n - 14, n - 13) === ".");
  const visualStudio = n >= 17 && sameIgnoringCase(hostname, n - 17, ".visualstudio.com", 0);
  return (devAzure || visualStudio) && pathname.indexOf("/_git/") >= 0;
}
```

[`commit-link-rules.ts:89-94`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L89-L94)

```typescript
//@ pure
export function isCommitName(s: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on; its run is at most 40 characters, since the length is checked first.
  //@ ensures \result === isCommitName(s)
  return s.length >= 7 && s.length <= 40 && runEndFrom(s, 0, 2) === s.length;
}
```

[`commit-link-rules.ts:290-296`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L290-L296)

```typescript
export function commitPart(host: string, parts: string[]): number {
  // A link to code is compared without its ref: GitHub's after blob, tree or raw, Bitbucket's after src, and elsewhere the ref after GitLab's first -/blob, -/tree or -/raw
  //@ ensures host === "github.com" ==> \result === (parts.length > 5 && treeWord(parts[3]) ? 4 : -1)
  //@ ensures host === "bitbucket.org" ==> \result === (parts.length > 5 && isWord(parts[3], "src") ? 4 : -1)
  //@ ensures host !== "github.com" && host !== "bitbucket.org" && dashFrom(parts, 0) > 2 && parts.length > dashFrom(parts, 0) + 3 && treeWord(parts[dashFrom(parts, 0) + 1]) ==> \result === dashFrom(parts, 0) + 2
  //@ ensures host !== "github.com" && host !== "bitbucket.org" && !(dashFrom(parts, 0) > 2 && parts.length > dashFrom(parts, 0) + 3 && treeWord(parts[dashFrom(parts, 0) + 1])) ==> \result === -1
  //@ type g nat
```

[`commit-link-rules.ts:266-271`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L266-L271)

```typescript
//@ pure
export function treeWord(part: string): boolean {
  // Note: a call is the rule itself, which the commit's place relies on.
  //@ ensures \result === treeWord(part)
  return isWord(part, "blob") || isWord(part, "tree") || isWord(part, "raw");
}
```

[`commit-link-rules.ts:258-263`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L258-L263)

```typescript
//@ pure
export function isWord(part: string, word: string): boolean {
  // Note: a call is the rule itself, which the commit's place relies on.
  //@ ensures \result === isWord(part, word)
  return part.length === word.length && sameIgnoringCase(part, 0, word, 0);
}
```

[`commit-link-rules.ts:274-282`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L274-L282)

```typescript
//@ pure
export function dashFrom(parts: string[], i: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases parts.length - i
  if (i >= parts.length) return i;
  if (parts[i] === "-") return i;
  return dashFrom(parts, i + 1);
}
```

[`contract-name-rules.ts:161-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L161-L165)

```typescript
export function lemmaScriptClause(comment: string, marker: string, keywords: string[]): ClauseRead {
  // The LemmaScript reader takes a comment as a clause exactly when, trimmed, it starts with lsc's prefix and then one of lsc's expression keywords as its first word, and the clause is the rest
  //@ ensures \result.read <==> (trimmedOf(comment).slice(0, marker.length) === marker && keywords.includes(firstWord(afterMarker(comment, marker))))
  //@ ensures \result.read ==> \result.clause === afterMarker(comment, marker).slice(firstWord(afterMarker(comment, marker)).length, afterMarker(comment, marker).length)
  //@ ensures !\result.read ==> \result.clause === ""
```

[`contract-name-rules.ts:69-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L69-L76)

```typescript
//@ pure
export function runEndFrom(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  //@ decreases s.length - j
  if (j < s.length && ofKind(s.slice(j, j + 1), k)) return runEndFrom(s, j + 1, k);
  return j;
}
```

[`contract-name-rules.ts:27-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L27-L32)

```typescript
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
```

[`contract-name-rules.ts:244-246`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L244-L246)

```typescript
export function palClauses(text: string, macros: string[]): string[] {
  // The PAL reader takes, in order, the text inside the parentheses of each clause macro named as a whole word, not after a dot, with only whitespace before its opening parenthesis
  //@ ensures \result === palClausesFrom(text, macros, 0, [])
```

[`contract-name-rules.ts:79-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L79-L83)

```typescript
export function runEnd(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === runEndFrom(s, j, k)
```

[`contract-name-rules.ts:362-364`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L362-L364)

```typescript
export function csharpStrings(s: string): CsharpString[] {
  // The C# reader takes, in order, each string literal of an attribute's arguments, verbatim or not, from its opening quote to the quote that closes it
  //@ ensures \result === csharpStringsFrom(s, 0, [])
```

[`contract-name-rules.ts:397-399`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L397-L399)

```typescript
export function verbatimText(raw: string): string {
  // The C# reader reads a verbatim string's text with each pair of quotes, taken from the left, as one quote
  //@ ensures \result === unpairedFrom(raw, 0, "")
```

[`contract-name-rules.ts:439-441`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L439-L441)

```typescript
export function takesClauses(written: string, ns: string, attributes: string[]): boolean {
  // The C# reader takes an attribute's strings as clauses exactly when its name, trimmed, without the namespace pal-csharp declares and without the suffix Attribute, is one pal-csharp gives a string
  //@ ensures \result <==> attributes.includes(attributeNameOf(written, ns))
```

[`contract-name-rules.ts:468-472`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L468-L472)

```typescript
export function callReaches(extension: string, hasReceiver: boolean, receiver: string, isMethod: boolean): boolean {
  // The plan check counts a call as one of a spec function the plan defines only in the call's shape: a method call a method, a free call a free function, and in C# a call through a type a static one
  //@ ensures extension === "rs" ==> (\result <==> hasReceiver === isMethod)
  //@ ensures extension === "cs" ==> (\result <==> (!hasReceiver || isTypeNameOf(receiver) !== isMethod))
  //@ ensures (extension !== "rs" && extension !== "cs") ==> (\result <==> (!hasReceiver && !isMethod))
```

[`contract-name-rules.ts:498-500`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L498-L500)

```typescript
export function boldTexts(text: string): string[] {
  // The plan check takes as the Glossary's terms, in order, each text it sets in bold between two asterisks and two asterisks with no asterisk inside
  //@ ensures \result === boldFrom(text, 0, false, 0, [])
```

[`contract-name-rules.ts:637-639`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L637-L639)

```typescript
export function explained(terms: string[], name: string): boolean {
  // The plan check takes a name as explained exactly when a Glossary term shows it as a whole word in code, or is that name itself, trimmed
  //@ ensures \result === explainedFrom(terms, name, 0)
```

[`contract-name-rules.ts:673-676`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L673-L676)

```typescript
export function unexplained(names: string[], terms: string[]): number[] {
  //@ type \result nat[]
  // The plan check names, once and at its first call, each spec function a shown contract calls that no Glossary term explains
  //@ ensures \result === unexplainedFrom(names, terms, 0, [])
```

[`scenario-rules.ts:166-175`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L166-L175)

```typescript
export function lineKind(text: string, start: number, end: number): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === lineKind(text, start, end)
  //@ ensures \result === "comment" || \result === "tags" || \result === "feature" || \result === "scenario" || \result === "other"
  // A Gherkin line is a comment when it starts with #, a tag line with @, a Feature with Feature:, and a scenario with its keyword and no line break after it.
  //@ ensures \result === "comment" <==> start < end && text.slice(start, start + 1) === "#"
  //@ ensures \result === "tags" <==> start < end && text.slice(start, start + 1) === "@"
  //@ ensures \result === "feature" <==> holdsWithin(text, start, end, "Feature:")
  //@ ensures \result === "scenario" <==> !holdsWithin(text, start, end, "Feature:") && scenarioKeyword(text, start, end) > 0 && lineBreakAt(text, trimmedStart(text, start + scenarioKeyword(text, start, end), end), end) === end
```

[`scenario-rules.ts:236-242`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L236-L242)

```typescript
export function lineTags(text: string, start: number, end: number): string[] {
  //@ type start nat
  //@ type end nat
  //@ type at nat
  //@ requires start <= end && end <= text.length
  // A tag line's tags are its runs of characters between spaces, in order, each less one leading @.
  //@ ensures \result === tagsFrom(text, start, end, "", false, [])
```

[`scenario-rules.ts:317-322`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L317-L322)

```typescript
export function readScenarios(text: string): GherkinScenarios {
  //@ type at nat
  //@ type lineStart nat
  // Every scenario of a Gherkin block is read with the tags written above it and above its Feature, and no other.
  //@ ensures \result === scenariosFrom(text, 0, 0, [], [], noScenarios())
  //@ ensures \result.tags.length === \result.titles.length && \result.own.length === \result.titles.length
```

[`scenario-rules.ts:370-374`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L370-L374)

```typescript
export function testNamesOf(own: string[]): string[] {
  //@ type k nat
  // A scenario's test names are its own tags other than its evidence tags, in order, each once as written.
  //@ ensures forall(i: nat, i < \result.length ==> !isEvidenceTag(\result[i]))
  //@ ensures \result === namesFrom(own, 0, [])
```

[`scenario-rules.ts:450-454`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L450-L454)

```typescript
export function linkTargetsOf(text: string): string[] {
  //@ type at nat
  // A link's target is read as written: the characters after the ] and ( that open it, up to the first ), # or space, and a link with none is no target.
  //@ ensures \result === targetsFrom(text, 0, [])
  //@ ensures forall(i: nat, i < \result.length ==> \result[i] !== "")
```

[`plan-test-rules.ts:58-61`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L58-L61)

```typescript
export function declaresName(names: string[], name: string): boolean {
  //@ type i nat
  // A file declares a test a scenario names when one of its declarations has that name, whole or as the part after its last dot
  //@ ensures \result <==> exists(i: nat, i < names.length && (names[i] === name || isLastPart(names[i], name)))
```

[`plan-test-rules.ts:101-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L101-L104)

```typescript
export function isUnknownTest(tags: string[], ran: string[], names: string[], declared: string[][]): boolean {
  //@ type f nat
  // The plan check reports a scenario whose check ran and that names one test when no file it read declares that test
  //@ ensures \result <==> (names.length === 1 && exists(i: nat, i < tags.length && ran.includes(tags[i])) && forall(g: nat, g < declared.length ==> !exists(i: nat, i < declared[g].length && (declared[g][i] === names[0] || isLastPart(declared[g][i], names[0])))))
```

[`plan-test-rules.ts:126-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L126-L129)

```typescript
export function isTestsFile(linked: boolean, names: string[], scenarioTests: string[], linkedNames: string[]): boolean {
  //@ type k nat
  // A file is one of the unit's tests files when a formal group links it or it declares a test some scenario names that no linked file declares
  //@ ensures \result <==> (linked || exists(j: nat, j < scenarioTests.length && exists(i: nat, i < names.length && (names[i] === scenarioTests[j] || isLastPart(names[i], scenarioTests[j]))) && !exists(i: nat, i < linkedNames.length && (linkedNames[i] === scenarioTests[j] || isLastPart(linkedNames[i], scenarioTests[j])))))
```

[`plan-test-rules.ts:150-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L150-L153)

```typescript
export function isMissingTest(test: boolean, name: string, last: string, scenarioTests: string[]): boolean {
  //@ requires isLastPart(name, last)
  // The plan check reports each test of the unit's tests files that no scenario names, whole or by the part of its name after the last dot
  //@ ensures \result <==> (test && !scenarioTests.includes(name) && !scenarioTests.includes(last))
```

[`plan-test-rules.ts:198-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L198-L202)

```typescript
export function isMarkedAbove(trimmed: string[], above: number, markers: string[], syntax: CommentSyntax): boolean {
  //@ type above nat
  //@ type count nat
  // A declaration carries a test's marker when the comment and attribute lines right above it, read up to the first other line, hold that marker
  //@ ensures \result <==> holdsOne(commentsAbove(trimmed, above, false, syntax), markers)
```

[`plan-test-rules.ts:228-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L228-L232)

```typescript
export function hostedTail(parts: string[], known: Set<string>): number {
  //@ type at nat
  // A hosted link names the longest tail of its path after the ref's first part that is a repository file, and no file when no tail is one
  //@ ensures \result === 0 || exists(a: nat, \result === a && 1 <= a && a < parts.length && known.has(parts.slice(a, parts.length).join("/")) && forall(b: nat, 1 <= b && b < a ==> !known.has(parts.slice(b, parts.length).join("/"))))
  //@ ensures \result === 0 ==> forall(a: nat, 1 <= a && a < parts.length ==> !known.has(parts.slice(a, parts.length).join("/")))
```

[`plan-test-rules.ts:247-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L247-L249)

```typescript
export function canState(model: boolean, promise: boolean, note: boolean): boolean {
  // A comment can state an invariant's sentence when it is a promise comment in code, or any comment in a model, and is not a note
  //@ ensures \result <==> ((model || promise) && !note)
```

[`plan-test-rules.ts:258-262`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L258-L262)

```typescript
export function nextPlace(has: boolean, prev: string, annotated: boolean, place: string): string {
  // A name is asked about at its first contract with no promise comment, and no longer once any contract of that name carries one
  //@ ensures annotated || (has && prev === "") ==> \result === ""
  //@ ensures !annotated && has && prev !== "" ==> \result === prev
  //@ ensures !annotated && !has ==> \result === place
```

[`plan-test-rules.ts:268-272`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L268-L272)

```typescript
export function firstPlace(places: string[]): string {
  //@ type k nat
  // The question about an invariant points at the first of its entrypoint's names that is asked about, and there is none when no name is
  //@ ensures \result === "" <==> forall(j: nat, j < places.length ==> places[j] === "")
  //@ ensures \result !== "" ==> exists(j: nat, j < places.length && \result === places[j] && forall(i: nat, i < j ==> places[i] === ""))
```

</details>

### Invariants

<details>
<summary>Plan check refuses a plan whose sections are out of the shape, or missing</summary>

```mermaid
flowchart LR
    plan["# Summary, # Glossary, # Entrypoints"] --> order{"Summary, Entrypoints, Glossary in order?"}
    order -- no --> refused["refused, naming the section"]
    order -- yes --> next["next check"]
```

**Caption:** A plan with its Glossary before its Entrypoints is refused, and the message names the section.

**Tests**

<details>
<summary>Scenario: a section out of the shape, or missing, is refused</summary>

```gherkin
@integration @passed
Scenario: a section out of the shape, or missing, is refused
  Given a plan whose Glossary comes before its Entrypoints
  When  plan check runs
  Then  it fails and names the section
```

</details>

</details>

<details>
<summary>Plan check refuses a link to code that names no commit</summary>

```mermaid
flowchart LR
    l["src/refunds.rs#L38-L48 on main"] --> c{"names a commit?"}
    c -- no --> refused["refused"]
    c -- yes --> ok["kept"]
```

**Caption:** A link to code at main, rather than at a commit, is refused.

**Tests**

<details>
<summary>Scenario: a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece</summary>

```gherkin
@integration @passed
Scenario: a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece
  Given a plan linking code at main
  When  plan check runs
  Then  it fails on that link
```

</details>

</details>

<details>
<summary>Plan check reads a promise comment as an invariant's sentence word for word, ignoring only spaces, a final period and the first letter's case</summary>

```mermaid
flowchart LR
    c["// The PATH line puts ... after them."] --> s{"the title, word for word?"}
    s -- yes --> ok["the clause states that invariant"]
    s -- "one word differs" --> no["refused"]
```

**Caption:** A comment that differs from its invariant's title by one word is refused; a final period is not a difference.

**Tests**

<details>
<summary>Scenario: a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period</summary>

```gherkin
@integration @passed
Scenario: a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period
  Given a promise comment wrapped over two lines, ending with a period
  When  plan check compares it with its invariant's title
  Then  they match
```

</details>

</details>

<details>
<summary>Plan check refuses an invariant without its tests, their status, its formal group or its storyboard</summary>

```mermaid
flowchart LR
    f["invariant fold with no **Tests**"] --> t{"tests with a status tag?"}
    t -- no --> refused["refused"]
    t -- yes --> ok["kept"]
```

**Caption:** An invariant that shows no test, or a test with no status, is refused.

**Tests**

<details>
<summary>Scenario: an invariant without its tests, their status, its formal group or its storyboard is refused</summary>

```gherkin
@integration @passed
Scenario: an invariant without its tests, their status, its formal group or its storyboard is refused
  Given an invariant fold with no Tests group
  When  plan check runs
  Then  it fails on that invariant
```

</details>

</details>

<details>
<summary>A reading goes on from a line only once it reaches that line, and reaches each boundary it hasn't yet through the line's allowed runs</summary>

```mermaid
flowchart LR
  A["[0, -1, -1]"] -- "line 0: runs to 1 and 2 allowed" --> B["[0, 0, 0]"]
  B -- "line 1: run to 2 allowed" --> C["[0, 0, 0]: boundary 2 keeps its run from line 0"]
```

**Caption:** Reading line 0 reaches boundaries 1 and 2, so line 1's run to 2 changes nothing. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal spec**

[`promise-rules.ts:15-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L15-L19)

```typescript
export function readFrom(from: number[], s: number, row: boolean[]): number[] {
  //@ type e nat
  //@ requires 0 <= s && s < from.length && row.length === from.length
  // A reading goes on from a line only once it reaches that line, and reaches each boundary it hasn't yet through the line's allowed runs
  //@ ensures \result.length === from.length && forall(k: nat, k < from.length ==> \result[k] === (from[k] === -1 && from[s] !== -1 && s < k && row[k] ? s : from[k]))
```

**Tests**

<details>
<summary>Scenario: two lines that read as one sentence together are read as that one sentence, though each reads as a sentence on its own.</summary>

```gherkin
@test @proved @spotWrappedSentenceFirst
Scenario: two lines that read as one sentence together are read as that one sentence, though each reads as a sentence on its own.
  Given the reading [0, -1, -1] of two lines, line 0's runs to 1 and 2 allowed, then line 1's run to 2
  When  readFrom reads line 0, then line 1
  Then  boundary 2 keeps its first run, from line 0
```

</details>

<details>
<summary>Scenario: refuted: wrapped sentence split</summary>

```gherkin
@test @refuted @refuteWrappedSentenceSplit
Scenario: refuted: wrapped sentence split
  Given the reading [0, -1, -1] of two lines, line 0's runs to 1 and 2 allowed, then line 1's run to 2
  When  readFrom reads line 0, then line 1
  Then  boundary 2 would start at line 1, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: two stacked sentences are read as two, the second starting at the second line.</summary>

```gherkin
@test @proved @spotStackedSentences
Scenario: two stacked sentences are read as two, the second starting at the second line.
  Given the reading [0, -1, -1] of two lines, line 0's run to 1 allowed, then line 1's run to 2
  When  readFrom reads line 0, then line 1
  Then  boundary 2 starts at line 1
```

</details>

<details>
<summary>Scenario: a sentence wrapped over two lines reads only as a whole: its first line alone reaches nothing.</summary>

```gherkin
@test @proved @spotWrappedFirstLineAlone
Scenario: a sentence wrapped over two lines reads only as a whole: its first line alone reaches nothing.
  Given the reading [0, -1, -1] of two lines and only line 0's run to 2 allowed
  When  readFrom reads line 0
  Then  boundary 1 stays unreached: -1
```

</details>

<details>
<summary>Scenario: and the two lines together reach the end.</summary>

```gherkin
@test @proved @spotWrappedWhole
Scenario: and the two lines together reach the end.
  Given the reading [0, -1, -1] of two lines and only line 0's run to 2 allowed
  When  readFrom reads line 0
  Then  boundary 2 starts at line 0
```

</details>

<details>
<summary>Scenario: a line no sentence covers leaves the end unreached.</summary>

```gherkin
@test @proved @spotUnreadLine
Scenario: a line no sentence covers leaves the end unreached.
  Given the reading [0, -1, -1] of two lines, line 0's run to 1 allowed and none of line 1's
  When  readFrom reads line 0, then line 1
  Then  boundary 2 stays unreached: -1
```

</details>

<details>
<summary>Scenario: refuted: unread line reached</summary>

```gherkin
@test @refuted @refuteUnreadLineReached
Scenario: refuted: unread line reached
  Given the reading [0, -1, -1] of two lines, line 0's run to 1 allowed and none of line 1's
  When  readFrom reads line 0, then line 1
  Then  boundary 2 would be reached, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an allowed run from a line no reading reaches leaves its end unreached.</summary>

```gherkin
@test @proved @spotUnreachedStart
Scenario: an allowed run from a line no reading reaches leaves its end unreached.
  Given the reading [0, -1, -1] of two lines, none of line 0's runs allowed, then line 1's run to 2
  When  readFrom reads line 0, then line 1
  Then  boundary 2 stays unreached: -1
```

</details>

<details>
<summary>Scenario: refuted: unreached start read</summary>

```gherkin
@test @refuted @refuteUnreachedStartRead
Scenario: refuted: unreached start read
  Given the reading [0, -1, -1] of two lines, none of line 0's runs allowed, then line 1's run to 2
  When  readFrom reads line 0, then line 1
  Then  boundary 2 would be reached, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period</summary>

```gherkin
@integration @passed
Scenario: a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

<details>
<summary>Scenario: the reading, splitting and nearest-sentence rules answer as the loops they replaced, over generated comments</summary>

```gherkin
@integration @passed
Scenario: the reading, splitting and nearest-sentence rules answer as the loops they replaced, over generated comments
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>The reading rule's runs end at the last line, start at the first, and each starts where its reading reached the boundary it ends at</summary>

```mermaid
flowchart LR
  A["reading [0, 0, 1]"] --> B["cut at 2"] --> C["cut at 1 = from[2]"] --> D["cut at 0 = from[1]"]
```

**Caption:** The reading [0, 0, 1] cuts two lines at 2, 1 and 0, so they read as two sentences. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal spec**

[`promise-rules.ts:39-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L39-L45)

```typescript
export function cutsOf(from: number[], n: number): number[] {
  //@ requires n >= 0 && from.length === n + 1 && from[0] === 0 && from[n] !== -1
  //@ requires forall(k: nat, 0 < k && k <= n && from[k] !== -1 ==> 0 <= from[k] && from[k] < k && from[from[k]] !== -1)
  // The reading rule's runs end at the last line, start at the first, and each starts where its reading reached the boundary it ends at
  //@ ensures \result.length >= 1 && \result[0] === n && \result[\result.length - 1] === 0 && forall(i: nat, i + 1 < \result.length ==> \result[i + 1] === from[\result[i]] && \result[i + 1] < \result[i])
  //@ ensures forall(i: nat, i < \result.length ==> 0 <= \result[i] && \result[i] <= n)
  //@ type j nat
```

**Tests**

<details>
<summary>Scenario: two stacked sentences are cut at the end, at the second line and at the start.</summary>

```gherkin
@test @proved @spotStackedCuts
Scenario: two stacked sentences are cut at the end, at the second line and at the start.
  Given the starts [0, 0, 1] for two lines
  When  cutsOf walks them back
  Then  it cuts at 2, 1 and 0
```

</details>

<details>
<summary>Scenario: refuted: stacked cuts merged</summary>

```gherkin
@test @refuted @refuteStackedCutsMerged
Scenario: refuted: stacked cuts merged
  Given the starts [0, 0, 1] for two lines
  When  cutsOf walks them back
  Then  it would cut only twice, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: no lines are cut only at the start.</summary>

```gherkin
@test @proved @spotNoLinesCuts
Scenario: no lines are cut only at the start.
  Given the starts [0] for no lines
  When  cutsOf walks them back
  Then  it cuts only at 0
```

</details>

</details>

<details>
<summary>The nearest-sentence rule names the first candidate whose share of words is the largest</summary>

```mermaid
flowchart LR
  A["candidate 0: 1 of 2 words"] --> T{"1 x 4 = 2 x 2"}
  B["candidate 1: 2 of 4 words"] --> T
  T -- tie --> R["names candidate 0"]
```

**Caption:** Two candidates share half their words, and the nearest-sentence rule names the first. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal spec**

[`promise-rules.ts:68-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L68-L73)

```typescript
export function bestIndex(shared: number[], pool: number[]): number {
  //@ requires shared.length === pool.length
  //@ requires forall(i: nat, i < pool.length ==> pool[i] >= 1 && shared[i] >= 0)
  //@ type i nat
  // The nearest-sentence rule names the first candidate whose share of words is the largest
  //@ ensures (shared.length === 0 ==> \result === -1) && (shared.length > 0 ==> 0 <= \result && \result < shared.length && forall(j: nat, j < shared.length ==> shared[j] * pool[\result] <= shared[\result] * pool[j]) && forall(j: nat, j < \result ==> shared[j] * pool[\result] < shared[\result] * pool[j]))
```

**Tests**

<details>
<summary>Scenario: of two candidates with the same share of words, the first is named.</summary>

```gherkin
@test @proved @spotTiedShareFirst
Scenario: of two candidates with the same share of words, the first is named.
  Given shares 1 of 2 and 2 of 4
  When  bestIndex picks
  Then  it names candidate 0
```

</details>

<details>
<summary>Scenario: refuted: tied share last</summary>

```gherkin
@test @refuted @refuteTiedShareLast
Scenario: refuted: tied share last
  Given shares 1 of 2 and 2 of 4
  When  bestIndex picks
  Then  it would name candidate 1, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a candidate sharing more of its words is named over an earlier one.</summary>

```gherkin
@test @proved @spotLargerShare
Scenario: a candidate sharing more of its words is named over an earlier one.
  Given shares 1 of 4 and 3 of 4
  When  bestIndex picks
  Then  it names candidate 1
```

</details>

<details>
<summary>Scenario: neighboring shares of words near 2^26 are ordered exactly: 67108862 of 67108863 beats 67108861 of 67108862.</summary>

```gherkin
@test @proved @spotNearBoundShare
Scenario: neighboring shares of words near 2^26 are ordered exactly: 67108862 of 67108863 beats 67108861 of 67108862.
  Given shares 67108861 of 67108862 and 67108862 of 67108863
  When  bestIndex picks
  Then  it names candidate 1
```

</details>

<details>
<summary>Scenario: no candidates name none.</summary>

```gherkin
@test @proved @spotNoCandidates
Scenario: no candidates name none.
  Given no candidates
  When  bestIndex picks
  Then  it names none: -1
```

</details>

<details>
<summary>Scenario: shares of words just below 2^26 are compared exactly, and in the order the division they replaced gave</summary>

```gherkin
@integration @passed
Scenario: shares of words just below 2^26 are compared exactly, and in the order the division they replaced gave
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>A line inside an open block comment is a comment that runs to the block's closer, which closes the block, or to the line's end</summary>

```mermaid
flowchart LR
  A["inside a block closed by */"] --> L["* the loan is due */"] --> T["text 1 to 18: the loan is due"] --> C["block closed"]
```

**Caption:** Inside an open block, the line's text runs from after its star to the closer, and the block closes. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal specs**

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  // A line inside an open block comment is a comment that runs to the block's closer, which closes the block, or to the line's end
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

**Tests**

<details>
<summary>Scenario: a line inside an open block comment runs to the block's closer, which closes the block, without the star that opens the line.</summary>

```gherkin
@test @proved @spotOpenBlockCloses
Scenario: a line inside an open block comment runs to the block's closer, which closes the block, without the star that opens the line.
  Given the line "* the loan is due */" inside a block closed by */
  When  commentCut reads it
  Then  its text runs from 1 to 18 and the block closes
```

</details>

<details>
<summary>Scenario: refuted: open block left open</summary>

```gherkin
@test @refuted @refuteOpenBlockLeftOpen
Scenario: refuted: open block left open
  Given the line "* the loan is due */" inside a block closed by */
  When  commentCut reads it
  Then  the block would stay open, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a line inside an open block comment without its closer runs to the line's end and leaves the block open.</summary>

```gherkin
@test @proved @spotOpenBlockRunsOn
Scenario: a line inside an open block comment without its closer runs to the line's end and leaves the block open.
  Given the line "the loan is due" inside a block closed by */
  When  commentCut reads it
  Then  its text runs from 0 to 15 and the block stays open
```

</details>

<details>
<summary>Scenario: commentsOf reads each line's comment text as the regular expressions it replaced did, over generated code blocks</summary>

```gherkin
@integration @passed
Scenario: commentsOf reads each line's comment text as the regular expressions it replaced did, over generated code blocks
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

<details>
<summary>Scenario: the comment rule cuts the text and leaves open the block the regular expressions did, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the comment rule cuts the text and leaves open the block the regular expressions did, astral characters and lone surrogates included
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

<details>
<summary>Scenario: an astral character before a block's closer moves the closer's offset by its two code units, and the text stays whole</summary>

```gherkin
@integration @passed
Scenario: an astral character before a block's closer moves the closer's offset by its two code units, and the text stays whole
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>Outside a block comment, a //@ line is a comment only when it is a //@ contract line, whose text follows the word contract</summary>

```mermaid
flowchart LR
  A["//@ contract The loan is due"] --> C["comment: text from 12"]
  B["//@ ensures x"] --> N["no comment"]
  D["//@ contracted"] --> N
```

**Caption:** Only a //@ contract line is a comment, and its text follows the word contract. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal specs**

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  // Outside a block comment, a //@ line is a comment only when it is a //@ contract line, whose text follows the word contract
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

**Tests**

<details>
<summary>Scenario: a //@ contract line is a comment whose text follows the word contract.</summary>

```gherkin
@test @proved @spotContractLine
Scenario: a //@ contract line is a comment whose text follows the word contract.
  Given the Rust line "//@ contract The loan is due" outside a block
  When  commentCut reads it
  Then  its text runs from 12 to 28
```

</details>

<details>
<summary>Scenario: a //@ ensures line is no comment.</summary>

```gherkin
@test @proved @spotEnsuresLine
Scenario: a //@ ensures line is no comment.
  Given the Rust line "//@ ensures x" outside a block
  When  commentCut reads it
  Then  it is no comment
```

</details>

<details>
<summary>Scenario: refuted: ensures line read</summary>

```gherkin
@test @refuted @refuteEnsuresLineRead
Scenario: refuted: ensures line read
  Given the Rust line "//@ ensures x" outside a block
  When  commentCut reads it
  Then  it would be a comment, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: nor is a //@ line whose word only starts with contract.</summary>

```gherkin
@test @proved @spotContractedLine
Scenario: nor is a //@ line whose word only starts with contract.
  Given the Rust line "//@ contracted" outside a block
  When  commentCut reads it
  Then  it is no comment
```

</details>

<details>
<summary>Scenario: a tab is white space when the caller's white space holds one.</summary>

```gherkin
@test @proved @spotTabIsSpace
Scenario: a tab is white space when the caller's white space holds one.
  Given the white space " \t"
  When  isSpaceIn reads a tab
  Then  it is white space
```

</details>

<details>
<summary>Scenario: an underscore is part of a word, so contract_ is not the word contract.</summary>

```gherkin
@test @proved @spotUnderscoreInWord
Scenario: an underscore is part of a word, so contract_ is not the word contract.
  Given an underscore
  When  isWordChar reads it
  Then  it is part of a word
```

</details>

<details>
<summary>Scenario: white space between //@ and contract is read as a regular expression's \s reads it, for every UTF-16 code unit but a line break</summary>

```gherkin
@integration @passed
Scenario: white space between //@ and contract is read as a regular expression's \s reads it, for every UTF-16 code unit but a line break
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

<details>
<summary>Scenario: LemmaScript, PAL and pal-csharp: an //@ ensures, an _ensures or an [Ensures] clause, and every //@ contract line</summary>

```gherkin
@integration @passed
Scenario: LemmaScript, PAL and pal-csharp: an //@ ensures, an _ensures or an [Ensures] clause, and every //@ contract line
  Given the promise rules and the code they replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>Outside a block comment, a line comment's text is what follows its slashes and the exclamation mark after them, if there is one</summary>

```mermaid
flowchart LR
  A["//! the loan"] --> T["text from 3: the loan"]
```

**Caption:** A line comment's text starts after its slashes and the exclamation mark. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal specs**

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  // Outside a block comment, a line comment's text is what follows its slashes and the exclamation mark after them, if there is one
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

**Tests**

<details>
<summary>Scenario: a line comment's text follows its slashes and one exclamation mark.</summary>

```gherkin
@test @proved @spotLineComment
Scenario: a line comment's text follows its slashes and one exclamation mark.
  Given the Rust line "//! the loan" outside a block
  When  commentCut reads it
  Then  its text runs from 3 to 12
```

</details>

<details>
<summary>Scenario: refuted: exclamation mark kept</summary>

```gherkin
@test @refuted @refuteExclamationMarkKept
Scenario: refuted: exclamation mark kept
  Given the Rust line "//! the loan" outside a block
  When  commentCut reads it
  Then  its text would start at 2, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>Outside a block comment, a line opening one reads from after its stars to its closer, or to the line's end, leaving the block open</summary>

```mermaid
flowchart LR
  A["/** due */"] --> T["text 3 to 8, no block open"]
  B["/* due"] --> O["text 2 to 6, block open until */"]
```

**Caption:** A line opening a block reads to its closer, or to its end, which leaves the block open. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal specs**

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  // Outside a block comment, a line opening one reads from after its stars to its closer, or to the line's end, leaving the block open
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

**Tests**

<details>
<summary>Scenario: a block comment on one line runs from its opening stars to its closer.</summary>

```gherkin
@test @proved @spotBlockOneLine
Scenario: a block comment on one line runs from its opening stars to its closer.
  Given the Rust line "/** due */" outside a block
  When  commentCut reads it
  Then  its text runs from 3 to 8 and no block stays open
```

</details>

<details>
<summary>Scenario: a block comment without its closer runs to the line's end and leaves the block open.</summary>

```gherkin
@test @proved @spotBlockOpens
Scenario: a block comment without its closer runs to the line's end and leaves the block open.
  Given the Rust line "/* due" outside a block
  When  commentCut reads it
  Then  its text runs from 2 to 6 and the block stays open until */
```

</details>

<details>
<summary>Scenario: refuted: open block closed</summary>

```gherkin
@test @refuted @refuteOpenBlockClosed
Scenario: refuted: open block closed
  Given the Rust line "/* due" outside a block
  When  commentCut reads it
  Then  no block would stay open, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a TLA+ block comment on one line runs from its opening stars to its closer.</summary>

```gherkin
@test @proved @spotTlaBlockOneLine
Scenario: a TLA+ block comment on one line runs from its opening stars to its closer.
  Given the TLA+ line "(* due *)" outside a block
  When  commentCut reads it
  Then  its text runs from 2 to 7 and no block stays open
```

</details>

</details>

<details>
<summary>Outside a block comment, a TLA+ line comment's text is what follows its backslash and stars</summary>

```mermaid
flowchart LR
  A["\\* the loan"] --> T["text from 2: the loan"]
```

**Caption:** A TLA+ line comment's text starts after its backslash and stars. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal specs**

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  // Outside a block comment, a TLA+ line comment's text is what follows its backslash and stars
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

**Tests**

<details>
<summary>Scenario: a TLA+ line comment's text follows its backslash and stars.</summary>

```gherkin
@test @proved @spotTlaLineComment
Scenario: a TLA+ line comment's text follows its backslash and stars.
  Given the TLA+ line "\* the loan" outside a block
  When  commentCut reads it
  Then  its text runs from 2 to 11
```

</details>

</details>

<details>
<summary>Outside a block comment, a line that opens with none of its language's comment marks is code, never a comment</summary>

```mermaid
flowchart LR
  A["let x = 1; // due"] --> N["no comment"]
  B["\\* due, in Rust"] --> N
```

**Caption:** A line opening with none of its language's comment marks is code. Value domain: the reading rules take only boolean tables and line counts the caller builds, so no string or outside number reaches them. bestIndex's cross products are exact below 2^26 and order candidates as the old division did. commentCut's start and end count UTF-16 code units in Node and characters in Lean, so they differ on astral text; the text they cut and the block a line leaves open are the same for every line both readings can hold, and a line with a lone surrogate is pinned by the committed Node test.

**Formal specs**

[`promise-rules.ts:180-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L180-L193)

```typescript
export function commentCut(trimmed: string, style: number, closer: string, spaces: string): Cut {
  //@ ensures closer !== "" ==> \result.comment && \result.end === (trimmed.indexOf(closer) >= 0 ? trimmed.indexOf(closer) : trimmed.length) && \result.start === (\result.end > 0 && trimmed.slice(0, 1) === "*" ? 1 : 0) && \result.closer === (trimmed.indexOf(closer) >= 0 ? "" : closer)
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 3) === "//@" ==> \result.closer === "" && exists(s: nat, 3 <= s && s <= trimmed.length && forall(k: nat, 3 <= k && k < s ==> isSpaceIn(spaces, trimmed.slice(k, k + 1))) && (s === trimmed.length || !isSpaceIn(spaces, trimmed.slice(s, s + 1))) && (\result.comment <==> trimmed.slice(s, s + 8) === "contract" && (s + 8 === trimmed.length || !isWordChar(trimmed.slice(s + 8, s + 9)))) && (\result.comment ==> \result.start === s + 8 && \result.end === trimmed.length))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "//" && trimmed.slice(0, 3) !== "//@" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && exists(s: nat, 2 <= s && s <= trimmed.length && forall(k: nat, k < s ==> trimmed.slice(k, k + 1) === "/") && (s === trimmed.length || trimmed.slice(s, s + 1) !== "/") && \result.start === (trimmed.slice(s, s + 1) === "!" ? s + 1 : s))
  //@ ensures closer === "" && style === 1 && trimmed.slice(0, 2) === "/*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*/") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*/") < 0 ==> \result.end === trimmed.length && \result.closer === "*/")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "(*" ==> \result.comment && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") >= 0 ==> \result.end === \result.start + trimmed.slice(\result.start, trimmed.length).indexOf("*)") && \result.closer === "") && (trimmed.slice(\result.start, trimmed.length).indexOf("*)") < 0 ==> \result.end === trimmed.length && \result.closer === "*)")
  //@ ensures closer === "" && style === 2 && trimmed.slice(0, 2) === "\\*" ==> \result.comment && \result.end === trimmed.length && \result.closer === "" && 2 <= \result.start && \result.start <= trimmed.length && forall(k: nat, 1 <= k && k < \result.start ==> trimmed.slice(k, k + 1) === "*") && (\result.start === trimmed.length || trimmed.slice(\result.start, \result.start + 1) !== "*")
  // Outside a block comment, a line that opens with none of its language's comment marks is code, never a comment
  //@ ensures closer === "" && !(style === 1 && (trimmed.slice(0, 2) === "//" || trimmed.slice(0, 2) === "/*")) && !(style === 2 && (trimmed.slice(0, 2) === "\\*" || trimmed.slice(0, 2) === "(*")) ==> !\result.comment && \result.closer === ""
```

[`promise-rules.ts:89-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L89-L91)

```typescript
export function isSpaceIn(spaces: string, c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaces.indexOf(c) >= 0)
```

[`promise-rules.ts:96-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L96-L98)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
```

**Tests**

<details>
<summary>Scenario: a line of code is no comment, though it ends with one.</summary>

```gherkin
@test @proved @spotCodeLine
Scenario: a line of code is no comment, though it ends with one.
  Given the Rust line "let x = 1; // due" outside a block
  When  commentCut reads it
  Then  it is no comment
```

</details>

<details>
<summary>Scenario: refuted: code line read</summary>

```gherkin
@test @refuted @refuteCodeLineRead
Scenario: refuted: code line read
  Given the Rust line "let x = 1; // due" outside a block
  When  commentCut reads it
  Then  it would be a comment, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a TLA+ comment mark opens no comment in Rust.</summary>

```gherkin
@test @proved @spotTlaMarkInRust
Scenario: a TLA+ comment mark opens no comment in Rust.
  Given the Rust line "\* due" outside a block
  When  commentCut reads it
  Then  it is no comment
```

</details>

</details>

<details>
<summary>Decoding a plan's text replaces each numeric reference, and each of the six names it supports in any case, with its character in one pass, and keeps every other character as written</summary>

```mermaid
flowchart LR
  T["#amp;lt;b#amp;GT; #amp;Amp;amp; #amp;copy; #amp;#60;"] --> R1["#amp;lt; and #amp;GT;: lt and gt, any case"]
  T --> R2["#amp;Amp;amp;: amp, any case, then amp; as text"]
  T --> R3["#amp;copy;: not one of the six names"]
  T --> R4["#amp;#60;: decimal 60"]
  R1 --> O1["#lt;b#gt;"]
  R2 --> O2["#amp;amp;, decoded once"]
  R3 --> O3["#amp;copy;, kept as written"]
  R4 --> O4["#lt;"]
```

**Caption:** decodeEntities reads &lt;b&GT; as <b>, &Amp;amp; once, as &amp;, and &#60; as <, and keeps &copy;, which is not quot, amp, lt, gt, apos or nbsp, as written. Value domain: positions are naturals bounded by the line's length. Every character class the readers test holds for an astral character exactly when it holds for each of its UTF-16 halves, so no reader stops inside a pair and both readings cut a line at the same characters. inClass itself reads one character: each caller hands it a one-unit slice in Node and one character in Lean, which agree; called directly on a two-unit string, Node and Lean differ (SV-ADV-5). packages/core/test/outline-rules-domain.test.ts checks each loop against its reader and against the old regular expressions on 20,000 seeded lines with astral characters, lone surrogates and spaces \s reads and doesn't. A numeric reference to D800 through DFFF decodes to a lone surrogate even from ASCII text (&#xD800;, &#55296;); the proof says nothing about that result, and the domain test pins it in Node. The committed test: [`outline-rules-domain.test.ts:1-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/outline-rules-domain.test.ts#L1-L194).

**Formal spec**

[`outline-rules.ts:173-176`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L173-L176)

```typescript
export function decodeEntities(text: string): string {
  //@ type i nat
  // Decoding a plan's text replaces each numeric reference, and each of the six names it supports in any case, with its character in one pass, and keeps every other character as written
  //@ ensures \result === decodedFrom(text, 0)
```

[`outline-rules.ts:162-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L162-L170)

```typescript
//@ pure
export function decodedFrom(text: string, i: number): string {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return "";
  const n = referenceLength(text, i).n;
  if (n > 0) return referenceText(text, i, n) + decodedFrom(text, i + n);
  return text.slice(i, i + 1) + decodedFrom(text, i + 1);
}
```

[`outline-rules.ts:72-87`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L72-L87)

```typescript
//@ pure
export function referenceLength(text: string, at: number): Count {
  //@ type at nat
  if (text.slice(at, at + 1) !== "&") return { n: 0 };
  if (text.slice(at + 1, at + 2) === "#") {
    const x = text.slice(at + 2, at + 3);
    const h = classRun(text, at + 3, 0).n;
    if ((x === "x" || x === "X") && h > 0 && text.slice(at + 3 + h, at + 4 + h) === ";") return { n: h + 4 };
    const d = classRun(text, at + 2, 1).n;
    if (d > 0 && text.slice(at + 2 + d, at + 3 + d) === ";") return { n: d + 3 };
    return { n: 0 };
  }
  const l = classRun(text, at + 1, 2).n;
  if (l > 0 && text.slice(at + 1 + l, at + 2 + l) === ";") return { n: l + 2 };
  return { n: 0 };
}
```

[`outline-rules.ts:149-159`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L149-L159)

```typescript
//@ pure
function referenceText(text: string, at: number, n: number): string {
  //@ type at nat
  //@ type n nat
  // Note: a call is the reader itself, which decoding relies on.
  //@ ensures \result === referenceText(text, at, n)
  if (text.slice(at + 1, at + 2) !== "#") return namedCharacter(text.slice(at + 1, at + n - 1), text.slice(at, at + n));
  const x = text.slice(at + 2, at + 3);
  if (x === "x" || x === "X") return hexCharacter(text.slice(at + 3, at + n - 1));
  return decimalCharacter(text.slice(at + 2, at + n - 1));
}
```

**Tests**

<details>
<summary>Scenario: each named reference is read once, in any case, and a name HTML doesn't give here is kept</summary>

```gherkin
@test @proved @spotDecodeNamed
Scenario: each named reference is read once, in any case, and a name HTML doesn't give here is kept
  Given the text &lt;b&GT; &Amp;amp; &copy; &constructor;
  When  plan check decodes it
  Then  it reads <b> &amp; &copy; &constructor;
```

</details>

<details>
<summary>Scenario: an ampersand that starts no whole reference is kept</summary>

```gherkin
@test @proved @spotDecodeNoReference
Scenario: an ampersand that starts no whole reference is kept
  Given the text & ; &#x; &#12a; &a1; &;
  When  plan check decodes it
  Then  it reads exactly as written
```

</details>

<details>
<summary>Scenario: a reference decoded twice</summary>

```gherkin
@test @refuted @refuteDecodeNamed
Scenario: a reference decoded twice
  Given the text &lt;b&GT; &Amp;amp; &copy; &constructor;
  When  plan check decodes it
  Then  Lean can't prove &Amp;amp; reads &
```

</details>

<details>
<summary>Scenario: a lone &; dropped</summary>

```gherkin
@test @refuted @refuteDecodeNoReference
Scenario: a lone &; dropped
  Given the text & ; &#x; &#12a; &a1; &;
  When  plan check decodes it
  Then  Lean can't prove its last &; is dropped
```

</details>

</details>

<details>
<summary>A tag is read only when it closes within the one line it is given, and a quoted value is read up to its closing quote and then decoded</summary>

```mermaid
flowchart LR
  L1["#lt;a title=#quot;b #gt; #amp;amp;lt;#quot; x = c#gt;t"] -->|closes on its line| A["tag a: title is b #gt; #amp;lt;, x is c, then t"]
  L2["#lt;details class=#quot;x#gt;"] -->|the quote runs past the line| B["no tag"]
```

**Caption:** readTag reads the first line as tag a, its quoted title keeping the > and decoded once, and refuses the second, whose quote never closes on its line. Value domain: positions are naturals bounded by the line's length. Every character class the readers test holds for an astral character exactly when it holds for each of its UTF-16 halves, so no reader stops inside a pair and both readings cut a line at the same characters. inClass itself reads one character: each caller hands it a one-unit slice in Node and one character in Lean, which agree; called directly on a two-unit string, Node and Lean differ (SV-ADV-5). packages/core/test/outline-rules-domain.test.ts checks each loop against its reader and against the old regular expressions on 20,000 seeded lines with astral characters, lone surrogates and spaces \s reads and doesn't. A numeric reference to D800 through DFFF decodes to a lone surrogate even from ASCII text (&#xD800;, &#55296;); the proof says nothing about that result, and the domain test pins it in Node. The committed test: [`outline-rules-domain.test.ts:1-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/outline-rules-domain.test.ts#L1-L194).

**Formal spec**

[`outline-rules.ts:282-286`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L282-L286)

```typescript
export function readTag(line: string): TagReading {
  //@ type at nat
  //@ type restFrom nat
  // A tag is read only when it closes within the one line it is given, and a quoted value is read up to its closing quote and then decoded
  //@ ensures \result === tagOf(line)
```

[`outline-rules.ts:264-270`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L264-L270)

```typescript
//@ pure
export function tagOf(line: string): TagReading {
  const s = classRun(line, 0, 3).n;
  if (line.slice(s, s + 1) !== "<" || !inClass(line.slice(s + 1, s + 2), 2)) return noTag();
  const e = s + 2 + classRun(line, s + 2, 4).n;
  return attributesFrom(line, e, line.slice(s + 1, e), [], []);
}
```

[`outline-rules.ts:239-261`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L239-L261)

```typescript
//@ pure
export function attributesFrom(line: string, at: number, name: string, names: string[], values: string[]): TagReading {
  //@ type at nat
  //@ decreases line.length - at
  if (at >= line.length) return noTag();
  const p = at + classRun(line, at, 3).n;
  if (line.slice(p, p + 2) === "/>") return { ok: true, name: name, names: names, values: values, selfClosing: true, rest: line.slice(p + 2, line.length) };
  if (line.slice(p, p + 1) === ">") return { ok: true, name: name, names: names, values: values, selfClosing: false, rest: line.slice(p + 1, line.length) };
  if (!inClass(line.slice(p, p + 1), 5)) return noTag();
  const e = p + 1 + classRun(line, p + 1, 6).n;
  const attrName = line.slice(p, e);
  const q = e + classRun(line, e, 3).n;
  if (line.slice(q, q + 1) !== "=") return attributesFrom(line, q, name, names.concat([attrName]), values.concat([""]));
  const v = q + 1 + classRun(line, q + 1, 3).n;
  const quote = line.slice(v, v + 1);
  if (quote === "\"" || quote === "'") {
    const close = v + 1 + quotedRun(line, v).n;
    if (close >= line.length) return noTag();
    return attributesFrom(line, close + 1, name, names.concat([attrName]), values.concat([decodedFrom(line.slice(v + 1, close), 0)]));
  }
  const u = v + classRun(line, v, 7).n;
  return attributesFrom(line, u, name, names.concat([attrName]), values.concat([decodedFrom(line.slice(v, u), 0)]));
}
```

**Tests**

<details>
<summary>Scenario: a fold's tag with an attribute and no value</summary>

```gherkin
@test @proved @spotTagNoValue
Scenario: a fold's tag with an attribute and no value
  Given the line '  <details open>rest'
  When  plan check reads its tag
  Then  it is details, with open set to nothing, and rest follows it
```

</details>

<details>
<summary>Scenario: a quoted value keeps a > and is decoded once</summary>

```gherkin
@test @proved @spotTagQuotedValue
Scenario: a quoted value keeps a > and is decoded once
  Given the line <a title='b > &amp;lt;' x = c>t
  When  plan check reads its tag
  Then  title is 'b > &lt;', x is c, and t follows it
```

</details>

<details>
<summary>Scenario: a tag that closes itself</summary>

```gherkin
@test @proved @spotTagSelfClosing
Scenario: a tag that closes itself
  Given the line <br/>x
  When  plan check reads its tag
  Then  it is br, closing itself, and x follows it
```

</details>

<details>
<summary>Scenario: a quoted value that runs past the line</summary>

```gherkin
@test @proved @spotTagUnclosedQuote
Scenario: a quoted value that runs past the line
  Given the line <details class="x>
  When  plan check reads its tag
  Then  the line opens no tag
```

</details>

<details>
<summary>Scenario: text before the tag</summary>

```gherkin
@test @proved @spotTagAfterText
Scenario: text before the tag
  Given the line 'see <details>'
  When  plan check reads its tag
  Then  the line opens no tag
```

</details>

<details>
<summary>Scenario: an attribute with no value dropped</summary>

```gherkin
@test @refuted @refuteTagNoValue
Scenario: an attribute with no value dropped
  Given the line '  <details open>rest'
  When  plan check reads its tag
  Then  Lean can't prove it has no attributes
```

</details>

<details>
<summary>Scenario: a quoted value left undecoded</summary>

```gherkin
@test @refuted @refuteTagQuotedValue
Scenario: a quoted value left undecoded
  Given the line <a title='b > &amp;lt;' x = c>t
  When  plan check reads its tag
  Then  Lean can't prove title is 'b > &amp;lt;'
```

</details>

<details>
<summary>Scenario: a self-closing tag read as open</summary>

```gherkin
@test @refuted @refuteTagSelfClosing
Scenario: a self-closing tag read as open
  Given the line <br/>x
  When  plan check reads its tag
  Then  Lean can't prove it doesn't close itself
```

</details>

<details>
<summary>Scenario: an unclosed quote ended at the line's end</summary>

```gherkin
@test @refuted @refuteTagUnclosedQuote
Scenario: an unclosed quote ended at the line's end
  Given the line <details class="x>
  When  plan check reads its tag
  Then  Lean can't prove the line opens a tag
```

</details>

<details>
<summary>Scenario: a tag found after text</summary>

```gherkin
@test @refuted @refuteTagAfterText
Scenario: a tag found after text
  Given the line 'see <details>'
  When  plan check reads its tag
  Then  Lean can't prove the line opens a tag
```

</details>

</details>

<details>
<summary>Plan check reads each fold's title and each disclosure's summary as written, decoded once</summary>

```mermaid
flowchart LR
  S["#lt;summary#gt;#quot;Renewed#quot; #amp;amp; kept#lt;/summary#gt;"] --> P["plan check reads the fold"]
  P --> V["title: #quot;Renewed#quot; #amp; kept"]
```

**Caption:** Plan check reads a summary of "Renewed" &amp; kept as the title "Renewed" & kept: as written, each entity decoded once.

**Tests**

<details>
<summary>Scenario: I1: each title and summary reads as written, a > and & and " in it included, decoded once</summary>

```gherkin
@integration @passed
Scenario: I1: each title and summary reads as written, a > and & and " in it included, decoded once
  Given generated plans whose titles and summaries hold >, & and "
  When  plan check reads their folds
  Then  each title reads as written, each entity decoded once
```

</details>

<details>
<summary>Scenario: a fold's title is the invariant as one plain sentence of at most 200 characters</summary>

```gherkin
@integration @passed
Scenario: a fold's title is the invariant as one plain sentence of at most 200 characters
  Given a fold whose summary holds "Renewed" &amp;
  When  plan check reads it
  Then  its quotes and escaped ampersand read as plain words
```

</details>

<details>
<summary>Scenario: an invariant's fold is a closed <details>, and holds no fold but its scenarios' disclosures</summary>

```gherkin
@integration @passed
Scenario: an invariant's fold is a closed <details>, and holds no fold but its scenarios' disclosures
  Given a <details open> fold
  When  plan check reads it
  Then  it reports the fold as open
```

</details>

</details>

<details>
<summary>Plan check fails a plan exactly when a contract calls a name the Glossary doesn't explain, or the plan breaks its shape or its tests</summary>

```mermaid
flowchart LR
  A["1 name the Glossary does not explain, everything read"] -->|verdict| F["fails"]
  B["2 shape or test problems, 1 contract unread"] -->|verdict| F
  C["1 unexplained name, 1 contract unread"] -->|verdict| F
  D["no problem, everything read"] -->|verdict| P["passes"]
```

**Caption:** Plan check fails a plan with an unexplained name or a shape or test problem, even when it also couldn't read a contract; with no problem and everything read, the plan passes.

**Formal spec**

[`plan-verdict-rules.ts:20-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L20-L27)

```typescript
export function planVerdict(misses: number, problems: number, unread: number, testsRead: boolean): string {
  //@ requires misses >= 0 && problems >= 0 && unread >= 0
  // Plan check fails a plan exactly when a contract calls a name the Glossary doesn't explain, or the plan breaks its shape or its tests
  //@ ensures \result === "fails" <==> (misses > 0 || problems > 0)
  //@ ensures \result === "passes" <==> (misses === 0 && problems === 0 && unread === 0 && testsRead)
  //@ ensures misses === 0 && problems === 0 && (unread > 0 || !testsRead) ==> \result === "unchecked"
```

**Tests**

<details>
<summary>Scenario: a name the Glossary doesn't explain fails the plan</summary>

```gherkin
@test @proved @spotUnexplainedNameFails
Scenario: a name the Glossary doesn't explain fails the plan
  Given plan check found 1 name a contract calls that the Glossary doesn't explain
  And   no shape or test problem, every contract and test read
  When  it gives its verdict
  Then  the plan fails
```

</details>

<details>
<summary>Scenario: a shape or test problem fails the plan, even with a contract it couldn't read</summary>

```gherkin
@test @proved @spotProblemFailsEvenUnread
Scenario: a shape or test problem fails the plan, even with a contract it couldn't read
  Given plan check found 2 shape or test problems
  And   1 contract and the tests it couldn't read
  When  it gives its verdict
  Then  the plan fails
```

</details>

<details>
<summary>Scenario: a contract it couldn't read hides an unexplained name</summary>

```gherkin
@test @refuted @refuteUnreadContractHidesFailure
Scenario: a contract it couldn't read hides an unexplained name
  Given plan check found 1 unexplained name and 1 contract it couldn't read
  When  it gives its verdict
  Then  Lean can't prove the plan is only unchecked
```

</details>

<details>
<summary>Scenario: pdd-kit tool plan check exits 1 naming each unexplained name or a plan it couldn't read, and 0 for a plan that passes</summary>

```gherkin
@integration @passed
Scenario: pdd-kit tool plan check exits 1 naming each unexplained name or a plan it couldn't read, and 0 for a plan that passes
  Given plans with an unexplained name, a contract it can't read, and neither
  When  pdd-kit tool plan check checks each
  Then  it exits 1 for the first two, naming what it found, and 0 for the last
```

</details>

<details>
<summary>Scenario: a plan in create-plan-artifact's shape passes both checks</summary>

```gherkin
@integration @passed
Scenario: a plan in create-plan-artifact's shape passes both checks
  Given a plan in create-plan-artifact's shape
  When  plan check checks it
  Then  it doesn't fail
```

</details>

<details>
<summary>Scenario: a formal group's kind comes from its code: a mislabelled group is refused for its label and still read as what it is</summary>

```gherkin
@integration @passed
Scenario: a formal group's kind comes from its code: a mislabelled group is refused for its label and still read as what it is
  Given a formal group whose bold label names the wrong kind
  When  plan check checks the plan
  Then  the label is refused and the group is read by its code
```

</details>

</details>

<details>
<summary>Plan check passes a plan exactly when it finds no problem and read every contract and test the plan names</summary>

```mermaid
flowchart LR
  A["no problem, every contract and the tests read"] -->|verdict| P["passes"]
  B["no problem, 1 contract unread"] -->|verdict| U["unchecked"]
  C["1 unexplained name, everything read"] -->|verdict| F["fails"]
```

**Caption:** A plan passes only when plan check found no problem and read every contract and its tests; one unread contract leaves it unchecked, and a problem fails it.

**Formal spec**

[`plan-verdict-rules.ts:20-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L20-L27)

```typescript
export function planVerdict(misses: number, problems: number, unread: number, testsRead: boolean): string {
  //@ requires misses >= 0 && problems >= 0 && unread >= 0
  //@ ensures \result === "fails" <==> (misses > 0 || problems > 0)
  // Plan check passes a plan exactly when it finds no problem and read every contract and test the plan names
  //@ ensures \result === "passes" <==> (misses === 0 && problems === 0 && unread === 0 && testsRead)
  //@ ensures misses === 0 && problems === 0 && (unread > 0 || !testsRead) ==> \result === "unchecked"
```

**Tests**

<details>
<summary>Scenario: a plan with no problem, whose every contract and test was read, passes</summary>

```gherkin
@test @proved @spotAllReadPasses
Scenario: a plan with no problem, whose every contract and test was read, passes
  Given plan check found no problem
  And   it read every contract and the plan's tests
  When  it gives its verdict
  Then  the plan passes
```

</details>

<details>
<summary>Scenario: a contract it couldn't read lets the plan pass</summary>

```gherkin
@test @refuted @refuteUnreadContractPasses
Scenario: a contract it couldn't read lets the plan pass
  Given plan check found no problem
  And   1 contract it couldn't read
  When  it gives its verdict
  Then  Lean can't prove the plan passes
```

</details>

<details>
<summary>Scenario: a plan it read in full stays unchecked</summary>

```gherkin
@test @refuted @refuteAllReadStaysUnchecked
Scenario: a plan it read in full stays unchecked
  Given plan check found no problem and read every contract and test
  When  it gives its verdict
  Then  Lean can't prove the plan is unchecked
```

</details>

</details>

<details>
<summary>Plan check leaves a plan unchecked when it finds no problem but couldn't read a contract or test the plan names</summary>

```mermaid
flowchart LR
  A["no problem, 1 contract unread"] -->|verdict| U["unchecked"]
  B["no problem, every contract read, tests unread"] -->|verdict| U
  C["no problem, everything read"] -->|verdict| P["passes"]
```

**Caption:** With no problem found, a contract or the tests plan check couldn't read leave the plan unchecked; with everything read, it passes.

**Formal spec**

[`plan-verdict-rules.ts:20-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L20-L27)

```typescript
export function planVerdict(misses: number, problems: number, unread: number, testsRead: boolean): string {
  //@ requires misses >= 0 && problems >= 0 && unread >= 0
  //@ ensures \result === "fails" <==> (misses > 0 || problems > 0)
  //@ ensures \result === "passes" <==> (misses === 0 && problems === 0 && unread === 0 && testsRead)
  // Plan check leaves a plan unchecked when it finds no problem but couldn't read a contract or test the plan names
  //@ ensures misses === 0 && problems === 0 && (unread > 0 || !testsRead) ==> \result === "unchecked"
```

**Tests**

<details>
<summary>Scenario: a contract it couldn't read leaves the plan unchecked</summary>

```gherkin
@test @proved @spotUnreadContractUnchecked
Scenario: a contract it couldn't read leaves the plan unchecked
  Given plan check found no problem
  And   1 contract it couldn't read
  When  it gives its verdict
  Then  the plan is unchecked
```

</details>

<details>
<summary>Scenario: tests it couldn't read leave the plan unchecked</summary>

```gherkin
@test @proved @spotUnreadTestsUnchecked
Scenario: tests it couldn't read leave the plan unchecked
  Given plan check found no problem and read every contract
  And   it couldn't read the plan's tests
  When  it gives its verdict
  Then  the plan is unchecked
```

</details>

</details>

<details>
<summary>Plan check names every contract either check couldn't read, adding those only the second check names once each, in the order it names them, with the first reason it gave</summary>

```mermaid
flowchart LR
  N["names check: a"] --> M["unread: a, b, c"]
  S["shape check: b, c, b"] --> M
  R1["names check: rust, for the reason first"] --> R["unread: rust once, for the reason first"]
  R2["shape check: rust, for the reason second"] --> R
```

**Caption:** Plan check keeps the contracts the names check couldn't read, then adds each new one the shape check names, once and in its order: a, then b and c; a contract both name is listed once, with the first reason.

**Formal spec**

[`plan-verdict-rules.ts:53-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L53-L60)

```typescript
export function mergeUnread(first: UnreadContracts[], second: UnreadContracts[]): UnreadContracts[] {
  // Plan check names every contract either check couldn't read, adding those only the second check names once each, in the order it names them, with the first reason it gave
  //@ ensures \result.length >= first.length
  //@ ensures forall(i: nat, i < first.length ==> \result[i] === first[i])
  //@ ensures forall(j: nat, j < second.length ==> exists(k: nat, k < \result.length && \result[k].contracts === second[j].contracts))
  //@ ensures forall(k: nat, first.length <= k && k < \result.length ==> exists(j: nat, j < second.length && \result[k] === second[j] && forall(m: nat, m < j ==> second[m].contracts !== second[j].contracts)))
  //@ ensures forall(k: nat, first.length <= k && k < \result.length ==> forall(m: nat, m < k ==> \result[m].contracts !== \result[k].contracts))
  //@ ensures forall(m: nat, forall(k: nat, first.length <= m && m < k && k < \result.length ==> forall(j: nat, j < second.length && second[j].contracts === \result[k].contracts ==> exists(i: nat, i < j && second[i].contracts === \result[m].contracts))))
```

[`plan-verdict-rules.ts:34-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L34-L36)

```typescript
export function namesContracts(list: UnreadContracts[], count: number, contracts: string): boolean {
  //@ requires count >= 0 && count <= list.length
  //@ ensures \result <==> exists(k: nat, k < count && list[k].contracts === contracts)
```

**Tests**

<details>
<summary>Scenario: a contract both checks couldn't read is named once</summary>

```gherkin
@test @proved @spotSharedContractNamedOnce
Scenario: a contract both checks couldn't read is named once
  Given the names check couldn't read the rust contracts, for the reason first
  And   the shape check couldn't read them either, for the reason second
  When  plan check merges what it couldn't read
  Then  it names 1 entry
```

</details>

<details>
<summary>Scenario: a contract only the second check couldn't read is named</summary>

```gherkin
@test @proved @spotSecondCheckContractNamed
Scenario: a contract only the second check couldn't read is named
  Given the names check couldn't read the rust contracts
  And   the shape check couldn't read the c contracts
  When  plan check merges what it couldn't read
  Then  the c contracts are among them
```

</details>

<details>
<summary>Scenario: a contract the second check names twice keeps the first reason it gave</summary>

```gherkin
@test @proved @spotFirstReasonKept
Scenario: a contract the second check names twice keeps the first reason it gave
  Given the names check read every contract
  And   the shape check names the c contracts twice, first for the reason earlier, then later
  When  plan check merges what it couldn't read
  Then  the first entry's reason is earlier
```

</details>

<details>
<summary>Scenario: contracts only the second check couldn't read are added in the order it named them</summary>

```gherkin
@test @proved @spotNewContractsInOrder
Scenario: contracts only the second check couldn't read are added in the order it named them
  Given the names check couldn't read the a contracts
  And   the shape check names b, then c, then b again
  When  plan check merges what it couldn't read
  Then  the entry after a names b
```

</details>

<details>
<summary>Scenario: contracts the second check adds come out of its order</summary>

```gherkin
@test @refuted @refuteNewContractsReordered
Scenario: contracts the second check adds come out of its order
  Given the names check couldn't read the a contracts
  And   the shape check names b, then c, then b again
  When  plan check merges what it couldn't read
  Then  Lean can't prove the entry after a names c
```

</details>

<details>
<summary>Scenario: a contract both checks couldn't read is named twice</summary>

```gherkin
@test @refuted @refuteSharedContractNamedTwice
Scenario: a contract both checks couldn't read is named twice
  Given both checks couldn't read the rust contracts
  When  plan check merges what it couldn't read
  Then  Lean can't prove it names 2 entries
```

</details>

<details>
<summary>Scenario: the later reason is kept</summary>

```gherkin
@test @refuted @refuteLaterReasonKept
Scenario: the later reason is kept
  Given the shape check names the c contracts twice, for the reasons earlier then later
  When  plan check merges what it couldn't read
  Then  Lean can't prove the first entry's reason is later
```

</details>

</details>

<details>
<summary>The bold label rule takes the text between a paragraph's opening and closing pairs of asterisks when it holds no asterisk, drops one colon that ends a longer text, and allows one colon after the bold</summary>

```mermaid
flowchart LR
  A["**Tests**"] --> A1["Tests"]
  B["**Formal spec:**"] --> B1["Formal spec"]
  C["**Formal models**:"] --> C1["Formal models"]
  D["**:**"] --> D1[":"]
```

**Caption:** The bold label rule reads the paragraph Tests in bold as Tests, drops the colon that ends a bold Formal spec:, allows one colon after a bold Formal models, and keeps a colon that is the whole bold text.

**Formal spec**

[`plan-verdict-rules.ts:82-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L82-L88)

```typescript
export function boldLabelText(paragraph: string): string {
  // The bold label rule takes the text between a paragraph's opening and closing pairs of asterisks when it holds no asterisk, drops one colon that ends a longer text, and allows one colon after the bold
  //@ ensures paragraph.length >= 7 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1 && paragraph.slice(paragraph.length - 4, paragraph.length - 3) === ":" ==> \result === paragraph.slice(2, paragraph.length - 4)
  //@ ensures paragraph.length >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1 && !(paragraph.length >= 7 && paragraph.slice(paragraph.length - 4, paragraph.length - 3) === ":") ==> \result === paragraph.slice(2, paragraph.length - 3)
  //@ ensures paragraph.length >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1 && paragraph.slice(paragraph.length - 3, paragraph.length - 2) === ":" ==> \result === paragraph.slice(2, paragraph.length - 3)
  //@ ensures paragraph.length >= 5 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1 && !(paragraph.length >= 6 && paragraph.slice(paragraph.length - 3, paragraph.length - 2) === ":") ==> \result === paragraph.slice(2, paragraph.length - 2)
  //@ ensures \result !== "" ==> paragraph.length >= 5 && paragraph.slice(0, 2) === "**" && ((paragraph.length >= 6 && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1) || (paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1))
```

**Tests**

<details>
<summary>Scenario: the bold label Tests reads as Tests</summary>

```gherkin
@test @proved @spotBoldTests
Scenario: the bold label Tests reads as Tests
  Given the paragraph **Tests**
  When  the bold label rule reads it
  Then  its label is Tests
```

</details>

<details>
<summary>Scenario: a colon inside the bold is dropped</summary>

```gherkin
@test @proved @spotColonInsideDropped
Scenario: a colon inside the bold is dropped
  Given the paragraph **Formal spec:**
  When  the bold label rule reads it
  Then  its label is Formal spec
```

</details>

<details>
<summary>Scenario: a colon after the bold is allowed</summary>

```gherkin
@test @proved @spotColonAfterAllowed
Scenario: a colon after the bold is allowed
  Given the paragraph **Formal models**:
  When  the bold label rule reads it
  Then  its label is Formal models
```

</details>

<details>
<summary>Scenario: a colon alone in the bold is the label's text</summary>

```gherkin
@test @proved @spotColonAloneKept
Scenario: a colon alone in the bold is the label's text
  Given the paragraph **:**
  When  the bold label rule reads it
  Then  its label is :
```

</details>

<details>
<summary>Scenario: a colon alone in the bold, with a colon after the bold, is the label's text</summary>

```gherkin
@test @proved @spotColonAloneThenColon
Scenario: a colon alone in the bold, with a colon after the bold, is the label's text
  Given the paragraph **:**:
  When  the bold label rule reads it
  Then  its label is :
```

</details>

<details>
<summary>Scenario: a paragraph with no bold is no label</summary>

```gherkin
@test @proved @spotPlainTextNoLabel
Scenario: a paragraph with no bold is no label
  Given the paragraph Tests
  When  the bold label rule reads it
  Then  it has no label
```

</details>

<details>
<summary>Scenario: a bold text holding a * is no label</summary>

```gherkin
@test @proved @spotStarInsideNoLabel
Scenario: a bold text holding a * is no label
  Given the paragraph **Te*sts**
  When  the bold label rule reads it
  Then  it has no label
```

</details>

<details>
<summary>Scenario: text after the bold is no label</summary>

```gherkin
@test @proved @spotTextAfterBoldNoLabel
Scenario: text after the bold is no label
  Given the paragraph **Tests** of the rule
  When  the bold label rule reads it
  Then  it has no label
```

</details>

<details>
<summary>Scenario: a bold that never closes is no label</summary>

```gherkin
@test @proved @spotUnclosedBoldNoLabel
Scenario: a bold that never closes is no label
  Given the paragraph **Tests
  When  the bold label rule reads it
  Then  it has no label
```

</details>

<details>
<summary>Scenario: an unclosed bold is a label</summary>

```gherkin
@test @refuted @refuteUnclosedBoldIsLabel
Scenario: an unclosed bold is a label
  Given the paragraph **Tests
  When  the bold label rule reads it
  Then  Lean can't prove its label is Tests
```

</details>

<details>
<summary>Scenario: a colon inside the bold is kept</summary>

```gherkin
@test @refuted @refuteColonInsideKept
Scenario: a colon inside the bold is kept
  Given the paragraph **Tests:**
  When  the bold label rule reads it
  Then  Lean can't prove its label is Tests:
```

</details>

<details>
<summary>Scenario: a bold text holding a * is a label</summary>

```gherkin
@test @refuted @refuteStarInsideIsLabel
Scenario: a bold text holding a * is a label
  Given the paragraph **Te*sts**
  When  the bold label rule reads it
  Then  Lean can't prove its label is Te*sts
```

</details>

</details>

<details>
<summary>The group rule reads a label as a group only when it is Tests, Formal spec or Formal model, with an optional s on the last two</summary>

```mermaid
flowchart LR
  A["Tests"] --> A1["a tests group"]
  B["Formal spec"] --> B1["a spec group"]
  C["Formal models"] --> C1["a model group"]
  D["tests"] --> D1["no group"]
```

**Caption:** Tests, Formal spec and Formal models each open their group; tests in lower case opens none.

**Formal spec**

[`plan-verdict-rules.ts:102-107`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L102-L107)

```typescript
export function groupKindOf(label: string): string {
  // The group rule reads a label as a group only when it is Tests, Formal spec or Formal model, with an optional s on the last two
  //@ ensures label === "Tests" ==> \result === "tests"
  //@ ensures label === "Formal spec" || label === "Formal specs" ==> \result === "spec"
  //@ ensures label === "Formal model" || label === "Formal models" ==> \result === "model"
  //@ ensures !(label === "Tests" || label === "Formal spec" || label === "Formal specs" || label === "Formal model" || label === "Formal models") ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: Formal models opens a model group</summary>

```gherkin
@test @proved @spotFormalModelsKind
Scenario: Formal models opens a model group
  Given the label Formal models
  When  the group rule reads it
  Then  it opens a model group
```

</details>

<details>
<summary>Scenario: tests in lower case opens no group</summary>

```gherkin
@test @proved @spotLowerTestsNoKind
Scenario: tests in lower case opens no group
  Given the label tests
  When  the group rule reads it
  Then  it opens no group
```

</details>

<details>
<summary>Scenario: tests in lower case opens a tests group</summary>

```gherkin
@test @refuted @refuteLowerTestsOpensGroup
Scenario: tests in lower case opens a tests group
  Given the label tests
  When  the group rule reads it
  Then  Lean can't prove it opens a tests group
```

</details>

</details>

<details>
<summary>A group's label is Tests, or Formal spec or Formal model with an s when the group holds more than one</summary>

```mermaid
flowchart LR
  A["spec group, 2 specs"] --> A1["Formal specs"]
  B["model group, 1 model"] --> B1["Formal model"]
  C["tests group, 5 tests"] --> C1["Tests"]
```

**Caption:** A group of 2 specs is labelled Formal specs, a group of 1 model Formal model, and a tests group Tests whatever its size.

**Formal spec**

[`plan-verdict-rules.ts:115-119`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L115-L119)

```typescript
export function groupLabelOf(kind: string, count: number): string {
  // A group's label is Tests, or Formal spec or Formal model with an s when the group holds more than one
  //@ ensures kind === "tests" ==> \result === "Tests"
  //@ ensures kind !== "tests" && count > 1 ==> \result === "Formal " + kind + "s"
  //@ ensures kind !== "tests" && count <= 1 ==> \result === "Formal " + kind
```

[`plan-verdict-rules.proof.lean:122-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.proof.lean#L122-L126)

```lean
/-- Every label groupLabelOf writes, set in bold, reads back through the bold label rule and the group rule as its own kind. -/
theorem groupLabel_reads_back (kind : String) (count : Int) (h : kind = "tests" ∨ kind = "spec" ∨ kind = "model") :
    Pure.groupKindOf (Pure.boldLabelText ("**" ++ Pure.groupLabelOf kind count ++ "**")) = kind := by
  rcases h with rfl | rfl | rfl <;> by_cases hc : count > 1 <;>
    simp only [Pure.groupLabelOf, hc, ite_true, ite_false] <;> decide
```

**Tests**

<details>
<summary>Scenario: a spec group holding two specs is labeled Formal specs</summary>

```gherkin
@test @proved @spotTwoSpecsLabel
Scenario: a spec group holding two specs is labeled Formal specs
  Given a spec group holding 2 specs
  When  its label is written
  Then  it is Formal specs
```

</details>

<details>
<summary>Scenario: a model group holding one model is labeled Formal model</summary>

```gherkin
@test @proved @spotOneModelLabel
Scenario: a model group holding one model is labeled Formal model
  Given a model group holding 1 model
  When  its label is written
  Then  it is Formal model
```

</details>

<details>
<summary>Scenario: a tests group is labeled Tests whatever it holds</summary>

```gherkin
@test @proved @spotTestsLabel
Scenario: a tests group is labeled Tests whatever it holds
  Given a tests group holding 5 tests
  When  its label is written
  Then  it is Tests
```

</details>

<details>
<summary>Scenario: a spec group holding one spec is labeled Formal specs</summary>

```gherkin
@test @refuted @refuteOneSpecPlural
Scenario: a spec group holding one spec is labeled Formal specs
  Given a spec group holding 1 spec
  When  its label is written
  Then  Lean can't prove it is Formal specs
```

</details>

</details>

<details>
<summary>A message names a heading that starts with a digit by its § number, and any other heading in double quotes</summary>

```mermaid
flowchart LR
  A["2.1 Entrypoint"] --> A1["§2.1 Entrypoint"]
  B["Summary"] --> B1["#quot;Summary#quot;"]
  C["an empty heading"] --> C1["#quot;#quot;"]
```

**Caption:** A message names the heading 2.1 Entrypoint as §2.1 Entrypoint, Summary as "Summary", and an empty heading as "".

**Formal spec**

[`plan-verdict-rules.ts:126-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L126-L129)

```typescript
export function sectionReferenceOf(title: string): string {
  // A message names a heading that starts with a digit by its § number, and any other heading in double quotes
  //@ ensures title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1 ==> \result === "§" + title
  //@ ensures !(title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1) ==> \result === "\"" + title + "\""
```

**Tests**

<details>
<summary>Scenario: a numbered heading is named by its § number</summary>

```gherkin
@test @proved @spotNumberedHeading
Scenario: a numbered heading is named by its § number
  Given the heading 2.1 Entrypoint
  When  a message names it
  Then  it reads §2.1 Entrypoint
```

</details>

<details>
<summary>Scenario: any other heading is named in double quotes</summary>

```gherkin
@test @proved @spotOtherHeadingQuoted
Scenario: any other heading is named in double quotes
  Given the heading Summary
  When  a message names it
  Then  it reads "Summary"
```

</details>

<details>
<summary>Scenario: an empty heading is named in double quotes</summary>

```gherkin
@test @proved @spotEmptyHeadingQuoted
Scenario: an empty heading is named in double quotes
  Given an empty heading
  When  a message names it
  Then  it reads ""
```

</details>

<details>
<summary>Scenario: a plain heading is named by a § number</summary>

```gherkin
@test @refuted @refutePlainHeadingNumbered
Scenario: a plain heading is named by a § number
  Given the heading Summary
  When  a message names it
  Then  Lean can't prove it reads §Summary
```

</details>

</details>

<details>
<summary>A test is a claim the checker must refuse exactly when its name starts with refuted_</summary>

```mermaid
flowchart LR
  A["refuted_customer_runs_sql"] --> A1["a claim the checker must refuse"]
  B["Refuted_customer_runs_sql"] --> B1["no claim to refuse"]
```

**Caption:** refuted_customer_runs_sql is a claim the checker must refuse; Refuted_customer_runs_sql, with a capital R, is not.

**Formal spec**

[`plan-verdict-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L135-L137)

```typescript
export function isRefutedTestName(name: string): boolean {
  // A test is a claim the checker must refuse exactly when its name starts with refuted_
  //@ ensures \result <==> name.slice(0, 8) === "refuted_"
```

**Tests**

<details>
<summary>Scenario: refuted_ starts a claim the checker must refuse</summary>

```gherkin
@test @proved @spotRefutedName
Scenario: refuted_ starts a claim the checker must refuse
  Given the test name refuted_customer_runs_sql
  When  the rule reads it
  Then  it is a claim the checker must refuse
```

</details>

<details>
<summary>Scenario: Refuted_ with a capital is no claim to refuse</summary>

```gherkin
@test @proved @spotCapitalRefutedNotRefuted
Scenario: Refuted_ with a capital is no claim to refuse
  Given the test name Refuted_customer_runs_sql
  When  the rule reads it
  Then  it is no claim to refuse
```

</details>

<details>
<summary>Scenario: Refuted_ with a capital is a claim to refuse</summary>

```gherkin
@test @refuted @refuteCapitalRefutedRefused
Scenario: Refuted_ with a capital is a claim to refuse
  Given the test name Refuted_customer_runs_sql
  When  the rule reads it
  Then  Lean can't prove it is a claim to refuse
```

</details>

</details>

<details>
<summary>A name is a SPOT's when it starts with spot or Spot then _, a capital or a digit, and a refuted SPOT's when it starts with refuted_</summary>

```mermaid
flowchart LR
  A["spotDistance"] --> T["a SPOT's name"]
  B["Spot9"] --> T
  C["refuted_customer_runs_sql"] --> R["a refuted SPOT's name"]
  D["spotless"] --> N["no test's name"]
```

**Caption:** spotDistance and Spot9 are SPOTs' names, refuted_customer_runs_sql is a refuted SPOT's, and spotless, with a lower-case letter after spot, is neither.

**Formal spec**

[`plan-verdict-rules.ts:145-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-verdict-rules.ts#L145-L147)

```typescript
export function isTestNameText(name: string): boolean {
  // A name is a SPOT's when it starts with spot or Spot then _, a capital or a digit, and a refuted SPOT's when it starts with refuted_
  //@ ensures \result <==> ((name.length >= 5 && (name.slice(0, 4) === "spot" || name.slice(0, 4) === "Spot") && (name.slice(4, 5) === "_" || "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(name.slice(4, 5)) !== -1)) || name.slice(0, 8) === "refuted_")
```

**Tests**

<details>
<summary>Scenario: spot then a capital is a test's name</summary>

```gherkin
@test @proved @spotCamelSpotName
Scenario: spot then a capital is a test's name
  Given the name spotDistance
  When  the rule reads it
  Then  it is a test's name
```

</details>

<details>
<summary>Scenario: Spot then a digit is a test's name</summary>

```gherkin
@test @proved @spotDigitSpotName
Scenario: Spot then a digit is a test's name
  Given the name Spot9
  When  the rule reads it
  Then  it is a test's name
```

</details>

<details>
<summary>Scenario: spot then a lower-case letter is no test's name</summary>

```gherkin
@test @proved @spotSpotlessNotName
Scenario: spot then a lower-case letter is no test's name
  Given the name spotless
  When  the rule reads it
  Then  it is no test's name
```

</details>

<details>
<summary>Scenario: refuted_ and the rest is a test's name</summary>

```gherkin
@test @proved @spotRefutedTestName
Scenario: refuted_ and the rest is a test's name
  Given the name refuted_customer_runs_sql
  When  the rule reads it
  Then  it is a test's name
```

</details>

<details>
<summary>Scenario: spotless is a test's name</summary>

```gherkin
@test @refuted @refuteSpotlessIsTestName
Scenario: spotless is a test's name
  Given the name spotless
  When  the rule reads it
  Then  Lean can't prove it is a test's name
```

</details>

</details>

<details>
<summary>A question for the plan's writer never keeps a plan from passing</summary>

```mermaid
flowchart LR
  P["a plan whose contract has no invariant comments"] -->|pdd-kit tool plan check --repo| Q["Check these 2 before building: with both questions"]
  Q --> E["exit 0"]
```

**Caption:** Plan check asks the plan's writer 2 questions and still exits 0: a question never fails a plan.

**Tests**

<details>
<summary>Scenario: in the repository, a contract or a model whose comment is a tested invariant's sentence makes its fold show it</summary>

```gherkin
@integration @passed
Scenario: in the repository, a contract or a model whose comment is a tested invariant's sentence makes its fold show it
  Given a repository whose contract has no invariant comments
  When  pdd-kit tool plan check checks the plan with --repo
  Then  it exits 0 and prints "Check these 2 before building:" with both questions
```

</details>

</details>

<details>
<summary>Plan check names every contract either check couldn't read, adding each one the second check names only once, with the first reason it gave</summary>

```mermaid
flowchart LR
  A["Rust contracts, their tool's source unreadable"] -->|plan check| A1["named as unread"]
  B["the plan's other languages"] -->|plan check| B1["checked"]
```

**Caption:** When the Rust contracts' tool source can't be read, plan check names those contracts as unread and still checks every other language.

**Tests**

<details>
<summary>Scenario: contracts whose tool's source can't be read are named as unread, and every other language is still checked</summary>

```gherkin
@integration @passed
Scenario: contracts whose tool's source can't be read are named as unread, and every other language is still checked
  Given a plan whose Rust contracts' tool source can't be read
  When  plan check checks it
  Then  the Rust contracts are named as unread and the other languages are checked
```

</details>

</details>

<details>
<summary>An entrypoint heading's number is the digits it opens with, read only when a period and white space follow them and its name after them is one line</summary>

```mermaid
flowchart LR
  A["## 2. Pay"] --> D["digits 2"] --> N["name Pay"]
  B["## 2.Pay"] --> X["no digits, name 2.Pay"]
```

**Caption:** A number counts only when a period and white space follow it. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`subsection-rules.ts:80-84`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L80-L84)

```typescript
export function numberedTitle(title: string): NumberedTitle {
  // An entrypoint heading's number is the digits it opens with, read only when a period and white space follow them and its name after them is one line
  //@ ensures numbered(title) ==> \result.digits === title.slice(0, runEndFrom(title, 0, 0)) && \result.name === title.slice(runEndFrom(title, runEndFrom(title, 0, 0) + 1, 1), title.length)
  //@ ensures !numbered(title) ==> \result.digits === "" && \result.name === title
```

[`subsection-rules.ts:69-74`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L69-L74)

```typescript
//@ pure
export function numbered(title: string): boolean {
  const d = runEndFrom(title, 0, 0);
  const w = runEndFrom(title, d + 1, 1);
  return d > 0 && title.slice(d, d + 1) === "." && w > d + 1 && runEndFrom(title, w, 2) === title.length;
}
```

[`subsection-rules.ts:35-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L35-L43)

```typescript
//@ pure
export function runEndFrom(text: string, at: number, kind: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases text.length - at
  if (at >= text.length) return at;
  if (!inClass(text.slice(at, at + 1), kind)) return at;
  return runEndFrom(text, at + 1, kind);
}
```

**Tests**

<details>
<summary>Scenario: a numbered heading's number is its digits, and its name is what follows the period and the space.</summary>

```gherkin
@test @proved @spotNumberedHeading
Scenario: a numbered heading's number is its digits, and its name is what follows the period and the space.
  Given the heading "2. Pay"
  When  numberedTitle reads it
  Then  its digits are "2" and its name is "Pay"
```

</details>

<details>
<summary>Scenario: refuted: number keeps its period</summary>

```gherkin
@test @refuted @refuteNumberKeepsPeriod
Scenario: refuted: number keeps its period
  Given the heading "2. Pay"
  When  numberedTitle reads it
  Then  its digits would be "2.", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a number with no white space after its period isn't read as one.</summary>

```gherkin
@test @proved @spotNoSpaceAfterPeriod
Scenario: a number with no white space after its period isn't read as one.
  Given the heading "2.Pay"
  When  numberedTitle reads it
  Then  it has no digits and its name is "2.Pay"
```

</details>

<details>
<summary>Scenario: refuted: number read without space</summary>

```gherkin
@test @refuted @refuteNumberReadWithoutSpace
Scenario: refuted: number read without space
  Given the heading "2.Pay"
  When  numberedTitle reads it
  Then  its digits would be "2" and its name "Pay", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a number with white space but no period after it isn't read as one.</summary>

```gherkin
@test @proved @spotNoPeriodAfterNumber
Scenario: a number with white space but no period after it isn't read as one.
  Given the heading "1  Cart"
  When  numberedTitle reads it
  Then  it has no digits and its name is the whole heading
```

</details>

<details>
<summary>Scenario: a heading whose name runs onto a second line doesn't read as numbered.</summary>

```gherkin
@test @proved @spotNameOnTwoLines
Scenario: a heading whose name runs onto a second line doesn't read as numbered.
  Given the heading "2. Pay", a line break, then "next"
  When  numberedTitle reads it
  Then  it has no digits and its name is the whole heading
```

</details>

<details>
<summary>Scenario: a heading's number and name are the ones ^(\d+)\.\s+(.*)$ read, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: a heading's number and name are the ones ^(\d+)\.\s+(.*)$ read, astral characters and lone surrogates included
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

<details>
<summary>Scenario: digits number a place exactly when Number reads them as it, long and zero-padded ones included</summary>

```gherkin
@integration @passed
Scenario: digits number a place exactly when Number reads them as it, long and zero-padded ones included
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>A heading that doesn't read as numbered has no number, and its name is the whole heading</summary>

```mermaid
flowchart LR
  A["## Pay"] --> X["no digits, name Pay"]
```

**Caption:** A heading without a number keeps its whole title as its name. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal spec**

[`subsection-rules.ts:80-84`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L80-L84)

```typescript
export function numberedTitle(title: string): NumberedTitle {
  //@ ensures numbered(title) ==> \result.digits === title.slice(0, runEndFrom(title, 0, 0)) && \result.name === title.slice(runEndFrom(title, runEndFrom(title, 0, 0) + 1, 1), title.length)
  // A heading that doesn't read as numbered has no number, and its name is the whole heading
  //@ ensures !numbered(title) ==> \result.digits === "" && \result.name === title
```

[`subsection-rules.ts:69-74`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L69-L74)

```typescript
//@ pure
export function numbered(title: string): boolean {
  const d = runEndFrom(title, 0, 0);
  const w = runEndFrom(title, d + 1, 1);
  return d > 0 && title.slice(d, d + 1) === "." && w > d + 1 && runEndFrom(title, w, 2) === title.length;
}
```

**Tests**

<details>
<summary>Scenario: a heading without a number has none, and its name is the whole heading.</summary>

```gherkin
@test @proved @spotUnnumberedHeading
Scenario: a heading without a number has none, and its name is the whole heading.
  Given the heading "Pay"
  When  numberedTitle reads it
  Then  it has no digits and its name is "Pay"
```

</details>

</details>

<details>
<summary>An entrypoint's number is right exactly when its digits' decimal value is its place counting from 1, so 2 and 02 both number the second</summary>

```mermaid
flowchart LR
  A["02 on the 2nd"] --> Y["right"]
  B["3 on the 2nd"] --> N["entrypoint-number"]
  C["none on the 1st"] --> N
```

**Caption:** The digits' decimal value must be the entrypoint's place, counting from 1. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`subsection-rules.ts:107-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L107-L110)

```typescript
export function numberIs(digits: string, place: number): boolean {
  // An entrypoint's number is right exactly when its digits' decimal value is its place counting from 1, so 2 and 02 both number the second
  //@ ensures \result <==> (digits.length > 0 && forall(k: nat, k < digits.length ==> inClass(digits.slice(k, k + 1), 0)) && decimalOf(digits, digits.length) === place)
  //@ type i nat
```

[`subsection-rules.ts:94-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L94-L100)

```typescript
//@ pure
export function decimalOf(digits: string, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return decimalOf(digits, n - 1) * 10 + "0123456789".indexOf(digits.slice(n - 1, n));
}
```

[`subsection-rules.ts:24-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L24-L32)

```typescript
//@ pure
export function inClass(c: string, kind: number): boolean {
  // Note: a call is the class test itself, which the loops below rely on.
  //@ ensures \result === inClass(c, kind)
  if (c.length !== 1) return false;
  if (kind === 0) return "0123456789".indexOf(c) >= 0;
  if (kind === 1) return " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
  return "\n\r\u2028\u2029".indexOf(c) < 0;
}
```

**Tests**

<details>
<summary>Scenario: a leading zero still numbers the second entrypoint.</summary>

```gherkin
@test @proved @spotLeadingZero
Scenario: a leading zero still numbers the second entrypoint.
  Given the digits "02" of the second entrypoint
  When  numberIs checks them
  Then  they number it
```

</details>

<details>
<summary>Scenario: refuted: leading zero refused</summary>

```gherkin
@test @refuted @refuteLeadingZeroRefused
Scenario: refuted: leading zero refused
  Given the digits "02" of the second entrypoint
  When  numberIs checks them
  Then  they would not number it, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the third number on the second entrypoint is out of order.</summary>

```gherkin
@test @proved @spotWrongNumber
Scenario: the third number on the second entrypoint is out of order.
  Given the digits "3" of the second entrypoint
  When  numberIs checks them
  Then  they don't number it
```

</details>

<details>
<summary>Scenario: a heading with no digits numbers no entrypoint.</summary>

```gherkin
@test @proved @spotNoDigits
Scenario: a heading with no digits numbers no entrypoint.
  Given no digits on the first entrypoint
  When  numberIs checks them
  Then  they don't number it
```

</details>

<details>
<summary>Scenario: digits with a letter among them number no entrypoint.</summary>

```gherkin
@test @proved @spotLetterInDigits
Scenario: digits with a letter among them number no entrypoint.
  Given the digits "1a" of the ninth entrypoint
  When  numberIs checks them
  Then  they don't number it
```

</details>

</details>

<details>
<summary>An entrypoint's subsections are Formal Spec, Formal Model and Invariants, in that order, and no other heading is one</summary>

```mermaid
flowchart LR
  S["Formal Spec: 0"] --> M["Formal Model: 1"] --> I["Invariants: 2"]
  O["any other: -1"]
```

**Caption:** The three subsections and their places in order. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal spec**

[`subsection-rules.ts:130-135`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L130-L135)

```typescript
export function subsectionOrder(title: string): number {
  // An entrypoint's subsections are Formal Spec, Formal Model and Invariants, in that order, and no other heading is one
  //@ ensures title === "Formal Spec" ==> \result === 0
  //@ ensures title === "Formal Model" ==> \result === 1
  //@ ensures title === "Invariants" ==> \result === 2
  //@ ensures title !== "Formal Spec" && title !== "Formal Model" && title !== "Invariants" ==> \result === -1
```

**Tests**

<details>
<summary>Scenario: a heading other than the three is no subsection.</summary>

```gherkin
@test @proved @spotOtherHeading
Scenario: a heading other than the three is no subsection.
  Given the heading "Formal spec", lowercase s
  When  subsectionOrder reads it
  Then  it is no subsection: -1
```

</details>

<details>
<summary>Scenario: Formal Spec, Formal Model and Invariants come first, second and third.</summary>

```gherkin
@test @proved @spotSubsectionPlaces
Scenario: Formal Spec, Formal Model and Invariants come first, second and third.
  Given the headings Formal Spec, Formal Model and Invariants
  When  subsectionOrder reads each
  Then  they come at 0, 1 and 2
```

</details>

<details>
<summary>Scenario: each subsection's place is its place in the plan's order</summary>

```gherkin
@integration @passed
Scenario: each subsection's place is its place in the plan's order
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>An entrypoint's subsection is out of order exactly when one before it under the same heading comes at or after it, so each comes once and in order</summary>

```mermaid
flowchart LR
  S["### Formal Spec"] --> I["### Invariants"] --> M["### Formal Model: out of order"]
```

**Caption:** A subsection after one at or past its place is out of order. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal spec**

[`subsection-rules.ts:143-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L143-L146)

```typescript
export function outOfOrder(seen: number[], order: number): boolean {
  // An entrypoint's subsection is out of order exactly when one before it under the same heading comes at or after it, so each comes once and in order
  //@ ensures \result <==> exists(k: nat, k < seen.length && seen[k] >= order)
  //@ type k nat
```

**Tests**

<details>
<summary>Scenario: Formal Spec, then Formal Model, then Invariants is in order.</summary>

```gherkin
@test @proved @spotSubsectionsInOrder
Scenario: Formal Spec, then Formal Model, then Invariants is in order.
  Given Formal Spec, then Formal Model
  When  Invariants comes next
  Then  it is in order
```

</details>

<details>
<summary>Scenario: Formal Model after Invariants is out of order.</summary>

```gherkin
@test @proved @spotSubsectionBackwards
Scenario: Formal Model after Invariants is out of order.
  Given Formal Spec, then Invariants
  When  Formal Model comes next
  Then  it is out of order
```

</details>

<details>
<summary>Scenario: refuted: subsection backwards accepted</summary>

```gherkin
@test @refuted @refuteSubsectionBackwardsAccepted
Scenario: refuted: subsection backwards accepted
  Given Formal Spec, then Invariants
  When  Formal Model comes next
  Then  it would be in order, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a second Formal Spec under one entrypoint is out of order.</summary>

```gherkin
@test @proved @spotSubsectionRepeated
Scenario: a second Formal Spec under one entrypoint is out of order.
  Given Formal Spec
  When  Formal Spec comes again
  Then  it is out of order
```

</details>

<details>
<summary>Scenario: refuted: subsection repeated accepted</summary>

```gherkin
@test @refuted @refuteSubsectionRepeatedAccepted
Scenario: refuted: subsection repeated accepted
  Given Formal Spec
  When  Formal Spec comes again
  Then  it would be in order, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: Formal Spec after Formal Model is out of order.</summary>

```gherkin
@test @proved @spotSpecAfterModel
Scenario: Formal Spec after Formal Model is out of order.
  Given Formal Model
  When  Formal Spec comes next
  Then  it is out of order
```

</details>

</details>

<details>
<summary>A fold is an entrypoint's own only when its title is Formal spec or Formal model, maybe with an s, or with of and a one-line name after them</summary>

```mermaid
flowchart LR
  A["Formal models of Cart"] --> M["model"]
  B["Formal spec of"] --> I["invariant's"]
  C["Formal Spec"] --> I
```

**Caption:** Only Formal spec or Formal model, with an s or with of and a name, is an entrypoint's own fold. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`subsection-rules.ts:183-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L183-L186)

```typescript
export function foldKind(title: string): string {
  // A fold is an entrypoint's own only when its title is Formal spec or Formal model, maybe with an s, or with of and a one-line name after them
  //@ ensures \result === (title.slice(0, 11) === "Formal spec" ? (kindEnds(title, 11) ? "spec" : "") : title.slice(0, 12) === "Formal model" && kindEnds(title, 12) ? "model" : "")
  //@ type e nat
```

[`subsection-rules.ts:173-177`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L173-L177)

```typescript
//@ pure
export function kindEnds(title: string, e: number): boolean {
  //@ type e nat
  return title.slice(e, e + 1) === "s" ? titleEnds(title, e + 1) : titleEnds(title, e);
}
```

[`subsection-rules.ts:161-167`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L161-L167)

```typescript
//@ pure
export function titleEnds(title: string, e: number): boolean {
  //@ type e nat
  const w = runEndFrom(title, e, 1);
  const v = runEndFrom(title, w + 2, 1);
  return e === title.length || (w > e && title.slice(w, w + 2) === "of" && v > w + 2 && v < title.length && runEndFrom(title, v, 2) === title.length);
}
```

[`subsection-rules.ts:35-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L35-L43)

```typescript
//@ pure
export function runEndFrom(text: string, at: number, kind: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases text.length - at
  if (at >= text.length) return at;
  if (!inClass(text.slice(at, at + 1), kind)) return at;
  return runEndFrom(text, at + 1, kind);
}
```

**Tests**

<details>
<summary>Scenario: a fold titled Formal models of a name, as plans titled it before, is the entrypoint's formal model.</summary>

```gherkin
@test @proved @spotModelsOfFold
Scenario: a fold titled Formal models of a name, as plans titled it before, is the entrypoint's formal model.
  Given a fold titled "Formal models of Cart"
  When  foldKind reads it, and homeOf places it
  Then  it is the entrypoint's formal model, under Formal Model: model|1
```

</details>

<details>
<summary>Scenario: refuted: models of fold read as invariant</summary>

```gherkin
@test @refuted @refuteModelsOfFoldInvariant
Scenario: refuted: models of fold read as invariant
  Given a fold titled "Formal models of Cart"
  When  foldKind reads it, and homeOf places it
  Then  it would be an invariant's, under Invariants, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a fold whose title is Formal spec of and no name is an invariant's, and stands under Invariants.</summary>

```gherkin
@test @proved @spotOfWithoutName
Scenario: a fold whose title is Formal spec of and no name is an invariant's, and stands under Invariants.
  Given a fold titled "Formal spec of " with no name
  When  foldKind reads it, and homeOf places it
  Then  it is an invariant's, under Invariants: |2
```

</details>

<details>
<summary>Scenario: refuted: of without name read as spec</summary>

```gherkin
@test @refuted @refuteOfWithoutNameSpec
Scenario: refuted: of without name read as spec
  Given a fold titled "Formal spec of " with no name
  When  foldKind reads it, and homeOf places it
  Then  it would be the entrypoint's formal spec, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the words are read as written, so a fold titled Formal Spec, capital S, is an invariant's.</summary>

```gherkin
@test @proved @spotCapitalSpecFold
Scenario: the words are read as written, so a fold titled Formal Spec, capital S, is an invariant's.
  Given a fold titled "Formal Spec", capital S
  When  foldKind reads it
  Then  it is an invariant's: ""
```

</details>

<details>
<summary>Scenario: refuted: capital spec read as spec</summary>

```gherkin
@test @refuted @refuteCapitalSpecFold
Scenario: refuted: capital spec read as spec
  Given a fold titled "Formal Spec", capital S
  When  foldKind reads it
  Then  it would be the entrypoint's formal spec, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a fold titled Formal spec of a name is the entrypoint's formal spec.</summary>

```gherkin
@test @proved @spotSpecOfFold
Scenario: a fold titled Formal spec of a name is the entrypoint's formal spec.
  Given a fold titled "Formal spec of Cart"
  When  foldKind reads it, and homeOf places it
  Then  it is the entrypoint's formal spec, under Formal Spec: spec|0
```

</details>

<details>
<summary>Scenario: a fold titled Formal spec and a word other than of before a name is an invariant's.</summary>

```gherkin
@test @proved @spotSpecAtName
Scenario: a fold titled Formal spec and a word other than of before a name is an invariant's.
  Given a fold titled "Formal spec at Cart"
  When  foldKind reads it
  Then  it is an invariant's: ""
```

</details>

<details>
<summary>Scenario: a fold titled Formal spec of a name that runs onto a second line is an invariant's.</summary>

```gherkin
@test @proved @spotSpecOfTwoLines
Scenario: a fold titled Formal spec of a name that runs onto a second line is an invariant's.
  Given a fold titled "Formal spec of Cart", a line break, then "next"
  When  foldKind reads it
  Then  it is an invariant's: ""
```

</details>

<details>
<summary>Scenario: a fold titled Formal spec and a word other than of is an invariant's.</summary>

```gherkin
@test @proved @spotSpecOtherWord
Scenario: a fold titled Formal spec and a word other than of is an invariant's.
  Given a fold titled "Formal spec x"
  When  foldKind reads it
  Then  it is an invariant's: ""
```

</details>

<details>
<summary>Scenario: a fold's kind is the one ^Formal (spec|model)s?(?:\s+of\s+\S.*)?$ read, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: a fold's kind is the one ^Formal (spec|model)s?(?:\s+of\s+\S.*)?$ read, astral characters and lone surrogates included
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>An entrypoint's formal spec stands under Formal Spec, its formal model under Formal Model, and each invariant's fold under Invariants</summary>

```mermaid
flowchart LR
  S["spec"] --> FS["### Formal Spec"]
  M["model"] --> FM["### Formal Model"]
  I["invariant's"] --> IN["### Invariants"]
```

**Caption:** Each fold has one home subsection. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal spec**

[`subsection-rules.ts:203-207`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/subsection-rules.ts#L203-L207)

```typescript
export function homeOf(kind: string): number {
  // An entrypoint's formal spec stands under Formal Spec, its formal model under Formal Model, and each invariant's fold under Invariants
  //@ ensures kind === "spec" ==> \result === 0
  //@ ensures kind === "model" ==> \result === 1
  //@ ensures kind !== "spec" && kind !== "model" ==> \result === 2
```

**Tests**

<details>
<summary>Scenario: a fold titled Formal spec is the entrypoint's formal spec, and stands under Formal Spec.</summary>

```gherkin
@test @proved @spotSpecFold
Scenario: a fold titled Formal spec is the entrypoint's formal spec, and stands under Formal Spec.
  Given a fold titled "Formal spec"
  When  foldKind reads it, and homeOf places it
  Then  it is the entrypoint's formal spec, under Formal Spec: spec|0
```

</details>

</details>

<details>
<summary>A link to a heading, a root path or a mail address needs no commit, and a link with no scheme, two slashes included, names none</summary>

```mermaid
flowchart LR
  H["#glossary, /docs/a.md, MAILTO:"] --> Y["no link to code"]
  R["src/a.rs"] --> N["names no commit"]
  P["//github.com/..."] --> N
```

**Caption:** A heading, a root path or a mail address needs no commit; a link with no scheme names none. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`commit-link-rules.ts:242-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L242-L249)

```typescript
export function linkPinsCommit(target: string, parsed: boolean, hostname: string, pathname: string, hasVersion: boolean, version: string): boolean {
  // A link to a heading, a root path or a mail address needs no commit, and a link with no scheme, two slashes included, names none
  //@ ensures target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0) ==> \result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && !startsWithScheme(target) ==> !\result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && parsed && azureGitLink(hostname, pathname) ==> (\result <==> hasVersion && sameIgnoringCase(version, 0, "gc", 0) && isCommitName(version.slice(2, version.length)))
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && !(parsed && azureGitLink(hostname, pathname)) ==> (\result <==> linkRef(target) === "" || isCommitName(linkRef(target)))
```

[`commit-link-rules.ts:45-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L45-L55)

```typescript
//@ pure
export function sameIgnoringCase(s: string, i: number, lower: string, k: number): boolean {
  //@ type i nat
  //@ type k nat
  // Note: a call is the comparison itself, which the rules below rely on; it runs at most as many times as `lower` is long.
  //@ ensures \result === sameIgnoringCase(s, i, lower, k)
  //@ decreases lower.length - k
  if (k >= lower.length) return true;
  if (asciiLower(s.slice(i + k, i + k + 1)) !== lower.slice(k, k + 1)) return false;
  return sameIgnoringCase(s, i, lower, k + 1);
}
```

[`commit-link-rules.ts:97-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L97-L100)

```typescript
//@ pure
export function startsWithScheme(s: string): boolean {
  return inClass(s.slice(0, 1), 3) && s.slice(runEndFrom(s, 1, 1), runEndFrom(s, 1, 1) + 1) === ":";
}
```

**Tests**

<details>
<summary>Scenario: a repository-relative link names no commit.</summary>

```gherkin
@test @proved @spotRelativePath
Scenario: a repository-relative link names no commit.
  Given the link "src/a.rs#L1-L2"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: refuted: relative path pins a commit</summary>

```gherkin
@test @refuted @refuteRelativePathPinned
Scenario: refuted: relative path pins a commit
  Given the link "src/a.rs#L1-L2"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it would name one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a link that starts with two slashes is to another host with no scheme, and names no commit.</summary>

```gherkin
@test @proved @spotProtocolRelative
Scenario: a link that starts with two slashes is to another host with no scheme, and names no commit.
  Given the link "//github.com/o/r/blob/main/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: refuted: two slashes read as root path</summary>

```gherkin
@test @refuted @refuteProtocolRelativePinned
Scenario: refuted: two slashes read as root path
  Given the link "//github.com/o/r/blob/main/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it would name one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a root path, a heading and a mail address, in any case, are no links to code.</summary>

```gherkin
@test @proved @spotNoCodeLinks
Scenario: a root path, a heading and a mail address, in any case, are no links to code.
  Given the links "/docs/a.md", "#glossary" and "MAILTO:a@b.c"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  each needs no commit
```

</details>

<details>
<summary>Scenario: a link that starts with two slashes names no commit, where the regular expressions took it for a root path</summary>

```gherkin
@integration @passed
Scenario: a link that starts with two slashes names no commit, where the regular expressions took it for a root path
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>An Azure DevOps repository's link names its commit exactly when its version is GC and a commit's hex name, in any case</summary>

```mermaid
flowchart LR
  A["version=GC0123abc"] --> Y["commit"]
  B["version=GBmain"] --> N["no commit"]
  C["no version"] --> N
```

**Caption:** On Azure DevOps the version names the commit. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`commit-link-rules.ts:242-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L242-L249)

```typescript
export function linkPinsCommit(target: string, parsed: boolean, hostname: string, pathname: string, hasVersion: boolean, version: string): boolean {
  //@ ensures target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0) ==> \result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && !startsWithScheme(target) ==> !\result
  // An Azure DevOps repository's link names its commit exactly when its version is GC and a commit's hex name, in any case
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && parsed && azureGitLink(hostname, pathname) ==> (\result <==> hasVersion && sameIgnoringCase(version, 0, "gc", 0) && isCommitName(version.slice(2, version.length)))
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && !(parsed && azureGitLink(hostname, pathname)) ==> (\result <==> linkRef(target) === "" || isCommitName(linkRef(target)))
```

[`commit-link-rules.ts:223-231`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L223-L231)

```typescript
//@ pure
export function azureGitLink(hostname: string, pathname: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on.
  //@ ensures \result === azureGitLink(hostname, pathname)
  const n = hostname.length;
  const devAzure = n >= 13 && sameIgnoringCase(hostname, n - 13, "dev.azure.com", 0) && (n === 13 || hostname.slice(n - 14, n - 13) === ".");
  const visualStudio = n >= 17 && sameIgnoringCase(hostname, n - 17, ".visualstudio.com", 0);
  return (devAzure || visualStudio) && pathname.indexOf("/_git/") >= 0;
}
```

[`commit-link-rules.ts:89-94`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L89-L94)

```typescript
//@ pure
export function isCommitName(s: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on; its run is at most 40 characters, since the length is checked first.
  //@ ensures \result === isCommitName(s)
  return s.length >= 7 && s.length <= 40 && runEndFrom(s, 0, 2) === s.length;
}
```

[`commit-link-rules.ts:45-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L45-L55)

```typescript
//@ pure
export function sameIgnoringCase(s: string, i: number, lower: string, k: number): boolean {
  //@ type i nat
  //@ type k nat
  // Note: a call is the comparison itself, which the rules below rely on; it runs at most as many times as `lower` is long.
  //@ ensures \result === sameIgnoringCase(s, i, lower, k)
  //@ decreases lower.length - k
  if (k >= lower.length) return true;
  if (asciiLower(s.slice(i + k, i + k + 1)) !== lower.slice(k, k + 1)) return false;
  return sameIgnoringCase(s, i, lower, k + 1);
}
```

[`commit-link-rules.ts:97-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L97-L100)

```typescript
//@ pure
export function startsWithScheme(s: string): boolean {
  return inClass(s.slice(0, 1), 3) && s.slice(runEndFrom(s, 1, 1), runEndFrom(s, 1, 1) + 1) === ":";
}
```

**Tests**

<details>
<summary>Scenario: an Azure DevOps link names its commit in its version, GC and a commit's hex name.</summary>

```gherkin
@test @proved @spotAzureCommit
Scenario: an Azure DevOps link names its commit in its version, GC and a commit's hex name.
  Given the link "https://dev.azure.com/o/p/_git/r?version=GC0123abc"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names its commit
```

</details>

<details>
<summary>Scenario: an Azure DevOps link to a branch, GB and its name, names no commit.</summary>

```gherkin
@test @proved @spotAzureBranch
Scenario: an Azure DevOps link to a branch, GB and its name, names no commit.
  Given the link "https://dev.azure.com/o/p/_git/r?version=GBmain"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: refuted: azure branch pins a commit</summary>

```gherkin
@test @refuted @refuteAzureBranchPinned
Scenario: refuted: azure branch pins a commit
  Given the link "https://dev.azure.com/o/p/_git/r?version=GBmain"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it would name one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an Azure DevOps link with no version names no commit.</summary>

```gherkin
@test @proved @spotAzureNoVersion
Scenario: an Azure DevOps link with no version names no commit.
  Given the link "https://o.visualstudio.com/p/_git/r?path=/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: an Azure DevOps version of GB and hex digits names a branch, not a commit.</summary>

```gherkin
@test @proved @spotAzureGbHex
Scenario: an Azure DevOps version of GB and hex digits names a branch, not a commit.
  Given the link "https://dev.azure.com/o/p/_git/r?version=GB0123abc"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: an Azure DevOps version's GC is read in any case.</summary>

```gherkin
@test @proved @spotAzureLowerGc
Scenario: an Azure DevOps version's GC is read in any case.
  Given the link "https://dev.azure.com/o/p/_git/r?version=gc0123abc"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names its commit
```

</details>

<details>
<summary>Scenario: an Azure DevOps version of GC and a branch's name names no commit.</summary>

```gherkin
@test @proved @spotAzureGcBranch
Scenario: an Azure DevOps version of GC and a branch's name names no commit.
  Given the link "https://dev.azure.com/o/p/_git/r?version=GCrelease"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

</details>

<details>
<summary>Any other link to a code host's file names its commit exactly when its ref after blob, src, tree or raw is a commit's hex name of 7 to 40 digits</summary>

```mermaid
flowchart LR
  A["https://host/.../blob/REF/..."] --> R{"REF: 7 to 40 hex digits?"}
  R -- yes --> Y["commit"]
  R -- no --> N["no commit"]
  B["no blob/src/tree/raw ref"] --> P["no link to code"]
```

**Caption:** A code host's link names its commit when its ref is a commit's hex name. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`commit-link-rules.ts:242-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L242-L249)

```typescript
export function linkPinsCommit(target: string, parsed: boolean, hostname: string, pathname: string, hasVersion: boolean, version: string): boolean {
  //@ ensures target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0) ==> \result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && !startsWithScheme(target) ==> !\result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && parsed && azureGitLink(hostname, pathname) ==> (\result <==> hasVersion && sameIgnoringCase(version, 0, "gc", 0) && isCommitName(version.slice(2, version.length)))
  // Any other link to a code host's file names its commit exactly when its ref after blob, src, tree or raw is a commit's hex name of 7 to 40 digits
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && !(parsed && azureGitLink(hostname, pathname)) ==> (\result <==> linkRef(target) === "" || isCommitName(linkRef(target)))
```

[`commit-link-rules.ts:186-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L186-L192)

```typescript
//@ pure
export function linkRef(s: string): string {
  const p = urlStartEnd(s);
  const h = runEndFrom(s, p, 0);
  if (p === 0 || h === p || s.slice(h, h + 1) !== "/") return "";
  return refAfterSlash(s, h + 1, h + 1);
}
```

[`commit-link-rules.ts:89-94`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L89-L94)

```typescript
//@ pure
export function isCommitName(s: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on; its run is at most 40 characters, since the length is checked first.
  //@ ensures \result === isCommitName(s)
  return s.length >= 7 && s.length <= 40 && runEndFrom(s, 0, 2) === s.length;
}
```

[`commit-link-rules.ts:97-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L97-L100)

```typescript
//@ pure
export function startsWithScheme(s: string): boolean {
  return inClass(s.slice(0, 1), 3) && s.slice(runEndFrom(s, 1, 1), runEndFrom(s, 1, 1) + 1) === ":";
}
```

**Tests**

<details>
<summary>Scenario: a GitHub permalink names its commit, a short one too.</summary>

```gherkin
@test @proved @spotPermalink
Scenario: a GitHub permalink names its commit, a short one too.
  Given the link "https://github.com/o/r/blob/6b4e8c6/a.rs#L1"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names its commit
```

</details>

<details>
<summary>Scenario: a link to a branch names no commit.</summary>

```gherkin
@test @proved @spotBranchLink
Scenario: a link to a branch names no commit.
  Given the link "https://github.com/o/r/blob/main/a.rs#L1"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: refuted: branch link pins a commit</summary>

```gherkin
@test @refuted @refuteBranchLinkPinned
Scenario: refuted: branch link pins a commit
  Given the link "https://github.com/o/r/blob/main/a.rs#L1"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it would name one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a page that isn't a code host's file needs no commit.</summary>

```gherkin
@test @proved @spotPageLink
Scenario: a page that isn't a code host's file needs no commit.
  Given the link "https://example.org/paper.pdf"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it is no link to code, so it needs none
```

</details>

<details>
<summary>Scenario: a GitLab permalink names its commit after -/blob, its hex in capitals.</summary>

```gherkin
@test @proved @spotGitLabPermalink
Scenario: a GitLab permalink names its commit after -/blob, its hex in capitals.
  Given the link "https://gitlab.com/g/p/-/blob/0123ABCD/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names its commit
```

</details>

<details>
<summary>Scenario: the ref is the first one the pattern finds after the shortest path, here a branch after a commit.</summary>

```gherkin
@test @proved @spotLaterRef
Scenario: the ref is the first one the pattern finds after the shortest path, here a branch after a commit.
  Given the link "https://h/blob/abc1234/x/blob/main/y"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  its ref is main, so it names no commit
```

</details>

<details>
<summary>Scenario: refuted: first ref wins</summary>

```gherkin
@test @refuted @refuteLaterRefPinned
Scenario: refuted: first ref wins
  Given the link "https://h/blob/abc1234/x/blob/main/y"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  its ref would be abc1234, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: six hex digits are too few for a commit's name.</summary>

```gherkin
@test @proved @spotShortHex
Scenario: six hex digits are too few for a commit's name.
  Given the link "https://github.com/o/r/blob/abc123/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  six digits name no commit
```

</details>

<details>
<summary>Scenario: refuted: six hex digits name a commit</summary>

```gherkin
@test @refuted @refuteShortHexPinned
Scenario: refuted: six hex digits name a commit
  Given the link "https://github.com/o/r/blob/abc123/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it would name one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a host that only ends in dev.azure.com is no Azure DevOps host, and its link has no code host's ref.</summary>

```gherkin
@test @proved @spotNotAzureHost
Scenario: a host that only ends in dev.azure.com is no Azure DevOps host, and its link has no code host's ref.
  Given the link "https://xdev.azure.com/o/p/_git/r?version=GBmain"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it is no Azure DevOps link and has no code host's ref, so it needs none
```

</details>

<details>
<summary>Scenario: an Azure DevOps link whose path holds no /_git/ is no repository's link, and has no code host's ref.</summary>

```gherkin
@test @proved @spotAzureNoGit
Scenario: an Azure DevOps link whose path holds no /_git/ is no repository's link, and has no code host's ref.
  Given the link "https://dev.azure.com/o/p/r?version=GBmain"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it has no /_git/ and no code host's ref, so it needs none
```

</details>

<details>
<summary>Scenario: a link to a tree at a branch names no commit.</summary>

```gherkin
@test @proved @spotTreeBranchLink
Scenario: a link to a tree at a branch names no commit.
  Given the link "https://github.com/o/r/tree/main/docs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: a raw link at a commit names it.</summary>

```gherkin
@test @proved @spotRawPermalink
Scenario: a raw link at a commit names it.
  Given the link "https://github.com/o/r/raw/6b4e8c6/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names its commit
```

</details>

<details>
<summary>Scenario: a Bitbucket link to a branch, after src, names no commit.</summary>

```gherkin
@test @proved @spotSrcBranchLink
Scenario: a Bitbucket link to a branch, after src, names no commit.
  Given the link "https://bitbucket.org/o/r/src/main/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: a GitLab link to a branch, after -/tree, names no commit.</summary>

```gherkin
@test @proved @spotGitLabBranchLink
Scenario: a GitLab link to a branch, after -/tree, names no commit.
  Given the link "https://gitlab.com/g/p/-/tree/main/docs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: a full commit's 40 hex digits name it.</summary>

```gherkin
@test @proved @spotFullCommit
Scenario: a full commit's 40 hex digits name it.
  Given a GitHub link whose ref is a full commit's 40 hex digits
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names its commit
```

</details>

<details>
<summary>Scenario: a branch of seven letters or more is still no commit's hex name.</summary>

```gherkin
@test @proved @spotLongBranchLink
Scenario: a branch of seven letters or more is still no commit's hex name.
  Given the link "https://github.com/o/r/blob/release/a.rs"
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: 41 hex digits are too many for a commit's name.</summary>

```gherkin
@test @proved @spotLongHex
Scenario: 41 hex digits are too many for a commit's name.
  Given a GitHub link whose ref is 41 hex digits
  When  linkPinsCommit reads it, with the parts the URL standard reads from it
  Then  it names no commit
```

</details>

<details>
<summary>Scenario: a link names its commit exactly when the regular expressions said so, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: a link names its commit exactly when the regular expressions said so, astral characters and lone surrogates included
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

<details>
<summary>Scenario: a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece</summary>

```gherkin
@integration @passed
Scenario: a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>A link to code is compared without its ref: GitHub's after blob, tree or raw, Bitbucket's after src, and elsewhere the ref after GitLab's first -/blob, -/tree or -/raw</summary>

```mermaid
flowchart LR
  G["github.com /o/r/blob/REF/a.rs"] --> P4["part 4"]
  B["bitbucket.org /o/r/src/REF/a.rs"] --> P4
  L["any host /g/p/-/blob/REF/a.rs"] --> P5["part after -/blob"]
```

**Caption:** Two links to the same lines compare equal whatever ref they name. Value domain: the cores read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. test/subsection-rules-domain.test.ts and test/commit-link-rules-domain.test.ts compare the cores with the regular expressions they replaced in Node, astral characters and lone surrogates included. An entrypoint's place counts from 1; numberIs reads digits only while their value stays at most the place, so Node's numbers stay exact. The committed test: [`subsection-rules-domain.test.ts:1-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/subsection-rules-domain.test.ts#L1-L51).

**Formal specs**

[`commit-link-rules.ts:290-296`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L290-L296)

```typescript
export function commitPart(host: string, parts: string[]): number {
  // A link to code is compared without its ref: GitHub's after blob, tree or raw, Bitbucket's after src, and elsewhere the ref after GitLab's first -/blob, -/tree or -/raw
  //@ ensures host === "github.com" ==> \result === (parts.length > 5 && treeWord(parts[3]) ? 4 : -1)
  //@ ensures host === "bitbucket.org" ==> \result === (parts.length > 5 && isWord(parts[3], "src") ? 4 : -1)
  //@ ensures host !== "github.com" && host !== "bitbucket.org" && dashFrom(parts, 0) > 2 && parts.length > dashFrom(parts, 0) + 3 && treeWord(parts[dashFrom(parts, 0) + 1]) ==> \result === dashFrom(parts, 0) + 2
  //@ ensures host !== "github.com" && host !== "bitbucket.org" && !(dashFrom(parts, 0) > 2 && parts.length > dashFrom(parts, 0) + 3 && treeWord(parts[dashFrom(parts, 0) + 1])) ==> \result === -1
  //@ type g nat
```

[`commit-link-rules.ts:266-271`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L266-L271)

```typescript
//@ pure
export function treeWord(part: string): boolean {
  // Note: a call is the rule itself, which the commit's place relies on.
  //@ ensures \result === treeWord(part)
  return isWord(part, "blob") || isWord(part, "tree") || isWord(part, "raw");
}
```

[`commit-link-rules.ts:258-263`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L258-L263)

```typescript
//@ pure
export function isWord(part: string, word: string): boolean {
  // Note: a call is the rule itself, which the commit's place relies on.
  //@ ensures \result === isWord(part, word)
  return part.length === word.length && sameIgnoringCase(part, 0, word, 0);
}
```

[`commit-link-rules.ts:274-282`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/commit-link-rules.ts#L274-L282)

```typescript
//@ pure
export function dashFrom(parts: string[], i: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases parts.length - i
  if (i >= parts.length) return i;
  if (parts[i] === "-") return i;
  return dashFrom(parts, i + 1);
}
```

**Tests**

<details>
<summary>Scenario: a GitHub link's ref is its fifth part, after blob.</summary>

```gherkin
@test @proved @spotGitHubRefPart
Scenario: a GitHub link's ref is its fifth part, after blob.
  Given github.com and the parts ["", "o", "r", "blob", "main", "a.rs"]
  When  commitPart reads them
  Then  the ref is part 4
```

</details>

<details>
<summary>Scenario: a GitHub link's ref after raw is its fifth part too.</summary>

```gherkin
@test @proved @spotGitHubRawRefPart
Scenario: a GitHub link's ref after raw is its fifth part too.
  Given github.com and the parts ["", "o", "r", "raw", "main", "a.rs"]
  When  commitPart reads them
  Then  the ref is part 4
```

</details>

<details>
<summary>Scenario: a GitHub link to a folder in a tree has its ref after tree.</summary>

```gherkin
@test @proved @spotGitHubTreeRefPart
Scenario: a GitHub link to a folder in a tree has its ref after tree.
  Given github.com and the parts ["", "o", "r", "Tree", "main", "docs"]
  When  commitPart reads them
  Then  the ref is part 4
```

</details>

<details>
<summary>Scenario: a GitHub link to a whole tree, with no file after its ref, has no ref part.</summary>

```gherkin
@test @proved @spotGitHubTreeRoot
Scenario: a GitHub link to a whole tree, with no file after its ref, has no ref part.
  Given github.com and the parts ["", "o", "r", "tree", "main"]
  When  commitPart reads them
  Then  no part is a ref: -1
```

</details>

<details>
<summary>Scenario: refuted: tree root has a ref part</summary>

```gherkin
@test @refuted @refuteGitHubTreeRootRefPart
Scenario: refuted: tree root has a ref part
  Given github.com and the parts ["", "o", "r", "tree", "main"]
  When  commitPart reads them
  Then  the ref would be part 4, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a Bitbucket link's ref follows src.</summary>

```gherkin
@test @proved @spotBitbucketRefPart
Scenario: a Bitbucket link's ref follows src.
  Given bitbucket.org and the parts ["", "o", "r", "src", "main", "a.rs"]
  When  commitPart reads them
  Then  the ref is part 4
```

</details>

<details>
<summary>Scenario: a GitLab link's ref follows its first - part and blob, on any host.</summary>

```gherkin
@test @proved @spotGitLabRefPart
Scenario: a GitLab link's ref follows its first - part and blob, on any host.
  Given git.example.com and the parts ["", "g", "p", "-", "Blob", "main", "a.rs"]
  When  commitPart reads them
  Then  the ref is part 5
```

</details>

<details>
<summary>Scenario: refuted: gitlab ref part is the word</summary>

```gherkin
@test @refuted @refuteGitLabRefPartWord
Scenario: refuted: gitlab ref part is the word
  Given git.example.com and the parts ["", "g", "p", "-", "Blob", "main", "a.rs"]
  When  commitPart reads them
  Then  the ref would be part 4, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a link on another host with no - part has no ref part.</summary>

```gherkin
@test @proved @spotOtherHostRefPart
Scenario: a link on another host with no - part has no ref part.
  Given example.org and the parts ["", "o", "r", "blob", "main", "a.rs"]
  When  commitPart reads them
  Then  no part is a ref: -1
```

</details>

<details>
<summary>Scenario: a GitLab - part right after the path's start, before any owner or project, marks no ref.</summary>

```gherkin
@test @proved @spotEarlyDashRefPart
Scenario: a GitLab - part right after the path's start, before any owner or project, marks no ref.
  Given git.example.com and the parts ["", "-", "blob", "main", "a.rs"]
  When  commitPart reads them
  Then  no part is a ref: -1
```

</details>

<details>
<summary>Scenario: on Bitbucket the ref follows src, never blob.</summary>

```gherkin
@test @proved @spotBitbucketBlobRefPart
Scenario: on Bitbucket the ref follows src, never blob.
  Given bitbucket.org and the parts ["", "o", "r", "blob", "main", "a.rs"]
  When  commitPart reads them
  Then  no part is a ref: -1
```

</details>

<details>
<summary>Scenario: a link's commit part is the one the regular expressions found, on every host</summary>

```gherkin
@integration @passed
Scenario: a link's commit part is the one the regular expressions found, on every host
  Given the rule and the regular expressions it replaced
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>The LemmaScript reader takes a comment as a clause exactly when, trimmed, it starts with lsc's prefix and then one of lsc's expression keywords as its first word, and the clause is the rest</summary>

```mermaid
flowchart LR
    c["  //@ ensures x > 0 "] --> t["trimmed: //@ ensures x > 0"] --> k{"after the prefix, is the first word a keyword?"}
    k -- "ensures: yes" --> y["clause: x > 0"]
    n["//@ ensuresx > 0"] --> k2{"first word ensuresx a keyword?"} -- no --> z["no clause"]
```

**Caption:** The reader trims a comment, checks the prefix and the first word, and keeps what follows the keyword as the clause. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal specs**

[`contract-name-rules.ts:161-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L161-L165)

```typescript
export function lemmaScriptClause(comment: string, marker: string, keywords: string[]): ClauseRead {
  // The LemmaScript reader takes a comment as a clause exactly when, trimmed, it starts with lsc's prefix and then one of lsc's expression keywords as its first word, and the clause is the rest
  //@ ensures \result.read <==> (trimmedOf(comment).slice(0, marker.length) === marker && keywords.includes(firstWord(afterMarker(comment, marker))))
  //@ ensures \result.read ==> \result.clause === afterMarker(comment, marker).slice(firstWord(afterMarker(comment, marker)).length, afterMarker(comment, marker).length)
  //@ ensures !\result.read ==> \result.clause === ""
```

[`contract-name-rules.ts:142-142`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L142-L142)

```typescript
export type ClauseRead = { read: boolean; clause: string };
```

[`contract-name-rules.ts:145-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L145-L148)

```typescript
//@ pure
export function afterMarker(comment: string, marker: string): string {
  return trimmedOf(comment).slice(marker.length, trimmedOf(comment).length);
}
```

[`contract-name-rules.ts:151-154`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L151-L154)

```typescript
//@ pure
export function firstWord(content: string): string {
  return content.slice(0, runEndFrom(content, 0, 1));
}
```

[`contract-name-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L135-L137)

```typescript
export function trimmed(s: string): string {
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === trimmedOf(s)
```

[`contract-name-rules.ts:129-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L129-L132)

```typescript
//@ pure
export function trimmedOf(s: string): string {
  return s.slice(runEndFrom(s, 0, 0), spacesStartFrom(s, s.length));
}
```

[`contract-name-rules.ts:69-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L69-L76)

```typescript
//@ pure
export function runEndFrom(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  //@ decreases s.length - j
  if (j < s.length && ofKind(s.slice(j, j + 1), k)) return runEndFrom(s, j + 1, k);
  return j;
}
```

[`contract-name-rules.ts:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L59-L66)

```typescript
//@ pure
export function ofKind(c: string, k: number): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === ofKind(c, k)
  if (k === 0) return isSpace(c);
  if (k === 1) return c.length === 1 && !isSpace(c);
  return isWordChar(c);
}
```

[`contract-name-rules.ts:19-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L19-L24)

```typescript
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isSpace(c)
  return c.length === 1 && "\t\n\u000b\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}
```

[`contract-name-rules.ts:27-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L27-L32)

```typescript
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
```

[`contract-name-rules.ts:99-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L99-L106)

```typescript
//@ pure
export function spacesStartFrom(s: string, e: number): number {
  //@ type e nat
  //@ type \result nat
  //@ decreases e
  if (e > 0 && isSpace(s.slice(e - 1, e))) return spacesStartFrom(s, e - 1);
  return e;
}
```

**Tests**

<details>
<summary>Scenario: spotEnsuresClause</summary>

```gherkin
@test @proved @spotEnsuresClause
Scenario: spotEnsuresClause
  Given the comment "  //@ ensures x > 0 ", the prefix "//@ " and the keywords requires and ensures
  When  the LemmaScript reader reads it
  Then  it is a clause, and the clause is " x > 0"
```

</details>

<details>
<summary>Scenario: spotKeywordWholeWord</summary>

```gherkin
@test @proved @spotKeywordWholeWord
Scenario: spotKeywordWholeWord
  Given the comment "//@ ensuresx > 0", the prefix "//@ " and the keywords requires and ensures
  When  the LemmaScript reader reads it
  Then  it is no clause, and the clause is ""
```

</details>

<details>
<summary>Scenario: spotPrefixInsideNotClause</summary>

```gherkin
@test @proved @spotPrefixInsideNotClause
Scenario: spotPrefixInsideNotClause
  Given the comment "/* //@ ensures x */", the prefix "//@ " and the keywords requires and ensures
  When  the LemmaScript reader reads it
  Then  it is no clause
```

</details>

<details>
<summary>Scenario: spotTypeNotClause</summary>

```gherkin
@test @proved @spotTypeNotClause
Scenario: spotTypeNotClause
  Given the comment "//@ type i nat", the prefix "//@ " and the keywords requires and ensures
  When  the LemmaScript reader reads it
  Then  it is no clause
```

</details>

<details>
<summary>Scenario: spotTrimEverySpace</summary>

```gherkin
@test @proved @spotTrimEverySpace
Scenario: spotTrimEverySpace
  Given "x" with each of the 25 characters JavaScript's \s matches before it and after it
  When  the trim rule reads it
  Then  it gives "x"
```

</details>

<details>
<summary>Scenario: spotTrimKeepsInside</summary>

```gherkin
@test @proved @spotTrimKeepsInside
Scenario: spotTrimKeepsInside
  Given " a b "
  When  the trim rule reads it
  Then  it gives "a b"
```

</details>

<details>
<summary>Scenario: refuteEnsuresClause</summary>

```gherkin
@test @refuted @refuteEnsuresClause
Scenario: refuteEnsuresClause
  Given the comment "  //@ ensures x > 0 "
  When  the LemmaScript reader reads it
  Then  the clause is "ensures x > 0", which it can't be: the keyword is no part of it
```

</details>

<details>
<summary>Scenario: refuteKeywordWholeWord</summary>

```gherkin
@test @refuted @refuteKeywordWholeWord
Scenario: refuteKeywordWholeWord
  Given the comment "//@ ensuresx > 0"
  When  the LemmaScript reader reads it
  Then  it is a clause, which it can't be: ensuresx is no keyword
```

</details>

<details>
<summary>Scenario: refuteTrimKeepsInside</summary>

```gherkin
@test @refuted @refuteTrimKeepsInside
Scenario: refuteTrimKeepsInside
  Given " a b "
  When  the trim rule reads it
  Then  it gives "ab", which it can't: whitespace inside stays
```

</details>

<details>
<summary>Scenario: the whitespace and word classes are \s and \w on every UTF-16 code unit, and trimmed is trim (packages/core/src/plans/contract-name-rules.test.ts)</summary>

```gherkin
@integration @passed
Scenario: the whitespace and word classes are \s and \w on every UTF-16 code unit, and trimmed is trim (packages/core/src/plans/contract-name-rules.test.ts)
  Given every UTF-16 code unit
  When  the core classes it and trims it from around x
  Then  each answer is what \s, \w and trim give
```

</details>

<details>
<summary>Scenario: a character outside the plane, or a lone surrogate, is neither whitespace nor a word character, so it cuts nothing (packages/core/src/plans/contract-name-rules.test.ts)</summary>

```gherkin
@integration @passed
Scenario: a character outside the plane, or a lone surrogate, is neither whitespace nor a word character, so it cuts nothing (packages/core/src/plans/contract-name-rules.test.ts)
  Given texts holding U+1F600 and lone surrogates
  When  each rule reads them
  Then  each answer is the one Node gives the old regular expressions
```

</details>

<details>
<summary>Scenario: a long text needs no stack, and a name called many times costs one look per call (packages/core/src/plans/contract-name-rules.test.ts)</summary>

```gherkin
@integration @passed
Scenario: a long text needs no stack, and a name called many times costs one look per call (packages/core/src/plans/contract-name-rules.test.ts)
  Given texts of a million characters, 200,000 nested parentheses, and 400,000 calls of four names
  When  the rules read them
  Then  each answers without running out of stack, and the calls give their first positions 0, 2 and 3
```

</details>

</details>

<details>
<summary>The PAL reader takes, in order, the text inside the parentheses of each clause macro named as a whole word, not after a dot, with only whitespace before its opening parenthesis</summary>

```mermaid
flowchart LR
    t["s._requires(a) x_requires(b) _requires (c)"] --> d["s._requires(a): after a dot, no call"]
    t --> w["x_requires(b): not a whole word, no call"]
    t --> c["_requires (c): a call, clause c"]
```

**Caption:** Only the macro named as a whole word, not after a dot, gives a clause, though whitespace precedes its parenthesis. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal specs**

[`contract-name-rules.ts:244-246`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L244-L246)

```typescript
export function palClauses(text: string, macros: string[]): string[] {
  // The PAL reader takes, in order, the text inside the parentheses of each clause macro named as a whole word, not after a dot, with only whitespace before its opening parenthesis
  //@ ensures \result === palClausesFrom(text, macros, 0, [])
```

[`contract-name-rules.ts:229-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L229-L237)

```typescript
//@ pure
export function palClausesFrom(text: string, macros: string[], p: number, found: string[]): string[] {
  //@ type p nat
  //@ decreases text.length - p
  if (p >= text.length) return found;
  if (!macroCallAt(text, macros, p)) return palClausesFrom(text, macros, p + 1, found);
  const f = runEndFrom(text, runEndFrom(text, p, 2), 0);
  return palClausesFrom(text, macros, p + 1, [...found, text.slice(f + 1, closingFrom(text, f + 1, 1))]);
}
```

[`contract-name-rules.ts:218-226`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L218-L226)

```typescript
//@ pure
export function macroCallAt(text: string, macros: string[], p: number): boolean {
  //@ type p nat
  const e = runEndFrom(text, p, 2);
  const f = runEndFrom(text, e, 0);
  const before = p === 0 ? "" : text.slice(p - 1, p);
  return isNameStart(text.slice(p, p + 1)) && !isWordChar(before) && before !== "." && text.slice(f, f + 1) === "("
    && macros.includes(text.slice(p, e));
}
```

[`contract-name-rules.ts:178-189`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L178-L189)

```typescript
//@ pure
export function closingFrom(text: string, j: number, depth: number): number {
  //@ type j nat
  //@ type depth nat
  //@ type \result nat
  //@ decreases text.length - j
  if (j >= text.length) return j;
  const c = text.slice(j, j + 1);
  if (c === "(") return closingFrom(text, j + 1, depth + 1);
  if (c === ")") return depth <= 1 ? j : closingFrom(text, j + 1, depth - 1);
  return closingFrom(text, j + 1, depth);
}
```

[`contract-name-rules.ts:195-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L195-L198)

```typescript
export function parenthesized(text: string, paren: number): string {
  //@ type paren nat
  // Note: the rule itself, which palClauses' proof applies.
  //@ ensures \result === text.slice(paren + 1, closingFrom(text, paren + 1, 1))
```

[`contract-name-rules.ts:79-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L79-L83)

```typescript
export function runEnd(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === runEndFrom(s, j, k)
```

[`contract-name-rules.ts:69-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L69-L76)

```typescript
//@ pure
export function runEndFrom(s: string, j: number, k: number): number {
  //@ type j nat
  //@ type \result nat
  //@ decreases s.length - j
  if (j < s.length && ofKind(s.slice(j, j + 1), k)) return runEndFrom(s, j + 1, k);
  return j;
}
```

[`contract-name-rules.ts:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L59-L66)

```typescript
//@ pure
export function ofKind(c: string, k: number): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === ofKind(c, k)
  if (k === 0) return isSpace(c);
  if (k === 1) return c.length === 1 && !isSpace(c);
  return isWordChar(c);
}
```

[`contract-name-rules.ts:35-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L35-L40)

```typescript
//@ pure
export function isNameStart(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isNameStart(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_".indexOf(c) >= 0;
}
```

[`contract-name-rules.ts:27-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L27-L32)

```typescript
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
```

[`contract-name-rules.ts:19-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L19-L24)

```typescript
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isSpace(c)
  return c.length === 1 && "\t\n\u000b\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: spotPalNested</summary>

```gherkin
@test @proved @spotPalNested
Scenario: spotPalNested
  Given the C text "_requires(f(x) && (y))" and the clause macro _requires
  When  the PAL reader takes its clauses
  Then  it takes "f(x) && (y)"
```

</details>

<details>
<summary>Scenario: spotPalWholeName</summary>

```gherkin
@test @proved @spotPalWholeName
Scenario: spotPalWholeName
  Given the C text "s._requires(a) x_requires(b) _requires (c)" and the clause macro _requires
  When  the PAL reader takes its clauses
  Then  it takes "c" alone
```

</details>

<details>
<summary>Scenario: spotPalUnclosed</summary>

```gherkin
@test @proved @spotPalUnclosed
Scenario: spotPalUnclosed
  Given the C text "_ensures(a(b" and the clause macro _ensures
  When  the PAL reader takes its clauses
  Then  it takes "a(b"
```

</details>

<details>
<summary>Scenario: spotPalTwoCalls</summary>

```gherkin
@test @proved @spotPalTwoCalls
Scenario: spotPalTwoCalls
  Given the C text "_requires(a) _ensures(b)" and the clause macros _requires and _ensures
  When  the PAL reader takes its clauses
  Then  it takes "a", then "b"
```

</details>

<details>
<summary>Scenario: spotPalCapitalName</summary>

```gherkin
@test @proved @spotPalCapitalName
Scenario: spotPalCapitalName
  Given the C text "Assert(x)" and the clause macro Assert
  When  the PAL reader takes its clauses
  Then  it takes "x"
```

</details>

<details>
<summary>Scenario: spotPalNoName</summary>

```gherkin
@test @proved @spotPalNoName
Scenario: spotPalNoName
  Given the C text " (x)" and a clause macro named by no characters
  When  the PAL reader takes its clauses
  Then  it takes none: a call needs a name
```

</details>

<details>
<summary>Scenario: refutePalWholeName</summary>

```gherkin
@test @refuted @refutePalWholeName
Scenario: refutePalWholeName
  Given the C text "s._requires(a) x_requires(b) _requires (c)"
  When  the PAL reader takes its clauses
  Then  it takes "a" and "c", which it can't: _requires after a dot is no call
```

</details>

<details>
<summary>Scenario: refutePalNested</summary>

```gherkin
@test @refuted @refutePalNested
Scenario: refutePalNested
  Given the C text "_requires(f(x) && (y))"
  When  the PAL reader takes its clauses
  Then  it takes "f(x", which it can't: the clause runs to the parenthesis that closes it
```

</details>

<details>
<summary>Scenario: in PAL's C, a clause macro's calls count, a clause spanning lines included, when they reach a function PAL's pure marker declares (tests/plan-contract-names.test.ts)</summary>

```gherkin
@integration @passed
Scenario: in PAL's C, a clause macro's calls count, a clause spanning lines included, when they reach a function PAL's pure marker declares (tests/plan-contract-names.test.ts)
  Given PAL contracts whose clause macros call pure functions
  When  the plan check reads their calls
  Then  each call counts, a clause spanning lines included
```

</details>

</details>

<details>
<summary>The C# reader takes, in order, each string literal of an attribute's arguments, verbatim or not, from its opening quote to the quote that closes it</summary>

```mermaid
flowchart LR
    a["@#quot;a#quot;#quot;b#quot;, #quot;c\#quot;d#quot;"] --> v["verbatim: a#quot;#quot;b"]
    a --> p["plain: c\#quot;d"]
```

**Caption:** The reader takes each string literal in order, trying a verbatim one first, and keeps its text as written. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:362-364`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L362-L364)

```typescript
export function csharpStrings(s: string): CsharpString[] {
  // The C# reader takes, in order, each string literal of an attribute's arguments, verbatim or not, from its opening quote to the quote that closes it
  //@ ensures \result === csharpStringsFrom(s, 0, [])
```

[`contract-name-rules.ts:338-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L338-L338)

```typescript
export type CsharpString = { verbatim: boolean; raw: string };
```

[`contract-name-rules.ts:344-359`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L344-L359)

```typescript
//@ pure
export function csharpStringsFrom(s: string, p: number, found: CsharpString[]): CsharpString[] {
  //@ type p nat
  //@ decreases s.length - p
  if (p >= s.length) return found;
  // Note: a literal found at p ends after p; saying so lets the proof see the scan moves on.
  if (s.slice(p, p + 2) === "@\"" && p < verbatimCloseFrom(s, p + 2, s.length) && verbatimCloseFrom(s, p + 2, s.length) < s.length) {
    const x = verbatimCloseFrom(s, p + 2, s.length);
    return csharpStringsFrom(s, x + 1, [...found, { verbatim: true, raw: s.slice(p + 2, x) }]);
  }
  if (s.slice(p, p + 1) === "\"" && p < plainCloseFrom(s, p + 1) && plainCloseFrom(s, p + 1) < s.length) {
    const y = plainCloseFrom(s, p + 1);
    return csharpStringsFrom(s, y + 1, [...found, { verbatim: false, raw: s.slice(p + 1, y) }]);
  }
  return csharpStringsFrom(s, p + 1, found);
}
```

[`contract-name-rules.ts:269-279`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L269-L279)

```typescript
//@ pure
export function verbatimCloseFrom(s: string, q: number, pair: number): number {
  //@ type q nat
  //@ type pair nat
  //@ type \result nat
  //@ decreases s.length - q
  if (q >= s.length) return pair;
  if (s.slice(q, q + 1) !== "\"") return verbatimCloseFrom(s, q + 1, pair);
  if (s.slice(q + 1, q + 2) === "\"") return verbatimCloseFrom(s, q + 2, q);
  return q;
}
```

[`contract-name-rules.ts:306-317`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L306-L317)

```typescript
//@ pure
export function plainCloseFrom(s: string, q: number): number {
  //@ type q nat
  //@ type \result nat
  //@ decreases s.length - q
  if (q >= s.length) return s.length;
  const c = s.slice(q, q + 1);
  if (c === "\"") return q;
  if (c !== "\\") return plainCloseFrom(s, q + 1);
  if (q + 1 < s.length && !isLineEnd(s.slice(q + 1, q + 2))) return plainCloseFrom(s, q + 2);
  return s.length;
}
```

[`contract-name-rules.ts:282-286`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L282-L286)

```typescript
export function verbatimClose(s: string, q: number): number {
  //@ type q nat
  //@ type \result nat
  // Note: the rule itself, which csharpStrings' proof applies.
  //@ ensures \result === verbatimCloseFrom(s, q, s.length)
```

[`contract-name-rules.ts:320-324`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L320-L324)

```typescript
export function plainClose(s: string, q: number): number {
  //@ type q nat
  //@ type \result nat
  // Note: the rule itself, which csharpStrings' proof applies.
  //@ ensures \result === plainCloseFrom(s, q)
```

[`contract-name-rules.ts:51-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L51-L56)

```typescript
//@ pure
export function isLineEnd(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}
```

**Tests**

<details>
<summary>Scenario: spotCsharpStrings</summary>

```gherkin
@test @proved @spotCsharpStrings
Scenario: spotCsharpStrings
  Given the C# arguments @"a""b", "c\"d"
  When  the C# reader takes its strings
  Then  it takes the verbatim a""b, then the other c\"d, each as written
```

</details>

<details>
<summary>Scenario: spotVerbatimLastPair</summary>

```gherkin
@test @proved @spotVerbatimLastPair
Scenario: spotVerbatimLastPair
  Given the C# arguments @"a"" with no quote after the pair
  When  the C# reader takes its strings
  Then  it takes the verbatim a, ended at the pair of quotes
```

</details>

<details>
<summary>Scenario: spotPlainLineEnd</summary>

```gherkin
@test @proved @spotPlainLineEnd
Scenario: spotPlainLineEnd
  Given the C# arguments "a\ then a line feed then b"
  When  the C# reader takes its strings
  Then  it takes none: a backslash before a line end ends no string
```

</details>

<details>
<summary>Scenario: refuteVerbatimLastPair</summary>

```gherkin
@test @refuted @refuteVerbatimLastPair
Scenario: refuteVerbatimLastPair
  Given the C# arguments @"a""
  When  the C# reader takes its strings
  Then  it takes none, which it can't: the verbatim string ends at its last pair
```

</details>

</details>

<details>
<summary>The C# reader reads a verbatim string's text with each pair of quotes, taken from the left, as one quote</summary>

```mermaid
flowchart LR
    r["a#quot;#quot;#quot;#quot;b"] --> t["a#quot;#quot;b"]
```

**Caption:** Each pair of quotes in a verbatim string, taken from the left, reads as one quote. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:397-399`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L397-L399)

```typescript
export function verbatimText(raw: string): string {
  // The C# reader reads a verbatim string's text with each pair of quotes, taken from the left, as one quote
  //@ ensures \result === unpairedFrom(raw, 0, "")
```

[`contract-name-rules.ts:387-394`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L387-L394)

```typescript
//@ pure
export function unpairedFrom(raw: string, i: number, out: string): string {
  //@ type i nat
  //@ decreases raw.length - i
  if (i >= raw.length) return out;
  if (raw.slice(i, i + 2) === "\"\"") return unpairedFrom(raw, i + 2, out + "\"");
  return unpairedFrom(raw, i + 1, out + raw.slice(i, i + 1));
}
```

**Tests**

<details>
<summary>Scenario: spotVerbatimText</summary>

```gherkin
@test @proved @spotVerbatimText
Scenario: spotVerbatimText
  Given the verbatim text a""""b
  When  the C# reader reads what it stands for
  Then  it is a""b
```

</details>

</details>

<details>
<summary>The C# reader takes an attribute's strings as clauses exactly when its name, trimmed, without the namespace pal-csharp declares and without the suffix Attribute, is one pal-csharp gives a string</summary>

```mermaid
flowchart LR
    a[" PalLang.RequiresAttribute "] --> n["name: Requires"] --> y["one of the string attributes: its strings are clauses"]
    o["Other.Requires"] --> m["name: Other.Requires"] --> z["no such attribute: no clauses"]
```

**Caption:** The reader trims a name and drops the namespace and the Attribute suffix before it looks the name up. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:439-441`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L439-L441)

```typescript
export function takesClauses(written: string, ns: string, attributes: string[]): boolean {
  // The C# reader takes an attribute's strings as clauses exactly when its name, trimmed, without the namespace pal-csharp declares and without the suffix Attribute, is one pal-csharp gives a string
  //@ ensures \result <==> attributes.includes(attributeNameOf(written, ns))
```

[`contract-name-rules.ts:418-423`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L418-L423)

```typescript
//@ pure
export function attributeNameOf(written: string, ns: string): string {
  const name = trimmedOf(written);
  const bare = name.slice(0, ns.length + 1) === ns + "." ? name.slice(ns.length + 1, name.length) : name;
  return bare.length >= 9 && bare.slice(bare.length - 9, bare.length) === "Attribute" ? bare.slice(0, bare.length - 9) : bare;
}
```

[`contract-name-rules.ts:426-428`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L426-L428)

```typescript
export function attributeName(written: string, ns: string): string {
  // Note: the rule itself, which takesClauses' proof applies.
  //@ ensures \result === attributeNameOf(written, ns)
```

[`contract-name-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L135-L137)

```typescript
export function trimmed(s: string): string {
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === trimmedOf(s)
```

[`contract-name-rules.ts:129-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L129-L132)

```typescript
//@ pure
export function trimmedOf(s: string): string {
  return s.slice(runEndFrom(s, 0, 0), spacesStartFrom(s, s.length));
}
```

**Tests**

<details>
<summary>Scenario: spotAttributeName</summary>

```gherkin
@test @proved @spotAttributeName
Scenario: spotAttributeName
  Given the attribute written " PalLang.RequiresAttribute " and the namespace PalLang
  When  the C# reader names it
  Then  its name is Requires
```

</details>

<details>
<summary>Scenario: spotOtherNamespace</summary>

```gherkin
@test @proved @spotOtherNamespace
Scenario: spotOtherNamespace
  Given the attribute written "Other.Requires" and the namespace PalLang
  When  the C# reader names it
  Then  its name is Other.Requires
```

</details>

<details>
<summary>Scenario: spotTakesClauses</summary>

```gherkin
@test @proved @spotTakesClauses
Scenario: spotTakesClauses
  Given the attribute written "PalLang.Ensures", the namespace PalLang, and the attributes Requires and Ensures
  When  the C# reader asks whether it holds clauses
  Then  it does
```

</details>

<details>
<summary>Scenario: spotOtherNamespaceNoClauses</summary>

```gherkin
@test @proved @spotOtherNamespaceNoClauses
Scenario: spotOtherNamespaceNoClauses
  Given the attribute written "Other.Requires", the namespace PalLang, and the attributes Requires and Ensures
  When  the C# reader asks whether it holds clauses
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: refuteAttributeName</summary>

```gherkin
@test @refuted @refuteAttributeName
Scenario: refuteAttributeName
  Given the attribute written " PalLang.RequiresAttribute "
  When  the C# reader names it
  Then  its name is PalLang.Requires, which it can't be: the namespace goes
```

</details>

</details>

<details>
<summary>The plan check counts a call as one of a spec function the plan defines only in the call's shape: a method call a method, a free call a free function, and in C# a call through a type a static one</summary>

```mermaid
flowchart LR
    v["Verus: x.f() reaches spec methods, f() free spec functions"]
    c["C#: Specs.F() reaches static ones, s.F() methods, F() either"]
    l["LemmaScript and PAL: f() reaches free spec functions only"]
```

**Caption:** A call reaches a spec function only when its shape fits: a method call a method, a call through a type a static one. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:468-472`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L468-L472)

```typescript
export function callReaches(extension: string, hasReceiver: boolean, receiver: string, isMethod: boolean): boolean {
  // The plan check counts a call as one of a spec function the plan defines only in the call's shape: a method call a method, a free call a free function, and in C# a call through a type a static one
  //@ ensures extension === "rs" ==> (\result <==> hasReceiver === isMethod)
  //@ ensures extension === "cs" ==> (\result <==> (!hasReceiver || isTypeNameOf(receiver) !== isMethod))
  //@ ensures (extension !== "rs" && extension !== "cs") ==> (\result <==> (!hasReceiver && !isMethod))
```

[`contract-name-rules.ts:446-450`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L446-L450)

```typescript
//@ pure
export function isTypeNameOf(receiver: string): boolean {
  const name = trimmedOf(receiver);
  return name.length >= 1 && isCapital(name.slice(0, 1)) && runEndFrom(name, 1, 2) === name.length;
}
```

[`contract-name-rules.ts:43-48`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L43-L48)

```typescript
//@ pure
export function isCapital(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isCapital(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c) >= 0;
}
```

[`contract-name-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L135-L137)

```typescript
export function trimmed(s: string): string {
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === trimmedOf(s)
```

[`contract-name-rules.ts:129-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L129-L132)

```typescript
//@ pure
export function trimmedOf(s: string): string {
  return s.slice(runEndFrom(s, 0, 0), spacesStartFrom(s, s.length));
}
```

**Tests**

<details>
<summary>Scenario: spotCsharpThroughType</summary>

```gherkin
@test @proved @spotCsharpThroughType
Scenario: spotCsharpThroughType
  Given a C# call through the receiver Specs
  When  the plan check asks whether it reaches a static spec function
  Then  it does
```

</details>

<details>
<summary>Scenario: spotCsharpThroughObject</summary>

```gherkin
@test @proved @spotCsharpThroughObject
Scenario: spotCsharpThroughObject
  Given a C# call through the receiver s
  When  the plan check asks whether it reaches a static spec function
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotVerusFreeCallMethod</summary>

```gherkin
@test @proved @spotVerusFreeCallMethod
Scenario: spotVerusFreeCallMethod
  Given a free call in Verus
  When  the plan check asks whether it reaches a spec method
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotLemmaScriptMethodCall</summary>

```gherkin
@test @proved @spotLemmaScriptMethodCall
Scenario: spotLemmaScriptMethodCall
  Given a method call through x in LemmaScript
  When  the plan check asks whether it reaches a spec function
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotVerusMethodCallMethod</summary>

```gherkin
@test @proved @spotVerusMethodCallMethod
Scenario: spotVerusMethodCallMethod
  Given a method call through x in Verus
  When  the plan check asks whether it reaches a spec method
  Then  it does
```

</details>

<details>
<summary>Scenario: spotVerusFreeCallFree</summary>

```gherkin
@test @proved @spotVerusFreeCallFree
Scenario: spotVerusFreeCallFree
  Given a free call in Verus
  When  the plan check asks whether it reaches a free spec function
  Then  it does
```

</details>

<details>
<summary>Scenario: spotVerusMethodCallFree</summary>

```gherkin
@test @proved @spotVerusMethodCallFree
Scenario: spotVerusMethodCallFree
  Given a method call through x in Verus
  When  the plan check asks whether it reaches a free spec function
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotCsharpBareCallMethod</summary>

```gherkin
@test @proved @spotCsharpBareCallMethod
Scenario: spotCsharpBareCallMethod
  Given a C# call with no receiver
  When  the plan check asks whether it reaches a spec method of the same object
  Then  it does
```

</details>

<details>
<summary>Scenario: spotCsharpObjectCallMethod</summary>

```gherkin
@test @proved @spotCsharpObjectCallMethod
Scenario: spotCsharpObjectCallMethod
  Given a C# call through the receiver s
  When  the plan check asks whether it reaches a spec method
  Then  it does
```

</details>

<details>
<summary>Scenario: spotCsharpTypeCallMethod</summary>

```gherkin
@test @proved @spotCsharpTypeCallMethod
Scenario: spotCsharpTypeCallMethod
  Given a C# call through the receiver Specs
  When  the plan check asks whether it reaches a spec method of an object
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotLemmaScriptFreeCall</summary>

```gherkin
@test @proved @spotLemmaScriptFreeCall
Scenario: spotLemmaScriptFreeCall
  Given a free call in LemmaScript
  When  the plan check asks whether it reaches a free spec function
  Then  it does
```

</details>

<details>
<summary>Scenario: spotPalFreeCallMethod</summary>

```gherkin
@test @proved @spotPalFreeCallMethod
Scenario: spotPalFreeCallMethod
  Given a free call in PAL's C
  When  the plan check asks whether it reaches a spec method
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: refuteCsharpThroughObject</summary>

```gherkin
@test @refuted @refuteCsharpThroughObject
Scenario: refuteCsharpThroughObject
  Given a C# call through the receiver s
  When  the plan check asks whether it reaches a static spec function
  Then  it does, which it can't: s is no type's name
```

</details>

<details>
<summary>Scenario: in Verus, a call counts only when it reaches a spec function the plan defines, method or free as it is (tests/plan-contract-names.test.ts)</summary>

```gherkin
@integration @passed
Scenario: in Verus, a call counts only when it reaches a spec function the plan defines, method or free as it is (tests/plan-contract-names.test.ts)
  Given Verus contracts calling spec methods and free spec functions
  When  the plan check reads their calls
  Then  a method call counts only for a method, and a free call only for a free function
```

</details>

<details>
<summary>Scenario: in pulse-csharp, a call counts when it reaches a method carrying pal-csharp's spec attribute, read from its source (tests/plan-contract-names.test.ts)</summary>

```gherkin
@integration @passed
Scenario: in pulse-csharp, a call counts when it reaches a method carrying pal-csharp's spec attribute, read from its source (tests/plan-contract-names.test.ts)
  Given C# contracts calling static and instance spec methods
  When  the plan check reads their calls
  Then  a call through a type counts for a static one, and a call through an object for a method
```

</details>

<details>
<summary>Scenario: in LemmaScript, a free call counts when the plan defines that function, type arguments or not; a method call never does (tests/plan-contract-names.test.ts)</summary>

```gherkin
@integration @passed
Scenario: in LemmaScript, a free call counts when the plan defines that function, type arguments or not; a method call never does (tests/plan-contract-names.test.ts)
  Given LemmaScript contracts calling functions the plan defines
  When  the plan check reads their calls
  Then  each free call counts, and no method call does
```

</details>

</details>

<details>
<summary>The plan check takes as the Glossary's terms, in order, each text it sets in bold between two asterisks and two asterisks with no asterisk inside</summary>

```mermaid
flowchart LR
    g["#42;#42;g#42;#42; and #42;#42;#42;h#42;#42; and #42;#42;i#42;j#42;#42;"] --> t["terms: g and h"]
```

**Caption:** Each text between two pairs of asterisks with no asterisk inside becomes a Glossary term, so i*j is none. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:498-500`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L498-L500)

```typescript
export function boldTexts(text: string): string[] {
  // The plan check takes as the Glossary's terms, in order, each text it sets in bold between two asterisks and two asterisks with no asterisk inside
  //@ ensures \result === boldFrom(text, 0, false, 0, [])
```

[`contract-name-rules.ts:483-495`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L483-L495)

```typescript
//@ pure
export function boldFrom(text: string, i: number, inside: boolean, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return found;
  const star = text.slice(i, i + 1) === "*";
  if (inside && star && text.slice(i + 1, i + 2) === "*") return boldFrom(text, i + 2, false, start, [...found, text.slice(start, i)]);
  if (inside && star) return boldFrom(text, i + 1, false, start, found);
  if (inside) return boldFrom(text, i + 1, true, start, found);
  if (text.slice(i, i + 2) === "**" && text.slice(i + 2, i + 3) !== "*") return boldFrom(text, i + 2, true, i + 2, found);
  return boldFrom(text, i + 1, false, start, found);
}
```

**Tests**

<details>
<summary>Scenario: spotBoldTexts</summary>

```gherkin
@test @proved @spotBoldTexts
Scenario: spotBoldTexts
  Given the Glossary text "**`f`** f." then a line "**g** and ***h** **i*j**"
  When  the plan check takes its terms
  Then  they are `f`, g and h
```

</details>

<details>
<summary>Scenario: refuteBoldTexts</summary>

```gherkin
@test @refuted @refuteBoldTexts
Scenario: refuteBoldTexts
  Given the same Glossary text
  When  the plan check takes its terms
  Then  they are `f` and g, which they can't be: ***h** sets h in bold
```

</details>

</details>

<details>
<summary>The plan check takes a name as explained exactly when a Glossary term shows it as a whole word in code, or is that name itself, trimmed</summary>

```mermaid
flowchart LR
    a["term: len(x) in code, the length"] -- "len" --> y["explained"]
    b["term: length in code"] -- "len" --> n["not explained"]
    c["term:  len "] -- "len" --> y2["explained"]
```

**Caption:** A term explains a name when its code shows the name as a whole word, or when the term is the name. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:637-639`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L637-L639)

```typescript
export function explained(terms: string[], name: string): boolean {
  // The plan check takes a name as explained exactly when a Glossary term shows it as a whole word in code, or is that name itself, trimmed
  //@ ensures \result === explainedFrom(terms, name, 0)
```

[`contract-name-rules.ts:610-616`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L610-L616)

```typescript
//@ pure
export function explainedFrom(terms: string[], name: string, k: number): boolean {
  //@ type k nat
  //@ decreases terms.length - k
  if (k >= terms.length) return false;
  return anyWordFrom(codeFrom(terms[k]!, 0, false, 0, []), name, 0) || trimmedOf(terms[k]!) === name || explainedFrom(terms, name, k + 1);
}
```

[`contract-name-rules.ts:601-607`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L601-L607)

```typescript
//@ pure
export function anyWordFrom(spans: string[], name: string, k: number): boolean {
  //@ type k nat
  //@ decreases spans.length - k
  if (k >= spans.length) return false;
  return wordFrom(spans[k]!, name, 0) || anyWordFrom(spans, name, k + 1);
}
```

[`contract-name-rules.ts:571-579`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L571-L579)

```typescript
//@ pure
export function wordFrom(span: string, name: string, i: number): boolean {
  //@ type i nat
  //@ decreases span.length + 1 - i
  if (i > span.length) return false;
  const after = i + name.length;
  if (span.slice(i, after) === name && (i === 0 || !isWordChar(span.slice(i - 1, i))) && !isWordChar(span.slice(after, after + 1))) return true;
  return wordFrom(span, name, i + 1);
}
```

[`contract-name-rules.ts:532-542`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L532-L542)

```typescript
//@ pure
export function codeFrom(text: string, i: number, inside: boolean, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return found;
  const tick = text.slice(i, i + 1) === "`";
  if (inside && tick && i > start + 1) return codeFrom(text, i + 1, false, start, [...found, text.slice(start + 1, i)]);
  if (tick) return codeFrom(text, i + 1, true, i, found);
  return codeFrom(text, i + 1, inside, start, found);
}
```

[`contract-name-rules.ts:619-621`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L619-L621)

```typescript
export function showsInCode(term: string, name: string): boolean {
  // Note: the rule itself, which explained's proof applies.
  //@ ensures \result === anyWordFrom(codeFrom(term, 0, false, 0, []), name, 0)
```

[`contract-name-rules.ts:545-547`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L545-L547)

```typescript
export function codeSpans(text: string): string[] {
  // Note: the rule itself, which explained's proof applies.
  //@ ensures \result === codeFrom(text, 0, false, 0, [])
```

[`contract-name-rules.ts:582-584`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L582-L584)

```typescript
export function hasWord(span: string, name: string): boolean {
  // Note: the rule itself, which showsInCode's proof applies.
  //@ ensures \result === wordFrom(span, name, 0)
```

[`contract-name-rules.ts:135-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L135-L137)

```typescript
export function trimmed(s: string): string {
  // Note: the rule itself, which the proofs of the functions that call it apply.
  //@ ensures \result === trimmedOf(s)
```

[`contract-name-rules.ts:129-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L129-L132)

```typescript
//@ pure
export function trimmedOf(s: string): string {
  return s.slice(runEndFrom(s, 0, 0), spacesStartFrom(s, s.length));
}
```

**Tests**

<details>
<summary>Scenario: spotExplainedInCode</summary>

```gherkin
@test @proved @spotExplainedInCode
Scenario: spotExplainedInCode
  Given the Glossary term "`len(x)` the length"
  When  the plan check asks whether it explains len
  Then  it does
```

</details>

<details>
<summary>Scenario: spotLongerWordNotExplained</summary>

```gherkin
@test @proved @spotLongerWordNotExplained
Scenario: spotLongerWordNotExplained
  Given the Glossary terms "`length`" and "len plain"
  When  the plan check asks whether they explain len
  Then  they don't
```

</details>

<details>
<summary>Scenario: spotTermIsName</summary>

```gherkin
@test @proved @spotTermIsName
Scenario: spotTermIsName
  Given the Glossary term " len "
  When  the plan check asks whether it explains len
  Then  it does
```

</details>

<details>
<summary>Scenario: refuteLongerWordNotExplained</summary>

```gherkin
@test @refuted @refuteLongerWordNotExplained
Scenario: refuteLongerWordNotExplained
  Given the Glossary terms "`length`" and "len plain"
  When  the plan check asks whether they explain len
  Then  they do, which they can't: length is another word
```

</details>

</details>

<details>
<summary>The plan check names, once and at its first call, each spec function a shown contract calls that no Glossary term explains</summary>

```mermaid
flowchart LR
    c["calls: f, g, f, h; Glossary: g in code"] --> m["names f at call 0 and h at call 3"]
```

**Caption:** The check names each unexplained name once, at its first call, and skips the names the Glossary explains. Value domain: no numbers but positions and counts; texts are proved as Unicode code points and run in Node as UTF-16 code units. Every cut is beside an ASCII or whitespace character, and each character test compares with those, so the two readings agree on well-formed text. packages/core/src/plans/contract-name-rules.test.ts checks the classes on every code unit, and the rules on characters outside the plane and on lone surrogates, which Lean cannot hold. The committed test: [`contract-name-rules.test.ts:1-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.test.ts#L1-L192).

**Formal spec**

[`contract-name-rules.ts:673-676`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L673-L676)

```typescript
export function unexplained(names: string[], terms: string[]): number[] {
  //@ type \result nat[]
  // The plan check names, once and at its first call, each spec function a shown contract calls that no Glossary term explains
  //@ ensures \result === unexplainedFrom(names, terms, 0, [])
```

[`contract-name-rules.ts:657-666`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L657-L666)

```typescript
//@ pure
export function unexplainedFrom(names: string[], terms: string[], k: number, found: number[]): number[] {
  //@ type k nat
  //@ type found nat[]
  //@ type \result nat[]
  //@ decreases names.length - k
  if (k >= names.length) return found;
  if (names.slice(0, k).includes(names[k]!) || explainedFrom(terms, names[k]!, 0)) return unexplainedFrom(names, terms, k + 1, found);
  return unexplainedFrom(names, terms, k + 1, [...found, k]);
}
```

[`contract-name-rules.ts:610-616`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-name-rules.ts#L610-L616)

```typescript
//@ pure
export function explainedFrom(terms: string[], name: string, k: number): boolean {
  //@ type k nat
  //@ decreases terms.length - k
  if (k >= terms.length) return false;
  return anyWordFrom(codeFrom(terms[k]!, 0, false, 0, []), name, 0) || trimmedOf(terms[k]!) === name || explainedFrom(terms, name, k + 1);
}
```

**Tests**

<details>
<summary>Scenario: spotUnexplainedOnce</summary>

```gherkin
@test @proved @spotUnexplainedOnce
Scenario: spotUnexplainedOnce
  Given shown contracts that call f, g, f and h, in that order, and the Glossary term "`g`"
  When  the plan check names what the Glossary leaves unexplained
  Then  it names the calls at 0 and 3: f at its first call, and h
```

</details>

<details>
<summary>Scenario: refuteUnexplainedOnce</summary>

```gherkin
@test @refuted @refuteUnexplainedOnce
Scenario: refuteUnexplainedOnce
  Given the same calls and term
  When  the plan check names what the Glossary leaves unexplained
  Then  it names f twice, which it can't: each name once
```

</details>

<details>
<summary>Scenario: a formal spec's entrypoint contract calling a spec function the Glossary lacks fails, naming the invariant; with its entry it passes (tests/plan-contract-names.test.ts)</summary>

```gherkin
@integration @passed
Scenario: a formal spec's entrypoint contract calling a spec function the Glossary lacks fails, naming the invariant; with its entry it passes (tests/plan-contract-names.test.ts)
  Given a plan whose entrypoint contract calls a spec function the plan defines
  When  pdd-kit checks the plan with and without the function's Glossary entry
  Then  it fails naming the invariant without it, and passes with it
```

</details>

<details>
<summary>Scenario: pdd-kit tool plan check exits 1 naming each unexplained name or a plan it couldn't read, and 0 for a plan that passes (tests/plan-contract-names.test.ts)</summary>

```gherkin
@integration @passed
Scenario: pdd-kit tool plan check exits 1 naming each unexplained name or a plan it couldn't read, and 0 for a plan that passes (tests/plan-contract-names.test.ts)
  Given plans with and without unexplained names
  When  pdd-kit tool plan check runs on each
  Then  it exits 1 naming each name, and 0 for the plan that passes
```

</details>

</details>

<details>
<summary>A Gherkin line is a comment when it starts with #, a tag line with @, a Feature with Feature:, and a scenario with its keyword and no line break after it.</summary>

```mermaid
flowchart LR
  c1["#35; note"] --> c2["comment"]
  t1["@a @test"] --> t2["tags"]
  f1["Feature: x"] --> f2["Feature"]
  s1["Scenario: s"] --> s2["scenario"]
  e1["Examples: y"] --> e2["other"]
  r1["Scenario: a, a carriage return, b"] --> r2["other: a line break after the keyword"]
```

**Caption:** lineKind reads # note as a comment, @a @test as tags, Feature: x as a Feature and Scenario: s as a scenario. Examples: y, and a scenario line with a line break after its keyword, are other lines. Value domain: the rules read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. The differential test includes astral characters and lone surrogates.

**Formal spec**

[`scenario-rules.ts:166-175`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L166-L175)

```typescript
export function lineKind(text: string, start: number, end: number): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === lineKind(text, start, end)
  //@ ensures \result === "comment" || \result === "tags" || \result === "feature" || \result === "scenario" || \result === "other"
  // A Gherkin line is a comment when it starts with #, a tag line with @, a Feature with Feature:, and a scenario with its keyword and no line break after it.
  //@ ensures \result === "comment" <==> start < end && text.slice(start, start + 1) === "#"
  //@ ensures \result === "tags" <==> start < end && text.slice(start, start + 1) === "@"
  //@ ensures \result === "feature" <==> holdsWithin(text, start, end, "Feature:")
  //@ ensures \result === "scenario" <==> !holdsWithin(text, start, end, "Feature:") && scenarioKeyword(text, start, end) > 0 && lineBreakAt(text, trimmedStart(text, start + scenarioKeyword(text, start, end), end), end) === end
```

[`scenario-rules.ts:146-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L146-L158)

```typescript
//@ pure
export function scenarioKeyword(text: string, start: number, end: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === scenarioKeyword(text, start, end)
  //@ type start nat
  //@ type end nat
  //@ type \result nat
  if (holdsWithin(text, start, end, "Scenario:")) return 9;
  if (holdsWithin(text, start, end, "Scenario Outline:")) return 17;
  if (holdsWithin(text, start, end, "Scenario Template:")) return 18;
  if (holdsWithin(text, start, end, "Example:")) return 8;
  return 0;
}
```

[`scenario-rules.ts:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L59-L66)

```typescript
//@ pure
export function holdsWithin(text: string, at: number, end: number, word: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === holdsWithin(text, at, end, word)
  //@ type at nat
  //@ type end nat
  return at + word.length <= end && holdsAt(text, at, word);
}
```

[`scenario-rules.ts:69-77`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L69-L77)

```typescript
//@ pure
export function lineBreakAt(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to - from
  if (from >= to || isLineBreak(text.slice(from, from + 1))) return from;
  return lineBreakAt(text, from + 1, to);
}
```

[`scenario-rules.ts:24-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L24-L34)

```typescript
//@ pure
export function trimmedStart(text: string, from: number, to: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === trimmedStart(text, from, to)
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to - from
  if (from >= to || !isSpace(text.slice(from, from + 1))) return from;
  return trimmedStart(text, from + 1, to);
}
```

**Tests**

<details>
<summary>Scenario: each scenario keyword with its colon opens a scenario, whose title is empty when nothing follows, and Examples: doesn't.</summary>

```gherkin
@test @proved @spotKeywordLines
Scenario: each scenario keyword with its colon opens a scenario, whose title is empty when nothing follows, and Examples: doesn't.
  Given the Gherkin block "Scenario:", "Scenario Outline: o", "Scenario Template: t", "Example: e" and "Examples: y", one line each
  When  readScenarios reads it
  Then  it finds four scenarios, titled "", "o", "t" and "e"
```

</details>

<details>
<summary>Scenario: Scenario Outline: and Scenario Template: open a scenario too.</summary>

```gherkin
@test @proved @spotOutline
Scenario: Scenario Outline: and Scenario Template: open a scenario too.
  Given the Gherkin block "Scenario Outline: o" then "Scenario Template:t"
  When  readScenarios reads it
  Then  it finds two scenarios, titled "o" and "t"
```

</details>

<details>
<summary>Scenario: a scenario's line with a line break after its keyword, which a regular expression's . doesn't cross, names no scenario.</summary>

```gherkin
@test @proved @spotLineBreakInTitle
Scenario: a scenario's line with a line break after its keyword, which a regular expression's . doesn't cross, names no scenario.
  Given the Gherkin block "Scenario: a", a carriage return, then "b"
  When  readScenarios reads it
  Then  it finds no scenario
```

</details>

<details>
<summary>Scenario: an empty line is another line, never a comment, whatever the text holds there.</summary>

```gherkin
@test @proved @spotEmptyLine
Scenario: an empty line is another line, never a comment, whatever the text holds there.
  Given the text "#x"
  When  lineKind reads the line from 0 to 0
  Then  it is "other"
```

</details>

<details>
<summary>Scenario: a keyword needs its colon inside the line: a line that ends before it is another line.</summary>

```gherkin
@test @proved @spotKeywordBounds
Scenario: a keyword needs its colon inside the line: a line that ends before it is another line.
  Given the text "Example:"
  When  lineKind reads the line from 0 to 7, before the colon
  Then  it is "other"
```

</details>

<details>
<summary>Scenario: isSpace is JavaScript's \s, and isLineBreak what a regular expression's . doesn't match, on every BMP code unit</summary>

```gherkin
@integration @passed
Scenario: isSpace is JavaScript's \s, and isLineBreak what a regular expression's . doesn't match, on every BMP code unit
  Given every code unit from U+0000 to U+FFFF
  When  node --test runs scenario-rules.test.ts
  Then  isSpace agrees with /\s/ and isLineBreak with what . doesn't match, on each
```

</details>

</details>

<details>
<summary>A tag line's tags are its runs of characters between spaces, in order, each less one leading @.</summary>

```mermaid
flowchart LR
  l["x, a tab, @@b @ c"] --> r["lineTags"] --> t["x, then @b, then an empty tag, then c"]
```

**Caption:** lineTags splits the line at the tab and the spaces and takes one leading @ off each run: x, @b, an empty tag for the lone @, and c. Value domain: the rules read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. The differential test includes astral characters and lone surrogates.

**Formal spec**

[`scenario-rules.ts:236-242`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L236-L242)

```typescript
export function lineTags(text: string, start: number, end: number): string[] {
  //@ type start nat
  //@ type end nat
  //@ type at nat
  //@ requires start <= end && end <= text.length
  // A tag line's tags are its runs of characters between spaces, in order, each less one leading @.
  //@ ensures \result === tagsFrom(text, start, end, "", false, [])
```

[`scenario-rules.ts:223-233`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L223-L233)

```typescript
//@ pure
export function tagsFrom(text: string, at: number, end: number, tag: string, open: boolean, found: string[]): string[] {
  //@ type at nat
  //@ type end nat
  //@ decreases end - at
  if (at >= end) return open ? [...found, tag] : found;
  const c = text.slice(at, at + 1);
  if (isSpace(c)) return tagsFrom(text, at + 1, end, "", false, open ? [...found, tag] : found);
  if (!open && c === "@") return tagsFrom(text, at + 1, end, "", true, found);
  return tagsFrom(text, at + 1, end, tag + c, true, found);
}
```

[`scenario-rules.ts:8-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L8-L13)

```typescript
//@ pure
export function isSpace(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isSpace(c)
  return c.length === 1 && " \t\n\u000b\u000c\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: a tag line's tags are its runs between spaces, each less one leading @, and a lone @ is an empty tag.</summary>

```gherkin
@test @proved @spotTagLine
Scenario: a tag line's tags are its runs between spaces, each less one leading @, and a lone @ is an empty tag.
  Given the tag line "x", a tab, then "@@b @ c"
  When  lineTags reads it from 0 to 9
  Then  its tags are "x", "@b", "" and "c"
```

</details>

<details>
<summary>Scenario: refuted: tag keeps its @</summary>

```gherkin
@test @refuted @refuteTagKeepsAt
Scenario: refuted: tag keeps its @
  Given the tag line "x", a tab, then "@@b @ c"
  When  lineTags reads it from 0 to 9
  Then  its second tag would be "@@b", which Lean doesn't prove
```

</details>

</details>

<details>
<summary>Every scenario of a Gherkin block is read with the tags written above it and above its Feature, and no other.</summary>

```mermaid
flowchart TB
  f["@f, then Feature: x"] --> k["Scenario: keeps, tags f, a, test"]
  a["@a @test, then #35; note, then a blank line"] --> k
  f --> w["Example: two, tags f, b"]
  b["@b"] --> w
```

**Caption:** Scenario keeps carries f from its Feature and a and test from above it, past the comment and the blank line; Example two carries f and b. Value domain: the rules read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. The differential test includes astral characters and lone surrogates.

**Formal spec**

[`scenario-rules.ts:317-322`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L317-L322)

```typescript
export function readScenarios(text: string): GherkinScenarios {
  //@ type at nat
  //@ type lineStart nat
  // Every scenario of a Gherkin block is read with the tags written above it and above its Feature, and no other.
  //@ ensures \result === scenariosFrom(text, 0, 0, [], [], noScenarios())
  //@ ensures \result.tags.length === \result.titles.length && \result.own.length === \result.titles.length
```

[`scenario-rules.ts:272-276`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L272-L276)

```typescript
export interface GherkinScenarios {
  titles: string[];
  tags: string[][];
  own: string[][];
}
```

[`scenario-rules.ts:291-314`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L291-L314)

```typescript
//@ pure
export function scenariosFrom(text: string, at: number, lineStart: number, feature: string[], pending: string[], found: GherkinScenarios): GherkinScenarios {
  //@ type at nat
  //@ type lineStart nat
  //@ decreases text.length + 1 - at
  if (at > text.length) return found;
  if (at < text.length && text.slice(at, at + 1) !== "\n") return scenariosFrom(text, at + 1, lineStart, feature, pending, found);
  const start = trimmedStart(text, lineStart, at);
  const stop = trimmedEnd(text, start, at);
  if (start >= stop) return scenariosFrom(text, at + 1, at + 1, feature, pending, found);
  const kind = lineKind(text, start, stop);
  if (kind === "comment") return scenariosFrom(text, at + 1, at + 1, feature, pending, found);
  if (kind === "tags") return scenariosFrom(text, at + 1, at + 1, feature, [...pending, ...tagsFrom(text, start, stop, "", false, [])], found);
  if (kind === "feature") return scenariosFrom(text, at + 1, at + 1, pending, [], found);
  if (kind === "scenario") {
    const read: GherkinScenarios = {
      titles: [...found.titles, titleOf(text, start, stop)],
      tags: [...found.tags, [...feature, ...pending]],
      own: [...found.own, pending],
    };
    return scenariosFrom(text, at + 1, at + 1, feature, [], read);
  }
  return scenariosFrom(text, at + 1, at + 1, feature, [], found);
}
```

[`scenario-rules.ts:279-284`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L279-L284)

```typescript
//@ pure
export function noScenarios(): GherkinScenarios {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === noScenarios()
  return { titles: [], tags: [], own: [] };
}
```

[`scenario-rules.ts:187-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L187-L194)

```typescript
//@ pure
export function titleOf(text: string, start: number, end: number): string {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === titleOf(text, start, end)
  //@ type start nat
  //@ type end nat
  return text.slice(trimmedStart(text, start + scenarioKeyword(text, start, end), end), end);
}
```

[`scenario-rules.ts:37-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L37-L47)

```typescript
//@ pure
export function trimmedEnd(text: string, from: number, to: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === trimmedEnd(text, from, to)
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to
  if (to <= from || !isSpace(text.slice(to - 1, to))) return to;
  return trimmedEnd(text, from, to - 1);
}
```

**Tests**

<details>
<summary>Scenario: a scenario carries its Feature's tags and its own, and a blank line or a comment between them breaks nothing.</summary>

```gherkin
@test @proved @spotScenarioTags
Scenario: a scenario carries its Feature's tags and its own, and a blank line or a comment between them breaks nothing.
  Given the Gherkin block "@f", "Feature: x", "@a @test", "# note", "", "  Scenario:  keeps  ", "@b" and "Example: two", one line each
  When  readScenarios reads it
  Then  it finds the scenarios "keeps" and "two"
  And   "keeps" has the tags f, a and test, and its own are a and test
  And   "two" has the tags f and b, and its own is b
```

</details>

<details>
<summary>Scenario: a line that isn't blank, a comment or a tag line drops the tags written above it: a step, or Scenario with no colon.</summary>

```gherkin
@test @proved @spotStepDropsTags
Scenario: a line that isn't blank, a comment or a tag line drops the tags written above it: a step, or Scenario with no colon.
  Given the Gherkin block "@f", "Feature: x", "@a", "Given a step", "@b", "Scenario x" and "Scenario: s", one line each
  When  readScenarios reads it
  Then  it finds one scenario, whose only tag is f
```

</details>

<details>
<summary>Scenario: refuted: a step keeps the tags above it</summary>

```gherkin
@test @refuted @refuteStepKeepsTags
Scenario: refuted: a step keeps the tags above it
  Given the Gherkin block "@f", "Feature: x", "@a", "Given a step", "@b", "Scenario x" and "Scenario: s", one line each
  When  readScenarios reads it
  Then  the scenario would have one tag of its own, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a later Feature line with no tags above it clears the earlier Feature's tags.</summary>

```gherkin
@test @proved @spotSecondFeature
Scenario: a later Feature line with no tags above it clears the earlier Feature's tags.
  Given the Gherkin block "@f", "Feature: x", "Feature: y", "@a" and "Scenario: s", one line each
  When  readScenarios reads it
  Then  it finds one scenario, whose only tag is a
```

</details>

<details>
<summary>Scenario: Feature: needs no space after its colon, and Feature with no colon is another line, which drops the tags above it.</summary>

```gherkin
@test @proved @spotFeatureColon
Scenario: Feature: needs no space after its colon, and Feature with no colon is another line, which drops the tags above it.
  Given the Gherkin block "@a", "Feature:x", "@b", "Feature", "@c" and "Scenario: s", one line each
  When  readScenarios reads it
  Then  it finds one scenario, whose tags are a and c
```

</details>

<details>
<summary>Scenario: readScenarios, testNamesOf and linkTargetsOf read every generated text as the regular expressions they replaced</summary>

```gherkin
@integration @passed
Scenario: readScenarios, testNamesOf and linkTargetsOf read every generated text as the regular expressions they replaced
  Given 40,000 texts generated from seed 63, of keywords, tags, comments, links, spaces, line breaks, astral characters and lone surrogates
  When  node --test runs scenario-rules.test.ts
  Then  readScenarios, testNamesOf and linkTargetsOf give what plan-shape.ts's regular expressions gave
```

</details>

<details>
<summary>Scenario: planTests reads a long line with no link, a long link target, and a long, deeply indented scenario title, with no recursion that runs out of stack</summary>

```gherkin
@integration @passed
Scenario: planTests reads a long line with no link, a long link target, and a long, deeply indented scenario title, with no recursion that runs out of stack
  Given a plan with a 100,000-character line, a link to a 100,000-character target and a scenario title indented by 100,000 spaces
  When  planTests reads it
  Then  it finds the scenario with its title and the test name AppliedOnce, and the link's target
```

</details>

</details>

<details>
<summary>A scenario's test names are its own tags other than its evidence tags, in order, each once as written.</summary>

```mermaid
flowchart LR
  o["own tags: test, proved, spot_x, unit, other, tmux"] --> r["testNamesOf"] --> n["test names: spot_x, other"]
```

**Caption:** testNamesOf keeps spot_x and other, in order, and drops the evidence tags test, proved, unit and tmux. Value domain: the rules read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. The differential test includes astral characters and lone surrogates.

**Formal spec**

[`scenario-rules.ts:370-374`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L370-L374)

```typescript
export function testNamesOf(own: string[]): string[] {
  //@ type k nat
  // A scenario's test names are its own tags other than its evidence tags, in order, each once as written.
  //@ ensures forall(i: nat, i < \result.length ==> !isEvidenceTag(\result[i]))
  //@ ensures \result === namesFrom(own, 0, [])
```

[`scenario-rules.ts:389-396`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L389-L396)

```typescript
//@ pure
export function namesFrom(own: string[], k: number, found: string[]): string[] {
  //@ type k nat
  //@ decreases own.length - k
  if (k >= own.length) return found;
  if (isEvidenceTag(own[k]!)) return namesFrom(own, k + 1, found);
  return namesFrom(own, k + 1, [...found, own[k]!]);
}
```

[`scenario-rules.ts:360-367`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L360-L367)

```typescript
//@ pure
export function isEvidenceTag(tag: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isEvidenceTag(tag)
  return tag === "test" || tag === "proved" || tag === "checked" || tag === "refuted" || tag === "planned" || tag === "passed" || tag === "failed"
    || tag === "unit" || tag === "integration" || tag === "property" || tag === "differential"
    || tag === "agent-browser" || tag === "agent-desktop" || tag === "herdr" || tag === "tmux";
}
```

**Tests**

<details>
<summary>Scenario: a scenario's test names are its own tags but its evidence tags: test, each status, each empirical test's kind and each computer use test's tool.</summary>

```gherkin
@test @proved @spotTestNames
Scenario: a scenario's test names are its own tags but its evidence tags: test, each status, each empirical test's kind and each computer use test's tool.
  Given the own tags test, proved, checked, refuted, planned, spot_x, passed, failed, unit, integration, property, differential, agent-browser, agent-desktop, other, herdr and tmux
  When  testNamesOf reads them
  Then  the test names are spot_x and other
```

</details>

<details>
<summary>Scenario: the evidence tags are fold-shape.ts's: test, the statuses, the empirical kinds and the computer use tools</summary>

```gherkin
@integration @passed
Scenario: the evidence tags are fold-shape.ts's: test, the statuses, the empirical kinds and the computer use tools
  Given the evidence tags fold-shape.ts declares
  When  node --test runs scenario-rules.test.ts
  Then  isEvidenceTag holds for each of them, and not for "", "Test", "spot_x", "proved " with its space, "unit2" or "tmuxx"
```

</details>

</details>

<details>
<summary>A link's target is read as written: the characters after the ] and ( that open it, up to the first ), # or space, and a link with none is no target.</summary>

```mermaid
flowchart LR
  m["[a](x.ts#35;L1) [b](y z) ](#35;z) ]()"] --> r["linkTargetsOf"] --> t["x.ts, then y"]
```

**Caption:** The target stops at the # and at the space, so x.ts and y are read; ](#z) and ]() name no target. Value domain: the rules read text as Lean's strings of Unicode characters where Node counts UTF-16 code units, so a position means something else in each and only the answers carry over; a text with a lone surrogate has no value in the proof. The differential test includes astral characters and lone surrogates.

**Formal spec**

[`scenario-rules.ts:450-454`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L450-L454)

```typescript
export function linkTargetsOf(text: string): string[] {
  //@ type at nat
  // A link's target is read as written: the characters after the ] and ( that open it, up to the first ), # or space, and a link with none is no target.
  //@ ensures \result === targetsFrom(text, 0, [])
  //@ ensures forall(i: nat, i < \result.length ==> \result[i] !== "")
```

[`scenario-rules.ts:438-447`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L438-L447)

```typescript
//@ pure
export function targetsFrom(text: string, at: number, found: string[]): string[] {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return found;
  if (holdsAt(text, at, "](") && targetEnd(text, at + 2) > at + 2) {
    return targetsFrom(text, targetEnd(text, at + 2), [...found, text.slice(at + 2, targetEnd(text, at + 2))]);
  }
  return targetsFrom(text, at + 1, found);
}
```

[`scenario-rules.ts:407-416`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L407-L416)

```typescript
//@ pure
export function targetEnd(text: string, from: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === targetEnd(text, from)
  //@ type from nat
  //@ type \result nat
  //@ decreases text.length - from
  if (from >= text.length || endsTarget(text.slice(from, from + 1))) return from;
  return targetEnd(text, from + 1);
}
```

[`scenario-rules.ts:399-404`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L399-L404)

```typescript
//@ pure
export function endsTarget(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === endsTarget(c)
  return c === ")" || c === "#" || isSpace(c);
}
```

[`scenario-rules.ts:50-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/scenario-rules.ts#L50-L56)

```typescript
//@ pure
export function holdsAt(text: string, at: number, word: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === holdsAt(text, at, word)
  //@ type at nat
  return text.slice(at, at + word.length) === word;
}
```

**Tests**

<details>
<summary>Scenario: a link's target stops at its first ), # or space, and a link with no target before one is none.</summary>

```gherkin
@test @proved @spotLinkTargets
Scenario: a link's target stops at its first ), # or space, and a link with no target before one is none.
  Given the Markdown "[a](x.ts#L1) [b](y z) ](#z) ]()"
  When  linkTargetsOf reads it
  Then  the targets are "x.ts" and "y"
```

</details>

<details>
<summary>Scenario: refuted: a target runs through its #</summary>

```gherkin
@test @refuted @refuteTargetThroughHash
Scenario: refuted: a target runs through its #
  Given the Markdown "[a](x.ts#L1) [b](y z) ](#z) ]()"
  When  linkTargetsOf reads it
  Then  the first target would be "x.ts#L1", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a target holds a ]( inside it whole, stops at a tab, and closes at its ).</summary>

```gherkin
@test @proved @spotLinkTargetEdges
Scenario: a target holds a ]( inside it whole, stops at a tab, and closes at its ).
  Given the Markdown "[a](x](y)) [a](x", a tab, then "y) [c](z.ts)"
  When  linkTargetsOf reads it
  Then  the targets are "x](y", "x" and "z.ts"
```

</details>

</details>

<details>
<summary>A file declares a test a scenario names when one of its declarations has that name, whole or as the part after its last dot</summary>

```mermaid
flowchart LR
  S["a scenario names spot_renew"] --> A["a file declares Loans.spot_renew"]
  A -->|"the part after its last dot is spot_renew"| Y["declares the test"]
  S --> B["a file declares prespot_renew"]
  B -->|"it only ends the same way"| N["doesn't declare it"]
```

**Caption:** A scenario that names spot_renew finds it in a file that declares Loans.spot_renew, by the part after the last dot. It doesn't find it in prespot_renew, which only ends the same way. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:58-61`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L58-L61)

```typescript
export function declaresName(names: string[], name: string): boolean {
  //@ type i nat
  // A file declares a test a scenario names when one of its declarations has that name, whole or as the part after its last dot
  //@ ensures \result <==> exists(i: nat, i < names.length && (names[i] === name || isLastPart(names[i], name)))
```

[`plan-test-rules.ts:36-38`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L36-L38)

```typescript
export function isLastPart(full: string, name: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to given names.
  //@ ensures \result <==> (name.indexOf(".") < 0 && (full === name || full.length > name.length && full.slice(full.length - (name.length + 1), full.length) === "." + name))
```

[`plan-test-rules.ts:43-46`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L43-L46)

```typescript
export function lastPart(name: string): string {
  //@ type start nat
  // Note: the rule itself, so a proof that imports this file can apply it to a given name.
  //@ ensures isLastPart(name, \result)
```

**Tests**

<details>
<summary>Scenario: a test's name is the part of a module's declaration after its last dot</summary>

```gherkin
@test @proved @spotLastPartAfterDot
Scenario: a test's name is the part of a module's declaration after its last dot
  Given the values written in the call
  When  it runs isLastPart("Loans.spot_renew", "spot_renew")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a dotted name is never the part after the last dot</summary>

```gherkin
@test @proved @spotDottedNameNotLastPart
Scenario: a dotted name is never the part after the last dot
  Given the values written in the call
  When  it runs isLastPart("Loans.spot_renew", "Loans.spot_renew")
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that dotted name is last part is refused</summary>

```gherkin
@test @refuted @refuteDottedNameNotLastPart
Scenario: a claim that dotted name is last part is refused
  Given the call isLastPart("Loans.spot_renew", "Loans.spot_renew")
  When  a proof claims isLastPart("Loans.spot_renew", "Loans.spot_renew") gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a declaration in a module matches the test a scenario names by the part of its name after the last dot</summary>

```gherkin
@test @proved @spotDeclaredByLastPart
Scenario: a declaration in a module matches the test a scenario names by the part of its name after the last dot
  Given the values written in the call
  When  it runs declaresName(["Loans.spot_renew"], "spot_renew")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a declaration whose name only ends the same way does not</summary>

```gherkin
@test @proved @spotNotDeclaredBySuffix
Scenario: a declaration whose name only ends the same way does not
  Given the values written in the call
  When  it runs declaresName(["prespot_renew"], "spot_renew")
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that suffix declares test is refused</summary>

```gherkin
@test @refuted @refuteNotDeclaredBySuffix
Scenario: a claim that suffix declares test is refused
  Given the call declaresName(["prespot_renew"], "spot_renew")
  When  a proof claims declaresName(["prespot_renew"], "spot_renew") gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: nor does a middle part of a dotted name</summary>

```gherkin
@test @proved @spotNotDeclaredByMiddlePart
Scenario: nor does a middle part of a dotted name
  Given the values written in the call
  When  it runs declaresName(["Loans.spot_renew.inner"], "spot_renew")
  Then  it gives false
```

</details>

</details>

<details>
<summary>The plan check reports a scenario whose check ran and that names one test when no file it read declares that test</summary>

```mermaid
flowchart LR
  P["a proved scenario names spot_renew; the files read declare only spot_other"] -->|reported| R["unknown test spot_renew"]
  Q["a planned scenario names spot_renew; the same files"] -->|"not reported"| Q1["a planned test may be still to write"]
  C["a checked scenario names spot_renew; a file declares Loans.spot_renew"] -->|"not reported"| C1["the test is declared"]
```

**Caption:** A proved scenario that names spot_renew is reported when the files read declare only spot_other. A planned scenario isn't, and nor is a checked one once a file declares Loans.spot_renew. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:101-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L101-L104)

```typescript
export function isUnknownTest(tags: string[], ran: string[], names: string[], declared: string[][]): boolean {
  //@ type f nat
  // The plan check reports a scenario whose check ran and that names one test when no file it read declares that test
  //@ ensures \result <==> (names.length === 1 && exists(i: nat, i < tags.length && ran.includes(tags[i])) && forall(g: nat, g < declared.length ==> !exists(i: nat, i < declared[g].length && (declared[g][i] === names[0] || isLastPart(declared[g][i], names[0])))))
```

[`plan-test-rules.ts:83-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L83-L86)

```typescript
export function isRan(tags: string[], ran: string[]): boolean {
  //@ type i nat
  // Note: the rule itself, so a proof that imports this file can apply it to given tags.
  //@ ensures \result <==> exists(i: nat, i < tags.length && ran.includes(tags[i]))
```

**Tests**

<details>
<summary>Scenario: a proved scenario that names a test no file declares is reported</summary>

```gherkin
@test @proved @spotUnknownTestReported
Scenario: a proved scenario that names a test no file declares is reported
  Given const declared: string[][] = [["spot_other"], []];
  When  it runs isUnknownTest(["test", "proved", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a claim that unknown test passes is refused</summary>

```gherkin
@test @refuted @refuteUnknownTestReported
Scenario: a claim that unknown test passes is refused
  Given const declared: string[][] = [["spot_other"], []];
  When  a proof claims isUnknownTest(["test", "proved", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared) gives false
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a planned scenario may name a test still to be written</summary>

```gherkin
@test @proved @spotPlannedTestNotReported
Scenario: a planned scenario may name a test still to be written
  Given const declared: string[][] = [["spot_other"]];
  When  it runs isUnknownTest(["test", "planned", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that planned test reported is refused</summary>

```gherkin
@test @refuted @refutePlannedTestNotReported
Scenario: a claim that planned test reported is refused
  Given const declared: string[][] = [["spot_other"]];
  When  a proof claims isUnknownTest(["test", "planned", "spot_renew"], ["proved", "checked", "refuted"], ["spot_renew"], declared) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a checked scenario whose test some file declares, as part of a dotted name, is not reported</summary>

```gherkin
@test @proved @spotDeclaredTestNotReported
Scenario: a checked scenario whose test some file declares, as part of a dotted name, is not reported
  Given const declared: string[][] = [[], ["Loans.spot_renew"]];
  When  it runs isUnknownTest(["checked"], ["proved", "checked", "refuted"], ["spot_renew"], declared)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that declared test reported is refused</summary>

```gherkin
@test @refuted @refuteDeclaredTestNotReported
Scenario: a claim that declared test reported is refused
  Given const declared: string[][] = [[], ["Loans.spot_renew"]];
  When  a proof claims isUnknownTest(["checked"], ["proved", "checked", "refuted"], ["spot_renew"], declared) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a scenario that names two tests is not looked up</summary>

```gherkin
@test @proved @spotTwoNamesNotReported
Scenario: a scenario that names two tests is not looked up
  Given the values written in the call
  When  it runs isUnknownTest(["refuted"], ["proved", "checked", "refuted"], ["spot_a", "spot_b"], [])
  Then  it gives false
```

</details>

<details>
<summary>Scenario: plan-test-rules-differential.test.ts: each rule against the code it replaced, on 20,000 generated inputs</summary>

```gherkin
@integration @passed
Scenario: plan-test-rules-differential.test.ts: each rule against the code it replaced, on 20,000 generated inputs
  Given generated comment stacks, declaration names, scenario tests, hosted paths and contract runs
  When  the rules and the code plan-tests.ts held before run on each
  Then  they give the same answer
```

</details>

</details>

<details>
<summary>A file is one of the unit's tests files when a formal group links it or it declares a test some scenario names that no linked file declares</summary>

```mermaid
flowchart LR
  L["linked by a formal group; declares nothing"] -->|"a tests file"| T1["yes"]
  D["not linked; declares helper and Loans.spot_renew; linked tests: helper"] -->|"a tests file"| T2["yes: a scenario names spot_renew"]
  S["not linked; declares spot_renew and spot_other; linked tests: Loans.spot_renew"] -->|"a tests file"| T4["no: spot_renew is the linked file's test"]
  O["not linked; declares spot_other"] -->|"a tests file"| T3["no"]
```

**Caption:** With scenarios naming spot_renew: a linked file is a tests file; an unlinked one declaring Loans.spot_renew is too, unless a linked file's test already has that name. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:126-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L126-L129)

```typescript
export function isTestsFile(linked: boolean, names: string[], scenarioTests: string[], linkedNames: string[]): boolean {
  //@ type k nat
  // A file is one of the unit's tests files when a formal group links it or it declares a test some scenario names that no linked file declares
  //@ ensures \result <==> (linked || exists(j: nat, j < scenarioTests.length && exists(i: nat, i < names.length && (names[i] === scenarioTests[j] || isLastPart(names[i], scenarioTests[j]))) && !exists(i: nat, i < linkedNames.length && (linkedNames[i] === scenarioTests[j] || isLastPart(linkedNames[i], scenarioTests[j])))))
```

**Tests**

<details>
<summary>Scenario: a linked file is one of the unit's tests files, whatever it declares</summary>

```gherkin
@test @proved @spotLinkedTestsFile
Scenario: a linked file is one of the unit's tests files, whatever it declares
  Given the values written in the call
  When  it runs isTestsFile(true, [], ["spot_renew"], [])
  Then  it gives true
```

</details>

<details>
<summary>Scenario: so is a file that declares a test a scenario names</summary>

```gherkin
@test @proved @spotDeclaringTestsFile
Scenario: so is a file that declares a test a scenario names
  Given the values written in the call
  When  it runs isTestsFile(false, ["helper", "Loans.spot_renew"], ["spot_renew"], ["helper"])
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a file neither linked nor declaring a named test is not</summary>

```gherkin
@test @proved @spotOtherFileNotTestsFile
Scenario: a file neither linked nor declaring a named test is not
  Given the values written in the call
  When  it runs isTestsFile(false, ["spot_other"], ["spot_renew"], [])
  Then  it gives false
```

</details>

<details>
<summary>Scenario: nor is a file that declares a named test only by a name a linked file declares too, as another unit's may</summary>

```gherkin
@test @proved @spotLinkedNameNotTestsFile
Scenario: nor is a file that declares a named test only by a name a linked file declares too, as another unit's may
  Given the values written in the call
  When  it runs isTestsFile(false, ["spot_renew", "spot_other"], ["spot_renew"], ["Loans.spot_renew"])
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that shared name makes tests file is refused</summary>

```gherkin
@test @refuted @refuteLinkedNameNotTestsFile
Scenario: a claim that shared name makes tests file is refused
  Given the call isTestsFile(false, ["spot_renew", "spot_other"], ["spot_renew"], ["Loans.spot_renew"])
  When  a proof claims isTestsFile(false, ["spot_renew", "spot_other"], ["spot_renew"], ["Loans.spot_renew"]) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that unrelated file is tests file is refused</summary>

```gherkin
@test @refuted @refuteOtherFileNotTestsFile
Scenario: a claim that unrelated file is tests file is refused
  Given the call isTestsFile(false, ["spot_other"], ["spot_renew"], [])
  When  a proof claims isTestsFile(false, ["spot_other"], ["spot_renew"], []) gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The plan check reports each test of the unit's tests files that no scenario names, whole or by the part of its name after the last dot</summary>

```mermaid
flowchart LR
  A["the tests file declares spot_other; the scenarios name spot_renew"] -->|reported| A1["test spot_other is missing from the plan"]
  B["the tests file declares Loans.spot_renew; the scenarios name spot_renew"] -->|"not reported"| B1["named by the part after its last dot"]
  C["the tests file declares helper, which is no test"] -->|"not reported"| C1["only tests are reported"]
```

**Caption:** With scenarios naming spot_renew, a test spot_other is reported as missing, Loans.spot_renew isn't, since a scenario names its last part, and helper, which is no test, never is. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:150-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L150-L153)

```typescript
export function isMissingTest(test: boolean, name: string, last: string, scenarioTests: string[]): boolean {
  //@ requires isLastPart(name, last)
  // The plan check reports each test of the unit's tests files that no scenario names, whole or by the part of its name after the last dot
  //@ ensures \result <==> (test && !scenarioTests.includes(name) && !scenarioTests.includes(last))
```

**Tests**

<details>
<summary>Scenario: a test no scenario names is reported</summary>

```gherkin
@test @proved @spotMissingTestReported
Scenario: a test no scenario names is reported
  Given const scenarioTests = ["spot_renew"];
  When  it runs isMissingTest(true, "spot_other", "spot_other", scenarioTests)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a claim that unnamed test passes is refused</summary>

```gherkin
@test @refuted @refuteMissingTestReported
Scenario: a claim that unnamed test passes is refused
  Given const scenarioTests = ["spot_renew"];
  When  a proof claims isMissingTest(true, "spot_other", "spot_other", scenarioTests) gives false
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a test a scenario names by the part of its name after the last dot is not</summary>

```gherkin
@test @proved @spotNamedByLastPartNotMissing
Scenario: a test a scenario names by the part of its name after the last dot is not
  Given const scenarioTests = ["spot_renew"];
  When  it runs isMissingTest(true, "Loans.spot_renew", "spot_renew", scenarioTests)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that test named by last part reported is refused</summary>

```gherkin
@test @refuted @refuteNamedByLastPartNotMissing
Scenario: a claim that test named by last part reported is refused
  Given const scenarioTests = ["spot_renew"];
  When  a proof claims isMissingTest(true, "Loans.spot_renew", "spot_renew", scenarioTests) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a declaration that is no test is never reported</summary>

```gherkin
@test @proved @spotHelperNotMissing
Scenario: a declaration that is no test is never reported
  Given const scenarioTests: string[] = [];
  When  it runs isMissingTest(false, "helper", "helper", scenarioTests)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: plan-shape.test.ts: planTestProblems on a loan repository finds unknown and missing tests, refuted and TLA+ tests, and links at any ref</summary>

```gherkin
@integration @passed
Scenario: plan-shape.test.ts: planTestProblems on a loan repository finds unknown and missing tests, refuted and TLA+ tests, and links at any ref
  Given a repository with tests files in Rust and TLA+
  When  planTestProblems reads a plan against it
  Then  it reports exactly the expected test-unknown and test-missing problems
```

</details>

</details>

<details>
<summary>A declaration carries a test's marker when the comment and attribute lines right above it, read up to the first other line, hold that marker</summary>

```mermaid
flowchart LR
  A["/// pdd_spot: a loan due on day 10 renewed on day 3 is due on day 24."] -->|"right above"| A1["proof fn renews: marked"]
  B["// pdd_spot: renews"] --> B0["a blank line"]
  B0 -->|"ends the reading"| B1["fn renews: not marked"]
  C["a block comment holding pdd_spot: renews"] -->|"right above"| C1["void renews: marked"]
  D["the Rust attribute cfg with pdd_refute = renews twice"] -->|"right above"| D1["fn renews_twice: marked"]
```

**Caption:** A pdd_spot comment, a block comment holding one, or a Rust attribute with pdd_refute right above a declaration marks it. A blank line in between ends the reading, so that declaration is not marked. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:198-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L198-L202)

```typescript
export function isMarkedAbove(trimmed: string[], above: number, markers: string[], syntax: CommentSyntax): boolean {
  //@ type above nat
  //@ type count nat
  // A declaration carries a test's marker when the comment and attribute lines right above it, read up to the first other line, hold that marker
  //@ ensures \result <==> holdsOne(commentsAbove(trimmed, above, false, syntax), markers)
```

[`plan-test-rules.ts:176-182`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L176-L182)

```typescript
export function commentsAbove(trimmed: string[], count: number, inBlock: boolean, syntax: CommentSyntax): string {
  //@ type count nat
  // Note: the reading itself, one line at a time, so a proof that imports this file can follow it.
  //@ ensures count === 0 || count > trimmed.length ==> \result === ""
  //@ ensures count > 0 && count <= trimmed.length && (inBlock || endsWithOne(trimmed[count - 1], syntax.closes)) ==> \result === trimmed[count - 1] + commentsAbove(trimmed, count - 1, !startsWithOne(trimmed[count - 1], syntax.opens), syntax)
  //@ ensures count > 0 && count <= trimmed.length && !inBlock && !endsWithOne(trimmed[count - 1], syntax.closes) && startsWithOne(trimmed[count - 1], syntax.lineStarts) ==> \result === trimmed[count - 1] + commentsAbove(trimmed, count - 1, false, syntax)
  //@ ensures count > 0 && count <= trimmed.length && !inBlock && !endsWithOne(trimmed[count - 1], syntax.closes) && !startsWithOne(trimmed[count - 1], syntax.lineStarts) ==> \result === ""
```

[`plan-test-rules.ts:76-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L76-L78)

```typescript
export function holdsOne(text: string, marks: string[]): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given text.
  //@ ensures \result <==> exists(i: nat, i < marks.length && text.indexOf(marks[i]) >= 0)
```

[`plan-test-rules.ts:158-160`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L158-L160)

```typescript
export function startsWithOne(text: string, marks: string[]): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given line.
  //@ ensures \result <==> exists(i: nat, i < marks.length && text.slice(0, marks[i].length) === marks[i])
```

[`plan-test-rules.ts:165-167`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L165-L167)

```typescript
export function endsWithOne(text: string, marks: string[]): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given line.
  //@ ensures \result <==> exists(i: nat, i < marks.length && marks[i].length <= text.length && text.slice(text.length - marks[i].length, text.length) === marks[i])
```

[`plan-test-rules.ts:25-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L25-L27)

```typescript
export function commentSyntax(): CommentSyntax {
  // Note: the syntax itself, so a proof that imports this file can read it.
  //@ ensures \result.opens === ["/*", "(*"] && \result.closes === ["*/", "*)"] && \result.lineStarts === ["//", "#[", "#![", "[", "\\*"]
```

**Tests**

<details>
<summary>Scenario: the comment lines above are read upward, nearest first, up to the first other line</summary>

```gherkin
@test @proved @spotCommentsReadUpward
Scenario: the comment lines above are read upward, nearest first, up to the first other line
  Given the values written in the call
  When  it runs commentsAbove(["fn other() {}", "// a", "// b", "fn renews() {}"], 3, false, commentSyntax())
  Then  it gives "// b// a"
```

</details>

<details>
<summary>Scenario: a code line right above stops the reading at once, as the upward reading's contract states</summary>

```gherkin
@test @proved @spotCodeLineStopsReading
Scenario: a code line right above stops the reading at once, as the upward reading's contract states
  Given const syntax = commentSyntax();
  And   let text = "unread";
  And   text = commentsAbove(["fn other() {}"], 1, false, syntax);
  When  it runs text
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a pdd_spot comment right above a declaration marks it as a test</summary>

```gherkin
@test @proved @spotMarkedByLineComment
Scenario: a pdd_spot comment right above a declaration marks it as a test
  Given the values written in the call
  When  it runs isMarkedAbove(["/// pdd_spot: a loan due on day 10 renewed on day 3 is due on day 24.", "proof fn renews() {}"], 1, ["pdd_spot", "pdd_refute"], commentSyntax())
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a blank line between them ends the reading</summary>

```gherkin
@test @proved @spotBlankLineEndsReading
Scenario: a blank line between them ends the reading
  Given the values written in the call
  When  it runs isMarkedAbove(["// pdd_spot: renews", "", "fn renews() {}"], 2, ["pdd_spot", "pdd_refute"], commentSyntax())
  Then  it gives false
```

</details>

<details>
<summary>Scenario: every line of a block comment above is read, up to the line that opens it</summary>

```gherkin
@test @proved @spotMarkedByBlockComment
Scenario: every line of a block comment above is read, up to the line that opens it
  Given the values written in the call
  When  it runs isMarkedAbove(["/*", "pdd_spot: renews", "*/", "void renews(void);"], 3, ["pdd_spot", "pdd_refute"], commentSyntax())
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a Rust attribute above carries the refuted test's marker</summary>

```gherkin
@test @proved @spotMarkedByAttribute
Scenario: a Rust attribute above carries the refuted test's marker
  Given the values written in the call
  When  it runs isMarkedAbove(["#[cfg(pdd_refute = \"renews twice\")]", "fn renews_twice() {}"], 1, ["pdd_spot", "pdd_refute"], commentSyntax())
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a marker in code above is no comment, so it is not read</summary>

```gherkin
@test @proved @spotMarkerInCodeUnread
Scenario: a marker in code above is no comment, so it is not read
  Given the values written in the call
  When  it runs isMarkedAbove(["let pdd_spot = 1;", "fn renews() {}"], 1, ["pdd_spot", "pdd_refute"], commentSyntax())
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a declaration on the first line has nothing above it</summary>

```gherkin
@test @proved @spotFirstLineUnmarked
Scenario: a declaration on the first line has nothing above it
  Given the values written in the call
  When  it runs isMarkedAbove(["fn renews() {}"], 0, ["pdd_spot", "pdd_refute"], commentSyntax())
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a line comment starts with one of the comment syntax's marks</summary>

```gherkin
@test @proved @spotStartsWithMark
Scenario: a line comment starts with one of the comment syntax's marks
  Given the values written in the call
  When  it runs startsWithOne("// pdd_spot: renews", ["#[", "//"])
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a mark longer than the line never ends it</summary>

```gherkin
@test @proved @spotMarkLongerThanLine
Scenario: a mark longer than the line never ends it
  Given the values written in the call
  When  it runs endsWithOne("/", ["*/"])
  Then  it gives false
```

</details>

<details>
<summary>Scenario: an attribute holds the refuted test's marker</summary>

```gherkin
@test @proved @spotHoldsMarker
Scenario: an attribute holds the refuted test's marker
  Given the values written in the call
  When  it runs holdsOne("#[cfg(pdd_refute = \"renews twice\")]", ["pdd_spot", "pdd_refute"])
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a claim that comments read downward is refused</summary>

```gherkin
@test @refuted @refuteCommentsReadUpward
Scenario: a claim that comments read downward is refused
  Given the SPOT spotCommentsReadUpward, proved to give "// b// a"
  When  a proof claims spotCommentsReadUpward() gives "// a// b"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that marked declaration unmarked is refused</summary>

```gherkin
@test @refuted @refuteMarkedByLineComment
Scenario: a claim that marked declaration unmarked is refused
  Given the SPOT spotMarkedByLineComment, proved to give true
  When  a proof claims spotMarkedByLineComment() gives false
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that marker read past blank line is refused</summary>

```gherkin
@test @refuted @refuteBlankLineEndsReading
Scenario: a claim that marker read past blank line is refused
  Given the SPOT spotBlankLineEndsReading, proved to give false
  When  a proof claims spotBlankLineEndsReading() gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that marker in code read is refused</summary>

```gherkin
@test @refuted @refuteMarkerInCodeUnread
Scenario: a claim that marker in code read is refused
  Given the SPOT spotMarkerInCodeUnread, proved to give false
  When  a proof claims spotMarkerInCodeUnread() gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A hosted link names the longest tail of its path after the ref's first part that is a repository file, and no file when no tail is one</summary>

```mermaid
flowchart LR
  A["link path feature/renewals/src/loans.rs; the repository has src/loans.rs"] -->|"the tail after 2 parts"| A1["src/loans.rs"]
  B["link path main/src/loans.rs; the repository has loans.rs and src/loans.rs"] -->|"the longest tail, after 1 part"| B1["src/loans.rs"]
  C["link path main/docs/loans.md; the repository has src/loans.rs"] -->|"no tail is a file"| C1["no file"]
```

**Caption:** A link at the ref feature/renewals still finds src/loans.rs. When both loans.rs and src/loans.rs exist, the longer tail wins, and a link to docs/loans.md, which isn't a repository file, names none. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:228-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L228-L232)

```typescript
export function hostedTail(parts: string[], known: Set<string>): number {
  //@ type at nat
  // A hosted link names the longest tail of its path after the ref's first part that is a repository file, and no file when no tail is one
  //@ ensures \result === 0 || exists(a: nat, \result === a && 1 <= a && a < parts.length && known.has(parts.slice(a, parts.length).join("/")) && forall(b: nat, 1 <= b && b < a ==> !known.has(parts.slice(b, parts.length).join("/"))))
  //@ ensures \result === 0 ==> forall(a: nat, 1 <= a && a < parts.length ==> !known.has(parts.slice(a, parts.length).join("/")))
```

**Tests**

<details>
<summary>Scenario: a hosted link whose ref holds a slash still finds its file</summary>

```gherkin
@test @proved @spotHostedRefWithSlash
Scenario: a hosted link whose ref holds a slash still finds its file
  Given const known = new Set<string>();
  And   known.add("src/loans.rs");
  When  it runs hostedTail(["feature", "renewals", "src", "loans.rs"], known)
  Then  it gives 2
```

</details>

<details>
<summary>Scenario: a claim that ref part taken for folder is refused</summary>

```gherkin
@test @refuted @refuteHostedRefWithSlash
Scenario: a claim that ref part taken for folder is refused
  Given const known = new Set<string>();
  And   known.add("src/loans.rs");
  When  a proof claims hostedTail(["feature", "renewals", "src", "loans.rs"], known) gives 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the longest tail that is a repository file wins</summary>

```gherkin
@test @proved @spotHostedLongestTail
Scenario: the longest tail that is a repository file wins
  Given const known = new Set<string>();
  And   known.add("loans.rs");
  And   known.add("src/loans.rs");
  When  it runs hostedTail(["main", "src", "loans.rs"], known)
  Then  it gives 1
```

</details>

<details>
<summary>Scenario: a claim that shorter tail wins is refused</summary>

```gherkin
@test @refuted @refuteHostedLongestTail
Scenario: a claim that shorter tail wins is refused
  Given const known = new Set<string>();
  And   known.add("loans.rs");
  And   known.add("src/loans.rs");
  When  a proof claims hostedTail(["main", "src", "loans.rs"], known) gives 2
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the ref's first part is never taken for the file</summary>

```gherkin
@test @proved @spotHostedRefNotFile
Scenario: the ref's first part is never taken for the file
  Given const known = new Set<string>();
  And   known.add("loans.rs");
  When  it runs hostedTail(["loans.rs"], known)
  Then  it gives 0
```

</details>

<details>
<summary>Scenario: a link to no repository file names none</summary>

```gherkin
@test @proved @spotHostedNoFile
Scenario: a link to no repository file names none
  Given const known = new Set<string>();
  And   known.add("src/loans.rs");
  When  it runs hostedTail(["main", "docs", "loans.md"], known)
  Then  it gives 0
```

</details>

</details>

<details>
<summary>A comment can state an invariant's sentence when it is a promise comment in code, or any comment in a model, and is not a note</summary>

```mermaid
flowchart LR
  A["a promise comment in code"] -->|"can state"| Y1["yes"]
  B["a plain comment in code"] -->|"can state"| N1["no"]
  C["any comment in a model"] -->|"can state"| Y2["yes"]
  D["a note, even a promise comment in a model"] -->|"can state"| N2["no"]
```

**Caption:** In code, only a promise comment can state an invariant's sentence. In a model any comment can, and a note never can. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:247-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L247-L249)

```typescript
export function canState(model: boolean, promise: boolean, note: boolean): boolean {
  // A comment can state an invariant's sentence when it is a promise comment in code, or any comment in a model, and is not a note
  //@ ensures \result <==> ((model || promise) && !note)
```

**Tests**

<details>
<summary>Scenario: a promise comment in code can state an invariant</summary>

```gherkin
@test @proved @spotPromiseStates
Scenario: a promise comment in code can state an invariant
  Given the values written in the call
  When  it runs canState(false, true, false)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a plain comment in code cannot</summary>

```gherkin
@test @proved @spotPlainCommentInCode
Scenario: a plain comment in code cannot
  Given the values written in the call
  When  it runs canState(false, false, false)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that plain comment states is refused</summary>

```gherkin
@test @refuted @refutePlainCommentInCode
Scenario: a claim that plain comment states is refused
  Given the call canState(false, false, false)
  When  a proof claims canState(false, false, false) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: any comment in a model can</summary>

```gherkin
@test @proved @spotModelCommentStates
Scenario: any comment in a model can
  Given the values written in the call
  When  it runs canState(true, false, false)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a note never can</summary>

```gherkin
@test @proved @spotNoteNeverStates
Scenario: a note never can
  Given the values written in the call
  When  it runs canState(true, true, true)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that note states is refused</summary>

```gherkin
@test @refuted @refuteNoteNeverStates
Scenario: a claim that note states is refused
  Given the call canState(true, true, true)
  When  a proof claims canState(true, true, true) gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A name is asked about at its first contract with no promise comment, and no longer once any contract of that name carries one</summary>

```mermaid
flowchart LR
  A["the name's first contract has no promise comment, at src/loans.rs:3"] -->|"asked at"| A1["src/loans.rs:3"]
  A1 --> B["a later contract has none, at src/renew.rs:9"]
  B -->|"still asked at"| B1["src/loans.rs:3"]
  B1 --> C["a contract of that name carries a promise comment"]
  C -->|"question dropped"| C1["no place"]
  C1 --> D["a later contract has none, at src/renew.rs:9"]
  D -->|"stays dropped"| D1["no place"]
```

**Caption:** A name is asked about at src/loans.rs:3, its first contract with no promise comment, and a later one at src/renew.rs:9 doesn't move it. Once any contract of that name carries a promise comment, the question is dropped and stays dropped. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:258-262`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L258-L262)

```typescript
export function nextPlace(has: boolean, prev: string, annotated: boolean, place: string): string {
  // A name is asked about at its first contract with no promise comment, and no longer once any contract of that name carries one
  //@ ensures annotated || (has && prev === "") ==> \result === ""
  //@ ensures !annotated && has && prev !== "" ==> \result === prev
  //@ ensures !annotated && !has ==> \result === place
```

**Tests**

<details>
<summary>Scenario: a name's first contract with no promise comment is where its question points</summary>

```gherkin
@test @proved @spotFirstContractAsked
Scenario: a name's first contract with no promise comment is where its question points
  Given the values written in the call
  When  it runs nextPlace(false, "", false, "src/loans.rs:3")
  Then  it gives "src/loans.rs:3"
```

</details>

<details>
<summary>Scenario: a later one doesn't move it</summary>

```gherkin
@test @proved @spotLaterContractKeepsPlace
Scenario: a later one doesn't move it
  Given the values written in the call
  When  it runs nextPlace(true, "src/loans.rs:3", false, "src/renew.rs:9")
  Then  it gives "src/loans.rs:3"
```

</details>

<details>
<summary>Scenario: a claim that later contract moves question is refused</summary>

```gherkin
@test @refuted @refuteLaterContractKeepsPlace
Scenario: a claim that later contract moves question is refused
  Given the call nextPlace(true, "src/loans.rs:3", false, "src/renew.rs:9")
  When  a proof claims nextPlace(true, "src/loans.rs:3", false, "src/renew.rs:9") gives "src/renew.rs:9"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a contract of that name with a promise comment drops the question</summary>

```gherkin
@test @proved @spotAnnotatedContractDrops
Scenario: a contract of that name with a promise comment drops the question
  Given the values written in the call
  When  it runs nextPlace(true, "src/loans.rs:3", true, "src/renew.rs:9")
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a claim that annotated contract keeps question is refused</summary>

```gherkin
@test @refuted @refuteAnnotatedContractDrops
Scenario: a claim that annotated contract keeps question is refused
  Given the call nextPlace(true, "src/loans.rs:3", true, "src/renew.rs:9")
  When  a proof claims nextPlace(true, "src/loans.rs:3", true, "src/renew.rs:9") gives "src/loans.rs:3"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: and a dropped question stays dropped</summary>

```gherkin
@test @proved @spotDroppedStaysDropped
Scenario: and a dropped question stays dropped
  Given the values written in the call
  When  it runs nextPlace(true, "", false, "src/renew.rs:9")
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a claim that dropped question returns is refused</summary>

```gherkin
@test @refuted @refuteDroppedStaysDropped
Scenario: a claim that dropped question returns is refused
  Given the call nextPlace(true, "", false, "src/renew.rs:9")
  When  a proof claims nextPlace(true, "", false, "src/renew.rs:9") gives "src/renew.rs:9"
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The question about an invariant points at the first of its entrypoint's names that is asked about, and there is none when no name is</summary>

```mermaid
flowchart LR
  A["the entrypoint's names: the first not asked about, then src/loans.rs:3, then src/renew.rs:9"] -->|"the question points at"| A1["src/loans.rs:3"]
  B["the entrypoint's names: neither asked about"] -->|"the question points at"| B1["nothing: no question"]
```

**Caption:** The question points at src/loans.rs:3, the first of the entrypoint's names that is asked about, not at src/renew.rs:9. With no name asked about, there is no question. Value domain: the rules compare whole strings, prefixes, suffixes and substrings, so the proof's reading of a string as Unicode characters and Node's as UTF-16 code units answer alike; packages/core/test/plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane, lone surrogates and a comment of a million lines. The committed test: [`plan-test-rules-domain.test.ts:1-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/plan-test-rules-domain.test.ts#L1-L45).

**Formal spec**

[`plan-test-rules.ts:268-272`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-test-rules.ts#L268-L272)

```typescript
export function firstPlace(places: string[]): string {
  //@ type k nat
  // The question about an invariant points at the first of its entrypoint's names that is asked about, and there is none when no name is
  //@ ensures \result === "" <==> forall(j: nat, j < places.length ==> places[j] === "")
  //@ ensures \result !== "" ==> exists(j: nat, j < places.length && \result === places[j] && forall(i: nat, i < j ==> places[i] === ""))
```

**Tests**

<details>
<summary>Scenario: the question points at the first of the entrypoint's names that is asked about</summary>

```gherkin
@test @proved @spotFirstPlace
Scenario: the question points at the first of the entrypoint's names that is asked about
  Given the values written in the call
  When  it runs firstPlace(["", "src/loans.rs:3", "src/renew.rs:9"])
  Then  it gives "src/loans.rs:3"
```

</details>

<details>
<summary>Scenario: a claim that later place chosen is refused</summary>

```gherkin
@test @refuted @refuteFirstPlace
Scenario: a claim that later place chosen is refused
  Given the call firstPlace(["", "src/loans.rs:3", "src/renew.rs:9"])
  When  a proof claims firstPlace(["", "src/loans.rs:3", "src/renew.rs:9"]) gives "src/renew.rs:9"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: with no name asked about, there is no question</summary>

```gherkin
@test @proved @spotNoPlace
Scenario: with no name asked about, there is no question
  Given the values written in the call
  When  it runs firstPlace(["", ""])
  Then  it gives ""
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
