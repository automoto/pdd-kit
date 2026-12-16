Status: draft

# `pdd-kit tool verus trust` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Checks a Rust crate's verification results, build differences, proof tests and reasons for trusted assumptions.
- **Entrypoints:**
  - `pdd-kit tool verus trust` → `trust`, `linkingOf`, `buildOnlyRefusal`, `takenOnTrust`, `trimmed`, `readVirForm`, `scanVirString`, `readVirEscapes`, `hexDigit`, `readVirSegment`, `readVirPathParts`, `rustSpans`, `closingBracket`, `lineOf`, `wordBefore`, `verusBlocks`, `attributeRanges`, `toStandInPoints`, `deriveListOpen`, `entryAt`, `derivedContext`, `readSpanText`, `localExpansionOf`, `keptToken`, `aroundOf`, `unmarkedAt`, `matchedInOrder`, `compiledOutCounts`, `globsOrRenames`, `useTreePaths`, `itemHeads`, `of`, `functionAudited`, `only`, `datatypeAudited`, `or`, `externalAudited`, `attributeItem`, `lineKey`, `piecesInOrder`: Checks a Rust crate's verification results, build differences, proof tests and reasons for trusted assumptions.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/verus/tools/trust.md) · [Proof strategy](../../../../../../research/packages/core/backends/verus/tools/trust.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/verus/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** The file filter limits inline reason checks, not the whole verification run. A matching trust list records assumptions rather than proving them true.

**Boundary case:** Given ledger is a crate with src/io.rs and a legacy trusted.txt covering the entire crate, I run pdd-kit tool verus trust --crate ledger --files src/io.rs --expect trusted.txt. The required outcome: the CLI exits 2, explains that the options cannot be combined and runs no verifier.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool verus trust` → [`trust`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L166), [`linkingOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L268-L275), `buildOnlyRefusal`, `takenOnTrust`, `trimmed`, `readVirForm`, `scanVirString`, `readVirEscapes`, `hexDigit`, `readVirSegment`, `readVirPathParts`, `rustSpans`, `closingBracket`, `lineOf`, `wordBefore`, `verusBlocks`, `attributeRanges`, `toStandInPoints`, `deriveListOpen`, `entryAt`, `derivedContext`, `readSpanText`, `localExpansionOf`, `keptToken`, `aroundOf`, `unmarkedAt`, `matchedInOrder`, `compiledOutCounts`, `globsOrRenames`, `useTreePaths`, `itemHeads`, `of`, `functionAudited`, `only`, `datatypeAudited`, `or`, `externalAudited`, `attributeItem`, `lineKey`, `piecesInOrder`

- **Description:** Checks a Rust crate's verification results, build differences, proof tests and reasons for trusted assumptions.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`attribute-rules.ts:268-275`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L268-L275)

```typescript
export function linkingOf(text: string): Linking {
  // An attribute that names one of the six linking attributes as a whole word, or can't be read, is never classed as none
  //@ ensures \result.how === "none" ==> plainPrefix(text, text.length).indexOf("$") < 0 && forall(j: nat, j < plainPrefix(text, text.length).length ==> linkingNameAt(plainPrefix(text, text.length), j) === "")
  // Note: what is listed, and why.
  //@ ensures \result.how === "unread" <==> (plainPrefix(text, text.length).indexOf("$") >= 0 || !pathFrom(plainPrefix(text, text.length), 0, 0))
  //@ ensures \result.how === "none" || \result.how === "unread" || \result.how === "applied" || \result.how === "conditional"
  //@ ensures (\result.how === "applied" || \result.how === "conditional") ==> \result.name !== "" && exists(j: nat, j < plainPrefix(text, text.length).length && linkingNameAt(plainPrefix(text, text.length), j) === \result.name)
  //@ ensures \result.how === "applied" <==> (\result.how !== "unread" && \result.name !== "" && appliedFrom(plainPrefix(text, text.length), 0, 0, \result.name))
```

[`attribute-rules.ts:841-847`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L841-L847)

```typescript
export function buildOnlyRefusal(payload: string, path: string, onItem: boolean): string {
  // A build-only attribute that is rustc's own, names several attributes or none, or isn't on an item is refused
  //@ ensures \result === "" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && onItem)
  // Note: which refusal it is.
  //@ ensures \result === "several" <==> (exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) || payload === "" || path === "")
  //@ ensures \result === "builtin" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && isBuiltinAttribute(path))
  //@ ensures \result === "statement" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && !onItem)
```

[`attribute-rules.ts:890-893`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L890-L893)

```typescript
export function takenOnTrust(refusal: string, comments: string[], names: string[]): boolean {
  //@ type k nat
  // A build-only attribute is taken on trust only when it isn't refused and one TRUSTED comment on its item names it
  //@ ensures \result <==> (refusal === "" && exists(c: nat, c < comments.length && forall(j: nat, j < names.length ==> exists(i: nat, i <= comments[c].length && wordAt(comments[c], i, names[j])))))
```

[`attribute-rules.ts:332-337`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L332-L337)

```typescript
//@ pure
export function trimmed(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === trimmed(text)
  return text.slice(leadingEnd(text, 0), trailingEnd(text, text.length));
}
```

[`vir-rules.ts:384-420`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L384-L420)

```typescript
export function readVirForm(text: string, start: number): VirFormScan {
  //@ type start nat
  //@ type at nat
  //@ type depth nat
  //@ type where nat
  //@ type bad nat
  //@ requires start <= text.length
  //@ ensures start <= \result.next && \result.next <= text.length
  //@ ensures \result.starts.length === \result.kinds.length && \result.ends.length === \result.kinds.length && \result.depths.length === \result.kinds.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char" || \result.problem === "unclosed"
  //@ ensures \result.problem === "" && \result.kinds.length === 0 ==> \result.next === text.length && forall(p: nat, start <= p && p < text.length ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k < \result.kinds.length ==> start <= \result.starts[k] && \result.starts[k] < \result.ends[k] && \result.ends[k] <= \result.next)
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, start <= p && p < \result.starts[0] ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, \result.ends[\result.kinds.length - 1] <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length === 0 ==> forall(p: nat, start <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.ends[k] <= \result.starts[k + 1] && forall(p: nat, \result.ends[k] <= p && p < \result.starts[k + 1] ==> isVirBlank(text.slice(p, p + 1))))
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.next === \result.ends[\result.kinds.length - 1]
  // Every form the VIR reader reads with no problem spans balanced parentheses: it closes each list it opens, closes none it didn't, and holds only blanks between its tokens.
  //@ ensures \result.kinds.length > 0 ==> \result.kinds[0] !== ")" && (\result.kinds[0] === "(" ==> \result.depths[0] === 1) && (\result.kinds[0] !== "(" ==> \result.depths[0] === 0)
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> (\result.kinds[k + 1] === "(" ==> \result.depths[k + 1] === \result.depths[k] + 1) && (\result.kinds[k + 1] === ")" ==> \result.depths[k + 1] + 1 === \result.depths[k]) && ((\result.kinds[k + 1] === "atom" || \result.kinds[k + 1] === "str") ==> \result.depths[k + 1] === \result.depths[k]))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.depths[k] > 0)
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.depths[\result.kinds.length - 1] === 0
  //@ ensures \result.problem === "unclosed" ==> \result.next === text.length && \result.kinds.length > 0 && \result.depths[\result.kinds.length - 1] > 0
  // The VIR reader refuses a form where it stops reading: at a ) closing no list, at a string's first character Verus writes escaped or at its missing end, and at an atom's first character no atom holds.
  //@ ensures \result.problem === "unbalanced" ==> \result.kinds.length === 0 && start <= \result.at && \result.at < text.length && text.slice(\result.at, \result.at + 1) === ")" && forall(p: nat, start <= p && p < \result.at ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.problem === "string-char" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && \result.bad === stringStop(text, \result.at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && stringStop(text, \result.at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> \result.at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(\result.at, \result.at + 1)) && text.slice(\result.at, \result.at + 1) !== "(" && text.slice(\result.at, \result.at + 1) !== ")" && text.slice(\result.at, \result.at + 1) !== "\"" && forall(p: nat, \result.at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === \result.at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem !== "" && \result.problem !== "unclosed" ==> \result.next === \result.at
  //@ ensures forall(k: nat, k < \result.kinds.length ==> \result.kinds[k] === "(" || \result.kinds[k] === ")" || \result.kinds[k] === "atom" || \result.kinds[k] === "str")
  //@ ensures forall(k: nat, k < \result.kinds.length && (\result.kinds[k] === "(" || \result.kinds[k] === ")") ==> \result.ends[k] === \result.starts[k] + 1 && text.slice(\result.starts[k], \result.ends[k]) === \result.kinds[k])
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "str" ==> text.slice(\result.starts[k], \result.starts[k] + 1) === "\"" && forall(p: nat, p === \result.starts[k] + 1 ==> \result.ends[k] === stringStop(text, p, false) + 1) && \result.ends[k] <= text.length && text.slice(\result.ends[k] - 1, \result.ends[k]) === "\"")
  // Every atom the VIR reader reads is a whole run of the log's characters with no blank, parenthesis, quote or control character in it, read back exactly as the log wrote it.
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> forall(p: nat, \result.starts[k] <= p && p < \result.ends[k] ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))))
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> \result.ends[k] === text.length || endsAtom(text.slice(\result.ends[k], \result.ends[k] + 1)))
  //@ ensures \result.problem === "" || \result.problem === "unclosed" ==> \result.at === 0
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
```

[`vir-rules.ts:122-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L122-L129)

```typescript
export function scanVirString(text: string, open: number): VirStringScan {
  //@ type open nat
  //@ type at nat
  //@ requires open < text.length && text.slice(open, open + 1) === "\""
  // Reading a string stops at the first quote no backslash escapes, at the first character no backslash escapes that isn't printable ASCII, or at the text's end, and says which of the three it stopped at.
  //@ ensures \result.close === stringStop(text, open + 1, false)
  //@ ensures \result.closed <==> (\result.close < text.length && text.slice(\result.close, \result.close + 1) === "\"")
  //@ ensures \result.printable <==> (\result.close === text.length || isPrintable(text.slice(\result.close, \result.close + 1)))
```

[`vir-rules.ts:229-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L229-L237)

```typescript
export function readVirEscapes(raw: string): VirEscapes {
  //@ type at nat
  //@ type close nat
  // A string with no backslash reads back as exactly its text.
  //@ ensures \result.ok ==> \result.texts.length === \result.codes.length + 1
  //@ ensures \result.ok ==> forall(k: nat, k < \result.codes.length ==> 0 <= \result.codes[k] && \result.codes[k] <= 1114111 && !(55296 <= \result.codes[k] && \result.codes[k] <= 57343))
  //@ ensures raw.indexOf("\\") < 0 ==> \result.ok && \result.texts.length === 1 && \result.texts[0] === raw && \result.codes.length === 0
  // A string's escapes read as Verus writes them: \\ is a backslash, \n a newline and \u{…} the character of that hexadecimal code, and a string with any other escape is refused.
  //@ ensures \result === escapesFrom(raw, 0, "", [], [])
```

[`vir-rules.ts:164-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L164-L170)

```typescript
export function hexDigit(c: string): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === hexDigit(c)
  //@ ensures 0 <= \result && \result <= 16
  //@ ensures \result < 16 <==> (c.length === 1 && ("0123456789abcdef".indexOf(c) >= 0 || "0123456789ABCDEF".indexOf(c) >= 0))
  // A hexadecimal digit's value is its place among 0 to 9 and then a to f, or A to F.
  //@ ensures \result < 16 ==> "0123456789abcdef".slice(\result, \result + 1) === c || "0123456789ABCDEF".slice(\result, \result + 1) === c
```

[`vir-rules.ts:569-588`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L569-L588)

```typescript
export function readVirSegment(segment: string): VirSegmentRead {
  //@ ensures \result.kind === "name" || \result.kind === "unnamed" || \result.kind === "bad"
  // A segment of a VIR path reads back as written: its mark, disambiguator and name rejoin to its text, and a text that starts with a mark is read as that mark's shape or refused, never as a plain name.
  //@ ensures \result.kind === "name" && \result.type && \result.digits === "" ==> segment === "t%" + \result.name
  //@ ensures \result.kind === "name" && \result.digits !== "" ==> segment === (\result.type ? "tdis%" : "vdis%") + \result.digits + "%" + \result.name
  //@ ensures \result.kind === "name" && !\result.type && \result.digits === "" ==> segment === \result.name && markOf(segment) === ""
  //@ ensures \result.kind === "unnamed" ==> \result.name === segment && markOf(segment) !== "" && markOf(segment) !== "t%" && markOf(segment) !== "tdis%" && markOf(segment) !== "vdis%"
  //@ ensures segment === "" ==> \result.kind === "bad"
  //@ ensures markOf(segment) === "" && segment !== "" ==> \result.kind === "name" && !\result.type && \result.digits === "" && \result.name === segment
  //@ ensures markOf(segment) === "t%" ==> (segment.length > 2 ==> \result.kind === "name" && \result.type && \result.digits === "" && \result.name === segment.slice(2, segment.length)) && (segment.length <= 2 ==> \result.kind === "bad")
  // A disambiguated name is its mark, then digits with no leading zero, then %, then a name that isn't empty.
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") ==> (\result.kind === "name" <==> (digitRunEnd(segment, 5) > 5 && segment.slice(5, 6) !== "0" && segment.slice(digitRunEnd(segment, 5), digitRunEnd(segment, 5) + 1) === "%" && digitRunEnd(segment, 5) + 1 < segment.length)) && \result.kind !== "unnamed"
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") && \result.kind === "name" ==> (\result.type <==> markOf(segment) === "tdis%") && \result.digits === segment.slice(5, digitRunEnd(segment, 5)) && \result.name === segment.slice(digitRunEnd(segment, 5) + 1, segment.length)
  // A segment with no name is ctor% with digits that have no leading zero, or none, or another mark with digits after it, and nothing else.
  //@ ensures markOf(segment) === "ctor%" ==> (\result.kind === "unnamed" <==> (segment.slice(5, 6) !== "0" && digitRunEnd(segment, 5) === segment.length)) && \result.kind !== "name"
  //@ ensures isNumberedMark(markOf(segment)) ==> (\result.kind === "unnamed" <==> (segment.length > markOf(segment).length && digitRunEnd(segment, markOf(segment).length) === segment.length)) && \result.kind !== "name"
  //@ ensures \result.kind === "unnamed" ==> (\result.foreign <==> markOf(segment) === "foreign_mod%")
  // A segment that isn't a name has no namespace and no disambiguator and keeps its text, and only a foreign block's is foreign.
  //@ ensures \result.kind !== "unnamed" ==> !\result.foreign
  //@ ensures \result.kind !== "name" ==> !\result.type && \result.digits === "" && \result.name === segment
```

[`vir-rules.ts:668-676`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L668-L676)

```typescript
export function readVirPathParts(text: string): VirPathParts {
  //@ ensures \result.crate <==> text.indexOf("::") > 0
  //@ ensures \result.crate ==> \result.krate === text.slice(0, text.indexOf("::"))
  //@ ensures \result.crate ==> (\result.segments.length === 0 <==> text.indexOf("::") + 2 === text.length)
  //@ ensures \result.crate && \result.segments.length > 0 ==> \result.segments === segmentsFrom(text.slice(text.indexOf("::") + 2, text.length), 0, 0, [])
  // A VIR path reads back as written: its crate, the text before its first ::, and its segments rejoin to it.
  //@ ensures \result.crate && \result.segments.length === 0 ==> text === \result.krate + "::"
  //@ ensures \result.crate && \result.segments.length > 0 ==> text === \result.krate + "::" + joinSegments(\result.segments, \result.segments.length)
  //@ ensures !\result.crate ==> \result.krate === "" && \result.segments.length === 0
```

[`rust-text-rules.ts:368-380`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L368-L380)

```typescript
export function rustSpans(chars: string[]): RustSpan[] {
  //@ type at nat
  //@ type line nat
  // The Rust lexing rule gives its comments and literals in order, each inside the source and none overlapping the next
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < \result[k].end && \result[k].end <= chars.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].end <= \result[k + 1].start)
  // The Rust lexing rule leaves no quote, comment opener or char literal outside the comments and literals it finds
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> startsNothing(chars, i))
  // Each comment and literal the Rust lexing rule finds is the one the lexing rule reads where it starts, and it leaves as code only the points where none starts
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> spanRule(chars, i).end === i)
  //@ ensures forall(k: nat, k < \result.length ==> spanRule(chars, \result[k].start).end === \result[k].end && spanRule(chars, \result[k].start).comment === \result[k].comment && spanRule(chars, \result[k].start).lineComment === \result[k].lineComment)
  // Each comment and literal's line is one more than the number of newlines before it
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].line === 1 + newlinesBefore(chars, \result[k].start))
```

[`rust-text-rules.ts:438-444`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L438-L444)

```typescript
export function closingBracket(code: string, open: number): Offset {
  //@ type open nat
  //@ type at nat
  // The bracket rule ends just past the first closing bracket at which the brackets from the opening one balance, or at the code's end when none does
  //@ ensures \result === code.length || open < \result && \result <= code.length && closesBracket(code.slice(\result - 1, \result)) && bracketDepth(code, open, \result) === 0
  //@ ensures forall(m: nat, open < m && m <= code.length && m < \result && closesBracket(code.slice(m - 1, m)) ==> bracketDepth(code, open, m) !== 0)
  //@ ensures \result === closeRule(code, open, open)
```

[`rust-text-rules.ts:478-483`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L478-L483)

```typescript
export function lineOf(text: string, at: number): Offset {
  //@ type at nat
  //@ type index nat
  //@ type line nat
  // The line rule gives an offset's line as one more than the number of newlines before it
  //@ ensures \result === 1 + newlinesBeforeText(text, at)
```

[`rust-text-rules.ts:497-502`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L497-L502)

```typescript
export function wordBefore(code: string, stop: number): string {
  //@ type stop nat
  //@ type start nat
  //@ requires stop <= code.length
  // The word rule reads back from an offset over ASCII letters, digits and underscores, and stops before the first character that isn't one
  //@ ensures exists(s: nat, s <= stop && \result === code.slice(s, stop) && forall(j: nat, s <= j && j < stop ==> isAsciiWordChar(code.slice(j, j + 1))) && (s === 0 || !isAsciiWordChar(code.slice(s - 1, s))))
```

[`rust-text-rules.ts:602-608`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L602-L608)

```typescript
export function verusBlocks(code: string): CodeRange[] {
  //@ type i nat
  // The verus block rule gives, in order, each verus! macro body that no earlier one holds, from its brace to the bracket that closes it, and every other such body lies inside one it gives
  //@ ensures forall(k: nat, k < \result.length ==> exists(n: nat, n < code.length && verusOpenRule(code, n) > 0 && verusOpenRule(code, n) === \result[k].start) && \result[k].end === closeRule(code, \result[k].start, \result[k].start))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].start < \result[k + 1].start)
  //@ ensures forall(k: nat, forall(j: nat, j < k && k < \result.length ==> !(\result[j].start <= \result[k].start && \result[k].start < \result[j].end)))
  //@ ensures forall(n: nat, n < code.length && verusOpenRule(code, n) > 0 ==> exists(k: nat, k < \result.length && \result[k].start <= verusOpenRule(code, n) && verusOpenRule(code, n) < \result[k].end))
```

[`rust-text-rules.ts:635-640`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L635-L640)

```typescript
export function attributeRanges(code: string): AttributeRange[] {
  //@ type i nat
  // The attribute rule gives every attribute of masked code in order, each from its hash to the bracket that closes its own, and nothing else
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < code.length && \result[k].open === attributeOpenRule(code, \result[k].start) && \result[k].open > 0 && \result[k].end === closeRule(code, \result[k].open, \result[k].open))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].start < \result[k + 1].start)
  //@ ensures forall(n: nat, n < code.length && attributeOpenRule(code, n) > 0 ==> exists(k: nat, k < \result.length && \result[k].start === n))
```

[`ascii-rules.ts:266-274`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L266-L274)

```typescript
export function toStandInPoints(text: string[], masked: boolean[], startChars: string[], partChars: string[], names: string[][], index: Map<string, number>, standIns: string[][]): string[] {
  //@ type i nat
  //@ type e nat
  //@ type j nat
  //@ requires forall(m: nat, m < names.length ==> index.has(names[m].join("")) && index.get(names[m].join("")) === m)
  // The stand-in rule replaces each identifier of the code that is one of the names by that name's stand-in, and keeps every other code point as it is
  //@ ensures \result === standInFrom(text, masked, startChars, partChars, names, standIns, 0, 0)
  // Reading stand-ins back gives the original text when the stand-ins are distinct, nowhere in it and made of identifier code points, and no identifier code point touches a replaced identifier
  //@ ensures names.length === standIns.length && forall(c: nat, c < startChars.length ==> partChars.includes(startChars[c])) && forall(m: nat, m < standIns.length ==> standIns[m].length > 0 && forall(j: nat, j < standIns[m].length ==> partChars.includes(standIns[m][j]))) && forall(m: nat, forall(l: nat, m < l && l < standIns.length ==> !samePointsFrom(standIns[m], standIns[l], 0))) && forall(m: nat, forall(p: nat, m < standIns.length && p <= text.length ==> !occursFrom(text, standIns[m], p, 0))) && forall(s: nat, s < text.length && identifierAt(text, masked, startChars, partChars, 0, false, s) && entryFrom(names, text.slice(s, partEnd(text, masked, partChars, s + 1)), 0) < names.length ==> (s === 0 || !identifierPointAt(text, partChars, s - 1)) && !identifierPointAt(text, partChars, partEnd(text, masked, partChars, s + 1))) ==> readBackFrom(\result, partChars, names, standIns, 0) === text
```

[`derive-rules.ts:105-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L105-L109)

```typescript
export function deriveListOpen(text: string, at: number): number {
  //@ type at nat
  // A derive's list opens at the ( right after the word derive and any spaces, where no letter, digit or _ touches the word
  //@ ensures deriveWordAt(text, at) && text.slice(spacesEnd(text, at + 6), spacesEnd(text, at + 6) + 1) === "(" ==> \result === spacesEnd(text, at + 6)
  //@ ensures !(deriveWordAt(text, at) && text.slice(spacesEnd(text, at + 6), spacesEnd(text, at + 6) + 1) === "(") ==> \result === 0 - 1
```

[`derive-rules.ts:168-180`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L168-L180)

```typescript
export function entryAt(text: string, from: number, to: number): EntryRead {
  //@ type from nat
  //@ type to nat
  //@ type pos nat
  //@ type start nat
  //@ type back nat
  //@ type i nat
  //@ requires from <= to
  // A derive's entry is its path with the spaces left out, the piece of it after its last ::, and where its first and last characters that aren't spaces are
  //@ ensures \result.path === withoutSpaces(text, from, to)
  //@ ensures \result.name === \result.path.slice(lastPieceFrom(\result.path, 0, 0), \result.path.length)
  //@ ensures \result.start === firstNonSpace(text, from, to)
  //@ ensures \result.end === spacesStart(text, from, to)
```

[`derive-rules.ts:324-328`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L324-L328)

```typescript
export function derivedContext(attributes: string): string {
  //@ type pos nat
  // An impl's derive is read from the context's digits after the first automatically_derived its attributes write as automatically_derived /* n#c */ ], c
  //@ ensures \result !== "" ==> exists(i: nat, i < attributes.length && derivedContextAt(attributes, i) === \result && forall(j: nat, j < i ==> derivedContextAt(attributes, j) === ""))
  //@ ensures \result === "" ==> forall(j: nat, j < attributes.length ==> derivedContextAt(attributes, j) === "")
```

[`derive-rules.ts:404-410`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L404-L410)

```typescript
export function readSpanText(text: string): SpanRead {
  //@ type n nat
  // A span reads exactly when the text is file:line:column: line:column (#context) with each number and the context digits and the file one line, and then reads as those
  //@ ensures \result.ok ==> text === \result.file + ":" + \result.fromLine + ":" + \result.fromColumn + ": " + \result.toLine + ":" + \result.toColumn + " (#" + \result.context + ")"
  //@ ensures \result.ok ==> allDigits(\result.fromLine) && allDigits(\result.fromColumn) && allDigits(\result.toLine) && allDigits(\result.toColumn) && allDigits(\result.context)
  //@ ensures \result.ok ==> \result.file.length > 0 && forall(k: nat, k < \result.file.length ==> !isLineEnd(\result.file.slice(k, k + 1)))
  //@ ensures forall(file: string, forall(a: string, forall(b: string, forall(c: string, forall(d: string, forall(x: string, text === file + ":" + a + ":" + b + ": " + c + ":" + d + " (#" + x + ")" && file.length > 0 && forall(k: nat, k < file.length ==> !isLineEnd(file.slice(k, k + 1))) && allDigits(a) && allDigits(b) && allDigits(c) && allDigits(d) && allDigits(x) ==> \result.ok && \result.file === file && \result.fromLine === a && \result.fromColumn === b && \result.toLine === c && \result.toColumn === d && \result.context === x))))))
```

[`derive-rules.ts:429-432`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L429-L432)

```typescript
export function localExpansionOf(text: string): string {
  //@ type n nat
  // A local expansion's number is read only from crate0::{{expn digits }}, as those digits, and any other id reads as none
  //@ ensures \result === (text.length > 16 && text.slice(0, 14) === "crate0::{{expn" && text.slice(text.length - 2, text.length) === "}}" && allDigits(text.slice(14, text.length - 2)) ? text.slice(14, text.length - 2) : "")
```

[`derive-rules.ts:442-445`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L442-L445)

```typescript
export function keptToken(tokens: string[], i: number): boolean {
  //@ type i nat
  // An expansion is compared token by token, leaving out only a comma right before a closing brace
  //@ ensures \result === !(tokens[i] === "," && i + 1 < tokens.length && tokens[i + 1] === "}")
```

[`derive-rules.ts:521-530`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L521-L530)

```typescript
export function aroundOf(starts: number[], ends: number[], differs: boolean[], furthest: number[], start: number, end: number): number {
  //@ requires ends.length === starts.length && differs.length === starts.length && furthest.length === starts.length
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  //@ requires forall(k: nat, k < starts.length ==> furthest[k] >= 0 - 1 && furthest[k] <= k)
  //@ requires forall(k: nat, k < starts.length && furthest[k] >= 0 ==> differs[furthest[k]])
  //@ requires forall(k: nat, forall(j: nat, j <= k && k < starts.length && differs[j] ==> furthest[k] >= 0 && ends[j] <= ends[furthest[k]]))
  // A place lies around a stretch exactly when one that differs starts at or before the stretch's start and ends at or after its end
  //@ ensures \result >= 0 - 1
  //@ ensures \result >= 0 ==> \result < starts.length && differs[\result] && starts[\result] <= start && ends[\result] >= end
  //@ ensures \result < 0 ==> forall(j: nat, j < starts.length && differs[j] && starts[j] <= start ==> ends[j] < end)
```

[`derive-rules.ts:577-584`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L577-L584)

```typescript
export function unmarkedAt(ats: number[], lengths: number[], starts: number[], offset: number): Unmarked {
  //@ requires lengths.length === ats.length && starts.length === ats.length
  //@ requires forall(k: nat, k < ats.length ==> starts[k] === ats[k] + lengthsBefore(lengths, k))
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  // An offset in a marked text reads back as itself less the lengths of the marks that start at or before it, or as none when it is inside the last of them
  //@ ensures \result.inside === (countAtOrBefore(starts, offset, starts.length) > 0 && offset < starts[countAtOrBefore(starts, offset, starts.length) - 1] + lengths[countAtOrBefore(starts, offset, starts.length) - 1])
  //@ ensures !\result.inside ==> forall(c: nat, c === countAtOrBefore(starts, offset, starts.length) ==> \result.offset === offset - lengthsBefore(lengths, c))
  //@ ensures countAtOrBefore(starts, offset, starts.length) <= starts.length
```

[`expand-rules.ts:58-63`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L58-L63)

```typescript
export function matchedInOrder(plain: string[], verifier: string[]): boolean[] {
  //@ type k nat
  //@ type i nat
  // A verifier item counts as the build's only while the build has more of its key than the verifier's items before it
  //@ ensures \result.length === verifier.length
  //@ ensures forall(i: nat, i < verifier.length ==> (\result[i] <==> countIn(verifier, verifier[i], i) < countIn(plain, verifier[i], plain.length)))
```

[`expand-rules.ts:98-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L98-L103)

```typescript
export function compiledOutCounts(plain: string[], verifier: string[]): number[] {
  //@ type k nat
  //@ type i nat
  // Each key the build compiles is reported compiled out as many times as the build has more items of it than the verifier
  //@ ensures \result.length === plain.length
  //@ ensures forall(i: nat, i < plain.length ==> \result[i] === (countIn(plain, plain[i], i) === 0 ? Math.max(0, countIn(plain, plain[i], plain.length) - countIn(verifier, plain[i], verifier.length)) : 0))
```

[`expand-rules.ts:199-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L199-L202)

```typescript
export function globsOrRenames(use: string, name: string): boolean {
  //@ type j nat
  // A use globs or renames a name exactly when, after no word character, the name is followed by ::* or by ' as ' and no path
  //@ ensures \result <==> exists(j: nat, j < use.length && globOrRenameAt(use, j, name))
```

[`expand-rules.ts:292-299`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L292-L299)

```typescript
export function useTreePaths(tree: string): string[] {
  //@ type i nat
  // A use tree yields one path for each name it ends at a comma, a closing brace or its end
  //@ ensures \result.length === leavesFrom(tree, 0, 0, "")
  // Note: each path is one path, never a tree.
  //@ ensures forall(p: nat, p < \result.length ==> !holdsBraceOrComma(\result[p]))
  // Note: the reading that runs.
  //@ ensures \result === pathsFrom(tree, 0, [""], "")
```

[`expand-rules.ts:653-659`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L653-L659)

```typescript
export function itemHeads(code: string): Offset[] {
  //@ type at nat
  // Every head it reports starts an identifier at an item's place, each after the one before it
  //@ ensures forall(p: nat, p < \result.length ==> \result[p] < code.length && isNameStart(code.slice(\result[p], \result[p] + 1)) && itemPlace(code, \result[p]))
  //@ ensures forall(p: nat, p + 1 < \result.length ==> \result[p] < \result[p + 1])
  // Note: the reading that runs.
  //@ ensures \result === headsFrom(code, 0)
```

[`trust-list-rules.ts:29-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L29-L35)

```typescript
/**
 * Whether a function of the log is audited, from the module that owns it (`owner`): not vstd's, and in the audited crate when the
 * account names one (`named`, with its name in `crate`).
 */
export function functionAudited(owner: string, crate: string, named: boolean): boolean {
  // The trust account audits a function only when vstd doesn't own it and, when the account names a crate, the function's own crate is that one
  //@ ensures \result <==> (!(owner === "vstd" || owner.slice(0, 6) === "vstd::") && (!named || crateOf(owner) === crate))
```

[`trust-list-rules.ts:39-42`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L39-L42)

```typescript
/** Whether a datatype of the log is audited, from the module that owns it (`owner`): not vstd's or the toolchain's, and in the audited crate when the account names one. */
export function datatypeAudited(owner: string, crate: string, named: boolean): boolean {
  // The trust account audits a type only when neither vstd nor the standard library owns it and, when the account names a crate, the type's own crate is that one
  //@ ensures \result <==> (!(owner === "vstd" || owner.slice(0, 6) === "vstd::") && !isToolchainCrate(crateOf(owner)) && (!named || crateOf(owner) === crate))
```

[`trust-list-rules.ts:46-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L46-L52)

```typescript
/**
 * Whether a function or type the log lists as ignored by Verus is audited: not the toolchain's, not also declared to
 * Verus (`declared`: the log holds it as a function or a datatype too), and in the audited crate when the account names one.
 */
export function externalAudited(path: string, declared: boolean, crate: string, named: boolean): boolean {
  // The trust account audits code Verus ignores only when the standard library and vstd don't own it, Verus doesn't also declare it, and, when the account names a crate, it is in that crate
  //@ ensures \result <==> (!isToolchainCrate(crateOf(path)) && !declared && (!named || crateOf(path) === crate))
```

[`trust-list-rules.ts:110-118`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L110-L118)

```typescript
/**
 * What a `FunctionAttrs` field `flag`, which Verus printed as `value`, adds to the account: its trust item's id,
 * `unknown-attribute` for one this audit can't judge, or "" for nothing. `bodyless` is {@link bodylessSpec} of the function.
 */
export function attributeItem(flag: string, value: string, bodyless: boolean): string {
  // The trust account adds an item for every attribute Verus prints true that isn't proof strategy, and for every value it doesn't know, so no attribute is passed over unread
  //@ ensures \result === "" <==> (value === "false" || (value === "true" ? isBenignAttribute(flag) || (flag === "is_external_body" && bodyless) : isStructuralAttribute(flag) || isBenignAttribute(flag) || trustFlagId(flag) !== ""))
  //@ ensures value === "true" && trustFlagId(flag) !== "" && !(flag === "is_external_body" && bodyless) ==> \result === trustFlagId(flag)
  //@ ensures \result !== "" && \result !== trustFlagId(flag) ==> \result === "unknown-attribute"
```

[`trust-list-rules.ts:172-176`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L172-L176)

```typescript
/** The key a line of a trust list names: its words, without its comment, joined by single spaces, or "" for a line that names nothing. */
export function lineKey(line: string): string {
  //@ type i nat
  // A trust list line names the words left once its comment is taken off, joined by single spaces, so spacing and comments never change which piece it names
  //@ ensures \result === keyFrom(line, 0, false, false, false, "")
```

[`trust-list-rules.ts:222-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L222-L237)

```typescript
/**
 * The pieces of `items` in the order they take lines of the list: each trusted piece, then each piece of code Verus
 * ignores, in the account's order and each identity once. An assumption is never a piece.
 */
export function piecesInOrder(items: ReportedItem[]): Piece[] {
  //@ type i nat
  //@ type j nat
  // Every reported piece other than an assumption is offered to the list once, and every trusted piece is offered before any code Verus ignores, so trusted pieces take lines first
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored ==> \result[b].ignored))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].identity !== \result[b].identity))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption && !items[m].ignored ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path && !\result[p].ignored))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && \result[p].identity === items[m].id + " " + items[m].path && \result[p].key === items[m].id + " " + items[m].name && \result[p].ignored === items[m].ignored))
  // Within the trusted pieces and within the code Verus ignores, each piece is offered in the order the account first reports it, and keyed by that first report
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored === \result[b].ignored ==> forall(n: nat, n < items.length && !items[n].assumption && items[n].id + " " + items[n].path === \result[b].identity && items[n].ignored === \result[b].ignored ==> exists(m: nat, m < n && !items[m].assumption && items[m].id + " " + items[m].path === \result[a].identity && items[m].ignored === \result[a].ignored))))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && items[m].id + " " + items[m].path === \result[p].identity && items[m].ignored === \result[p].ignored && \result[p].key === items[m].id + " " + items[m].name && forall(n: nat, n < m ==> !(!items[n].assumption && items[n].id + " " + items[n].path === \result[p].identity && items[n].ignored === \result[p].ignored))))
```

</details>

### Invariants

<details>
<summary>Combining --files with --expect exits 2 before Verus runs because a legacy trust list covers the whole crate.</summary>

```mermaid
flowchart LR
    before["ledger is a crate with src/io.rs and a legacy trusted.txt covering the entire crate"] --> call["I run pdd-kit tool verus trust --crate ledger --files src/io.rs --expect trusted.txt"] --> result["the CLI exits 2, explains that the options cannot be combined and runs no verifier"]
```

**Caption:** Combining --files with --expect exits 2 before Verus runs because a legacy trust list covers the whole crate.

**Tests**

<details>
<summary>Scenario: the CLI exits 2, explains that the options cannot be combined and runs no verifier</summary>

```gherkin
@integration @planned
Scenario: the CLI exits 2, explains that the options cannot be combined and runs no verifier
  Given ledger is a crate with src/io.rs and a legacy trusted.txt covering the entire crate
  When I run pdd-kit tool verus trust --crate ledger --files src/io.rs --expect trusted.txt
  Then the CLI exits 2, explains that the options cannot be combined and runs no verifier
```

</details>

</details>

<details>
<summary>An attribute that names one of the six linking attributes as a whole word, or can't be read, is never classed as none</summary>

```mermaid
flowchart LR
  A["r#used"] --> AP["applied"]
  B["unsafe(used)"] --> AP
  C["cfg_attr(a,used)"] --> CO["conditional"]
  D["$a"] --> UR["unread"]
  E["unused"] --> NO["none"]
```

**Caption:** linkingOf classes r#used and unsafe(used) as applied, cfg_attr(a,used) as conditional and the macro variable $a as unread; only unused, which names no linking attribute as a whole word, is none.

**Formal spec**

[`attribute-rules.ts:268-275`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L268-L275)

```typescript
export function linkingOf(text: string): Linking {
  // An attribute that names one of the six linking attributes as a whole word, or can't be read, is never classed as none
  //@ ensures \result.how === "none" ==> plainPrefix(text, text.length).indexOf("$") < 0 && forall(j: nat, j < plainPrefix(text, text.length).length ==> linkingNameAt(plainPrefix(text, text.length), j) === "")
  // Note: what is listed, and why.
  //@ ensures \result.how === "unread" <==> (plainPrefix(text, text.length).indexOf("$") >= 0 || !pathFrom(plainPrefix(text, text.length), 0, 0))
  //@ ensures \result.how === "none" || \result.how === "unread" || \result.how === "applied" || \result.how === "conditional"
  //@ ensures (\result.how === "applied" || \result.how === "conditional") ==> \result.name !== "" && exists(j: nat, j < plainPrefix(text, text.length).length && linkingNameAt(plainPrefix(text, text.length), j) === \result.name)
  //@ ensures \result.how === "applied" <==> (\result.how !== "unread" && \result.name !== "" && appliedFrom(plainPrefix(text, text.length), 0, 0, \result.name))
```

[`attribute-rules.ts:56-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L56-L62)

```typescript
//@ pure
export function plainPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  return plainPrefix(text, n - 1) + (keptAt(text, n - 1) ? text.slice(n - 1, n) : "");
}
```

[`attribute-rules.ts:47-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L47-L53)

```typescript
//@ pure
export function keptAt(text: string, k: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === keptAt(text, k)
  //@ type k nat
  return !rawPrefixAt(text, k) && (k === 0 || !rawPrefixAt(text, k - 1));
}
```

[`attribute-rules.ts:38-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L38-L44)

```typescript
//@ pure
export function rawPrefixAt(text: string, j: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === rawPrefixAt(text, j)
  //@ type j nat
  return text.slice(j, j + 2) === "r#" && isIdentStart(text.slice(j + 2, j + 3)) && (j === 0 || !isWordChar(text.slice(j - 1, j)));
}
```

[`attribute-rules.ts:94-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L94-L106)

```typescript
//@ pure
export function linkingNameAt(text: string, i: number): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === linkingNameAt(text, i)
  //@ type i nat
  if (wordAt(text, i, "no_mangle")) return "no_mangle";
  if (wordAt(text, i, "export_name")) return "export_name";
  if (wordAt(text, i, "link_section")) return "link_section";
  if (wordAt(text, i, "global_allocator")) return "global_allocator";
  if (wordAt(text, i, "panic_handler")) return "panic_handler";
  if (wordAt(text, i, "used")) return "used";
  return "";
}
```

[`attribute-rules.ts:82-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L82-L88)

```typescript
//@ pure
export function wordAt(text: string, i: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === wordAt(text, i, name)
  //@ type i nat
  return text.slice(i, i + name.length) === name && (i === 0 || !isWordChar(text.slice(i - 1, i))) && !isWordChar(text.slice(i + name.length, i + name.length + 1));
}
```

[`attribute-rules.ts:132-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L132-L150)

```typescript
//@ pure
export function pathFrom(text: string, i: number, state: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === pathFrom(text, i, state)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return state === 2 || state === 3;
  const c = text.slice(i, i + 1);
  if (state === 0 || state === 1) {
    if (isSpaceChar(c)) return pathFrom(text, i + 1, state);
    if (state === 0 && text.slice(i, i + 2) === "::") return pathFrom(text, i + 2, 1);
    if (isIdentStart(c)) return pathFrom(text, i + 1, 2);
    return false;
  }
  if (state === 2 && isWordChar(c)) return pathFrom(text, i + 1, 2);
  if (isSpaceChar(c)) return pathFrom(text, i + 1, 3);
  if (text.slice(i, i + 2) === "::") return pathFrom(text, i + 2, 1);
  return c === "=" || c === "(" || c === "[" || c === "{";
}
```

[`attribute-rules.ts:203-214`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L203-L214)

```typescript
//@ pure
export function appliedFrom(text: string, i: number, state: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === appliedFrom(text, i, state, name)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return false;
  if (isSpaceChar(text.slice(i, i + 1))) return appliedFrom(text, i + 1, state, name);
  if (state === 1) return text.slice(i, i + 1) === "(" && appliedFrom(text, i + 1, 2, name);
  if (wordAt(text, i, name)) return true;
  return state === 0 && text.slice(i, i + 6) === "unsafe" && appliedFrom(text, i + 6, 1, name);
}
```

[`attribute-rules.ts:13-18`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L13-L18)

```typescript
//@ pure
export function isWordChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isWordChar(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_";
}
```

[`attribute-rules.ts:21-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L21-L26)

```typescript
//@ pure
export function isIdentStart(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isIdentStart(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
}
```

[`attribute-rules.ts:29-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L29-L35)

```typescript
//@ pure
export function isSpaceChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isSpaceChar(c)
  return c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === "\u00a0" || c === "\u1680" ||
    (c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
```

**Tests**

<details>
<summary>Scenario: rustc reads a raw identifier by its plain name</summary>

```gherkin
@test @proved @spotRawIdentifierPlain
Scenario: rustc reads a raw identifier by its plain name
  Given the attribute text r#cfg(a)
  When  it is read as rustc reads its names
  Then  it reads cfg(a)
```

</details>

<details>
<summary>Scenario: an r# after a word character is no raw identifier's</summary>

```gherkin
@test @proved @spotRawAfterWordKept
Scenario: an r# after a word character is no raw identifier's
  Given the attribute text br#x
  When  it is read as rustc reads its names
  Then  it reads br#x unchanged
```

</details>

<details>
<summary>Scenario: a linking attribute written raw is the linking attribute itself</summary>

```gherkin
@test @proved @spotRawUsedApplied
Scenario: a linking attribute written raw is the linking attribute itself
  Given the attribute text r#used
  When  linkingOf reads it
  Then  it is applied
```

</details>

<details>
<summary>Scenario: a linking attribute inside unsafe(…) is the linking attribute itself</summary>

```gherkin
@test @proved @spotUnsafeUsedApplied
Scenario: a linking attribute inside unsafe(…) is the linking attribute itself
  Given the attribute text unsafe(used)
  When  linkingOf reads it
  Then  it is applied
```

</details>

<details>
<summary>Scenario: a linking attribute through cfg_attr is listed</summary>

```gherkin
@test @proved @spotCfgAttrUsedConditional
Scenario: a linking attribute through cfg_attr is listed
  Given the attribute text cfg_attr(a,used)
  When  linkingOf reads it
  Then  it is conditional
```

</details>

<details>
<summary>Scenario: an attribute a macro's variable stands for can't be read, so it is listed</summary>

```gherkin
@test @proved @spotMacroVariableUnread
Scenario: an attribute a macro's variable stands for can't be read, so it is listed
  Given the attribute text $a
  When  linkingOf reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: a longer name that holds a linking attribute's is none</summary>

```gherkin
@test @proved @spotUnusedNone
Scenario: a longer name that holds a linking attribute's is none
  Given the attribute text unused
  When  linkingOf reads it
  Then  it is none
```

</details>

<details>
<summary>Scenario: the raw identifier kept</summary>

```gherkin
@test @refuted @refuteRawIdentifierPlain
Scenario: the raw identifier kept
  Given the attribute text r#cfg(a)
  When  it is read as rustc reads its names
  Then  Lean can't prove it reads r#cfg(a)
```

</details>

<details>
<summary>Scenario: an r# after a word character dropped</summary>

```gherkin
@test @refuted @refuteRawAfterWordKept
Scenario: an r# after a word character dropped
  Given the attribute text br#x
  When  it is read as rustc reads its names
  Then  Lean can't prove it reads brx
```

</details>

<details>
<summary>Scenario: a raw identifier after a bracket is read by its plain name</summary>

```gherkin
@test @proved @spotRawAfterBracket
Scenario: a raw identifier after a bracket is read by its plain name
  Given the attribute text x(r#cfg)
  When  it is read as rustc reads its names
  Then  it reads x(cfg)
```

</details>

<details>
<summary>Scenario: a raw identifier after a bracket kept</summary>

```gherkin
@test @refuted @refuteRawAfterBracket
Scenario: a raw identifier after a bracket kept
  Given the attribute text x(r#cfg)
  When  it is read as rustc reads its names
  Then  Lean can't prove it reads x(r#cfg)
```

</details>

<details>
<summary>Scenario: a raw linking attribute missed</summary>

```gherkin
@test @refuted @refuteRawUsedApplied
Scenario: a raw linking attribute missed
  Given the attribute text r#used
  When  linkingOf reads it
  Then  Lean can't prove it is none
```

</details>

<details>
<summary>Scenario: unsafe(used) read as conditional</summary>

```gherkin
@test @refuted @refuteUnsafeUsedApplied
Scenario: unsafe(used) read as conditional
  Given the attribute text unsafe(used)
  When  linkingOf reads it
  Then  Lean can't prove it is conditional
```

</details>

<details>
<summary>Scenario: a linking attribute through cfg_attr missed</summary>

```gherkin
@test @refuted @refuteCfgAttrUsedConditional
Scenario: a linking attribute through cfg_attr missed
  Given the attribute text cfg_attr(a,used)
  When  linkingOf reads it
  Then  Lean can't prove it is none
```

</details>

<details>
<summary>Scenario: a macro's variable read as no attribute</summary>

```gherkin
@test @refuted @refuteMacroVariableUnread
Scenario: a macro's variable read as no attribute
  Given the attribute text $a
  When  linkingOf reads it
  Then  Lean can't prove it is none
```

</details>

<details>
<summary>Scenario: a longer name read as linking</summary>

```gherkin
@test @refuted @refuteUnusedNone
Scenario: a longer name read as linking
  Given the attribute text unused
  When  linkingOf reads it
  Then  Lean can't prove it is conditional
```

</details>

<details>
<summary>Scenario: each linking attribute's name, standing alone, reads as that linking attribute</summary>

```gherkin
@test @proved @spotEveryLinkingName
Scenario: each linking attribute's name, standing alone, reads as that linking attribute
  Given each of no_mangle, export_name, link_section, global_allocator, panic_handler and used
  When  linkingNameAt reads it at index 0
  Then  it is that name
```

</details>

<details>
<summary>Scenario: a linking name missed</summary>

```gherkin
@test @refuted @refuteEveryLinkingName
Scenario: a linking name missed
  Given each of the six linking attributes' names
  When  linkingNameAt reads it at index 0
  Then  Lean can't prove one of them is missed
```

</details>

<details>
<summary>Scenario: an attribute links or installs its item wherever a linking attribute's name stands in it as a whole word, or when its name can't be read</summary>

```gherkin
@integration @passed
Scenario: an attribute links or installs its item wherever a linking attribute's name stands in it as a whole word, or when its name can't be read
  Given a lib.rs with #[r#no_mangle], #[r#cfg_attr(all(), no_mangle)], #[unsafe(r#export_name = "symbol")], # [ used ], #![no_mangle] in a function body and a macro's #[$a]
  When  the trust account reads it
  Then  each needs its TRUSTED comment, and #[allow(unused_variables)] and a string don't
```

</details>

<details>
<summary>Scenario: the attribute rules agree with the regular expressions they replaced, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the attribute rules agree with the regular expressions they replaced, astral characters and lone surrogates included
  Given every text of three pieces among attribute tokens, JavaScript whitespace, an astral character, lone surrogates and both spellings of é
  When  each rule reads it
  Then  it answers as the regular expression it replaced did, and keeps every detection the rules before #169 made
```

</details>

</details>

<details>
<summary>A build-only attribute that is rustc's own, names several attributes or none, or isn't on an item is refused</summary>

```mermaid
flowchart LR
  P["path = x, path path, on an item"] --> B["builtin"]
  S["a, b, path a, on an item"] --> V["several"]
  T["x, path x, in a statement"] --> ST["statement"]
  K["x(a, b), path x, on an item"] --> OK["not refused"]
```

**Caption:** buildOnlyRefusal refuses path = x as rustc's own, a, b as naming several attributes and an attribute in a statement; the comma inside x(a, b) is in brackets, so that one is kept.

**Formal spec**

[`attribute-rules.ts:841-847`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L841-L847)

```typescript
export function buildOnlyRefusal(payload: string, path: string, onItem: boolean): string {
  // A build-only attribute that is rustc's own, names several attributes or none, or isn't on an item is refused
  //@ ensures \result === "" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && onItem)
  // Note: which refusal it is.
  //@ ensures \result === "several" <==> (exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) || payload === "" || path === "")
  //@ ensures \result === "builtin" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && isBuiltinAttribute(path))
  //@ ensures \result === "statement" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && !onItem)
```

[`attribute-rules.ts:673-684`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L673-L684)

```typescript
//@ pure
export function depthAfter(text: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === depthAfter(text, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  const c = text.slice(n - 1, n);
  if (c === "(" || c === "[" || c === "{") return depthAfter(text, n - 1) + 1;
  if (c === ")" || c === "]" || c === "}") return depthAfter(text, n - 1) - 1;
  return depthAfter(text, n - 1);
}
```

[`attribute-rules.ts:660-670`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L660-L670)

```typescript
//@ pure
export function isBuiltinAttribute(path: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isBuiltinAttribute(path)
  return path === "cfg" || path === "cfg_attr" || path === "path" || path === "test" || path === "bench" || path === "ignore" ||
    path === "should_panic" || path === "automatically_derived" || path === "macro_export" || path === "proc_macro" ||
    path === "proc_macro_derive" || path === "proc_macro_attribute" || path === "export_name" || path === "link_section" ||
    path === "no_mangle" || path === "used" || path === "link" || path === "link_name" || path === "link_ordinal" ||
    path === "repr" || path === "target_feature" || path === "global_allocator" || path === "panic_handler" ||
    path === "instruction_set" || path === "naked" || path === "unsafe";
}
```

[`attribute-rules.ts:350-358`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L350-L358)

```typescript
//@ pure
export function buildOnlyOf(text: string): BuildOnly {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === buildOnlyOf(text)
  const head = cfgAttrHeadFrom(text, 0, 0);
  const close = trailingEnd(text, text.length);
  if (head < 0 || close - 1 < head || text.slice(close - 1, close) !== ")") return { listed: false, payload: "" };
  return { listed: true, payload: trimmed(text.slice(head, close - 1)) };
}
```

[`attribute-rules.ts:290-305`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L290-L305)

```typescript
//@ pure
export function cfgAttrHeadFrom(text: string, i: number, state: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === cfgAttrHeadFrom(text, i, state)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return 0 - 1;
  if (isSpaceChar(text.slice(i, i + 1))) return cfgAttrHeadFrom(text, i + 1, state);
  if (state === 0 && text.slice(i, i + 8) === "cfg_attr") return cfgAttrHeadFrom(text, i + 8, 1);
  if ((state === 1 || state === 3) && text.slice(i, i + 1) === "(") return cfgAttrHeadFrom(text, i + 1, state + 1);
  if (state === 2 && text.slice(i, i + 3) === "not") return cfgAttrHeadFrom(text, i + 3, 3);
  if (state === 4 && text.slice(i, i + 16) === "verus_keep_ghost") return cfgAttrHeadFrom(text, i + 16, 5);
  if (state === 5 && text.slice(i, i + 1) === ")") return cfgAttrHeadFrom(text, i + 1, 6);
  if (state === 6 && text.slice(i, i + 1) === ",") return i + 1;
  return 0 - 1;
}
```

[`attribute-rules.ts:418-424`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L418-L424)

```typescript
//@ pure
export function attributePath(payload: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === attributePath(payload)
  const path = pathReadFrom(payload, 0, 0, "");
  return path.slice(preludeFrom(path, 0, 0), path.length);
}
```

[`attribute-rules.ts:366-384`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L366-L384)

```typescript
//@ pure
export function pathReadFrom(text: string, i: number, state: number, acc: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === pathReadFrom(text, i, state, acc)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return state >= 2 ? acc : "";
  const c = text.slice(i, i + 1);
  if (state === 0 && text.slice(i, i + 2) === "::") return pathReadFrom(text, i + 2, 1, "::");
  if (state <= 1) return isIdentStart(c) ? pathReadFrom(text, i + 1, 2, acc + c) : "";
  if (state === 2 && isWordChar(c)) return pathReadFrom(text, i + 1, 2, acc + c);
  if (state === 4) {
    if (isSpaceChar(c)) return pathReadFrom(text, i + 1, 4, acc);
    return isIdentStart(c) ? pathReadFrom(text, i + 1, 2, acc + "::" + c) : acc;
  }
  if (isSpaceChar(c)) return pathReadFrom(text, i + 1, 3, acc);
  if (text.slice(i, i + 2) === "::") return pathReadFrom(text, i + 2, 4, acc);
  return acc;
}
```

[`attribute-rules.ts:400-415`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L400-L415)

```typescript
//@ pure
export function preludeFrom(path: string, i: number, state: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === preludeFrom(path, i, state)
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return 0;
  if (state === 0 && path.slice(i, i + 2) === "::") return preludeFrom(path, i + 2, 1);
  if (state <= 1 && path.slice(i, i + 15) === "core::prelude::") return preludeFrom(path, i + 15, 2);
  if (state <= 1 && path.slice(i, i + 14) === "std::prelude::") return preludeFrom(path, i + 14, 2);
  if (state === 2 && path.slice(i, i + 4) === "v1::") return i + 4;
  if (state === 2 && path.slice(i, i + 5) === "rust_" && isDigit(path.slice(i + 5, i + 6))) return preludeFrom(path, i + 6, 3);
  if (state === 3 && isDigit(path.slice(i, i + 1))) return preludeFrom(path, i + 1, 3);
  if (state === 3 && path.slice(i, i + 2) === "::") return i + 2;
  return 0;
}
```

**Tests**

<details>
<summary>Scenario: the build-only head is read with spaces between its tokens, and the payload trimmed</summary>

```gherkin
@test @proved @spotBuildOnlyPayload
Scenario: the build-only head is read with spaces between its tokens, and the payload trimmed
  Given the attribute text cfg_attr( not(verus_keep_ghost) , x )
  When  buildOnlyOf reads it
  Then  the payload is x
```

</details>

<details>
<summary>Scenario: a path written by its prelude path is the attribute itself</summary>

```gherkin
@test @proved @spotPreludePath
Scenario: a path written by its prelude path is the attribute itself
  Given the payload ::std::prelude::v1::test
  When  attributePath reads it
  Then  the path is test
```

</details>

<details>
<summary>Scenario: rustc's own path attribute is refused as built in</summary>

```gherkin
@test @proved @spotPathRefused
Scenario: rustc's own path attribute is refused as built in
  Given the payload path = x with the path path, on an item
  When  buildOnlyRefusal judges it
  Then  it is builtin
```

</details>

<details>
<summary>Scenario: an attribute that names two attributes is refused</summary>

```gherkin
@test @proved @spotTwoAttributesRefused
Scenario: an attribute that names two attributes is refused
  Given the payload a, b with the path a, on an item
  When  buildOnlyRefusal judges it
  Then  it is several
```

</details>

<details>
<summary>Scenario: a comma inside brackets names one attribute only</summary>

```gherkin
@test @proved @spotBracketedCommaKept
Scenario: a comma inside brackets names one attribute only
  Given the payload x(a, b) with the path x, on an item
  When  buildOnlyRefusal judges it
  Then  it isn't refused
```

</details>

<details>
<summary>Scenario: the payload left untrimmed</summary>

```gherkin
@test @refuted @refuteBuildOnlyPayload
Scenario: the payload left untrimmed
  Given the attribute text cfg_attr( not(verus_keep_ghost) , x )
  When  buildOnlyOf reads it
  Then  Lean can't prove the payload is "x )"
```

</details>

<details>
<summary>Scenario: the prelude path kept</summary>

```gherkin
@test @refuted @refutePreludePath
Scenario: the prelude path kept
  Given the payload ::std::prelude::v1::test
  When  attributePath reads it
  Then  Lean can't prove the path is ::std::prelude::v1::test
```

</details>

<details>
<summary>Scenario: rustc's own path attribute taken on trust</summary>

```gherkin
@test @refuted @refutePathRefused
Scenario: rustc's own path attribute taken on trust
  Given the payload path = x with the path path, on an item
  When  buildOnlyRefusal judges it
  Then  Lean can't prove it isn't refused
```

</details>

<details>
<summary>Scenario: two attributes taken on trust</summary>

```gherkin
@test @refuted @refuteTwoAttributesRefused
Scenario: two attributes taken on trust
  Given the payload a, b with the path a, on an item
  When  buildOnlyRefusal judges it
  Then  Lean can't prove it isn't refused
```

</details>

<details>
<summary>Scenario: a comma in brackets read as two attributes</summary>

```gherkin
@test @refuted @refuteBracketedCommaKept
Scenario: a comma in brackets read as two attributes
  Given the payload x(a, b) with the path x, on an item
  When  buildOnlyRefusal judges it
  Then  Lean can't prove it is several
```

</details>

<details>
<summary>Scenario: each of rustc's own attributes that can drop an item, give a module another file, or change what it links as is built in</summary>

```gherkin
@test @proved @spotEveryBuiltin
Scenario: each of rustc's own attributes that can drop an item, give a module another file, or change what it links as is built in
  Given each of the 26 names, cfg, cfg_attr, path, test, … naked, unsafe
  When  isBuiltinAttribute reads it
  Then  it is built in
```

</details>

<details>
<summary>Scenario: a builtin attribute taken for a framework's</summary>

```gherkin
@test @refuted @refuteEveryBuiltin
Scenario: a builtin attribute taken for a framework's
  Given each of the 26 builtin names
  When  isBuiltinAttribute reads it
  Then  Lean can't prove one of them isn't built in
```

</details>

<details>
<summary>Scenario: the character classes' edges</summary>

```gherkin
@test @proved @spotCharacterClasses
Scenario: the character classes' edges
  Given a, z, A, Z, _, 0, 9, $, {, :, /, space, U+1680, U+2000, U+200A, U+2028, U+3000, U+FEFF and U+200B
  When  isIdentStart, isWordChar, isDigit and isSpaceChar read them
  Then  each class holds its edges and none of its neighbours
```

</details>

<details>
<summary>Scenario: a character class edge missed</summary>

```gherkin
@test @refuted @refuteCharacterClasses
Scenario: a character class edge missed
  Given the same characters
  When  the classes read them
  Then  Lean can't prove a class misses one
```

</details>

<details>
<summary>Scenario: rustc reads a raw identifier as its plain name, so r#path, r#cfg and a raw prelude path are refused as rustc's own attributes</summary>

```gherkin
@integration @passed
Scenario: rustc reads a raw identifier as its plain name, so r#path, r#cfg and a raw prelude path are refused as rustc's own attributes
  Given build-only attributes r#path, r#cfg and ::r#core::prelude::v1::r#test, each under a TRUSTED comment naming r
  When  the trust account reads them
  Then  each is refused as rustc's own, and only the framework's macro and the derive are taken on trust
```

</details>

</details>

<details>
<summary>A build-only attribute is taken on trust only when it isn't refused and one TRUSTED comment on its item names it</summary>

```mermaid
flowchart LR
  A["no refusal, // TRUSTED: x, name x"] --> T["taken on trust"]
  B["no refusal, // TRUSTED: r, name path"] --> N["not taken"]
  C["builtin, // TRUSTED: path, name path"] --> N
  D["no refusal, // TRUSTED: B and // TRUSTED: C, names B and C"] --> N
```

**Caption:** takenOnTrust takes x on trust only when nothing refused it and one TRUSTED comment names every name; a comment naming r, a refused path, and B and C named in two comments are not taken.

**Formal specs**

[`attribute-rules.ts:890-893`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L890-L893)

```typescript
export function takenOnTrust(refusal: string, comments: string[], names: string[]): boolean {
  //@ type k nat
  // A build-only attribute is taken on trust only when it isn't refused and one TRUSTED comment on its item names it
  //@ ensures \result <==> (refusal === "" && exists(c: nat, c < comments.length && forall(j: nat, j < names.length ==> exists(i: nat, i <= comments[c].length && wordAt(comments[c], i, names[j])))))
```

[`attribute-rules.ts:82-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L82-L88)

```typescript
//@ pure
export function wordAt(text: string, i: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === wordAt(text, i, name)
  //@ type i nat
  return text.slice(i, i + name.length) === name && (i === 0 || !isWordChar(text.slice(i - 1, i))) && !isWordChar(text.slice(i + name.length, i + name.length + 1));
}
```

[`attribute-rules.ts:755-765`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L755-L765)

```typescript
//@ pure
export function buildOnlyNames(payload: string, path: string): string[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === buildOnlyNames(payload, path)
  const paren = payload.indexOf("(");
  if (path === "derive" && paren >= 0 && paren < payload.length - 1 && payload.slice(payload.length - 1, payload.length) === ")") {
    const derived = entryNamesFrom(payload.slice(paren + 1, payload.length - 1), 0, 0);
    if (derived.length > 0) return derived;
  }
  return [path === "" ? "?" : lastSegment(path)];
}
```

[`attribute-rules.ts:735-749`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L735-L749)

```typescript
//@ pure
export function entryNamesFrom(text: string, i: number, start: number): string[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === entryNamesFrom(text, i, start)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) {
    const lastName = lastSegment(text.slice(start, text.length));
    return lastName === "" ? [] : [lastName];
  }
  if (text.slice(i, i + 1) !== ",") return entryNamesFrom(text, i + 1, start);
  const name = lastSegment(text.slice(start, i));
  const rest = entryNamesFrom(text, i + 1, i + 1);
  return name === "" ? rest : [name].concat(rest);
}
```

[`attribute-rules.ts:723-732`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L723-L732)

```typescript
//@ pure
export function lastSegment(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === lastSegment(text)
  const angle = text.indexOf("<");
  const generic = angle >= 0 ? text.slice(0, angle) : text;
  const cut = trimmed(generic);
  const last = trimmed(cut.slice(segmentStartFrom(cut, 0, 0), cut.length));
  return last.slice(0, 2) === "r#" ? last.slice(2, last.length) : last;
}
```

[`attribute-rules.ts:708-717`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L708-L717)

```typescript
//@ pure
export function segmentStartFrom(text: string, i: number, start: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === segmentStartFrom(text, i, start)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return start;
  if (text.slice(i, i + 2) === "::") return segmentStartFrom(text, i + 2, i + 2);
  return segmentStartFrom(text, i + 1, start);
}
```

[`attribute-rules.ts:332-337`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/attribute-rules.ts#L332-L337)

```typescript
//@ pure
export function trimmed(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === trimmed(text)
  return text.slice(leadingEnd(text, 0), trailingEnd(text, text.length));
}
```

**Tests**

<details>
<summary>Scenario: a derive names each trait it derives by its last segment, generics left out</summary>

```gherkin
@test @proved @spotDeriveNames
Scenario: a derive names each trait it derives by its last segment, generics left out
  Given the payload derive(a::B, C<T>) with the path derive
  When  buildOnlyNames reads it
  Then  the names are B and C
```

</details>

<details>
<summary>Scenario: a TRUSTED comment that names the attribute takes it on trust</summary>

```gherkin
@test @proved @spotNamedTaken
Scenario: a TRUSTED comment that names the attribute takes it on trust
  Given no refusal, the comment // TRUSTED: x and the name x
  When  takenOnTrust judges it
  Then  it is taken on trust
```

</details>

<details>
<summary>Scenario: a TRUSTED comment that doesn't name the attribute takes nothing</summary>

```gherkin
@test @proved @spotUnnamedNotTaken
Scenario: a TRUSTED comment that doesn't name the attribute takes nothing
  Given no refusal, the comment // TRUSTED: r and the name path
  When  takenOnTrust judges it
  Then  it isn't taken on trust
```

</details>

<details>
<summary>Scenario: a refused attribute is never taken on trust</summary>

```gherkin
@test @proved @spotRefusedNotTaken
Scenario: a refused attribute is never taken on trust
  Given the refusal builtin, the comment // TRUSTED: path and the name path
  When  takenOnTrust judges it
  Then  it isn't taken on trust
```

</details>

<details>
<summary>Scenario: comments that each name some of the attribute's names, none of them all, take nothing on trust</summary>

```gherkin
@test @proved @spotSplitNamesNotTaken
Scenario: comments that each name some of the attribute's names, none of them all, take nothing on trust
  Given no refusal, the comments // TRUSTED: B and // TRUSTED: C and the names B and C
  When  takenOnTrust judges it
  Then  it isn't taken on trust
```

</details>

<details>
<summary>Scenario: a derive's whole paths named</summary>

```gherkin
@test @refuted @refuteDeriveNames
Scenario: a derive's whole paths named
  Given the payload derive(a::B, C<T>) with the path derive
  When  buildOnlyNames reads it
  Then  Lean can't prove the names are a::B and C
```

</details>

<details>
<summary>Scenario: a naming comment ignored</summary>

```gherkin
@test @refuted @refuteNamedTaken
Scenario: a naming comment ignored
  Given no refusal, the comment // TRUSTED: x and the name x
  When  takenOnTrust judges it
  Then  Lean can't prove it isn't taken on trust
```

</details>

<details>
<summary>Scenario: a comment that names nothing taken</summary>

```gherkin
@test @refuted @refuteUnnamedNotTaken
Scenario: a comment that names nothing taken
  Given no refusal, the comment // TRUSTED: r and the name path
  When  takenOnTrust judges it
  Then  Lean can't prove it is taken on trust
```

</details>

<details>
<summary>Scenario: a refused attribute taken</summary>

```gherkin
@test @refuted @refuteRefusedNotTaken
Scenario: a refused attribute taken
  Given the refusal builtin, the comment // TRUSTED: path and the name path
  When  takenOnTrust judges it
  Then  Lean can't prove it is taken on trust
```

</details>

<details>
<summary>Scenario: names split across comments taken</summary>

```gherkin
@test @refuted @refuteSplitNamesNotTaken
Scenario: names split across comments taken
  Given no refusal, the comments // TRUSTED: B and // TRUSTED: C and the names B and C
  When  takenOnTrust judges it
  Then  Lean can't prove it is taken on trust
```

</details>

</details>

<details>
<summary>Every form the VIR reader reads with no problem spans balanced parentheses: it closes each list it opens, closes none it didn't, and holds only blanks between its tokens.</summary>

```mermaid
flowchart LR
  a["log text: a"] --> r1["readVirForm from 0"] --> ok["no problem: one token, reading goes on at 1"]
  o["log text: ("] --> r2["readVirForm from 0"] --> bad["unclosed: the text ends at 1 with a list open"]
```

**Caption:** A form read with no problem closes every list it opens, and one the text ends inside is refused as unclosed.

**Formal spec**

[`vir-rules.ts:384-420`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L384-L420)

```typescript
export function readVirForm(text: string, start: number): VirFormScan {
  //@ type start nat
  //@ type at nat
  //@ type depth nat
  //@ type where nat
  //@ type bad nat
  //@ requires start <= text.length
  //@ ensures start <= \result.next && \result.next <= text.length
  //@ ensures \result.starts.length === \result.kinds.length && \result.ends.length === \result.kinds.length && \result.depths.length === \result.kinds.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char" || \result.problem === "unclosed"
  //@ ensures \result.problem === "" && \result.kinds.length === 0 ==> \result.next === text.length && forall(p: nat, start <= p && p < text.length ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k < \result.kinds.length ==> start <= \result.starts[k] && \result.starts[k] < \result.ends[k] && \result.ends[k] <= \result.next)
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, start <= p && p < \result.starts[0] ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, \result.ends[\result.kinds.length - 1] <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length === 0 ==> forall(p: nat, start <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.ends[k] <= \result.starts[k + 1] && forall(p: nat, \result.ends[k] <= p && p < \result.starts[k + 1] ==> isVirBlank(text.slice(p, p + 1))))
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.next === \result.ends[\result.kinds.length - 1]
  // Every form the VIR reader reads with no problem spans balanced parentheses: it closes each list it opens, closes none it didn't, and holds only blanks between its tokens.
  //@ ensures \result.kinds.length > 0 ==> \result.kinds[0] !== ")" && (\result.kinds[0] === "(" ==> \result.depths[0] === 1) && (\result.kinds[0] !== "(" ==> \result.depths[0] === 0)
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> (\result.kinds[k + 1] === "(" ==> \result.depths[k + 1] === \result.depths[k] + 1) && (\result.kinds[k + 1] === ")" ==> \result.depths[k + 1] + 1 === \result.depths[k]) && ((\result.kinds[k + 1] === "atom" || \result.kinds[k + 1] === "str") ==> \result.depths[k + 1] === \result.depths[k]))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.depths[k] > 0)
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.depths[\result.kinds.length - 1] === 0
  //@ ensures \result.problem === "unclosed" ==> \result.next === text.length && \result.kinds.length > 0 && \result.depths[\result.kinds.length - 1] > 0
  //@ ensures \result.problem === "unbalanced" ==> \result.kinds.length === 0 && start <= \result.at && \result.at < text.length && text.slice(\result.at, \result.at + 1) === ")" && forall(p: nat, start <= p && p < \result.at ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.problem === "string-char" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && \result.bad === stringStop(text, \result.at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && stringStop(text, \result.at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> \result.at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(\result.at, \result.at + 1)) && text.slice(\result.at, \result.at + 1) !== "(" && text.slice(\result.at, \result.at + 1) !== ")" && text.slice(\result.at, \result.at + 1) !== "\"" && forall(p: nat, \result.at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === \result.at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem !== "" && \result.problem !== "unclosed" ==> \result.next === \result.at
  //@ ensures forall(k: nat, k < \result.kinds.length ==> \result.kinds[k] === "(" || \result.kinds[k] === ")" || \result.kinds[k] === "atom" || \result.kinds[k] === "str")
  //@ ensures forall(k: nat, k < \result.kinds.length && (\result.kinds[k] === "(" || \result.kinds[k] === ")") ==> \result.ends[k] === \result.starts[k] + 1 && text.slice(\result.starts[k], \result.ends[k]) === \result.kinds[k])
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "str" ==> text.slice(\result.starts[k], \result.starts[k] + 1) === "\"" && forall(p: nat, p === \result.starts[k] + 1 ==> \result.ends[k] === stringStop(text, p, false) + 1) && \result.ends[k] <= text.length && text.slice(\result.ends[k] - 1, \result.ends[k]) === "\"")
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> forall(p: nat, \result.starts[k] <= p && p < \result.ends[k] ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))))
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> \result.ends[k] === text.length || endsAtom(text.slice(\result.ends[k], \result.ends[k] + 1)))
  //@ ensures \result.problem === "" || \result.problem === "unclosed" ==> \result.at === 0
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
```

[`vir-rules.ts:320-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L320-L338)

```typescript
export function readToken(text: string, at: number, depth: number): VirStep {
  //@ type at nat
  //@ type depth nat
  //@ requires at < text.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char"
  //@ ensures \result.problem === "" ==> \result.kind === "blank" || \result.kind === "(" || \result.kind === ")" || \result.kind === "atom" || \result.kind === "str"
  //@ ensures \result.problem === "" && \result.kind === "blank" ==> isVirBlank(text.slice(at, at + 1))
  //@ ensures \result.problem === "" && \result.kind !== "blank" ==> at < \result.end && \result.end <= text.length
  //@ ensures \result.problem === "" && \result.kind === "(" ==> text.slice(at, at + 1) === "(" && \result.end === at + 1 && \result.depth === depth + 1
  //@ ensures \result.problem === "" && \result.kind === ")" ==> text.slice(at, at + 1) === ")" && \result.end === at + 1 && \result.depth + 1 === depth
  //@ ensures \result.problem === "" && \result.kind === "str" ==> text.slice(at, at + 1) === "\"" && \result.end === stringStop(text, at + 1, false) + 1 && \result.end <= text.length && text.slice(\result.end - 1, \result.end) === "\"" && \result.depth === depth
  //@ ensures \result.problem === "" && \result.kind === "atom" ==> forall(p: nat, at <= p && p < \result.end ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && (\result.end === text.length || endsAtom(text.slice(\result.end, \result.end + 1))) && \result.depth === depth
  //@ ensures \result.problem === "unbalanced" ==> text.slice(at, at + 1) === ")" && depth === 0
  //@ ensures \result.problem === "string-char" ==> text.slice(at, at + 1) === "\"" && \result.bad === stringStop(text, at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> text.slice(at, at + 1) === "\"" && stringStop(text, at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(at, at + 1)) && text.slice(at, at + 1) !== "(" && text.slice(at, at + 1) !== ")" && text.slice(at, at + 1) !== "\"" && forall(p: nat, at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem === "" && \result.kind === "blank" ==> \result.end === at + 1 && \result.depth === depth
  //@ ensures \result.problem !== "" ==> \result.kind === "" && \result.end === at && \result.depth === depth
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
```

[`vir-rules.ts:9-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L9-L14)

```typescript
//@ pure
export function isVirBlank(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isVirBlank(c)
  return c === " " || c === "\n" || c === "\t" || c === "\r";
}
```

**Tests**

<details>
<summary>Scenario: a blank is one character long and leaves as many lists open as before it.</summary>

```gherkin
@test @proved @spotBlankStep
Scenario: a blank is one character long and leaves as many lists open as before it.
  Given the log text " a"
  When  readToken reads at 0 with one list open
  Then  it finds a blank that ends at 1, with one list still open and bad 0
```

</details>

<details>
<summary>Scenario: an atom at the top of the log is one form, read whole.</summary>

```gherkin
@test @proved @spotTopAtom
Scenario: an atom at the top of the log is one form, read whole.
  Given the log text a
  When  readVirForm reads a form from 0
  Then  it finds no problem, one token, and reading goes on at 1, with at and bad 0
```

</details>

<details>
<summary>Scenario: only blanks left is no form and no problem.</summary>

```gherkin
@test @proved @spotOnlyBlanks
Scenario: only blanks left is no form and no problem.
  Given the log text " \n"
  When  readVirForm reads a form from 0
  Then  it finds no problem and no token, and reading goes on at 2, the text's end
```

</details>

<details>
<summary>Scenario: a list the text ends inside is refused as never closed.</summary>

```gherkin
@test @proved @spotUnclosedForm
Scenario: a list the text ends inside is refused as never closed.
  Given the log text (
  When  readVirForm reads a form from 0
  Then  the problem is unclosed, and reading stopped at 1, the text's end
```

</details>

<details>
<summary>Scenario: readVirForm keeps its contract in Node on astral characters and lone surrogates: balanced forms, whole atoms, strings to their quote</summary>

```gherkin
@integration @passed
Scenario: readVirForm keeps its contract in Node on astral characters and lone surrogates: balanced forms, whole atoms, strings to their quote
  Given 20,000 generated log texts with parentheses, strings, escapes, control characters, astral characters and lone surrogates
  When  readVirForm reads a form from a place in each, in Node
  Then  the tokens keep the contract: blanks between them, depths that open and close by one, atoms of the characters an atom holds, strings to their quote
```

</details>

</details>

<details>
<summary>The VIR reader refuses a form where it stops reading: at a ) closing no list, at a string's first character Verus writes escaped or at its missing end, and at an atom's first character no atom holds.</summary>

```mermaid
flowchart LR
  s["log text: a space, then )"] --> u["unbalanced, at 1"]
  q["#quot;ab, with no closing quote"] --> e["string-end, at 0"]
  n["#quot;a, a newline, b#quot;"] --> c["string-char, at 2"]
  v["a vertical tab, U+000B"] --> t["atom-char, at 0"]
```

**Caption:** The reader refuses a stray ), a string with a raw newline or no end, and a vertical tab, each where reading stops.

**Formal spec**

[`vir-rules.ts:384-420`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L384-L420)

```typescript
export function readVirForm(text: string, start: number): VirFormScan {
  //@ type start nat
  //@ type at nat
  //@ type depth nat
  //@ type where nat
  //@ type bad nat
  //@ requires start <= text.length
  //@ ensures start <= \result.next && \result.next <= text.length
  //@ ensures \result.starts.length === \result.kinds.length && \result.ends.length === \result.kinds.length && \result.depths.length === \result.kinds.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char" || \result.problem === "unclosed"
  //@ ensures \result.problem === "" && \result.kinds.length === 0 ==> \result.next === text.length && forall(p: nat, start <= p && p < text.length ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k < \result.kinds.length ==> start <= \result.starts[k] && \result.starts[k] < \result.ends[k] && \result.ends[k] <= \result.next)
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, start <= p && p < \result.starts[0] ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, \result.ends[\result.kinds.length - 1] <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length === 0 ==> forall(p: nat, start <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.ends[k] <= \result.starts[k + 1] && forall(p: nat, \result.ends[k] <= p && p < \result.starts[k + 1] ==> isVirBlank(text.slice(p, p + 1))))
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.next === \result.ends[\result.kinds.length - 1]
  //@ ensures \result.kinds.length > 0 ==> \result.kinds[0] !== ")" && (\result.kinds[0] === "(" ==> \result.depths[0] === 1) && (\result.kinds[0] !== "(" ==> \result.depths[0] === 0)
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> (\result.kinds[k + 1] === "(" ==> \result.depths[k + 1] === \result.depths[k] + 1) && (\result.kinds[k + 1] === ")" ==> \result.depths[k + 1] + 1 === \result.depths[k]) && ((\result.kinds[k + 1] === "atom" || \result.kinds[k + 1] === "str") ==> \result.depths[k + 1] === \result.depths[k]))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.depths[k] > 0)
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.depths[\result.kinds.length - 1] === 0
  //@ ensures \result.problem === "unclosed" ==> \result.next === text.length && \result.kinds.length > 0 && \result.depths[\result.kinds.length - 1] > 0
  // The VIR reader refuses a form where it stops reading: at a ) closing no list, at a string's first character Verus writes escaped or at its missing end, and at an atom's first character no atom holds.
  //@ ensures \result.problem === "unbalanced" ==> \result.kinds.length === 0 && start <= \result.at && \result.at < text.length && text.slice(\result.at, \result.at + 1) === ")" && forall(p: nat, start <= p && p < \result.at ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.problem === "string-char" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && \result.bad === stringStop(text, \result.at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && stringStop(text, \result.at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> \result.at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(\result.at, \result.at + 1)) && text.slice(\result.at, \result.at + 1) !== "(" && text.slice(\result.at, \result.at + 1) !== ")" && text.slice(\result.at, \result.at + 1) !== "\"" && forall(p: nat, \result.at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === \result.at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem !== "" && \result.problem !== "unclosed" ==> \result.next === \result.at
  //@ ensures forall(k: nat, k < \result.kinds.length ==> \result.kinds[k] === "(" || \result.kinds[k] === ")" || \result.kinds[k] === "atom" || \result.kinds[k] === "str")
  //@ ensures forall(k: nat, k < \result.kinds.length && (\result.kinds[k] === "(" || \result.kinds[k] === ")") ==> \result.ends[k] === \result.starts[k] + 1 && text.slice(\result.starts[k], \result.ends[k]) === \result.kinds[k])
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "str" ==> text.slice(\result.starts[k], \result.starts[k] + 1) === "\"" && forall(p: nat, p === \result.starts[k] + 1 ==> \result.ends[k] === stringStop(text, p, false) + 1) && \result.ends[k] <= text.length && text.slice(\result.ends[k] - 1, \result.ends[k]) === "\"")
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> forall(p: nat, \result.starts[k] <= p && p < \result.ends[k] ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))))
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> \result.ends[k] === text.length || endsAtom(text.slice(\result.ends[k], \result.ends[k] + 1)))
  //@ ensures \result.problem === "" || \result.problem === "unclosed" ==> \result.at === 0
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
```

[`vir-rules.ts:320-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L320-L338)

```typescript
export function readToken(text: string, at: number, depth: number): VirStep {
  //@ type at nat
  //@ type depth nat
  //@ requires at < text.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char"
  //@ ensures \result.problem === "" ==> \result.kind === "blank" || \result.kind === "(" || \result.kind === ")" || \result.kind === "atom" || \result.kind === "str"
  //@ ensures \result.problem === "" && \result.kind === "blank" ==> isVirBlank(text.slice(at, at + 1))
  //@ ensures \result.problem === "" && \result.kind !== "blank" ==> at < \result.end && \result.end <= text.length
  //@ ensures \result.problem === "" && \result.kind === "(" ==> text.slice(at, at + 1) === "(" && \result.end === at + 1 && \result.depth === depth + 1
  //@ ensures \result.problem === "" && \result.kind === ")" ==> text.slice(at, at + 1) === ")" && \result.end === at + 1 && \result.depth + 1 === depth
  //@ ensures \result.problem === "" && \result.kind === "str" ==> text.slice(at, at + 1) === "\"" && \result.end === stringStop(text, at + 1, false) + 1 && \result.end <= text.length && text.slice(\result.end - 1, \result.end) === "\"" && \result.depth === depth
  //@ ensures \result.problem === "" && \result.kind === "atom" ==> forall(p: nat, at <= p && p < \result.end ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && (\result.end === text.length || endsAtom(text.slice(\result.end, \result.end + 1))) && \result.depth === depth
  //@ ensures \result.problem === "unbalanced" ==> text.slice(at, at + 1) === ")" && depth === 0
  //@ ensures \result.problem === "string-char" ==> text.slice(at, at + 1) === "\"" && \result.bad === stringStop(text, at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> text.slice(at, at + 1) === "\"" && stringStop(text, at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(at, at + 1)) && text.slice(at, at + 1) !== "(" && text.slice(at, at + 1) !== ")" && text.slice(at, at + 1) !== "\"" && forall(p: nat, at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem === "" && \result.kind === "blank" ==> \result.end === at + 1 && \result.depth === depth
  //@ ensures \result.problem !== "" ==> \result.kind === "" && \result.end === at && \result.depth === depth
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
```

**Tests**

<details>
<summary>Scenario: a ) that closes no list is refused where it is.</summary>

```gherkin
@test @proved @spotStrayClose
Scenario: a ) that closes no list is refused where it is.
  Given the log text " )"
  When  readVirForm reads a form from 0
  Then  the problem is unbalanced, at 1, with bad 0
```

</details>

<details>
<summary>Scenario: reading stops at a ) that closes no list, where it is, with no token.</summary>

```gherkin
@test @proved @spotStrayCloseStep
Scenario: reading stops at a ) that closes no list, where it is, with no token.
  Given the log text " )"
  When  readToken reads at 1 with no list open
  Then  the problem is unbalanced, with no kind, ending at 1, depth 0 and bad 0
```

</details>

<details>
<summary>Scenario: what the reader finds in a ) that closes no list is that problem, and no form.</summary>

```gherkin
@test @proved @spotStrayCloseProblem
Scenario: what the reader finds in a ) that closes no list is that problem, and no form.
  Given the log text " )"
  When  readVirForm reads a form from 0
  Then  the problem is unbalanced
```

</details>

<details>
<summary>Scenario: refuted: stray close read</summary>

```gherkin
@test @refuted @refuteStrayCloseRead
Scenario: refuted: stray close read
  Given the log text " )"
  When  readVirForm reads a form from 0
  Then  it would find no problem, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a string the text ends inside is refused where it opens.</summary>

```gherkin
@test @proved @spotUnclosedString
Scenario: a string the text ends inside is refused where it opens.
  Given the log text "ab, a quote with no closing quote
  When  readVirForm reads a form from 0
  Then  the problem is string-end, at 0
```

</details>

<details>
<summary>Scenario: a raw newline inside a string, which Verus writes as \n, is refused where it is.</summary>

```gherkin
@test @proved @spotRawNewlineInString
Scenario: a raw newline inside a string, which Verus writes as \n, is refused where it is.
  Given the log text "a, a newline, b"
  When  readVirForm reads a form from 0
  Then  the problem is string-char: the string at 0 holds a character Verus writes escaped, at 2
```

</details>

<details>
<summary>Scenario: a vertical tab, which JavaScript's \s matches and Verus never writes, is refused where it is, never skipped as a blank.</summary>

```gherkin
@test @proved @spotVerticalTab
Scenario: a vertical tab, which JavaScript's \s matches and Verus never writes, is refused where it is, never skipped as a blank.
  Given the log text of one vertical tab, U+000B
  When  readVirForm reads a form from 0
  Then  the problem is atom-char, at 0, the character at 0
```

</details>

<details>
<summary>Scenario: what the reader finds in a vertical tab is a character no atom holds, never a blank.</summary>

```gherkin
@test @proved @spotVerticalTabProblem
Scenario: what the reader finds in a vertical tab is a character no atom holds, never a blank.
  Given the log text of one vertical tab, U+000B
  When  readVirForm reads a form from 0
  Then  the problem is atom-char
```

</details>

<details>
<summary>Scenario: refuted: vertical tab blank</summary>

```gherkin
@test @refuted @refuteVerticalTabBlank
Scenario: refuted: vertical tab blank
  Given the log text of one vertical tab, U+000B
  When  readVirForm reads a form from 0
  Then  it would find no problem, skipping the tab as a blank, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>Every atom the VIR reader reads is a whole run of the log's characters with no blank, parenthesis, quote or control character in it, read back exactly as the log wrote it.</summary>

```mermaid
flowchart LR
  a["log text: a, then a tab"] --> r1["readVirForm from 0"] --> ok["the one atom a, reading goes on at 1"]
  c["log text: a, U+0000, b"] --> r2["readVirForm from 0"] --> bad["atom-char: a control character at 1"]
```

**Caption:** An atom ends at the blank after it, and a control character inside an atom is refused where it is.

**Formal spec**

[`vir-rules.ts:384-420`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L384-L420)

```typescript
export function readVirForm(text: string, start: number): VirFormScan {
  //@ type start nat
  //@ type at nat
  //@ type depth nat
  //@ type where nat
  //@ type bad nat
  //@ requires start <= text.length
  //@ ensures start <= \result.next && \result.next <= text.length
  //@ ensures \result.starts.length === \result.kinds.length && \result.ends.length === \result.kinds.length && \result.depths.length === \result.kinds.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char" || \result.problem === "unclosed"
  //@ ensures \result.problem === "" && \result.kinds.length === 0 ==> \result.next === text.length && forall(p: nat, start <= p && p < text.length ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k < \result.kinds.length ==> start <= \result.starts[k] && \result.starts[k] < \result.ends[k] && \result.ends[k] <= \result.next)
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, start <= p && p < \result.starts[0] ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, \result.ends[\result.kinds.length - 1] <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length === 0 ==> forall(p: nat, start <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.ends[k] <= \result.starts[k + 1] && forall(p: nat, \result.ends[k] <= p && p < \result.starts[k + 1] ==> isVirBlank(text.slice(p, p + 1))))
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.next === \result.ends[\result.kinds.length - 1]
  //@ ensures \result.kinds.length > 0 ==> \result.kinds[0] !== ")" && (\result.kinds[0] === "(" ==> \result.depths[0] === 1) && (\result.kinds[0] !== "(" ==> \result.depths[0] === 0)
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> (\result.kinds[k + 1] === "(" ==> \result.depths[k + 1] === \result.depths[k] + 1) && (\result.kinds[k + 1] === ")" ==> \result.depths[k + 1] + 1 === \result.depths[k]) && ((\result.kinds[k + 1] === "atom" || \result.kinds[k + 1] === "str") ==> \result.depths[k + 1] === \result.depths[k]))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.depths[k] > 0)
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.depths[\result.kinds.length - 1] === 0
  //@ ensures \result.problem === "unclosed" ==> \result.next === text.length && \result.kinds.length > 0 && \result.depths[\result.kinds.length - 1] > 0
  //@ ensures \result.problem === "unbalanced" ==> \result.kinds.length === 0 && start <= \result.at && \result.at < text.length && text.slice(\result.at, \result.at + 1) === ")" && forall(p: nat, start <= p && p < \result.at ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.problem === "string-char" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && \result.bad === stringStop(text, \result.at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && stringStop(text, \result.at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> \result.at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(\result.at, \result.at + 1)) && text.slice(\result.at, \result.at + 1) !== "(" && text.slice(\result.at, \result.at + 1) !== ")" && text.slice(\result.at, \result.at + 1) !== "\"" && forall(p: nat, \result.at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === \result.at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem !== "" && \result.problem !== "unclosed" ==> \result.next === \result.at
  //@ ensures forall(k: nat, k < \result.kinds.length ==> \result.kinds[k] === "(" || \result.kinds[k] === ")" || \result.kinds[k] === "atom" || \result.kinds[k] === "str")
  //@ ensures forall(k: nat, k < \result.kinds.length && (\result.kinds[k] === "(" || \result.kinds[k] === ")") ==> \result.ends[k] === \result.starts[k] + 1 && text.slice(\result.starts[k], \result.ends[k]) === \result.kinds[k])
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "str" ==> text.slice(\result.starts[k], \result.starts[k] + 1) === "\"" && forall(p: nat, p === \result.starts[k] + 1 ==> \result.ends[k] === stringStop(text, p, false) + 1) && \result.ends[k] <= text.length && text.slice(\result.ends[k] - 1, \result.ends[k]) === "\"")
  // Every atom the VIR reader reads is a whole run of the log's characters with no blank, parenthesis, quote or control character in it, read back exactly as the log wrote it.
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> forall(p: nat, \result.starts[k] <= p && p < \result.ends[k] ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))))
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> \result.ends[k] === text.length || endsAtom(text.slice(\result.ends[k], \result.ends[k] + 1)))
  //@ ensures \result.problem === "" || \result.problem === "unclosed" ==> \result.at === 0
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
```

[`vir-rules.ts:53-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L53-L59)

```typescript
export function atomEnd(text: string, start: number): VirStop {
  //@ type start nat
  //@ type end nat
  //@ requires start <= text.length
  //@ ensures start <= \result.at && \result.at <= text.length
  //@ ensures forall(p: nat, start <= p && p < \result.at ==> !endsAtom(text.slice(p, p + 1)))
  //@ ensures \result.at === text.length || endsAtom(text.slice(\result.at, \result.at + 1))
```

[`vir-rules.ts:74-81`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L74-L81)

```typescript
export function firstControl(text: string, start: number, end: number): VirStop {
  //@ type start nat
  //@ type end nat
  //@ type at nat
  //@ requires start <= end && end <= text.length
  //@ ensures start <= \result.at && \result.at <= end
  //@ ensures forall(p: nat, start <= p && p < \result.at ==> !isControl(text.slice(p, p + 1)))
  //@ ensures \result.at === end || isControl(text.slice(\result.at, \result.at + 1))
```

[`vir-rules.ts:17-22`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L17-L22)

```typescript
//@ pure
export function endsAtom(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === endsAtom(c)
  return c === "(" || c === ")" || c === "\"" || " \t\n\u000b\u000c\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}
```

[`vir-rules.ts:25-30`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L25-L30)

```typescript
//@ pure
export function isControl(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isControl(c)
  return "\u0000\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008\u0009\u000a\u000b\u000c\u000d\u000e\u000f\u0010\u0011\u0012\u0013\u0014\u0015\u0016\u0017\u0018\u0019\u001a\u001b\u001c\u001d\u001e\u001f\u007f\u0080\u0081\u0082\u0083\u0084\u0085\u0086\u0087\u0088\u0089\u008a\u008b\u008c\u008d\u008e\u008f\u0090\u0091\u0092\u0093\u0094\u0095\u0096\u0097\u0098\u0099\u009a\u009b\u009c\u009d\u009e\u009f".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: a tab after an atom, which is a control character and a blank, ends the atom and is never refused.</summary>

```gherkin
@test @proved @spotTabAfterAtom
Scenario: a tab after an atom, which is a control character and a blank, ends the atom and is never refused.
  Given the log text a, then a tab
  When  readVirForm reads a form from 0
  Then  it finds no problem, the one atom a, and reading goes on at 1
```

</details>

<details>
<summary>Scenario: an atom ends at the blank after it.</summary>

```gherkin
@test @proved @spotAtomEnd
Scenario: an atom ends at the blank after it.
  Given the text "a b"
  When  atomEnd reads the atom from 0
  Then  it ends at 1, the space
```

</details>

<details>
<summary>Scenario: an atom that holds a control character is refused at that character.</summary>

```gherkin
@test @proved @spotControlInAtom
Scenario: an atom that holds a control character is refused at that character.
  Given the log text a, U+0000, b
  When  readVirForm reads a form from 0
  Then  the problem is atom-char: the atom at 0 holds a control character at 1
```

</details>

<details>
<summary>Scenario: an atom that holds a C1 control, here U+009B, which a terminal reads as the start of a sequence, is refused at that character.</summary>

```gherkin
@test @proved @spotC1ControlInAtom
Scenario: an atom that holds a C1 control, here U+009B, which a terminal reads as the start of a sequence, is refused at that character.
  Given the log text a, U+009B, b
  When  readVirForm reads a form from 0
  Then  the problem is atom-char: the atom at 0 holds a control character at 1
```

</details>

</details>

<details>
<summary>Reading a string stops at the first quote no backslash escapes, at the first character no backslash escapes that isn't printable ASCII, or at the text's end, and says which of the three it stopped at.</summary>

```mermaid
flowchart LR
  t["#quot;a \#quot;b#quot;: quote, a, space, backslash, quote, b, quote"] --> s["scanVirString from 0"] --> c["closes at 6, the last quote"]
```

**Caption:** Reading a string passes the quote a backslash escapes and closes it at the next quote, at 6.

**Formal spec**

[`vir-rules.ts:122-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L122-L129)

```typescript
export function scanVirString(text: string, open: number): VirStringScan {
  //@ type open nat
  //@ type at nat
  //@ requires open < text.length && text.slice(open, open + 1) === "\""
  // Reading a string stops at the first quote no backslash escapes, at the first character no backslash escapes that isn't printable ASCII, or at the text's end, and says which of the three it stopped at.
  //@ ensures \result.close === stringStop(text, open + 1, false)
  //@ ensures \result.closed <==> (\result.close < text.length && text.slice(\result.close, \result.close + 1) === "\"")
  //@ ensures \result.printable <==> (\result.close === text.length || isPrintable(text.slice(\result.close, \result.close + 1)))
```

[`vir-rules.ts:101-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L101-L109)

```typescript
//@ pure
export function stringStop(text: string, at: number, escaped: boolean): number {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return text.length;
  const c = text.slice(at, at + 1);
  if (!escaped && (c === "\"" || !isPrintable(c))) return at;
  return stringStop(text, at + 1, c === "\\" && !escaped);
}
```

[`vir-rules.ts:33-38`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L33-L38)

```typescript
//@ pure
export function isPrintable(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isPrintable(c)
  return c.length === 1 && " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: a quote a backslash escapes doesn't close the string, and a space is a character it holds as itself.</summary>

```gherkin
@test @proved @spotEscapedQuote
Scenario: a quote a backslash escapes doesn't close the string, and a space is a character it holds as itself.
  Given the text "a \"b"
  When  scanVirString reads the string that opens at 0
  Then  it closes at 6, the last quote
```

</details>

<details>
<summary>Scenario: refuted: escaped quote closes</summary>

```gherkin
@test @refuted @refuteEscapedQuoteCloses
Scenario: refuted: escaped quote closes
  Given the text "a\"b"
  When  scanVirString reads the string that opens at 0
  Then  it would close at 3, the escaped quote, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>A string with no backslash reads back as exactly its text.</summary>

```mermaid
flowchart LR
  t["string text: a b"] --> r["readVirEscapes"] --> p["read: the one piece a b, no code"]
```

**Caption:** readVirEscapes reads a string with no backslash back as one piece, its own text.

**Formal specs**

[`vir-rules.ts:229-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L229-L237)

```typescript
export function readVirEscapes(raw: string): VirEscapes {
  //@ type at nat
  //@ type close nat
  // A string with no backslash reads back as exactly its text.
  //@ ensures \result.ok ==> \result.texts.length === \result.codes.length + 1
  //@ ensures \result.ok ==> forall(k: nat, k < \result.codes.length ==> 0 <= \result.codes[k] && \result.codes[k] <= 1114111 && !(55296 <= \result.codes[k] && \result.codes[k] <= 57343))
  //@ ensures raw.indexOf("\\") < 0 ==> \result.ok && \result.texts.length === 1 && \result.texts[0] === raw && \result.codes.length === 0
  //@ ensures \result === escapesFrom(raw, 0, "", [], [])
```

[`vir-rules.ts:164-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L164-L170)

```typescript
export function hexDigit(c: string): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === hexDigit(c)
  //@ ensures 0 <= \result && \result <= 16
  //@ ensures \result < 16 <==> (c.length === 1 && ("0123456789abcdef".indexOf(c) >= 0 || "0123456789ABCDEF".indexOf(c) >= 0))
  //@ ensures \result < 16 ==> "0123456789abcdef".slice(\result, \result + 1) === c || "0123456789ABCDEF".slice(\result, \result + 1) === c
```

**Tests**

<details>
<summary>Scenario: a string with no backslash reads back as its text.</summary>

```gherkin
@test @proved @spotNoBackslash
Scenario: a string with no backslash reads back as its text.
  Given the string text "a b"
  When  readVirEscapes reads its escapes
  Then  it reads it, as the one piece "a b" with no code
```

</details>

</details>

<details>
<summary>A hexadecimal digit's value is its place among 0 to 9 and then a to f, or A to F.</summary>

```mermaid
flowchart LR
  b["B"] --> h["hexDigit"] --> v["11"]
  f["f"] --> h2["hexDigit"] --> v2["15"]
```

**Caption:** hexDigit reads B as 11 and f as 15, their places after the ten decimal digits.

**Formal spec**

[`vir-rules.ts:164-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L164-L170)

```typescript
export function hexDigit(c: string): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === hexDigit(c)
  //@ ensures 0 <= \result && \result <= 16
  //@ ensures \result < 16 <==> (c.length === 1 && ("0123456789abcdef".indexOf(c) >= 0 || "0123456789ABCDEF".indexOf(c) >= 0))
  // A hexadecimal digit's value is its place among 0 to 9 and then a to f, or A to F.
  //@ ensures \result < 16 ==> "0123456789abcdef".slice(\result, \result + 1) === c || "0123456789ABCDEF".slice(\result, \result + 1) === c
```

**Tests**

<details>
<summary>Scenario: an uppercase hexadecimal digit has its lowercase one's value: B is 11.</summary>

```gherkin
@test @proved @spotUppercaseDigit
Scenario: an uppercase hexadecimal digit has its lowercase one's value: B is 11.
  Given the character B
  When  hexDigit reads it
  Then  its value is 11
```

</details>

</details>

<details>
<summary>A string's escapes read as Verus writes them: \\ is a backslash, \n a newline and \u{…} the character of that hexadecimal code, and a string with any other escape is refused.</summary>

```mermaid
flowchart LR
  t["a, backslash backslash, b, backslash n, c, backslash u{4A}, d"] --> r["readVirEscapes"] --> p["a, a backslash, b, a newline, c; the code 74; d"]
  s["a, backslash u{41}, b, backslash u{d800}"] --> r2["readVirEscapes"] --> x["refused: no pieces, no codes"]
```

**Caption:** Each escape Verus writes reads as its character or code, and an escaped surrogate refuses the whole string.

**Formal spec**

[`vir-rules.ts:229-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L229-L237)

```typescript
export function readVirEscapes(raw: string): VirEscapes {
  //@ type at nat
  //@ type close nat
  //@ ensures \result.ok ==> \result.texts.length === \result.codes.length + 1
  //@ ensures \result.ok ==> forall(k: nat, k < \result.codes.length ==> 0 <= \result.codes[k] && \result.codes[k] <= 1114111 && !(55296 <= \result.codes[k] && \result.codes[k] <= 57343))
  //@ ensures raw.indexOf("\\") < 0 ==> \result.ok && \result.texts.length === 1 && \result.texts[0] === raw && \result.codes.length === 0
  // A string's escapes read as Verus writes them: \\ is a backslash, \n a newline and \u{…} the character of that hexadecimal code, and a string with any other escape is refused.
  //@ ensures \result === escapesFrom(raw, 0, "", [], [])
```

[`vir-rules.ts:208-226`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L208-L226)

```typescript
//@ pure
export function escapesFrom(raw: string, at: number, current: string, texts: string[], codes: number[]): VirEscapes {
  //@ type at nat
  //@ decreases raw.length - at
  if (at >= raw.length) return { ok: true, texts: [...texts, current], codes };
  const c = raw.slice(at, at + 1);
  if (c !== "\\") return escapesFrom(raw, at + 1, current + c, texts, codes);
  const next = raw.slice(at + 1, at + 2);
  if (next === "\\") return escapesFrom(raw, at + 2, current + "\\", texts, codes);
  if (next === "n") return escapesFrom(raw, at + 2, current + "\n", texts, codes);
  if (next === "u" && raw.slice(at + 2, at + 3) === "{") {
    const close = hexRunEnd(raw, at + 3);
    const code = hexValue(raw, at + 3, close);
    if (close > at + 3 && raw.slice(close, close + 1) === "}" && code <= 1114111 && !(55296 <= code && code <= 57343)) {
      return escapesFrom(raw, close + 1, "", [...texts, current], [...codes, code]);
    }
  }
  return { ok: false, texts: [], codes: [] };
}
```

[`vir-rules.ts:180-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L180-L187)

```typescript
//@ pure
export function hexRunEnd(raw: string, from: number): number {
  //@ type from nat
  //@ type \result nat
  //@ decreases raw.length - from
  if (from >= raw.length || hexDigit(raw.slice(from, from + 1)) === 16) return from;
  return hexRunEnd(raw, from + 1);
}
```

[`vir-rules.ts:193-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L193-L202)

```typescript
//@ pure
export function hexValue(raw: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return 0;
  const high = hexValue(raw, from, to - 1);
  if (high > 1114111) return high;
  return high * 16 + hexDigit(raw.slice(to - 1, to));
}
```

**Tests**

<details>
<summary>Scenario: \\ reads as a backslash, \n as a newline, and \u{…} as the character of its code, in either case.</summary>

```gherkin
@test @proved @spotEscapes
Scenario: \\ reads as a backslash, \n as a newline, and \u{…} as the character of its code, in either case.
  Given the string text a\\b\nc\u{4A}d\u{1f600}
  When  readVirEscapes reads its escapes
  Then  it reads the pieces a, a backslash, b, a newline, c; then d; then nothing, between the codes 74 and 128512
```

</details>

<details>
<summary>Scenario: \u{…} with the code of a surrogate, which is no character, is one Verus never writes, and refuses the whole string, with no pieces.</summary>

```gherkin
@test @proved @spotSurrogateEscape
Scenario: \u{…} with the code of a surrogate, which is no character, is one Verus never writes, and refuses the whole string, with no pieces.
  Given the string text a\u{41}b\u{d800}
  When  readVirEscapes reads its escapes
  Then  it is refused, with no texts and no codes, though a, 65 and b were read before the surrogate
```

</details>

<details>
<summary>Scenario: refuted: surrogate escape read</summary>

```gherkin
@test @refuted @refuteSurrogateEscapeRead
Scenario: refuted: surrogate escape read
  Given the string text a\u{41}b\u{d800}
  When  readVirEscapes reads its escapes
  Then  it would read it, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>A segment of a VIR path reads back as written: its mark, disambiguator and name rejoin to its text, and a text that starts with a mark is read as that mark's shape or refused, never as a plain name.</summary>

```mermaid
flowchart LR
  s["t%io"] --> r["readVirSegment"] --> n["the name io, in the type namespace"]
  m["t%"] --> r2["readVirSegment"] --> b["refused: bad, its text t%"]
```

**Caption:** A segment's mark and name rejoin to its text, and a mark with no name after it is refused.

**Formal spec**

[`vir-rules.ts:569-588`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L569-L588)

```typescript
export function readVirSegment(segment: string): VirSegmentRead {
  //@ ensures \result.kind === "name" || \result.kind === "unnamed" || \result.kind === "bad"
  // A segment of a VIR path reads back as written: its mark, disambiguator and name rejoin to its text, and a text that starts with a mark is read as that mark's shape or refused, never as a plain name.
  //@ ensures \result.kind === "name" && \result.type && \result.digits === "" ==> segment === "t%" + \result.name
  //@ ensures \result.kind === "name" && \result.digits !== "" ==> segment === (\result.type ? "tdis%" : "vdis%") + \result.digits + "%" + \result.name
  //@ ensures \result.kind === "name" && !\result.type && \result.digits === "" ==> segment === \result.name && markOf(segment) === ""
  //@ ensures \result.kind === "unnamed" ==> \result.name === segment && markOf(segment) !== "" && markOf(segment) !== "t%" && markOf(segment) !== "tdis%" && markOf(segment) !== "vdis%"
  //@ ensures segment === "" ==> \result.kind === "bad"
  //@ ensures markOf(segment) === "" && segment !== "" ==> \result.kind === "name" && !\result.type && \result.digits === "" && \result.name === segment
  //@ ensures markOf(segment) === "t%" ==> (segment.length > 2 ==> \result.kind === "name" && \result.type && \result.digits === "" && \result.name === segment.slice(2, segment.length)) && (segment.length <= 2 ==> \result.kind === "bad")
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") ==> (\result.kind === "name" <==> (digitRunEnd(segment, 5) > 5 && segment.slice(5, 6) !== "0" && segment.slice(digitRunEnd(segment, 5), digitRunEnd(segment, 5) + 1) === "%" && digitRunEnd(segment, 5) + 1 < segment.length)) && \result.kind !== "unnamed"
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") && \result.kind === "name" ==> (\result.type <==> markOf(segment) === "tdis%") && \result.digits === segment.slice(5, digitRunEnd(segment, 5)) && \result.name === segment.slice(digitRunEnd(segment, 5) + 1, segment.length)
  //@ ensures markOf(segment) === "ctor%" ==> (\result.kind === "unnamed" <==> (segment.slice(5, 6) !== "0" && digitRunEnd(segment, 5) === segment.length)) && \result.kind !== "name"
  //@ ensures isNumberedMark(markOf(segment)) ==> (\result.kind === "unnamed" <==> (segment.length > markOf(segment).length && digitRunEnd(segment, markOf(segment).length) === segment.length)) && \result.kind !== "name"
  //@ ensures \result.kind === "unnamed" ==> (\result.foreign <==> markOf(segment) === "foreign_mod%")
  //@ ensures \result.kind !== "unnamed" ==> !\result.foreign
  //@ ensures \result.kind !== "name" ==> !\result.type && \result.digits === "" && \result.name === segment
```

[`vir-rules.ts:544-558`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L544-L558)

```typescript
//@ pure
export function markOf(text: string): string {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === markOf(text)
  if (startsWithText(text, "t%")) return "t%";
  if (startsWithText(text, "tdis%")) return "tdis%";
  if (startsWithText(text, "vdis%")) return "vdis%";
  if (startsWithText(text, "ctor%")) return "ctor%";
  if (startsWithText(text, "impl&%")) return "impl&%";
  if (startsWithText(text, "foreign_mod%")) return "foreign_mod%";
  if (startsWithText(text, "opaque%")) return "opaque%";
  if (startsWithText(text, "closure%")) return "closure%";
  if (startsWithText(text, "anon_const%")) return "anon_const%";
  return "";
}
```

**Tests**

<details>
<summary>Scenario: t%io is the name io in the type namespace.</summary>

```gherkin
@test @proved @spotTypeName
Scenario: t%io is the name io in the type namespace.
  Given the segment t%io
  When  readVirSegment reads it
  Then  it is the name io, in the type namespace, with no disambiguator
```

</details>

<details>
<summary>Scenario: t% with no name after it is one Verus never writes.</summary>

```gherkin
@test @proved @spotTypeMarkAlone
Scenario: t% with no name after it is one Verus never writes.
  Given the segment t%
  When  readVirSegment reads it
  Then  it is refused: bad, with no namespace or disambiguator, its text t%, and not foreign
```

</details>

<details>
<summary>Scenario: refuted: type name in value namespace</summary>

```gherkin
@test @refuted @refuteTypeNameInValueNamespace
Scenario: refuted: type name in value namespace
  Given the segment t%io
  When  readVirSegment reads it
  Then  it would be in the value namespace, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a name Verus makes for an item of its own, which holds % but starts with no mark, is a plain name.</summary>

```gherkin
@test @proved @spotOwnMarkName
Scenario: a name Verus makes for an item of its own, which holds % but starts with no mark, is a plain name.
  Given the segment clone_clause_autoderived%
  When  readVirSegment reads it
  Then  it is that name, in the value namespace, with no disambiguator
```

</details>

</details>

<details>
<summary>A disambiguated name is its mark, then digits with no leading zero, then %, then a name that isn't empty.</summary>

```mermaid
flowchart LR
  s["vdis%10%helper"] --> r["readVirSegment"] --> n["the name helper, value namespace, digits 10"]
  z["tdis%01%A"] --> r2["readVirSegment"] --> b["refused: bad"]
```

**Caption:** A disambiguated name keeps its digits, 10, and digits with a leading zero are refused.

**Formal spec**

[`vir-rules.ts:569-588`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L569-L588)

```typescript
export function readVirSegment(segment: string): VirSegmentRead {
  //@ ensures \result.kind === "name" || \result.kind === "unnamed" || \result.kind === "bad"
  //@ ensures \result.kind === "name" && \result.type && \result.digits === "" ==> segment === "t%" + \result.name
  //@ ensures \result.kind === "name" && \result.digits !== "" ==> segment === (\result.type ? "tdis%" : "vdis%") + \result.digits + "%" + \result.name
  //@ ensures \result.kind === "name" && !\result.type && \result.digits === "" ==> segment === \result.name && markOf(segment) === ""
  //@ ensures \result.kind === "unnamed" ==> \result.name === segment && markOf(segment) !== "" && markOf(segment) !== "t%" && markOf(segment) !== "tdis%" && markOf(segment) !== "vdis%"
  //@ ensures segment === "" ==> \result.kind === "bad"
  //@ ensures markOf(segment) === "" && segment !== "" ==> \result.kind === "name" && !\result.type && \result.digits === "" && \result.name === segment
  //@ ensures markOf(segment) === "t%" ==> (segment.length > 2 ==> \result.kind === "name" && \result.type && \result.digits === "" && \result.name === segment.slice(2, segment.length)) && (segment.length <= 2 ==> \result.kind === "bad")
  // A disambiguated name is its mark, then digits with no leading zero, then %, then a name that isn't empty.
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") ==> (\result.kind === "name" <==> (digitRunEnd(segment, 5) > 5 && segment.slice(5, 6) !== "0" && segment.slice(digitRunEnd(segment, 5), digitRunEnd(segment, 5) + 1) === "%" && digitRunEnd(segment, 5) + 1 < segment.length)) && \result.kind !== "unnamed"
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") && \result.kind === "name" ==> (\result.type <==> markOf(segment) === "tdis%") && \result.digits === segment.slice(5, digitRunEnd(segment, 5)) && \result.name === segment.slice(digitRunEnd(segment, 5) + 1, segment.length)
  //@ ensures markOf(segment) === "ctor%" ==> (\result.kind === "unnamed" <==> (segment.slice(5, 6) !== "0" && digitRunEnd(segment, 5) === segment.length)) && \result.kind !== "name"
  //@ ensures isNumberedMark(markOf(segment)) ==> (\result.kind === "unnamed" <==> (segment.length > markOf(segment).length && digitRunEnd(segment, markOf(segment).length) === segment.length)) && \result.kind !== "name"
  //@ ensures \result.kind === "unnamed" ==> (\result.foreign <==> markOf(segment) === "foreign_mod%")
  //@ ensures \result.kind !== "unnamed" ==> !\result.foreign
  //@ ensures \result.kind !== "name" ==> !\result.type && \result.digits === "" && \result.name === segment
```

[`vir-rules.ts:491-497`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L491-L497)

```typescript
//@ pure
export function digitRunEnd(text: string, from: number): number {
  //@ type from nat
  //@ decreases text.length - from
  if (from >= text.length || !isDecimalDigit(text.slice(from, from + 1))) return from;
  return digitRunEnd(text, from + 1);
}
```

[`vir-rules.ts:483-488`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L483-L488)

```typescript
//@ pure
export function isDecimalDigit(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isDecimalDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}
```

[`vir-rules.ts:500-503`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L500-L503)

```typescript
export function digitRun(text: string, from: number): VirStop {
  //@ type from nat
  //@ type at nat
  //@ ensures \result.at === digitRunEnd(text, from)
```

**Tests**

<details>
<summary>Scenario: vdis%10%helper is the name helper in the value namespace, with rustc's disambiguator 10.</summary>

```gherkin
@test @proved @spotDisambiguated
Scenario: vdis%10%helper is the name helper in the value namespace, with rustc's disambiguator 10.
  Given the segment vdis%10%helper
  When  readVirSegment reads it
  Then  it is the name helper, in the value namespace, with the digits 10
```

</details>

<details>
<summary>Scenario: a disambiguator with a leading zero is one Verus never writes.</summary>

```gherkin
@test @proved @spotLeadingZero
Scenario: a disambiguator with a leading zero is one Verus never writes.
  Given the segment tdis%01%A
  When  readVirSegment reads it
  Then  it is refused: bad
```

</details>

<details>
<summary>Scenario: refuted: leading zero read</summary>

```gherkin
@test @refuted @refuteLeadingZeroRead
Scenario: refuted: leading zero read
  Given the segment tdis%01%A
  When  readVirSegment reads it
  Then  it would be a name, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>A segment with no name is ctor% with digits that have no leading zero, or none, or another mark with digits after it, and nothing else.</summary>

```mermaid
flowchart LR
  c["ctor%"] --> u1["no name, not foreign"]
  f["foreign_mod%3"] --> u2["no name, foreign"]
  i["impl#amp;%"] --> b["refused: bad"]
```

**Caption:** ctor% and foreign_mod%3 are segments with no name, and impl& with no number after its % is refused.

**Formal spec**

[`vir-rules.ts:569-588`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L569-L588)

```typescript
export function readVirSegment(segment: string): VirSegmentRead {
  //@ ensures \result.kind === "name" || \result.kind === "unnamed" || \result.kind === "bad"
  //@ ensures \result.kind === "name" && \result.type && \result.digits === "" ==> segment === "t%" + \result.name
  //@ ensures \result.kind === "name" && \result.digits !== "" ==> segment === (\result.type ? "tdis%" : "vdis%") + \result.digits + "%" + \result.name
  //@ ensures \result.kind === "name" && !\result.type && \result.digits === "" ==> segment === \result.name && markOf(segment) === ""
  //@ ensures \result.kind === "unnamed" ==> \result.name === segment && markOf(segment) !== "" && markOf(segment) !== "t%" && markOf(segment) !== "tdis%" && markOf(segment) !== "vdis%"
  //@ ensures segment === "" ==> \result.kind === "bad"
  //@ ensures markOf(segment) === "" && segment !== "" ==> \result.kind === "name" && !\result.type && \result.digits === "" && \result.name === segment
  //@ ensures markOf(segment) === "t%" ==> (segment.length > 2 ==> \result.kind === "name" && \result.type && \result.digits === "" && \result.name === segment.slice(2, segment.length)) && (segment.length <= 2 ==> \result.kind === "bad")
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") ==> (\result.kind === "name" <==> (digitRunEnd(segment, 5) > 5 && segment.slice(5, 6) !== "0" && segment.slice(digitRunEnd(segment, 5), digitRunEnd(segment, 5) + 1) === "%" && digitRunEnd(segment, 5) + 1 < segment.length)) && \result.kind !== "unnamed"
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") && \result.kind === "name" ==> (\result.type <==> markOf(segment) === "tdis%") && \result.digits === segment.slice(5, digitRunEnd(segment, 5)) && \result.name === segment.slice(digitRunEnd(segment, 5) + 1, segment.length)
  // A segment with no name is ctor% with digits that have no leading zero, or none, or another mark with digits after it, and nothing else.
  //@ ensures markOf(segment) === "ctor%" ==> (\result.kind === "unnamed" <==> (segment.slice(5, 6) !== "0" && digitRunEnd(segment, 5) === segment.length)) && \result.kind !== "name"
  //@ ensures isNumberedMark(markOf(segment)) ==> (\result.kind === "unnamed" <==> (segment.length > markOf(segment).length && digitRunEnd(segment, markOf(segment).length) === segment.length)) && \result.kind !== "name"
  //@ ensures \result.kind === "unnamed" ==> (\result.foreign <==> markOf(segment) === "foreign_mod%")
  //@ ensures \result.kind !== "unnamed" ==> !\result.foreign
  //@ ensures \result.kind !== "name" ==> !\result.type && \result.digits === "" && \result.name === segment
```

[`vir-rules.ts:561-566`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L561-L566)

```typescript
//@ pure
export function isNumberedMark(mark: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isNumberedMark(mark)
  return mark === "impl&%" || mark === "foreign_mod%" || mark === "opaque%" || mark === "closure%" || mark === "anon_const%";
}
```

**Tests**

<details>
<summary>Scenario: ctor% with no number is a segment with no name.</summary>

```gherkin
@test @proved @spotBareCtor
Scenario: ctor% with no number is a segment with no name.
  Given the segment ctor%
  When  readVirSegment reads it
  Then  it is a segment with no name, ctor%, not a foreign block's
```

</details>

<details>
<summary>Scenario: impl&% with no number is one Verus never writes.</summary>

```gherkin
@test @proved @spotImplWithoutNumber
Scenario: impl&% with no number is one Verus never writes.
  Given the segment impl&%
  When  readVirSegment reads it
  Then  it is refused: bad
```

</details>

<details>
<summary>Scenario: a foreign block's segment has no name, and is foreign.</summary>

```gherkin
@test @proved @spotForeignBlock
Scenario: a foreign block's segment has no name, and is foreign.
  Given the segment foreign_mod%3
  When  readVirSegment reads it
  Then  it is a segment with no name, foreign_mod%3, a foreign block's
```

</details>

</details>

<details>
<summary>A segment that isn't a name has no namespace and no disambiguator and keeps its text, and only a foreign block's is foreign.</summary>

```mermaid
flowchart LR
  c["closure%2"] --> r["readVirSegment"] --> u["no name: no namespace, no digits, text closure%2, not foreign"]
```

**Caption:** readVirSegment keeps closure%2 whole as a segment with no name, no namespace and no disambiguator.

**Formal spec**

[`vir-rules.ts:569-588`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L569-L588)

```typescript
export function readVirSegment(segment: string): VirSegmentRead {
  //@ ensures \result.kind === "name" || \result.kind === "unnamed" || \result.kind === "bad"
  //@ ensures \result.kind === "name" && \result.type && \result.digits === "" ==> segment === "t%" + \result.name
  //@ ensures \result.kind === "name" && \result.digits !== "" ==> segment === (\result.type ? "tdis%" : "vdis%") + \result.digits + "%" + \result.name
  //@ ensures \result.kind === "name" && !\result.type && \result.digits === "" ==> segment === \result.name && markOf(segment) === ""
  //@ ensures \result.kind === "unnamed" ==> \result.name === segment && markOf(segment) !== "" && markOf(segment) !== "t%" && markOf(segment) !== "tdis%" && markOf(segment) !== "vdis%"
  //@ ensures segment === "" ==> \result.kind === "bad"
  //@ ensures markOf(segment) === "" && segment !== "" ==> \result.kind === "name" && !\result.type && \result.digits === "" && \result.name === segment
  //@ ensures markOf(segment) === "t%" ==> (segment.length > 2 ==> \result.kind === "name" && \result.type && \result.digits === "" && \result.name === segment.slice(2, segment.length)) && (segment.length <= 2 ==> \result.kind === "bad")
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") ==> (\result.kind === "name" <==> (digitRunEnd(segment, 5) > 5 && segment.slice(5, 6) !== "0" && segment.slice(digitRunEnd(segment, 5), digitRunEnd(segment, 5) + 1) === "%" && digitRunEnd(segment, 5) + 1 < segment.length)) && \result.kind !== "unnamed"
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") && \result.kind === "name" ==> (\result.type <==> markOf(segment) === "tdis%") && \result.digits === segment.slice(5, digitRunEnd(segment, 5)) && \result.name === segment.slice(digitRunEnd(segment, 5) + 1, segment.length)
  //@ ensures markOf(segment) === "ctor%" ==> (\result.kind === "unnamed" <==> (segment.slice(5, 6) !== "0" && digitRunEnd(segment, 5) === segment.length)) && \result.kind !== "name"
  //@ ensures isNumberedMark(markOf(segment)) ==> (\result.kind === "unnamed" <==> (segment.length > markOf(segment).length && digitRunEnd(segment, markOf(segment).length) === segment.length)) && \result.kind !== "name"
  //@ ensures \result.kind === "unnamed" ==> (\result.foreign <==> markOf(segment) === "foreign_mod%")
  // A segment that isn't a name has no namespace and no disambiguator and keeps its text, and only a foreign block's is foreign.
  //@ ensures \result.kind !== "unnamed" ==> !\result.foreign
  //@ ensures \result.kind !== "name" ==> !\result.type && \result.digits === "" && \result.name === segment
```

**Tests**

<details>
<summary>Scenario: a closure's segment has no name, and isn't foreign.</summary>

```gherkin
@test @proved @spotClosure
Scenario: a closure's segment has no name, and isn't foreign.
  Given the segment closure%2
  When  readVirSegment reads it
  Then  it is a segment with no name, closure%2, not a foreign block's
```

</details>

</details>

<details>
<summary>A VIR path reads back as written: its crate, the text before its first ::, and its segments rejoin to it.</summary>

```mermaid
flowchart LR
  p["app::t%io::read_input"] --> r["readVirPathParts"] --> c["crate app; segments t%io and read_input"]
  q["a:::b"] --> r2["readVirPathParts"] --> d["crate a; the one segment :b"]
```

**Caption:** A path splits at its first :: into its crate, then at each :: into segments that rejoin to it.

**Formal spec**

[`vir-rules.ts:668-676`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L668-L676)

```typescript
export function readVirPathParts(text: string): VirPathParts {
  //@ ensures \result.crate <==> text.indexOf("::") > 0
  //@ ensures \result.crate ==> \result.krate === text.slice(0, text.indexOf("::"))
  //@ ensures \result.crate ==> (\result.segments.length === 0 <==> text.indexOf("::") + 2 === text.length)
  //@ ensures \result.crate && \result.segments.length > 0 ==> \result.segments === segmentsFrom(text.slice(text.indexOf("::") + 2, text.length), 0, 0, [])
  // A VIR path reads back as written: its crate, the text before its first ::, and its segments rejoin to it.
  //@ ensures \result.crate && \result.segments.length === 0 ==> text === \result.krate + "::"
  //@ ensures \result.crate && \result.segments.length > 0 ==> text === \result.krate + "::" + joinSegments(\result.segments, \result.segments.length)
  //@ ensures !\result.crate ==> \result.krate === "" && \result.segments.length === 0
```

[`vir-rules.ts:646-649`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L646-L649)

```typescript
export function splitSegments(rest: string): string[] {
  //@ type at nat
  //@ type from nat
  //@ ensures \result === segmentsFrom(rest, 0, 0, [])
```

[`vir-rules.ts:625-633`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L625-L633)

```typescript
//@ pure
export function segmentsFrom(rest: string, at: number, from: number, found: string[]): string[] {
  //@ type at nat
  //@ type from nat
  //@ decreases rest.length - at
  if (at >= rest.length) return [...found, rest.slice(from, rest.length)];
  if (rest.slice(at, at + 2) === "::") return segmentsFrom(rest, at + 2, at + 2, [...found, rest.slice(from, at)]);
  return segmentsFrom(rest, at + 1, from, found);
}
```

[`vir-rules.ts:636-643`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir-rules.ts#L636-L643)

```typescript
//@ pure
export function joinSegments(segments: string[], n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0 || n > segments.length) return "";
  if (n === 1) return segments[0]!;
  return joinSegments(segments, n - 1) + "::" + segments[n - 1]!;
}
```

**Tests**

<details>
<summary>Scenario: a crate's root module is its name and ::, with no segment.</summary>

```gherkin
@test @proved @spotRootModule
Scenario: a crate's root module is its name and ::, with no segment.
  Given the path increment::
  When  readVirPathParts reads it
  Then  it names the crate increment, with no segment
```

</details>

<details>
<summary>Scenario: a path splits into its crate and each segment.</summary>

```gherkin
@test @proved @spotPathSegments
Scenario: a path splits into its crate and each segment.
  Given the path app::t%io::read_input
  When  readVirPathParts reads it
  Then  it names the crate app, and the segments t%io and read_input
```

</details>

<details>
<summary>Scenario: three colons cut at the first two, as split("::") cuts them.</summary>

```gherkin
@test @proved @spotTripleColon
Scenario: three colons cut at the first two, as split("::") cuts them.
  Given the path a:::b
  When  readVirPathParts reads it
  Then  it names the crate a, and the one segment :b
```

</details>

<details>
<summary>Scenario: refuted: triple colon cut late</summary>

```gherkin
@test @refuted @refuteTripleColonCutLate
Scenario: refuted: triple colon cut late
  Given the path a:::b
  When  readVirPathParts reads it
  Then  the crate would be a:, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a path with nothing before its first :: names no crate.</summary>

```gherkin
@test @proved @spotNoCrate
Scenario: a path with nothing before its first :: names no crate.
  Given the path ::a
  When  readVirPathParts reads it
  Then  it names no crate, with an empty crate and no segment
```

</details>

<details>
<summary>Scenario: vir.ts reads every form and path as the regular expressions it replaced did, and refuses each log they refused with the same words</summary>

```gherkin
@integration @passed
Scenario: vir.ts reads every form and path as the regular expressions it replaced did, and refuses each log they refused with the same words
  Given 40,000 generated logs and 40,000 generated paths
  When  parseVir and readVirPath read each, and so does the code they replaced
  Then  each gives the same nodes, or the same refusal in the same words
```

</details>

</details>

<details>
<summary>The Rust lexing rule gives its comments and literals in order, each inside the source and none overlapping the next</summary>

```mermaid
flowchart LR
  S["source: #quot;a#quot; // b"] --> L1["literal 0 to 3"] --> C1["comment 4 to 8"]
```

**Caption:** The lexing rule's spans come in order, inside the source, each ending before the next starts. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:368-380`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L368-L380)

```typescript
export function rustSpans(chars: string[]): RustSpan[] {
  //@ type at nat
  //@ type line nat
  // The Rust lexing rule gives its comments and literals in order, each inside the source and none overlapping the next
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < \result[k].end && \result[k].end <= chars.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].end <= \result[k + 1].start)
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> startsNothing(chars, i))
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> spanRule(chars, i).end === i)
  //@ ensures forall(k: nat, k < \result.length ==> spanRule(chars, \result[k].start).end === \result[k].end && spanRule(chars, \result[k].start).comment === \result[k].comment && spanRule(chars, \result[k].start).lineComment === \result[k].lineComment)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].line === 1 + newlinesBefore(chars, \result[k].start))
```

**Tests**

<details>
<summary>Scenario: a whole string is one literal, from its opening quote to just past its closing one</summary>

```gherkin
@test @proved @spotStringSpanEnd
Scenario: a whole string is one literal, from its opening quote to just past its closing one
  Given the source "a"
  When  the Rust lexing rule reads it
  Then  it finds one literal, which ends after 3 code points
```

</details>

</details>

<details>
<summary>The Rust lexing rule leaves no quote, comment opener or char literal outside the comments and literals it finds</summary>

```mermaid
flowchart LR
  S["source: ab"] --> N["no quote, no comment opener, no char literal"] --> E["no spans"]
```

**Caption:** Code with nothing to open a comment or literal gives no spans, and every opener is inside one. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:368-380`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L368-L380)

```typescript
export function rustSpans(chars: string[]): RustSpan[] {
  //@ type at nat
  //@ type line nat
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < \result[k].end && \result[k].end <= chars.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].end <= \result[k + 1].start)
  // The Rust lexing rule leaves no quote, comment opener or char literal outside the comments and literals it finds
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> startsNothing(chars, i))
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> spanRule(chars, i).end === i)
  //@ ensures forall(k: nat, k < \result.length ==> spanRule(chars, \result[k].start).end === \result[k].end && spanRule(chars, \result[k].start).comment === \result[k].comment && spanRule(chars, \result[k].start).lineComment === \result[k].lineComment)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].line === 1 + newlinesBefore(chars, \result[k].start))
```

[`rust-text-rules.ts:95-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L95-L98)

```typescript
export function startsNothing(chars: string[], i: number): boolean {
  //@ type i nat
  return charAt(chars, i) !== "\"" && !opensComment(chars, i) && charLiteralLength(chars, i) === 0;
}
```

[`rust-text-rules.ts:89-92`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L89-L92)

```typescript
export function opensComment(chars: string[], i: number): boolean {
  //@ type i nat
  return charAt(chars, i) === "/" && (charAt(chars, i + 1) === "/" || charAt(chars, i + 1) === "*");
}
```

[`rust-text-rules.ts:70-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L70-L86)

```typescript
export function charLiteralLength(chars: string[], at: number): Offset {
  //@ type at nat
  if (charAt(chars, at) !== "'") return 0;
  const first = charAt(chars, at + 1);
  if (first === "\\") {
    const kind = charAt(chars, at + 2);
    if (kind === "u" && charAt(chars, at + 3) === "{") {
      const digits = hexDigitsFrom(chars, at + 4, 10);
      if (charAt(chars, at + 4 + digits) === "}" && charAt(chars, at + 5 + digits) === "'") return 6 + digits;
    }
    if (kind === "x" && isHexDigit(charAt(chars, at + 3)) && isHexDigit(charAt(chars, at + 4)) && charAt(chars, at + 5) === "'") return 6;
    if (kind !== "" && kind !== "\n" && kind !== "\r" && kind !== "\u2028" && kind !== "\u2029" && charAt(chars, at + 3) === "'") return 4;
    return 0;
  }
  if (first !== "" && first !== "'" && first !== "\n" && charAt(chars, at + 2) === "'") return 3;
  return 0;
}
```

**Tests**

<details>
<summary>Scenario: code with no quote, comment or char literal has no comments or literals</summary>

```gherkin
@test @proved @spotPlainCodeNoSpans
Scenario: code with no quote, comment or char literal has no comments or literals
  Given the source ab
  When  the Rust lexing rule reads it
  Then  it finds no comment or literal
```

</details>

<details>
<summary>Scenario: plain code has a literal</summary>

```gherkin
@test @refuted @refutePlainCodeNoSpans
Scenario: plain code has a literal
  Given the source ab
  When  the Rust lexing rule reads it
  Then  it finds one comment or literal
```

</details>

</details>

<details>
<summary>Each comment and literal the Rust lexing rule finds is the one the lexing rule reads where it starts, and it leaves as code only the points where none starts</summary>

```mermaid
flowchart LR
  S["/* a /* b */ c */ d"] --> O["outer opens at 0"] --> I["inner 5 to 12"] --> E["outer ends at 17"]
```

**Caption:** A block comment holding another ends at the close that balances the outer one. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:368-380`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L368-L380)

```typescript
export function rustSpans(chars: string[]): RustSpan[] {
  //@ type at nat
  //@ type line nat
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < \result[k].end && \result[k].end <= chars.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].end <= \result[k + 1].start)
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> startsNothing(chars, i))
  // Each comment and literal the Rust lexing rule finds is the one the lexing rule reads where it starts, and it leaves as code only the points where none starts
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> spanRule(chars, i).end === i)
  //@ ensures forall(k: nat, k < \result.length ==> spanRule(chars, \result[k].start).end === \result[k].end && spanRule(chars, \result[k].start).comment === \result[k].comment && spanRule(chars, \result[k].start).lineComment === \result[k].lineComment)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].line === 1 + newlinesBefore(chars, \result[k].start))
```

[`rust-text-rules.ts:191-206`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L191-L206)

```typescript
export function spanRule(chars: string[], at: number): SpanEnd {
  //@ type at nat
  const c = charAt(chars, at);
  const next = charAt(chars, at + 1);
  if (c === "/" && next === "/") return { end: lineEndFrom(chars, at), comment: true, lineComment: true };
  if (c === "/" && next === "*") return { end: blockEndFrom(chars, at + 2, 1), comment: true, lineComment: false };
  if ((c === "r" || c === "b" || c === "c") && !(at > 0 && isAsciiWordChar(charAt(chars, at - 1)))) {
    const raw = rawEndRule(chars, at);
    if (raw > 0) return { end: raw, comment: false, lineComment: false };
    if (opensByteLiteral(chars, at)) return { end: closeQuoteFrom(chars, charAt(chars, at + 1), at + 2), comment: false, lineComment: false };
    return { end: at, comment: false, lineComment: false };
  }
  if (c === "\"") return { end: closeQuoteFrom(chars, "\"", at + 1), comment: false, lineComment: false };
  if (c === "'") return { end: at + charLiteralLength(chars, at), comment: false, lineComment: false };
  return { end: at, comment: false, lineComment: false };
}
```

[`rust-text-rules.ts:101-107`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L101-L107)

```typescript
export function lineEndFrom(chars: string[], end: number): Offset {
  //@ type end nat
  //@ decreases chars.length - end
  if (end >= chars.length) return chars.length;
  if (charAt(chars, end) === "\n") return end;
  return lineEndFrom(chars, end + 1);
}
```

[`rust-text-rules.ts:110-121`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L110-L121)

```typescript
export function blockEndFrom(chars: string[], end: number, depth: number): Offset {
  //@ type end nat
  //@ type depth nat
  //@ decreases chars.length - end
  if (end >= chars.length) return chars.length;
  if (charAt(chars, end) === "/" && charAt(chars, end + 1) === "*") return blockEndFrom(chars, end + 2, depth + 1);
  if (charAt(chars, end) === "*" && charAt(chars, end + 1) === "/") {
    if (depth <= 1) return end + 2;
    return blockEndFrom(chars, end + 2, depth - 1);
  }
  return blockEndFrom(chars, end + 1, depth);
}
```

[`rust-text-rules.ts:124-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L124-L131)

```typescript
export function closeQuoteFrom(chars: string[], quote: string, end: number): Offset {
  //@ type end nat
  //@ decreases chars.length - end
  if (end >= chars.length) return chars.length;
  if (charAt(chars, end) === quote) return end + 1;
  if (charAt(chars, end) === "\\") return closeQuoteFrom(chars, quote, end + 2);
  return closeQuoteFrom(chars, quote, end + 1);
}
```

[`rust-text-rules.ts:173-180`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L173-L180)

```typescript
export function rawEndRule(chars: string[], at: number): Offset {
  //@ type at nat
  const hashStart = rawPrefixEnd(chars, at);
  if (hashStart === 0) return 0;
  const hashes = hashesFrom(chars, hashStart);
  if (hashStart + hashes >= at + 260 || charAt(chars, hashStart + hashes) !== "\"") return 0;
  return rawCloseFrom(chars, hashStart + hashes + 1, hashes);
}
```

[`rust-text-rules.ts:151-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L151-L158)

```typescript
export function rawCloseFrom(chars: string[], j: number, hashes: number): Offset {
  //@ type j nat
  //@ type hashes nat
  //@ decreases chars.length - j
  if (j >= chars.length) return chars.length;
  if (charAt(chars, j) === "\"" && allHashes(chars, j + 1, hashes)) return j + 1 + hashes;
  return rawCloseFrom(chars, j + 1, hashes);
}
```

**Tests**

<details>
<summary>Scenario: a block comment holding another runs to the close that ends the outer one</summary>

```gherkin
@test @proved @spotNestedComment
Scenario: a block comment holding another runs to the close that ends the outer one
  Given the source /* a /* b */ c */ d
  When  the lexing rule reads from its first code point
  Then  the comment ends after 17 code points
```

</details>

<details>
<summary>Scenario: block comments do not nest</summary>

```gherkin
@test @refuted @refuteNestedComment
Scenario: block comments do not nest
  Given the source /* a /* b */ c */ d
  When  the lexing rule reads from its first code point
  Then  the comment ends after 12 code points, at the first close
```

</details>

<details>
<summary>Scenario: a line comment stops before its newline</summary>

```gherkin
@test @proved @spotLineCommentEnd
Scenario: a line comment stops before its newline
  Given the source // x, a newline, and y
  When  the lexing rule reads from its first code point
  Then  the comment ends after 4 code points
```

</details>

<details>
<summary>Scenario: a line comment takes its newline</summary>

```gherkin
@test @refuted @refuteLineCommentEnd
Scenario: a line comment takes its newline
  Given the source // x, a newline, and y
  When  the lexing rule reads from its first code point
  Then  the comment ends after 5 code points
```

</details>

<details>
<summary>Scenario: a raw string with a hash runs past a plain quote inside it to the quote and hash that close it</summary>

```gherkin
@test @proved @spotRawStringHashes
Scenario: a raw string with a hash runs past a plain quote inside it to the quote and hash that close it
  Given the source r#"a"b"# z
  When  the lexing rule reads from its first code point
  Then  the literal ends after 8 code points
```

</details>

<details>
<summary>Scenario: a raw string closes at a plain quote</summary>

```gherkin
@test @refuted @refuteRawStringHashes
Scenario: a raw string closes at a plain quote
  Given the source r#"a"b"# z
  When  the lexing rule reads from its first code point
  Then  the literal ends after 5 code points
```

</details>

<details>
<summary>Scenario: a string runs past a quote escaped with a backslash</summary>

```gherkin
@test @proved @spotEscapedQuote
Scenario: a string runs past a quote escaped with a backslash
  Given the source "a\"b" c
  When  the lexing rule reads from its first code point
  Then  the literal ends after 6 code points
```

</details>

<details>
<summary>Scenario: an escaped quote closes a string</summary>

```gherkin
@test @refuted @refuteEscapedQuote
Scenario: an escaped quote closes a string
  Given the source "a\"b" c
  When  the lexing rule reads from its first code point
  Then  the literal ends after 4 code points
```

</details>

<details>
<summary>Scenario: one character between quotes is a char literal</summary>

```gherkin
@test @proved @spotCharLiteral
Scenario: one character between quotes is a char literal
  Given the source 'a' b
  When  the lexing rule reads from its first code point
  Then  the literal ends after 3 code points
```

</details>

<details>
<summary>Scenario: a quote and a name with no closing quote is a lifetime, which is code</summary>

```gherkin
@test @proved @spotLifetimeIsCode
Scenario: a quote and a name with no closing quote is a lifetime, which is code
  Given the source 'a b
  When  the lexing rule reads from its first code point
  Then  no comment or literal starts there
```

</details>

<details>
<summary>Scenario: a lifetime is a char literal</summary>

```gherkin
@test @refuted @refuteLifetimeIsCode
Scenario: a lifetime is a char literal
  Given the source 'a b
  When  the lexing rule reads from its first code point
  Then  a literal of 3 code points starts there
```

</details>

<details>
<summary>Scenario: a Unicode escape between quotes is one char literal</summary>

```gherkin
@test @proved @spotUnicodeEscapeChar
Scenario: a Unicode escape between quotes is one char literal
  Given the source '\u{1F600}' x
  When  the lexing rule reads from its first code point
  Then  the literal ends after 11 code points
```

</details>

<details>
<summary>Scenario: a hexadecimal escape between quotes is one char literal</summary>

```gherkin
@test @proved @spotHexEscapeChar
Scenario: a hexadecimal escape between quotes is one char literal
  Given the source '\x41' and a space
  When  the lexing rule reads from its first code point
  Then  the literal ends after 6 code points
```

</details>

<details>
<summary>Scenario: a byte raw string with a hash runs to its closing quote and hash</summary>

```gherkin
@test @proved @spotByteRawString
Scenario: a byte raw string with a hash runs to its closing quote and hash
  Given the source br#"x"# and a space
  When  the lexing rule reads from its first code point
  Then  the literal ends after 7 code points
```

</details>

<details>
<summary>Scenario: a C raw string with a hash runs to its closing quote and hash</summary>

```gherkin
@test @proved @spotCRawString
Scenario: a C raw string with a hash runs to its closing quote and hash
  Given the source cr#"x"#
  When  the lexing rule reads from its first code point
  Then  the literal ends after 7 code points
```

</details>

<details>
<summary>Scenario: a C string runs from its c to its closing quote</summary>

```gherkin
@test @proved @spotCString
Scenario: a C string runs from its c to its closing quote
  Given the source c"x" and a space
  When  the lexing rule reads from its first code point
  Then  the literal ends after 4 code points
```

</details>

<details>
<summary>Scenario: a byte char runs from its b to its closing quote</summary>

```gherkin
@test @proved @spotByteChar
Scenario: a byte char runs from its b to its closing quote
  Given the source b'x' and a space
  When  the lexing rule reads from its first code point
  Then  the literal ends after 4 code points
```

</details>

<details>
<summary>Scenario: an r that ends an identifier opens no raw string</summary>

```gherkin
@test @proved @spotIdentifierEndingInR
Scenario: an r that ends an identifier opens no raw string
  Given the source ar"x"
  When  the lexing rule reads from the r
  Then  no comment or literal starts there
```

</details>

<details>
<summary>Scenario: an r that ends an identifier opens a raw string</summary>

```gherkin
@test @refuted @refuteIdentifierEndingInR
Scenario: an r that ends an identifier opens a raw string
  Given the source ar"x"
  When  the lexing rule reads from the r
  Then  a literal runs to the end of the source
```

</details>

<details>
<summary>Scenario: a byte string runs from its b to its closing quote</summary>

```gherkin
@test @proved @spotByteString
Scenario: a byte string runs from its b to its closing quote
  Given the source b"x" y
  When  the lexing rule reads from its first code point
  Then  the literal ends after 4 code points
```

</details>

<details>
<summary>Scenario: a string that never closes runs to the source's end</summary>

```gherkin
@test @proved @spotUnclosedString
Scenario: a string that never closes runs to the source's end
  Given the source "abc
  When  the lexing rule reads from its first code point
  Then  the literal ends at the source's end, after 4 code points
```

</details>

<details>
<summary>Scenario: the hexadecimal digits are 0 to 9, a to f and A to F, and the characters either side of each range aren't</summary>

```gherkin
@test @proved @spotHexDigits
Scenario: the hexadecimal digits are 0 to 9, a to f and A to F, and the characters either side of each range aren't
  Given 0, 9, a, f, A, F, g, G, @, `, / and :
  When  the hex digit rule reads each
  Then  the first six are hexadecimal digits and the rest aren't
```

</details>

<details>
<summary>Scenario: A is no hexadecimal digit</summary>

```gherkin
@test @refuted @refuteHexDigits
Scenario: A is no hexadecimal digit
  Given A
  When  the hex digit rule reads it
  Then  it is no hexadecimal digit
```

</details>

<details>
<summary>Scenario: a backslash before a line break, a line or paragraph separator included, starts no char literal; one before t does</summary>

```gherkin
@test @proved @spotEscapedLineBreaks
Scenario: a backslash before a line break, a line or paragraph separator included, starts no char literal; one before t does
  Given a quote, a backslash, and then U+2028, U+2029, a newline, a carriage return or t, and a quote
  When  the char literal rule reads each from its quote
  Then  it reads 0, 0, 0, 0 and 4 code points
```

</details>

<details>
<summary>Scenario: an escaped line separator is a char literal</summary>

```gherkin
@test @refuted @refuteEscapedLineBreaks
Scenario: an escaped line separator is a char literal
  Given a quote, a backslash, U+2028 and a quote
  When  the char literal rule reads it
  Then  it reads 4 code points
```

</details>

<details>
<summary>Scenario: the space rule is JavaScript's \s on every UTF-16 unit</summary>

```gherkin
@integration @passed
Scenario: the space rule is JavaScript's \s on every UTF-16 unit
  Given every UTF-16 unit from 0 to 65535
  When  the space rule and JavaScript's \s read it
  Then  they agree
```

</details>

<details>
<summary>Scenario: each derive written in the source sits exactly where rustc's record says the code invoked it, whatever spaces, comments, line breaks and characters come before it</summary>

```gherkin
@integration @passed
Scenario: each derive written in the source sits exactly where rustc's record says the code invoked it, whatever spaces, comments, line breaks and characters come before it
  Given Rust sources with derives after spaces, comments, line breaks and other characters
  When  the mask finds each derive
  Then  it sits where rustc's record says the code invoked it
```

</details>

</details>

<details>
<summary>Each comment and literal's line is one more than the number of newlines before it</summary>

```mermaid
flowchart LR
  S["a, newline, #quot;a#quot;"] --> N["1 newline before the literal"] --> L["line 2"]
```

**Caption:** A span's line is one more than the newlines before it. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:368-380`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L368-L380)

```typescript
export function rustSpans(chars: string[]): RustSpan[] {
  //@ type at nat
  //@ type line nat
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < \result[k].end && \result[k].end <= chars.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].end <= \result[k + 1].start)
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> startsNothing(chars, i))
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> spanRule(chars, i).end === i)
  //@ ensures forall(k: nat, k < \result.length ==> spanRule(chars, \result[k].start).end === \result[k].end && spanRule(chars, \result[k].start).comment === \result[k].comment && spanRule(chars, \result[k].start).lineComment === \result[k].lineComment)
  // Each comment and literal's line is one more than the number of newlines before it
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].line === 1 + newlinesBefore(chars, \result[k].start))
```

[`rust-text-rules.ts:47-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L47-L52)

```typescript
export function newlinesBefore(chars: string[], n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return newlinesBefore(chars, n - 1) + (charAt(chars, n - 1) === "\n" ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: a string after a newline is one literal on the second line</summary>

```gherkin
@test @proved @spotStringOnSecondLine
Scenario: a string after a newline is one literal on the second line
  Given the source a newline and then "a"
  When  the Rust lexing rule reads it
  Then  it finds one literal, on line 2
```

</details>

<details>
<summary>Scenario: a range that ends before it starts holds no newlines</summary>

```gherkin
@test @proved @spotNewlinesBetweenReversed
Scenario: a range that ends before it starts holds no newlines
  Given the text newline, newline
  When  the newlines are counted from offset 2 up to offset 0
  Then  there are none
```

</details>

<details>
<summary>Scenario: a reversed range counts its newlines</summary>

```gherkin
@test @refuted @refuteNewlinesBetweenReversed
Scenario: a reversed range counts its newlines
  Given the text newline, newline
  When  the newlines are counted from offset 2 up to offset 0
  Then  there are 2
```

</details>

</details>

<details>
<summary>The bracket rule ends just past the first closing bracket at which the brackets from the opening one balance, or at the code's end when none does</summary>

```mermaid
flowchart LR
  S["(a[b])c"] --> D1["( depth 1"] --> D2["[ depth 2"] --> D3["] depth 1"] --> D4[") depth 0: ends at 6"]
```

**Caption:** The bracket rule ends just past the bracket that brings the depth back to zero. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:438-444`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L438-L444)

```typescript
export function closingBracket(code: string, open: number): Offset {
  //@ type open nat
  //@ type at nat
  // The bracket rule ends just past the first closing bracket at which the brackets from the opening one balance, or at the code's end when none does
  //@ ensures \result === code.length || open < \result && \result <= code.length && closesBracket(code.slice(\result - 1, \result)) && bracketDepth(code, open, \result) === 0
  //@ ensures forall(m: nat, open < m && m <= code.length && m < \result && closesBracket(code.slice(m - 1, m)) ==> bracketDepth(code, open, m) !== 0)
  //@ ensures \result === closeRule(code, open, open)
```

[`rust-text-rules.ts:418-425`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L418-L425)

```typescript
export function bracketDepth(code: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return 0;
  const c = code.slice(to - 1, to);
  return bracketDepth(code, from, to - 1) + (opensBracket(c) ? 1 : closesBracket(c) ? 0 - 1 : 0);
}
```

[`rust-text-rules.ts:428-435`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L428-L435)

```typescript
export function closeRule(code: string, open: number, at: number): Offset {
  //@ type open nat
  //@ type at nat
  //@ decreases code.length - at
  if (at >= code.length) return code.length;
  if (closesBracket(code.slice(at, at + 1)) && bracketDepth(code, open, at + 1) === 0) return at + 1;
  return closeRule(code, open, at + 1);
}
```

**Tests**

<details>
<summary>Scenario: the bracket that closes a round one holding a square one is the last round one</summary>

```gherkin
@test @proved @spotClosingBracket
Scenario: the bracket that closes a round one holding a square one is the last round one
  Given the code (a[b])c
  When  the bracket rule reads from the first bracket
  Then  it ends at offset 6, just past the second round bracket
```

</details>

<details>
<summary>Scenario: the first closing bracket closes</summary>

```gherkin
@test @refuted @refuteClosingBracket
Scenario: the first closing bracket closes
  Given the code (a[b])c
  When  the bracket rule reads from the first bracket
  Then  it ends at offset 5, just past the square bracket
```

</details>

<details>
<summary>Scenario: a bracket that never closes runs to the code's end</summary>

```gherkin
@test @proved @spotUnclosedBracket
Scenario: a bracket that never closes runs to the code's end
  Given the code (a
  When  the bracket rule reads from the bracket
  Then  it ends at the code's end, offset 2
```

</details>

</details>

<details>
<summary>The line rule gives an offset's line as one more than the number of newlines before it</summary>

```mermaid
flowchart LR
  T["a, newline, b, newline, c"] --> O["offset 4"] --> N["2 newlines before it"] --> L["line 3"]
```

**Caption:** An offset's line is one more than the newlines before it. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:478-483`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L478-L483)

```typescript
export function lineOf(text: string, at: number): Offset {
  //@ type at nat
  //@ type index nat
  //@ type line nat
  // The line rule gives an offset's line as one more than the number of newlines before it
  //@ ensures \result === 1 + newlinesBeforeText(text, at)
```

[`rust-text-rules.ts:470-475`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L470-L475)

```typescript
export function newlinesBeforeText(text: string, n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return newlinesBeforeText(text, n - 1) + (n <= text.length && text.slice(n - 1, n) === "\n" ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: an offset after two newlines is on the third line</summary>

```gherkin
@test @proved @spotThirdLine
Scenario: an offset after two newlines is on the third line
  Given the text a, newline, b, newline, c
  When  the line rule reads offset 4
  Then  it is on line 3
```

</details>

<details>
<summary>Scenario: lines count from zero</summary>

```gherkin
@test @refuted @refuteThirdLine
Scenario: lines count from zero
  Given the text a, newline, b, newline, c
  When  the line rule reads offset 4
  Then  it is on line 2
```

</details>

</details>

<details>
<summary>The word rule reads back from an offset over ASCII letters, digits and underscores, and stops before the first character that isn't one</summary>

```mermaid
flowchart LR
  C["let foo = 1"] --> B["read back from 7"] --> W["foo"] --> S["stops at the space"]
```

**Caption:** The word rule reads back over letters, digits and underscores, and stops at anything else. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:497-502`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L497-L502)

```typescript
export function wordBefore(code: string, stop: number): string {
  //@ type stop nat
  //@ type start nat
  //@ requires stop <= code.length
  // The word rule reads back from an offset over ASCII letters, digits and underscores, and stops before the first character that isn't one
  //@ ensures exists(s: nat, s <= stop && \result === code.slice(s, stop) && forall(j: nat, s <= j && j < stop ==> isAsciiWordChar(code.slice(j, j + 1))) && (s === 0 || !isAsciiWordChar(code.slice(s - 1, s))))
```

[`rust-text-rules.ts:37-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L37-L39)

```typescript
export function isAsciiWordChar(c: string): boolean {
  return c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_");
}
```

**Tests**

<details>
<summary>Scenario: the identifier before a space is the word that ends there, without the words before it</summary>

```gherkin
@test @proved @spotWordBefore
Scenario: the identifier before a space is the word that ends there, without the words before it
  Given the code let foo = 1
  When  the word rule reads back from offset 7
  Then  it gives "foo"
```

</details>

<details>
<summary>Scenario: a digit is part of the identifier it ends</summary>

```gherkin
@test @proved @spotWordWithDigit
Scenario: a digit is part of the identifier it ends
  Given the code let a9 = 1
  When  the word rule reads back from offset 6
  Then  it gives "a9"
```

</details>

<details>
<summary>Scenario: the word takes the words before it</summary>

```gherkin
@test @refuted @refuteWordBefore
Scenario: the word takes the words before it
  Given the code let foo = 1
  When  the word rule reads back from offset 7
  Then  it gives "let foo"
```

</details>

<details>
<summary>Scenario: the word characters are the ASCII letters, digits and underscore, and the characters either side of each range aren't</summary>

```gherkin
@test @proved @spotAsciiWordChars
Scenario: the word characters are the ASCII letters, digits and underscore, and the characters either side of each range aren't
  Given A, Z, a, z, 0, 9, _, @, [, `, {, /, :, é, ab and the empty text
  When  the word character rule reads each
  Then  the first seven are word characters and the rest aren't
```

</details>

<details>
<summary>Scenario: z is no word character</summary>

```gherkin
@test @refuted @refuteAsciiWordChars
Scenario: z is no word character
  Given z
  When  the word character rule reads it
  Then  it is no word character
```

</details>

</details>

<details>
<summary>The verus block rule gives, in order, each verus! macro body that no earlier one holds, from its brace to the bracket that closes it, and every other such body lies inside one it gives</summary>

```mermaid
flowchart LR
  C["verus! { a verus! { b } }"] --> O["outer body"] --> I["inner body lies inside it"]
```

**Caption:** Each verus! body the rule gives is one no earlier body holds, and every other lies inside one. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:602-608`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L602-L608)

```typescript
export function verusBlocks(code: string): CodeRange[] {
  //@ type i nat
  // The verus block rule gives, in order, each verus! macro body that no earlier one holds, from its brace to the bracket that closes it, and every other such body lies inside one it gives
  //@ ensures forall(k: nat, k < \result.length ==> exists(n: nat, n < code.length && verusOpenRule(code, n) > 0 && verusOpenRule(code, n) === \result[k].start) && \result[k].end === closeRule(code, \result[k].start, \result[k].start))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].start < \result[k + 1].start)
  //@ ensures forall(k: nat, forall(j: nat, j < k && k < \result.length ==> !(\result[j].start <= \result[k].start && \result[k].start < \result[j].end)))
  //@ ensures forall(n: nat, n < code.length && verusOpenRule(code, n) > 0 ==> exists(k: nat, k < \result.length && \result[k].start <= verusOpenRule(code, n) && verusOpenRule(code, n) < \result[k].end))
```

[`rust-text-rules.ts:551-559`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L551-L559)

```typescript
export function verusOpenRule(code: string, i: number): Offset {
  //@ type i nat
  if (i > 0 && isAsciiWordChar(code.slice(i - 1, i))) return 0;
  if (code.slice(i, i + 5) !== "verus") return 0;
  const bang = spacesFrom(code, i + 5);
  if (code.slice(bang, bang + 1) !== "!") return 0;
  const brace = spacesFrom(code, bang + 1);
  return code.slice(brace, brace + 1) === "{" ? brace : 0;
}
```

[`rust-text-rules.ts:524-530`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L524-L530)

```typescript
export function spacesFrom(code: string, from: number): Offset {
  //@ type from nat
  //@ decreases code.length - from
  if (from >= code.length) return from;
  if (isJsSpace(code.slice(from, from + 1))) return spacesFrom(code, from + 1);
  return from;
}
```

[`rust-text-rules.ts:517-521`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L517-L521)

```typescript
export function isJsSpace(c: string): boolean {
  return c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" ||
    c.length === 1 && c >= "\u2000" && c <= "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" ||
    c === "\u3000" || c === "\ufeff";
}
```

**Tests**

<details>
<summary>Scenario: a verus! macro with a space before its brace opens at the brace</summary>

```gherkin
@test @proved @spotVerusOpen
Scenario: a verus! macro with a space before its brace opens at the brace
  Given the code verus! {
  When  the verus block rule reads the macro at offset 0
  Then  its body opens at offset 7
```

</details>

<details>
<summary>Scenario: a tab and a newline are spaces around a verus! macro's bang</summary>

```gherkin
@test @proved @spotVerusOpenAcrossSpaces
Scenario: a tab and a newline are spaces around a verus! macro's bang
  Given the code verus, a tab, !, a newline and {
  When  the verus block rule reads the macro at offset 0
  Then  its body opens at offset 8
```

</details>

<details>
<summary>Scenario: verus at the end of a longer identifier is no verus! macro</summary>

```gherkin
@test @proved @spotVerusInsideWord
Scenario: verus at the end of a longer identifier is no verus! macro
  Given the code xverus!{
  When  the verus block rule reads from offset 1
  Then  no verus! macro starts there
```

</details>

<details>
<summary>Scenario: verus inside an identifier opens a body</summary>

```gherkin
@test @refuted @refuteVerusInsideWord
Scenario: verus inside an identifier opens a body
  Given the code xverus!{
  When  the verus block rule reads from offset 1
  Then  a body opens at offset 7
```

</details>

<details>
<summary>Scenario: a verus! body inside another is part of the outer one</summary>

```gherkin
@test @proved @spotOuterBlockOnly
Scenario: a verus! body inside another is part of the outer one
  Given the code verus!{ verus!{} }
  When  the verus block rule reads it
  Then  it gives one body
```

</details>

<details>
<summary>Scenario: the outer verus! body runs from its brace at 6 to just past the brace that closes it, at 18</summary>

```gherkin
@test @proved @spotOuterBlockRange
Scenario: the outer verus! body runs from its brace at 6 to just past the brace that closes it, at 18
  Given the code verus!{ verus!{} }
  When  the verus block rule reads it
  Then  the body it gives runs from 6 to 18
```

</details>

<details>
<summary>Scenario: an inner verus! body is given separately</summary>

```gherkin
@test @refuted @refuteOuterBlockOnly
Scenario: an inner verus! body is given separately
  Given the code verus!{ verus!{} }
  When  the verus block rule reads it
  Then  it gives two bodies
```

</details>

</details>

<details>
<summary>The attribute rule gives every attribute of masked code in order, each from its hash to the bracket that closes its own, and nothing else</summary>

```mermaid
flowchart LR
  C["# ! [x]"] --> H["hash at 0"] --> B["bracket at 4"] --> E["attribute to its closing ]"]
```

**Caption:** An attribute runs from its hash to the bracket that closes its own, spaces after # and ! allowed. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`rust-text-rules.ts:635-640`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L635-L640)

```typescript
export function attributeRanges(code: string): AttributeRange[] {
  //@ type i nat
  // The attribute rule gives every attribute of masked code in order, each from its hash to the bracket that closes its own, and nothing else
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < code.length && \result[k].open === attributeOpenRule(code, \result[k].start) && \result[k].open > 0 && \result[k].end === closeRule(code, \result[k].open, \result[k].open))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].start < \result[k + 1].start)
  //@ ensures forall(n: nat, n < code.length && attributeOpenRule(code, n) > 0 ==> exists(k: nat, k < \result.length && \result[k].start === n))
```

[`rust-text-rules.ts:576-582`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rust-text-rules.ts#L576-L582)

```typescript
export function attributeOpenRule(code: string, i: number): Offset {
  //@ type i nat
  if (code.slice(i, i + 1) !== "#") return 0;
  const first = spacesFrom(code, i + 1);
  const bracket = code.slice(first, first + 1) === "!" ? spacesFrom(code, first + 1) : first;
  return code.slice(bracket, bracket + 1) === "[" ? bracket : 0;
}
```

**Tests**

<details>
<summary>Scenario: an inner attribute with spaces after its hash and bang opens at its bracket</summary>

```gherkin
@test @proved @spotAttributeOpen
Scenario: an inner attribute with spaces after its hash and bang opens at its bracket
  Given the code # ! [x]
  When  the attribute rule reads the hash at offset 0
  Then  the attribute opens at offset 4
```

</details>

<details>
<summary>Scenario: an outer and an inner attribute are both attributes</summary>

```gherkin
@test @proved @spotTwoAttributes
Scenario: an outer and an inner attribute are both attributes
  Given the code #[a] #![b]
  When  the attribute rule reads it
  Then  it gives two attributes
```

</details>

<details>
<summary>Scenario: each attribute runs from its hash, through its own bracket, to just past the bracket that closes it</summary>

```gherkin
@test @proved @spotAttributeRanges
Scenario: each attribute runs from its hash, through its own bracket, to just past the bracket that closes it
  Given the code #[a] #![b]
  When  the attribute rule reads it
  Then  it gives 0, 1, 4 for #[a] and 5, 7, 10 for #![b]
```

</details>

<details>
<summary>Scenario: an inner attribute is missed</summary>

```gherkin
@test @refuted @refuteTwoAttributes
Scenario: an inner attribute is missed
  Given the code #[a] #![b]
  When  the attribute rule reads it
  Then  it gives one attribute
```

</details>

</details>

<details>
<summary>The stand-in rule replaces each identifier of the code that is one of the names by that name's stand-in, and keeps every other code point as it is</summary>

```mermaid
flowchart LR
  C["let é;"] --> R["é has stand-in p0"] --> W["let p0;"]
```

**Caption:** Each identifier that is a name becomes its stand-in, and every other code point stays. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`ascii-rules.ts:266-274`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L266-L274)

```typescript
export function toStandInPoints(text: string[], masked: boolean[], startChars: string[], partChars: string[], names: string[][], index: Map<string, number>, standIns: string[][]): string[] {
  //@ type i nat
  //@ type e nat
  //@ type j nat
  //@ requires forall(m: nat, m < names.length ==> index.has(names[m].join("")) && index.get(names[m].join("")) === m)
  // The stand-in rule replaces each identifier of the code that is one of the names by that name's stand-in, and keeps every other code point as it is
  //@ ensures \result === standInFrom(text, masked, startChars, partChars, names, standIns, 0, 0)
  //@ ensures names.length === standIns.length && forall(c: nat, c < startChars.length ==> partChars.includes(startChars[c])) && forall(m: nat, m < standIns.length ==> standIns[m].length > 0 && forall(j: nat, j < standIns[m].length ==> partChars.includes(standIns[m][j]))) && forall(m: nat, forall(l: nat, m < l && l < standIns.length ==> !samePointsFrom(standIns[m], standIns[l], 0))) && forall(m: nat, forall(p: nat, m < standIns.length && p <= text.length ==> !occursFrom(text, standIns[m], p, 0))) && forall(s: nat, s < text.length && identifierAt(text, masked, startChars, partChars, 0, false, s) && entryFrom(names, text.slice(s, partEnd(text, masked, partChars, s + 1)), 0) < names.length ==> (s === 0 || !identifierPointAt(text, partChars, s - 1)) && !identifierPointAt(text, partChars, partEnd(text, masked, partChars, s + 1))) ==> readBackFrom(\result, partChars, names, standIns, 0) === text
```

[`ascii-rules.ts:152-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L152-L165)

```typescript
export function standInFrom(text: string[], masked: boolean[], startChars: string[], partChars: string[], names: string[][], standIns: string[][], i: number, skip: number): string[] {
  //@ type i nat
  //@ type skip nat
  //@ type e nat
  //@ type k nat
  //@ decreases text.length - i
  if (i >= text.length) return [];
  if (skip > 0) return standInFrom(text, masked, startChars, partChars, names, standIns, i + 1, skip - 1);
  if (!startsAt(text, masked, startChars, i)) return [text[i]!, ...standInFrom(text, masked, startChars, partChars, names, standIns, i + 1, 0)];
  const e = partEnd(text, masked, partChars, i + 1);
  const k = entryFrom(names, text.slice(i, e), 0);
  const piece = k < names.length && k < standIns.length ? standIns.slice(k, k + 1)[0]! : text.slice(i, e);
  return [...piece, ...standInFrom(text, masked, startChars, partChars, names, standIns, i + 1, e > i ? e - i - 1 : 0)];
}
```

[`ascii-rules.ts:16-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L16-L19)

```typescript
export function startsAt(text: string[], masked: boolean[], startChars: string[], i: number): boolean {
  //@ type i nat
  return i < text.length && i < masked.length && !masked[i]! && startChars.includes(text[i]!);
}
```

[`ascii-rules.ts:50-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L50-L56)

```typescript
export function partEnd(text: string[], masked: boolean[], partChars: string[], j: number): Offset {
  //@ type j nat
  //@ decreases text.length - j
  if (j >= text.length) return text.length;
  if (!continuesAt(text, masked, partChars, j)) return j;
  return partEnd(text, masked, partChars, j + 1);
}
```

[`ascii-rules.ts:105-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L105-L111)

```typescript
export function entryFrom(names: string[][], name: string[], k: number): Offset {
  //@ type k nat
  //@ decreases names.length - k
  if (k >= names.length) return names.length;
  if (samePointsFrom(names[k]!, name, 0)) return k;
  return entryFrom(names, name, k + 1);
}
```

**Tests**

<details>
<summary>Scenario: an identifier with a stand-in is replaced by it, and the code around it stays</summary>

```gherkin
@test @proved @spotStandInReplaces
Scenario: an identifier with a stand-in is replaced by it, and the code around it stays
  Given the code let é; with the stand-in p0 for é
  When  the stand-in rule writes it
  Then  it writes let p0;
```

</details>

<details>
<summary>Scenario: the identifier is kept</summary>

```gherkin
@test @refuted @refuteStandInReplaces
Scenario: the identifier is kept
  Given the code let é; with the stand-in p0 for é
  When  the stand-in rule writes it
  Then  it writes let é;
```

</details>

<details>
<summary>Scenario: the same word in a literal stays as written</summary>

```gherkin
@test @proved @spotLiteralKept
Scenario: the same word in a literal stays as written
  Given the string literal "é" with the stand-in p0 for é
  When  the stand-in rule writes it
  Then  it writes "é"
```

</details>

<details>
<summary>Scenario: a literal's word is replaced</summary>

```gherkin
@test @refuted @refuteLiteralKept
Scenario: a literal's word is replaced
  Given the string literal "é" with the stand-in p0 for é
  When  the stand-in rule writes it
  Then  it writes "p0"
```

</details>

<details>
<summary>Scenario: an identifier that only begins with a name is not that name</summary>

```gherkin
@test @proved @spotLongerIdentifierKept
Scenario: an identifier that only begins with a name is not that name
  Given the code éx with the stand-in p0 for é
  When  the stand-in rule writes it
  Then  it writes éx
```

</details>

<details>
<summary>Scenario: with two names, each identifier gets its own name's stand-in</summary>

```gherkin
@test @proved @spotTwoEntries
Scenario: with two names, each identifier gets its own name's stand-in
  Given the code é 未 with the stand-ins p0 for é and p1 for 未
  When  the stand-in rule writes it
  Then  it writes p0 p1
```

</details>

<details>
<summary>Scenario: a name inside a longer identifier is replaced</summary>

```gherkin
@test @refuted @refuteLongerIdentifierKept
Scenario: a name inside a longer identifier is replaced
  Given the code éx with the stand-in p0 for é
  When  the stand-in rule writes it
  Then  it writes p0x
```

</details>

<details>
<summary>Scenario: a start past the text's end gives the text's end</summary>

```gherkin
@test @proved @spotPartEndAtPastEnd
Scenario: a start past the text's end gives the text's end
  Given the text a
  When  the end of the identifier code points is read from offset 2, past the text's end
  Then  it is the text's end, offset 1
```

</details>

<details>
<summary>Scenario: a start past the text's end is kept</summary>

```gherkin
@test @refuted @refutePartEndAtPastEnd
Scenario: a start past the text's end is kept
  Given the text a
  When  the end of the identifier code points is read from offset 2, past the text's end
  Then  it is offset 2
```

</details>

</details>

<details>
<summary>Reading stand-ins back gives the original text when the stand-ins are distinct, nowhere in it and made of identifier code points, and no identifier code point touches a replaced identifier</summary>

```mermaid
flowchart LR
  T["p0 x"] --> R["p0 read back as é"] --> O["é x"]
```

**Caption:** Reading stand-ins back gives the original text when the stand-ins are distinct and fresh. Value domain: offsets are string indexes, whole and non-negative. The lexer reads code points and compares each with ASCII literals; Lean strings can't hold lone surrogates, so the committed Node check covers them. The code-string rules count UTF-16 units in Node and code points in Lean, so the proofs hold on BMP code, and the Node check reads every contract in JavaScript on astral and surrogate samples.

**Formal spec**

[`ascii-rules.ts:266-274`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L266-L274)

```typescript
export function toStandInPoints(text: string[], masked: boolean[], startChars: string[], partChars: string[], names: string[][], index: Map<string, number>, standIns: string[][]): string[] {
  //@ type i nat
  //@ type e nat
  //@ type j nat
  //@ requires forall(m: nat, m < names.length ==> index.has(names[m].join("")) && index.get(names[m].join("")) === m)
  //@ ensures \result === standInFrom(text, masked, startChars, partChars, names, standIns, 0, 0)
  // Reading stand-ins back gives the original text when the stand-ins are distinct, nowhere in it and made of identifier code points, and no identifier code point touches a replaced identifier
  //@ ensures names.length === standIns.length && forall(c: nat, c < startChars.length ==> partChars.includes(startChars[c])) && forall(m: nat, m < standIns.length ==> standIns[m].length > 0 && forall(j: nat, j < standIns[m].length ==> partChars.includes(standIns[m][j]))) && forall(m: nat, forall(l: nat, m < l && l < standIns.length ==> !samePointsFrom(standIns[m], standIns[l], 0))) && forall(m: nat, forall(p: nat, m < standIns.length && p <= text.length ==> !occursFrom(text, standIns[m], p, 0))) && forall(s: nat, s < text.length && identifierAt(text, masked, startChars, partChars, 0, false, s) && entryFrom(names, text.slice(s, partEnd(text, masked, partChars, s + 1)), 0) < names.length ==> (s === 0 || !identifierPointAt(text, partChars, s - 1)) && !identifierPointAt(text, partChars, partEnd(text, masked, partChars, s + 1))) ==> readBackFrom(\result, partChars, names, standIns, 0) === text
```

[`ascii-rules.ts:141-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L141-L146)

```typescript
export function readBackFrom(text: string[], partChars: string[], names: string[][], standIns: string[][], k: number): string[] {
  //@ type k nat
  //@ decreases standIns.length - k
  if (k >= standIns.length || k >= names.length) return text;
  return readBackFrom(replacedFrom(text, partChars, standIns[k]!, names[k]!, 0, 0), partChars, names, standIns, k + 1);
}
```

[`ascii-rules.ts:130-138`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L130-L138)

```typescript
export function replacedFrom(text: string[], partChars: string[], word: string[], name: string[], p: number, skip: number): string[] {
  //@ type p nat
  //@ type skip nat
  //@ decreases text.length - p
  if (p >= text.length) return [];
  if (skip > 0) return replacedFrom(text, partChars, word, name, p + 1, skip - 1);
  if (wholeAt(text, partChars, word, p)) return [...name, ...replacedFrom(text, partChars, word, name, p + 1, word.length > 0 ? word.length - 1 : 0)];
  return [text[p]!, ...replacedFrom(text, partChars, word, name, p + 1, 0)];
}
```

[`ascii-rules.ts:123-127`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L123-L127)

```typescript
export function wholeAt(text: string[], partChars: string[], word: string[], p: number): boolean {
  //@ type p nat
  return word.length > 0 && p + word.length <= text.length && occursFrom(text, word, p, 0) && (p === 0 || !partChars.includes(text[p - 1]!)) &&
    (p + word.length >= text.length || !partChars.includes(text.slice(p + word.length, p + word.length + 1)[0]!));
}
```

[`ascii-rules.ts:62-70`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii-rules.ts#L62-L70)

```typescript
export function identifierAt(text: string[], masked: boolean[], startChars: string[], partChars: string[], i: number, inside: boolean, s: number): boolean {
  //@ type i nat
  //@ type s nat
  //@ decreases text.length - i
  if (i >= text.length) return false;
  if (inside && continuesAt(text, masked, partChars, i)) return identifierAt(text, masked, startChars, partChars, i + 1, true, s);
  if (startsAt(text, masked, startChars, i)) return i === s || identifierAt(text, masked, startChars, partChars, i + 1, true, s);
  return identifierAt(text, masked, startChars, partChars, i + 1, false, s);
}
```

**Tests**

<details>
<summary>Scenario: a whole stand-in is read back as its name</summary>

```gherkin
@test @proved @spotReadBack
Scenario: a whole stand-in is read back as its name
  Given the text p0 x with the stand-in p0 for é
  When  the stand-ins are read back
  Then  the text is é x
```

</details>

<details>
<summary>Scenario: a stand-in that runs on into more identifier code points is not read back</summary>

```gherkin
@test @proved @spotPartOfLongerKept
Scenario: a stand-in that runs on into more identifier code points is not read back
  Given the text p0x with the stand-in p0 for é
  When  the stand-ins are read back
  Then  the text stays p0x
```

</details>

<details>
<summary>Scenario: a stand-in inside a longer word is read back</summary>

```gherkin
@test @refuted @refutePartOfLongerKept
Scenario: a stand-in inside a longer word is read back
  Given the text p0x with the stand-in p0 for é
  When  the stand-ins are read back
  Then  the text is éx
```

</details>

<details>
<summary>Scenario: with two names, reading back gives each identifier again</summary>

```gherkin
@test @proved @spotTwoEntriesRoundTrip
Scenario: with two names, reading back gives each identifier again
  Given the code é 未 with the stand-ins p0 for é and p1 for 未
  When  the stand-in rule writes it and the stand-ins are read back
  Then  the text is é 未 again
```

</details>

<details>
<summary>Scenario: reading back what the stand-in rule wrote gives the source again</summary>

```gherkin
@test @proved @spotRoundTrip
Scenario: reading back what the stand-in rule wrote gives the source again
  Given the code fn é() with the stand-in p0 for é
  When  the stand-in rule writes it and the stand-ins are read back
  Then  the text is fn é() again
```

</details>

</details>

<details>
<summary>A derive's list opens at the ( right after the word derive and any spaces, where no letter, digit or _ touches the word</summary>

```mermaid
flowchart LR
  t["#[derive (Clone)]"] --> w["the word derive at 2"] --> s["one space"] --> o["( at 9"]
```

**Caption:** After the word derive and its spaces, the list opens at the ( at offset 9.

**Formal spec**

[`derive-rules.ts:105-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L105-L109)

```typescript
export function deriveListOpen(text: string, at: number): number {
  //@ type at nat
  // A derive's list opens at the ( right after the word derive and any spaces, where no letter, digit or _ touches the word
  //@ ensures deriveWordAt(text, at) && text.slice(spacesEnd(text, at + 6), spacesEnd(text, at + 6) + 1) === "(" ==> \result === spacesEnd(text, at + 6)
  //@ ensures !(deriveWordAt(text, at) && text.slice(spacesEnd(text, at + 6), spacesEnd(text, at + 6) + 1) === "(") ==> \result === 0 - 1
```

[`derive-rules.ts:96-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L96-L102)

```typescript
//@ pure
export function deriveWordAt(text: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === deriveWordAt(text, i)
  //@ type i nat
  return text.slice(i, i + 6) === "derive" && (i === 0 || !isAsciiWordChar(text.slice(i - 1, i))) && !isAsciiWordChar(text.slice(i + 6, i + 7));
}
```

[`derive-rules.ts:40-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L40-L47)

```typescript
//@ pure
export function spacesEnd(text: string, i: number): number {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (!isSpace(text.slice(i, i + 1))) return i;
  return spacesEnd(text, i + 1);
}
```

**Tests**

<details>
<summary>Scenario: a derive's list opens at the ( after the word and its spaces</summary>

```gherkin
@test @proved @spotListOpensAfterSpaces
Scenario: a derive's list opens at the ( after the word and its spaces
  Given the attributes #[derive (Clone)]
  When  the list of the derive at 2 is found
  Then  it opens at 9
```

</details>

<details>
<summary>Scenario: a word that only ends in derive opens no list</summary>

```gherkin
@test @proved @spotLongerWordOpensNone
Scenario: a word that only ends in derive opens no list
  Given the attributes #[my_derive(Clone)]
  When  the list of the derive at 5 is found
  Then  there is none, -1
```

</details>

<details>
<summary>Scenario: a word character right before derive keeps it from being the word</summary>

```gherkin
@test @proved @spotWordCharBeforeOpensNone
Scenario: a word character right before derive keeps it from being the word
  Given the text _derive(A)
  When  the list of the derive at 1 is found
  Then  there is none, -1
```

</details>

<details>
<summary>Scenario: the word derive with no ( after it opens no list</summary>

```gherkin
@test @proved @spotDeriveWithoutListOpensNone
Scenario: the word derive with no ( after it opens no list
  Given the text derive = 1
  When  the list of the derive at 0 is found
  Then  there is none, -1
```

</details>

<details>
<summary>Scenario: the list opening one past the (</summary>

```gherkin
@test @refuted @refuteListOpensAtWordEnd
Scenario: the list opening one past the (
  Given the attributes #[derive (Clone)]
  When  the list of the derive at 2 is found
  Then  Lean can't prove it opens at 10
```

</details>

<details>
<summary>Scenario: a longer word opening a list</summary>

```gherkin
@test @refuted @refuteLongerWordOpensList
Scenario: a longer word opening a list
  Given the attributes #[my_derive(Clone)]
  When  the list of the derive at 5 is found
  Then  Lean can't prove it opens at 11
```

</details>

<details>
<summary>Scenario: a list opened after a word character</summary>

```gherkin
@test @refuted @refuteWordCharBeforeOpensList
Scenario: a list opened after a word character
  Given the text _derive(A)
  When  the list of the derive at 1 is found
  Then  Lean can't prove it opens at 7
```

</details>

<details>
<summary>Scenario: a list with no (</summary>

```gherkin
@test @refuted @refuteDeriveWithoutListOpens
Scenario: a list with no (
  Given the text derive = 1
  When  the list of the derive at 0 is found
  Then  Lean can't prove it opens at 7
```

</details>

<details>
<summary>Scenario: derive entries read as the code they replaced read them, on texts with spaces of every kind, astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: derive entries read as the code they replaced read them, on texts with spaces of every kind, astral characters and lone surrogates
  Given random texts of derive words, lists, paths, spaces of every kind, astral characters and lone surrogates
  When  deriveEntries reads them
  Then  it answers as the code it replaced did
```

</details>

</details>

<details>
<summary>A derive's entry is its path with the spaces left out, the piece of it after its last ::, and where its first and last characters that aren't spaces are</summary>

```mermaid
flowchart LR
  t["␠core␠::␠cmp␠::␠Eq␠"] --> p["path core::cmp::Eq"] --> n["name Eq"]
  t --> r["from 1 to 18"]
```

**Caption:** The entry's path drops its spaces, its name is the last piece, and it spans its first and last characters that aren't spaces.

**Formal spec**

[`derive-rules.ts:168-180`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L168-L180)

```typescript
export function entryAt(text: string, from: number, to: number): EntryRead {
  //@ type from nat
  //@ type to nat
  //@ type pos nat
  //@ type start nat
  //@ type back nat
  //@ type i nat
  //@ requires from <= to
  // A derive's entry is its path with the spaces left out, the piece of it after its last ::, and where its first and last characters that aren't spaces are
  //@ ensures \result.path === withoutSpaces(text, from, to)
  //@ ensures \result.name === \result.path.slice(lastPieceFrom(\result.path, 0, 0), \result.path.length)
  //@ ensures \result.start === firstNonSpace(text, from, to)
  //@ ensures \result.end === spacesStart(text, from, to)
```

[`derive-rules.ts:117-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L117-L126)

```typescript
//@ pure
export function withoutSpaces(text: string, from: number, to: number): string {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return "";
  const c = text.slice(to - 1, to);
  if (isSpace(c)) return withoutSpaces(text, from, to - 1);
  return withoutSpaces(text, from, to - 1) + c;
}
```

[`derive-rules.ts:151-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L151-L158)

```typescript
//@ pure
export function lastPieceFrom(path: string, i: number, start: number): number {
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return start;
  if (path.slice(i, i + 2) === "::") return lastPieceFrom(path, i + 2, i + 2);
  return lastPieceFrom(path, i + 1, start);
}
```

[`derive-rules.ts:129-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L129-L137)

```typescript
//@ pure
export function firstNonSpace(text: string, i: number, to: number): number {
  //@ type i nat
  //@ type to nat
  //@ decreases to - i
  if (i >= to) return i;
  if (!isSpace(text.slice(i, i + 1))) return i;
  return firstNonSpace(text, i + 1, to);
}
```

[`derive-rules.ts:140-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L140-L148)

```typescript
//@ pure
export function spacesStart(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return to;
  if (!isSpace(text.slice(to - 1, to))) return to;
  return spacesStart(text, from, to - 1);
}
```

**Tests**

<details>
<summary>Scenario: an entry's path leaves its spaces out, and its name is the piece after the last ::</summary>

```gherkin
@test @proved @spotEntryPathAndName
Scenario: an entry's path leaves its spaces out, and its name is the piece after the last ::
  Given the text ␠core␠::␠cmp␠::␠Eq␠ from 0 to 19
  When  the entry is read
  Then  its path is core::cmp::Eq and its name Eq
  And   it starts at 1 and ends at 18
```

</details>

<details>
<summary>Scenario: a path split at :: from the left keeps the third colon in its last piece</summary>

```gherkin
@test @proved @spotTripleColonName
Scenario: a path split at :: from the left keeps the third colon in its last piece
  Given the text a:::b from 0 to 5
  When  the entry is read
  Then  its name is :b
```

</details>

<details>
<summary>Scenario: an entry keeping its spaces</summary>

```gherkin
@test @refuted @refuteEntryKeepsSpaces
Scenario: an entry keeping its spaces
  Given the text ␠core␠::␠cmp␠::␠Eq␠ from 0 to 19
  When  the entry is read
  Then  Lean can't prove its path is ␠core␠::␠cmp␠::␠Eq␠
```

</details>

<details>
<summary>Scenario: a name after the last two colons</summary>

```gherkin
@test @refuted @refuteNameAfterLastTwoColons
Scenario: a name after the last two colons
  Given the text a:::b from 0 to 5
  When  the entry is read
  Then  Lean can't prove its name is b
```

</details>

</details>

<details>
<summary>An impl's derive is read from the context's digits after the first automatically_derived its attributes write as automatically_derived /* n#c */ ], c</summary>

```mermaid
flowchart LR
  a["#[automatically_derived /* 442#4 */]"] --> w["the word at 2"] --> c["/* 442#4 */ ]"] --> r["context 4"]
```

**Caption:** The context is the digits after the # in the comment that follows the first automatically_derived of that shape.

**Formal spec**

[`derive-rules.ts:324-328`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L324-L328)

```typescript
export function derivedContext(attributes: string): string {
  //@ type pos nat
  // An impl's derive is read from the context's digits after the first automatically_derived its attributes write as automatically_derived /* n#c */ ], c
  //@ ensures \result !== "" ==> exists(i: nat, i < attributes.length && derivedContextAt(attributes, i) === \result && forall(j: nat, j < i ==> derivedContextAt(attributes, j) === ""))
  //@ ensures \result === "" ==> forall(j: nat, j < attributes.length ==> derivedContextAt(attributes, j) === "")
```

[`derive-rules.ts:266-273`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L266-L273)

```typescript
//@ pure
export function derivedContextAt(text: string, i: number): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === derivedContextAt(text, i)
  //@ type i nat
  if (!derivedWordAt(text, i)) return "";
  return contextFrom(text, i + 21, 0, "");
}
```

[`derive-rules.ts:223-229`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L223-L229)

```typescript
//@ pure
export function derivedWordAt(text: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === derivedWordAt(text, i)
  //@ type i nat
  return text.slice(i, i + 21) === "automatically_derived" && (i === 0 || !isAsciiWordChar(text.slice(i - 1, i)));
}
```

[`derive-rules.ts:238-263`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L238-L263)

```typescript
//@ pure
export function contextFrom(text: string, i: number, state: number, digits: string): string {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return "";
  const c = text.slice(i, i + 1);
  const digit = digitOf(c);
  const space = isSpace(c);
  if (state === 0 && space) return contextFrom(text, i + 1, 0, digits);
  if (state === 0 && c === "/") return contextFrom(text, i + 1, 1, digits);
  if (state === 1 && c === "*") return contextFrom(text, i + 1, 2, digits);
  if (state === 2 && space) return contextFrom(text, i + 1, 2, digits);
  if (state === 2 && digit >= 0) return contextFrom(text, i + 1, 3, digits);
  if (state === 3 && digit >= 0) return contextFrom(text, i + 1, 3, digits);
  if (state === 3 && c === "#") return contextFrom(text, i + 1, 4, digits);
  if (state === 4 && digit >= 0) return contextFrom(text, i + 1, 5, c);
  if (state === 5 && digit >= 0) return contextFrom(text, i + 1, 5, digits + c);
  if (state === 5 && space) return contextFrom(text, i + 1, 6, digits);
  if (state === 5 && c === "*") return contextFrom(text, i + 1, 7, digits);
  if (state === 6 && space) return contextFrom(text, i + 1, 6, digits);
  if (state === 6 && c === "*") return contextFrom(text, i + 1, 7, digits);
  if (state === 7 && c === "/") return contextFrom(text, i + 1, 8, digits);
  if (state === 8 && space) return contextFrom(text, i + 1, 8, digits);
  if (state === 8 && c === "]") return digits;
  return "";
}
```

**Tests**

<details>
<summary>Scenario: automatically_derived's comment names the syntax context after its #</summary>

```gherkin
@test @proved @spotDerivedContext
Scenario: automatically_derived's comment names the syntax context after its #
  Given the attributes #[automatically_derived /* 442#4 */]
  When  the context is read
  Then  it is 4
```

</details>

<details>
<summary>Scenario: a longer word that ends in automatically_derived names no context</summary>

```gherkin
@test @proved @spotPrefixedWordNamesNone
Scenario: a longer word that ends in automatically_derived names no context
  Given the attributes #[not_automatically_derived /* 1#2 */]
  When  the context is read
  Then  there is none, the empty text
```

</details>

<details>
<summary>Scenario: automatically_derived with no comment names no context</summary>

```gherkin
@test @proved @spotNoCommentNamesNone
Scenario: automatically_derived with no comment names no context
  Given the attributes #[automatically_derived]
  When  the context is read
  Then  there is none, the empty text
```

</details>

<details>
<summary>Scenario: the number before the #</summary>

```gherkin
@test @refuted @refuteContextIsFirstNumber
Scenario: the number before the #
  Given the attributes #[automatically_derived /* 442#4 */]
  When  the context is read
  Then  Lean can't prove it is 442
```

</details>

<details>
<summary>Scenario: a longer word naming a context</summary>

```gherkin
@test @refuted @refutePrefixedWordNamesContext
Scenario: a longer word naming a context
  Given the attributes #[not_automatically_derived /* 1#2 */]
  When  the context is read
  Then  Lean can't prove it is 2
```

</details>

<details>
<summary>Scenario: no comment naming a context</summary>

```gherkin
@test @refuted @refuteNoCommentNamesContext
Scenario: no comment naming a context
  Given the attributes #[automatically_derived]
  When  the context is read
  Then  Lean can't prove it is 0
```

</details>

</details>

<details>
<summary>A span reads exactly when the text is file:line:column: line:column (#context) with each number and the context digits and the file one line, and then reads as those</summary>

```mermaid
flowchart RL
  t["C:/w/a:b.rs:3:14: 3:19 (#0)"] --> x["context 0"] --> e["to 3:19"] --> s["from 3:14"] --> f["file C:/w/a:b.rs"]
```

**Caption:** A span is read from its end back, so the file is everything before the colon its four numbers follow.

**Formal spec**

[`derive-rules.ts:404-410`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L404-L410)

```typescript
export function readSpanText(text: string): SpanRead {
  //@ type n nat
  // A span reads exactly when the text is file:line:column: line:column (#context) with each number and the context digits and the file one line, and then reads as those
  //@ ensures \result.ok ==> text === \result.file + ":" + \result.fromLine + ":" + \result.fromColumn + ": " + \result.toLine + ":" + \result.toColumn + " (#" + \result.context + ")"
  //@ ensures \result.ok ==> allDigits(\result.fromLine) && allDigits(\result.fromColumn) && allDigits(\result.toLine) && allDigits(\result.toColumn) && allDigits(\result.context)
  //@ ensures \result.ok ==> \result.file.length > 0 && forall(k: nat, k < \result.file.length ==> !isLineEnd(\result.file.slice(k, k + 1)))
  //@ ensures forall(file: string, forall(a: string, forall(b: string, forall(c: string, forall(d: string, forall(x: string, text === file + ":" + a + ":" + b + ": " + c + ":" + d + " (#" + x + ")" && file.length > 0 && forall(k: nat, k < file.length ==> !isLineEnd(file.slice(k, k + 1))) && allDigits(a) && allDigits(b) && allDigits(c) && allDigits(d) && allDigits(x) ==> \result.ok && \result.file === file && \result.fromLine === a && \result.fromColumn === b && \result.toLine === c && \result.toColumn === d && \result.context === x))))))
```

[`derive-rules.ts:362-368`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L362-L368)

```typescript
export function digitRunStart(text: string, to: number): number {
  //@ type d nat
  //@ requires 0 <= to && to <= text.length
  // Note: one step of reading a span back from its end.
  //@ ensures 0 <= \result && \result <= to
  //@ ensures forall(k: nat, \result <= k && k < to ==> digitOf(text.slice(k, k + 1)) >= 0)
  //@ ensures \result === 0 || digitOf(text.slice(\result - 1, \result)) < 0
```

[`derive-rules.ts:383-387`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L383-L387)

```typescript
export function oneLineUpTo(text: string, to: number): boolean {
  //@ type j nat
  //@ requires 0 <= to && to <= text.length
  // Note: one step of reading a span's file.
  //@ ensures \result === forall(k: nat, k < to ==> !isLineEnd(text.slice(k, k + 1)))
```

[`derive-rules.ts:346-351`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L346-L351)

```typescript
//@ pure
export function allDigits(text: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === allDigits(text)
  return text.length > 0 && digitsEnd(text, 0) === text.length;
}
```

[`derive-rules.ts:354-359`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L354-L359)

```typescript
//@ pure
export function isLineEnd(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}
```

[`derive-rules.ts:50-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L50-L57)

```typescript
//@ pure
export function digitsEnd(text: string, i: number): number {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (digitOf(text.slice(i, i + 1)) < 0) return i;
  return digitsEnd(text, i + 1);
}
```

[`derive-rules.ts:31-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L31-L37)

```typescript
//@ pure
export function digitOf(c: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === digitOf(c)
  if (c.length !== 1) return 0 - 1;
  return "0123456789".indexOf(c);
}
```

**Tests**

<details>
<summary>Scenario: a text that isn't one character is no digit</summary>

```gherkin
@test @proved @spotEmptyIsNoDigit
Scenario: a text that isn't one character is no digit
  Given the empty text
  When  its digit is read
  Then  it is none, -1
```

</details>

<details>
<summary>Scenario: the empty text read as the digit 0</summary>

```gherkin
@test @refuted @refuteEmptyIsDigitZero
Scenario: the empty text read as the digit 0
  Given the empty text
  When  its digit is read
  Then  Lean can't prove it is 0
```

</details>

<details>
<summary>Scenario: a span reads its file, numbers and context from the end back</summary>

```gherkin
@test @proved @spotSpanRead
Scenario: a span reads its file, numbers and context from the end back
  Given the text src/lib.rs:22:42: 22:47 (#9)
  When  the span is read
  Then  it reads, with the file src/lib.rs, the first line 22, the last column 47 and the context 9
```

</details>

<details>
<summary>Scenario: a file whose name holds colons keeps them</summary>

```gherkin
@test @proved @spotSpanFileWithColons
Scenario: a file whose name holds colons keeps them
  Given the text C:/w/a:b.rs:3:14: 3:19 (#0)
  When  the span is read
  Then  it reads, with the file C:/w/a:b.rs
```

</details>

<details>
<summary>Scenario: a text with no numbers reads as no span</summary>

```gherkin
@test @proved @spotNoSpan
Scenario: a text with no numbers reads as no span
  Given the text no-location (#0)
  When  the span is read
  Then  it doesn't read
```

</details>

<details>
<summary>Scenario: a file that takes the first line</summary>

```gherkin
@test @refuted @refuteSpanFileTakesANumber
Scenario: a file that takes the first line
  Given the text src/lib.rs:22:42: 22:47 (#9)
  When  the span is read
  Then  Lean can't prove the file is src/lib.rs:22
```

</details>

<details>
<summary>Scenario: a file that ends at the first colon</summary>

```gherkin
@test @refuted @refuteSpanFileEndsAtFirstColon
Scenario: a file that ends at the first colon
  Given the text C:/w/a:b.rs:3:14: 3:19 (#0)
  When  the span is read
  Then  Lean can't prove the file is C
```

</details>

<details>
<summary>Scenario: a text with no numbers as a span</summary>

```gherkin
@test @refuted @refuteTextWithoutNumbersIsASpan
Scenario: a text with no numbers as a span
  Given the text no-location (#0)
  When  the span is read
  Then  Lean can't prove it reads
```

</details>

<details>
<summary>Scenario: rustc's spans and local expansions read as the expressions they replaced read them</summary>

```gherkin
@integration @passed
Scenario: rustc's spans and local expansions read as the expressions they replaced read them
  Given 40 000 texts of spans' pieces, line ends and lone surrogates, and expansion ids up to past 2^53
  When  readSpan and the expansion reader read them
  Then  each answers as the regular expression it replaced did
```

</details>

</details>

<details>
<summary>A local expansion's number is read only from crate0::{{expn digits }}, as those digits, and any other id reads as none</summary>

```mermaid
flowchart LR
  a["crate0::{{expn12}}"] --> d["12"]
  b["crate1::{{expn12}}"] --> n["none"]
```

**Caption:** Only this crate's expansion ids read, as their digits; another crate's reads as none.

**Formal spec**

[`derive-rules.ts:429-432`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L429-L432)

```typescript
export function localExpansionOf(text: string): string {
  //@ type n nat
  // A local expansion's number is read only from crate0::{{expn digits }}, as those digits, and any other id reads as none
  //@ ensures \result === (text.length > 16 && text.slice(0, 14) === "crate0::{{expn" && text.slice(text.length - 2, text.length) === "}}" && allDigits(text.slice(14, text.length - 2)) ? text.slice(14, text.length - 2) : "")
```

[`derive-rules.ts:346-351`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L346-L351)

```typescript
//@ pure
export function allDigits(text: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === allDigits(text)
  return text.length > 0 && digitsEnd(text, 0) === text.length;
}
```

**Tests**

<details>
<summary>Scenario: a local expansion's id reads as its number's digits</summary>

```gherkin
@test @proved @spotLocalExpansion
Scenario: a local expansion's id reads as its number's digits
  Given the id crate0::{{expn12}}
  When  the expansion's number is read
  Then  it is 12
```

</details>

<details>
<summary>Scenario: another crate's expansion reads as none</summary>

```gherkin
@test @proved @spotOtherCrateExpansion
Scenario: another crate's expansion reads as none
  Given the id crate1::{{expn12}}
  When  the expansion's number is read
  Then  there is none, the empty text
```

</details>

<details>
<summary>Scenario: a local id read as none</summary>

```gherkin
@test @refuted @refuteLocalExpansionUnread
Scenario: a local id read as none
  Given the id crate0::{{expn12}}
  When  the expansion's number is read
  Then  Lean can't prove there is none
```

</details>

<details>
<summary>Scenario: another crate's id read</summary>

```gherkin
@test @refuted @refuteOtherCrateExpansionRead
Scenario: another crate's id read
  Given the id crate1::{{expn12}}
  When  the expansion's number is read
  Then  Lean can't prove it is 12
```

</details>

</details>

<details>
<summary>An expansion is compared token by token, leaving out only a comma right before a closing brace</summary>

```mermaid
flowchart LR
  a["x , }"] --> k["x }"]
  b[", )"] --> l[", )"]
```

**Caption:** Only a comma right before a closing brace is left out; every other token is kept.

**Formal spec**

[`derive-rules.ts:442-445`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L442-L445)

```typescript
export function keptToken(tokens: string[], i: number): boolean {
  //@ type i nat
  // An expansion is compared token by token, leaving out only a comma right before a closing brace
  //@ ensures \result === !(tokens[i] === "," && i + 1 < tokens.length && tokens[i + 1] === "}")
```

**Tests**

<details>
<summary>Scenario: a comma right before a closing brace is left out</summary>

```gherkin
@test @proved @spotCommaBeforeBraceDropped
Scenario: a comma right before a closing brace is left out
  Given the tokens x , }
  When  the comma at 1 is checked
  Then  it is left out
```

</details>

<details>
<summary>Scenario: a comma before anything else is kept</summary>

```gherkin
@test @proved @spotCommaBeforeParenKept
Scenario: a comma before anything else is kept
  Given the tokens , )
  When  the comma at 0 is checked
  Then  it is kept
```

</details>

<details>
<summary>Scenario: a comma before a brace kept</summary>

```gherkin
@test @refuted @refuteCommaBeforeBraceKept
Scenario: a comma before a brace kept
  Given the tokens x , }
  When  the comma at 1 is checked
  Then  Lean can't prove it is kept
```

</details>

<details>
<summary>Scenario: a comma before a parenthesis left out</summary>

```gherkin
@test @refuted @refuteCommaBeforeParenDropped
Scenario: a comma before a parenthesis left out
  Given the tokens , )
  When  the comma at 0 is checked
  Then  Lean can't prove it is left out
```

</details>

</details>

<details>
<summary>A place lies around a stretch exactly when one that differs starts at or before the stretch's start and ends at or after its end</summary>

```mermaid
flowchart LR
  p0["0..10, same"] --- s["stretch 3..4"]
  p1["2..4, differs"] --> f["found: place 1"]
  p2["5..6, differs"] -.starts after 3.- s
```

**Caption:** Place 1 differs and covers 3 to 4; place 0 doesn't differ and place 2 starts too late.

**Formal spec**

[`derive-rules.ts:521-530`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L521-L530)

```typescript
export function aroundOf(starts: number[], ends: number[], differs: boolean[], furthest: number[], start: number, end: number): number {
  //@ requires ends.length === starts.length && differs.length === starts.length && furthest.length === starts.length
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  //@ requires forall(k: nat, k < starts.length ==> furthest[k] >= 0 - 1 && furthest[k] <= k)
  //@ requires forall(k: nat, k < starts.length && furthest[k] >= 0 ==> differs[furthest[k]])
  //@ requires forall(k: nat, forall(j: nat, j <= k && k < starts.length && differs[j] ==> furthest[k] >= 0 && ends[j] <= ends[furthest[k]]))
  // A place lies around a stretch exactly when one that differs starts at or before the stretch's start and ends at or after its end
  //@ ensures \result >= 0 - 1
  //@ ensures \result >= 0 ==> \result < starts.length && differs[\result] && starts[\result] <= start && ends[\result] >= end
  //@ ensures \result < 0 ==> forall(j: nat, j < starts.length && differs[j] && starts[j] <= start ==> ends[j] < end)
```

[`derive-rules.ts:487-495`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L487-L495)

```typescript
export function furthestDiffering(ends: number[], differs: boolean[]): number[] {
  //@ type k nat
  //@ requires ends.length === differs.length
  // Note: what the lookup of a place around a stretch reads, built once.
  //@ ensures \result.length === ends.length
  //@ ensures forall(k: nat, k < ends.length ==> \result[k] >= 0 - 1 && \result[k] <= k)
  //@ ensures forall(k: nat, k < ends.length && \result[k] >= 0 ==> differs[\result[k]])
  //@ ensures forall(k: nat, forall(j: nat, j <= k && k < ends.length && differs[j] ==> \result[k] >= 0 && ends[j] <= ends[\result[k]]))
  //@ ensures forall(k: nat, forall(j: nat, k < ends.length && j < \result[k] && differs[j] ==> ends[j] < ends[\result[k]]))
```

[`derive-rules.ts:460-468`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L460-L468)

```typescript
export function countStartsUpTo(starts: number[], offset: number): number {
  //@ type low nat
  //@ type high nat
  //@ type middle nat
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  // Note: the count the lookups below read, found in log time.
  //@ ensures \result >= 0 && \result <= starts.length
  //@ ensures forall(j: nat, j < \result ==> starts[j] <= offset)
  //@ ensures forall(j: nat, \result <= j && j < starts.length ==> starts[j] > offset)
```

[`derive-rules.ts:450-457`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L450-L457)

```typescript
//@ pure
export function countAtOrBefore(starts: number[], offset: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (n <= starts.length && starts[n - 1]! <= offset) return countAtOrBefore(starts, offset, n - 1) + 1;
  return countAtOrBefore(starts, offset, n - 1);
}
```

**Tests**

<details>
<summary>Scenario: a place that differs and lies around the stretch is found</summary>

```gherkin
@test @proved @spotPlaceAround
Scenario: a place that differs and lies around the stretch is found
  Given places 0..10 (same), 2..4 and 5..6 (differ)
  When  the place around 3..4 is looked up
  Then  it is place 1
```

</details>

<details>
<summary>Scenario: of places that differ and end alike, the first is the one that ends last</summary>

```gherkin
@test @proved @spotEarliestOfEqualEnds
Scenario: of places that differ and end alike, the first is the one that ends last
  Given two places that differ, both ending at 5
  When  the place that ends last among the first two is found
  Then  it is place 0
```

</details>

<details>
<summary>Scenario: a place around the stretch that doesn't differ is never found</summary>

```gherkin
@test @proved @spotSamePlaceNotFound
Scenario: a place around the stretch that doesn't differ is never found
  Given places 0..10 (same), 2..4 and 5..6 (differ)
  When  the place around 3..5 is looked up
  Then  there is none, -1
```

</details>

<details>
<summary>Scenario: the later of two places that end alike</summary>

```gherkin
@test @refuted @refuteLaterOfEqualEndsKept
Scenario: the later of two places that end alike
  Given two places that differ, both ending at 5
  When  the place that ends last among the first two is found
  Then  Lean can't prove it is place 1
```

</details>

<details>
<summary>Scenario: the place that doesn't differ</summary>

```gherkin
@test @refuted @refutePlaceThatDoesntDifferFound
Scenario: the place that doesn't differ
  Given places 0..10 (same), 2..4 and 5..6 (differ)
  When  the place around 3..4 is looked up
  Then  Lean can't prove it is place 0
```

</details>

<details>
<summary>Scenario: a place that ends before the stretch</summary>

```gherkin
@test @refuted @refuteShortPlaceFound
Scenario: a place that ends before the stretch
  Given places 0..10 (same), 2..4 and 5..6 (differ)
  When  the place around 3..5 is looked up
  Then  Lean can't prove it is place 1
```

</details>

<details>
<summary>Scenario: the lookup of an attribute around a derive finds one of another macro exactly when one starts at or before the derive and ends at or after it, as a check of every place finds</summary>

```gherkin
@integration @passed
Scenario: the lookup of an attribute around a derive finds one of another macro exactly when one starts at or before the derive and ends at or after it, as a check of every place finds
  Given 2 000 random sets of places and stretches
  When  aroundLookup looks each stretch up
  Then  it finds a place exactly when a check of every place finds one
```

</details>

</details>

<details>
<summary>An offset in a marked text reads back as itself less the lengths of the marks that start at or before it, or as none when it is inside the last of them</summary>

```mermaid
flowchart LR
  m["##abc####defghij##"] --> o9["offset 9 is d"] --> b9["reads back as 3"]
  m --> o6["offset 6 is in a mark"] --> n["none"]
```

**Caption:** Offset 9 of the marked text reads back as 3; offset 6, inside a mark, reads as none.

**Formal spec**

[`derive-rules.ts:577-584`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L577-L584)

```typescript
export function unmarkedAt(ats: number[], lengths: number[], starts: number[], offset: number): Unmarked {
  //@ requires lengths.length === ats.length && starts.length === ats.length
  //@ requires forall(k: nat, k < ats.length ==> starts[k] === ats[k] + lengthsBefore(lengths, k))
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  // An offset in a marked text reads back as itself less the lengths of the marks that start at or before it, or as none when it is inside the last of them
  //@ ensures \result.inside === (countAtOrBefore(starts, offset, starts.length) > 0 && offset < starts[countAtOrBefore(starts, offset, starts.length) - 1] + lengths[countAtOrBefore(starts, offset, starts.length) - 1])
  //@ ensures !\result.inside ==> forall(c: nat, c === countAtOrBefore(starts, offset, starts.length) ==> \result.offset === offset - lengthsBefore(lengths, c))
  //@ ensures countAtOrBefore(starts, offset, starts.length) <= starts.length
```

[`derive-rules.ts:549-554`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L549-L554)

```typescript
export function markedStarts(ats: number[], lengths: number[]): number[] {
  //@ type k nat
  //@ requires ats.length === lengths.length
  // Note: what the lookup of an offset in a marked text reads, built once.
  //@ ensures \result.length === ats.length
  //@ ensures forall(k: nat, k < ats.length ==> \result[k] === ats[k] + lengthsBefore(lengths, k))
```

[`derive-rules.ts:460-468`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L460-L468)

```typescript
export function countStartsUpTo(starts: number[], offset: number): number {
  //@ type low nat
  //@ type high nat
  //@ type middle nat
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  // Note: the count the lookups below read, found in log time.
  //@ ensures \result >= 0 && \result <= starts.length
  //@ ensures forall(j: nat, j < \result ==> starts[j] <= offset)
  //@ ensures forall(j: nat, \result <= j && j < starts.length ==> starts[j] > offset)
```

[`derive-rules.ts:450-457`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L450-L457)

```typescript
//@ pure
export function countAtOrBefore(starts: number[], offset: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (n <= starts.length && starts[n - 1]! <= offset) return countAtOrBefore(starts, offset, n - 1) + 1;
  return countAtOrBefore(starts, offset, n - 1);
}
```

[`derive-rules.ts:540-546`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derive-rules.ts#L540-L546)

```typescript
//@ pure
export function lengthsBefore(lengths: number[], k: number): number {
  //@ type k nat
  //@ decreases k
  if (k === 0) return 0;
  return lengthsBefore(lengths, k - 1) + (k <= lengths.length ? lengths[k - 1]! : 0);
}
```

**Tests**

<details>
<summary>Scenario: an offset after marks reads back less their lengths</summary>

```gherkin
@test @proved @spotOffsetAfterMarks
Scenario: an offset after marks reads back less their lengths
  Given marks at 0, 3, 3 and 10, of lengths 2, 3, 1 and 2
  When  offset 9 of the marked text reads back
  Then  it is 3, outside every mark
```

</details>

<details>
<summary>Scenario: an offset inside a mark reads back as none</summary>

```gherkin
@test @proved @spotOffsetInsideMark
Scenario: an offset inside a mark reads back as none
  Given marks at 0, 3, 3 and 10, of lengths 2, 3, 1 and 2
  When  offset 6 of the marked text reads back
  Then  it is inside a mark
```

</details>

<details>
<summary>Scenario: an offset after marks kept</summary>

```gherkin
@test @refuted @refuteOffsetAfterMarksKept
Scenario: an offset after marks kept
  Given the same marks
  When  offset 9 reads back
  Then  Lean can't prove it is 9
```

</details>

<details>
<summary>Scenario: an offset inside a mark read</summary>

```gherkin
@test @refuted @refuteOffsetInsideMarkRead
Scenario: an offset inside a mark read
  Given the same marks
  When  offset 6 reads back
  Then  Lean can't prove it is outside every mark
```

</details>

</details>

<details>
<summary>A verifier item counts as the build's only while the build has more of its key than the verifier's items before it</summary>

```mermaid
flowchart LR
  B["build: a, b, d"] --> M["matchedInOrder"]
  V["verifier: a, a, b, c, d"] --> M
  M --> R["true, false, true, false, true"]
```

**Caption:** The build has one item keyed a, so the verifier's first a is the build's and its second is not; c, which the build lacks, is not either, and b and d are.

**Formal spec**

[`expand-rules.ts:58-63`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L58-L63)

```typescript
export function matchedInOrder(plain: string[], verifier: string[]): boolean[] {
  //@ type k nat
  //@ type i nat
  // A verifier item counts as the build's only while the build has more of its key than the verifier's items before it
  //@ ensures \result.length === verifier.length
  //@ ensures forall(i: nat, i < verifier.length ==> (\result[i] <==> countIn(verifier, verifier[i], i) < countIn(plain, verifier[i], plain.length)))
```

[`expand-rules.ts:43-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L43-L52)

```typescript
//@ pure
export function countIn(keys: string[], key: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === countIn(keys, key, n)
  //@ type n nat
  //@ requires n <= keys.length
  //@ decreases n
  if (n === 0) return 0;
  return countIn(keys, key, n - 1) + (keys[n - 1] === key ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: the verifier's second item of a key the build has once isn't the build's, nor is a key the build lacks</summary>

```gherkin
@test @proved @spotMatchedInOrder
Scenario: the verifier's second item of a key the build has once isn't the build's, nor is a key the build lacks
  Given the build's keys a, b, d and the verifier's keys a, a, b, c, d
  When  matchedInOrder matches them
  Then  it gives true, false, true, false, true
```

</details>

<details>
<summary>Scenario: an item matched past the build's items of its key</summary>

```gherkin
@test @refuted @refuteMatchedInOrder
Scenario: an item matched past the build's items of its key
  Given the build's keys a, b, d and the verifier's keys a, a, b, c, d
  When  matchedInOrder matches them
  Then  Lean can't prove the second is matched
```

</details>

<details>
<summary>Scenario: the build's and the verifier's items are matched by key as the counting they replaced matched them, and meet their contracts</summary>

```gherkin
@integration @passed
Scenario: the build's and the verifier's items are matched by key as the counting they replaced matched them, and meet their contracts
  Given every pair of key lists of up to 4 keys among a, b, an astral character and a lone surrogate
  When  matchedInOrder and compiledOutCounts match them
  Then  they answer as the Map counting they replaced did, and as their contracts state
```

</details>

<details>
<summary>Scenario: the verifier's expansion must hold the build's items: an item compiled out under the verifier, or compiled only for it, is a difference</summary>

```gherkin
@integration @passed
Scenario: the verifier's expansion must hold the build's items: an item compiled out under the verifier, or compiled only for it, is a difference
  Given a plain build's expansion and the verifier's
  When  expansionDifferences compares them
  Then  each item only one of them compiles is a line, and ghost items, ghost uses and an empty spec module aren't
```

</details>

</details>

<details>
<summary>Each key the build compiles is reported compiled out as many times as the build has more items of it than the verifier</summary>

```mermaid
flowchart LR
  B["build: a, a, b, b, c"] --> C["compiledOutCounts"]
  V["verifier: a"] --> C
  C --> R["1, 0, 2, 0, 1"]
```

**Caption:** The build has one more a than the verifier, two more b and one more c, so each key's first item reports that many and the rest report 0.

**Formal spec**

[`expand-rules.ts:98-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L98-L103)

```typescript
export function compiledOutCounts(plain: string[], verifier: string[]): number[] {
  //@ type k nat
  //@ type i nat
  // Each key the build compiles is reported compiled out as many times as the build has more items of it than the verifier
  //@ ensures \result.length === plain.length
  //@ ensures forall(i: nat, i < plain.length ==> \result[i] === (countIn(plain, plain[i], i) === 0 ? Math.max(0, countIn(plain, plain[i], plain.length) - countIn(verifier, plain[i], verifier.length)) : 0))
```

[`expand-rules.ts:43-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L43-L52)

```typescript
//@ pure
export function countIn(keys: string[], key: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === countIn(keys, key, n)
  //@ type n nat
  //@ requires n <= keys.length
  //@ decreases n
  if (n === 0) return 0;
  return countIn(keys, key, n - 1) + (keys[n - 1] === key ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: a key the build has twice and the verifier once is compiled out once, at its first item, and keys only the build has as often as it has them</summary>

```gherkin
@test @proved @spotCompiledOutCounts
Scenario: a key the build has twice and the verifier once is compiled out once, at its first item, and keys only the build has as often as it has them
  Given the build's keys a, a, b, b, c and the verifier's key a
  When  compiledOutCounts counts them
  Then  it gives 1, 0, 2, 0, 1
```

</details>

<details>
<summary>Scenario: a key the verifier has more of than the build is compiled out no times</summary>

```gherkin
@test @proved @spotVerifierSurplusZero
Scenario: a key the verifier has more of than the build is compiled out no times
  Given the build's keys a, b and the verifier's keys a, a
  When  compiledOutCounts counts them
  Then  it gives 0, 1
```

</details>

<details>
<summary>Scenario: the verifier's items not taken off</summary>

```gherkin
@test @refuted @refuteCompiledOutCounts
Scenario: the verifier's items not taken off
  Given the build's keys a, a, b, b, c and the verifier's key a
  When  compiledOutCounts counts them
  Then  Lean can't prove the first count is 2
```

</details>

<details>
<summary>Scenario: a negative count for the verifier's surplus</summary>

```gherkin
@test @refuted @refuteVerifierSurplusZero
Scenario: a negative count for the verifier's surplus
  Given the build's keys a, b and the verifier's keys a, a
  When  compiledOutCounts counts them
  Then  Lean can't prove the first count is -1
```

</details>

</details>

<details>
<summary>A use globs or renames a name exactly when, after no word character, the name is followed by ::* or by ' as ' and no path</summary>

```mermaid
flowchart LR
  G["use crate::routes::*;"] --> GL["glob"]
  R["use crate::routes as r;"] --> RN["rename"]
  M["use crate::myroutes::*;"] --> NO["nothing"]
  P["use crate::routes as r::x;"] --> NO
```

**Caption:** globsOrRenames finds routes globbed by ::* and renamed by as r; myroutes is a longer name and as r::x goes on into a path, so those find nothing.

**Formal spec**

[`expand-rules.ts:199-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L199-L202)

```typescript
export function globsOrRenames(use: string, name: string): boolean {
  //@ type j nat
  // A use globs or renames a name exactly when, after no word character, the name is followed by ::* or by ' as ' and no path
  //@ ensures \result <==> exists(j: nat, j < use.length && globOrRenameAt(use, j, name))
```

[`expand-rules.ts:187-196`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L187-L196)

```typescript
//@ pure
export function globOrRenameAt(use: string, j: number, name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === globOrRenameAt(use, j, name)
  //@ type j nat
  const nameEnd = j + name.length;
  const after = wordRunEnd(use, nameEnd + 4);
  const named = use.slice(j, nameEnd) === name && !(j > 0 && isNameChar(use.slice(j - 1, j)));
  return named && (use.slice(nameEnd, nameEnd + 3) === "::*" || (use.slice(nameEnd, nameEnd + 4) === " as " && use.slice(after, after + 2) !== "::"));
}
```

[`expand-rules.ts:146-155`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L146-L155)

```typescript
//@ pure
export function wordRunEnd(text: string, i: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === wordRunEnd(text, i)
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length || !isNameChar(text.slice(i, i + 1))) return i;
  return wordRunEnd(text, i + 1);
}
```

[`expand-rules.ts:18-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L18-L23)

```typescript
//@ pure
export function isNameChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isNameChar(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_";
}
```

**Tests**

<details>
<summary>Scenario: a use that glob-imports a build-only module is refused</summary>

```gherkin
@test @proved @spotGlobImported
Scenario: a use that glob-imports a build-only module is refused
  Given the use `use crate::routes::*;` and the module routes
  When  globsOrRenames reads it
  Then  it finds a glob
```

</details>

<details>
<summary>Scenario: a use that renames a build-only module is refused</summary>

```gherkin
@test @proved @spotRenamed
Scenario: a use that renames a build-only module is refused
  Given the use `use crate::routes as r;` and the module routes
  When  globsOrRenames reads it
  Then  it finds a rename
```

</details>

<details>
<summary>Scenario: a module whose name only ends with the build-only module's is no glob of it</summary>

```gherkin
@test @proved @spotLongerNameKept
Scenario: a module whose name only ends with the build-only module's is no glob of it
  Given the use `use crate::myroutes::*;` and the module routes
  When  globsOrRenames reads it
  Then  it finds nothing
```

</details>

<details>
<summary>Scenario: `as` followed by a path isn't a rename the account reads</summary>

```gherkin
@test @proved @spotRenamedPathKept
Scenario: `as` followed by a path isn't a rename the account reads
  Given the use `use crate::routes as r::x;` and the module routes
  When  globsOrRenames reads it
  Then  it finds nothing
```

</details>

<details>
<summary>Scenario: a glob kept</summary>

```gherkin
@test @refuted @refuteGlobImported
Scenario: a glob kept
  Given the use `use crate::routes::*;` and the module routes
  When  globsOrRenames reads it
  Then  Lean can't prove it finds nothing
```

</details>

<details>
<summary>Scenario: a rename kept</summary>

```gherkin
@test @refuted @refuteRenamed
Scenario: a rename kept
  Given the use `use crate::routes as r;` and the module routes
  When  globsOrRenames reads it
  Then  Lean can't prove it finds nothing
```

</details>

<details>
<summary>Scenario: a longer name refused</summary>

```gherkin
@test @refuted @refuteLongerNameKept
Scenario: a longer name refused
  Given the use `use crate::myroutes::*;` and the module routes
  When  globsOrRenames reads it
  Then  Lean can't prove it finds a glob
```

</details>

<details>
<summary>Scenario: a path after as refused</summary>

```gherkin
@test @refuted @refuteRenamedPathKept
Scenario: a path after as refused
  Given the use `use crate::routes as r::x;` and the module routes
  When  globsOrRenames reads it
  Then  Lean can't prove it finds a rename
```

</details>

<details>
<summary>Scenario: globsOrRenames finds what the regular expression it replaced found, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: globsOrRenames finds what the regular expression it replaced found, astral characters and lone surrogates included
  Given every use built from three pieces among Rust tokens, whitespace, an astral character and lone surrogates, and the names a, x, self, r and routes
  When  globsOrRenames reads each
  Then  it answers as the regular expression did
```

</details>

<details>
<summary>Scenario: a module only the build compiles is unverified code verified code can't reach, as long as it stays out of every name and trait verified code uses</summary>

```gherkin
@integration @passed
Scenario: a module only the build compiles is unverified code verified code can't reach, as long as it stays out of every name and trait verified code uses
  Given a build-only module under its TRUSTED comment, glob-imported or renamed by a use elsewhere
  When  the trust account compares the expansions
  Then  the use is refused
```

</details>

</details>

<details>
<summary>A use tree yields one path for each name it ends at a comma, a closing brace or its end</summary>

```mermaid
flowchart LR
  T["a::{b,c::{d,self}}"] --> B["a::b"]
  T --> D["a::c::d"]
  T --> S["a::c"]
```

**Caption:** Each name the tree ends at a comma or a closing brace is one path, its braces' prefixes before it, and self names the path it is in.

**Formal spec**

[`expand-rules.ts:292-299`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L292-L299)

```typescript
export function useTreePaths(tree: string): string[] {
  //@ type i nat
  // A use tree yields one path for each name it ends at a comma, a closing brace or its end
  //@ ensures \result.length === leavesFrom(tree, 0, 0, "")
  // Note: each path is one path, never a tree.
  //@ ensures forall(p: nat, p < \result.length ==> !holdsBraceOrComma(\result[p]))
  // Note: the reading that runs.
  //@ ensures \result === pathsFrom(tree, 0, [""], "")
```

[`expand-rules.ts:257-278`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L257-L278)

```typescript
//@ pure
export function pathsFrom(tree: string, i: number, prefixes: string[], segment: string): string[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === pathsFrom(tree, i, prefixes, segment)
  //@ type i nat
  //@ requires prefixes.length >= 1
  //@ decreases tree.length - i
  const top = prefixes[prefixes.length - 1]!;
  if (i >= tree.length) return segment === "" ? [] : [top + segment];
  const c = tree.slice(i, i + 1);
  if (c === "{") {
    const base = withoutTrailingColons(top + segment);
    return pathsFrom(tree, i + 1, prefixes.concat([base === "" ? "" : base + "::"]), "");
  }
  if (c === "," || c === "}") {
    const named = segment === "" ? [] : [segment === "self" ? withoutTrailingColons(top) : top + segment];
    if (c === ",") return named.concat(pathsFrom(tree, i + 1, prefixes, ""));
    if (prefixes.length === 1) return named;
    return named.concat(pathsFrom(tree, i + 1, prefixes.slice(0, prefixes.length - 1), ""));
  }
  return pathsFrom(tree, i + 1, prefixes, segment + c);
}
```

[`expand-rules.ts:236-251`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L236-L251)

```typescript
//@ pure
export function leavesFrom(tree: string, i: number, depth: number, segment: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === leavesFrom(tree, i, depth, segment)
  //@ type i nat
  //@ type depth nat
  //@ type \result nat
  //@ decreases tree.length - i
  const named = segment === "" ? 0 : 1;
  if (i >= tree.length) return named;
  const c = tree.slice(i, i + 1);
  if (c === "{") return leavesFrom(tree, i + 1, depth + 1, "");
  if (c === ",") return named + leavesFrom(tree, i + 1, depth, "");
  if (c === "}") return depth === 0 ? named : named + leavesFrom(tree, i + 1, depth - 1, "");
  return leavesFrom(tree, i + 1, depth, segment + c);
}
```

[`expand-rules.ts:281-286`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L281-L286)

```typescript
//@ pure
export function holdsBraceOrComma(text: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === holdsBraceOrComma(text)
  return text.indexOf("{") >= 0 || text.indexOf("}") >= 0 || text.indexOf(",") >= 0;
}
```

[`expand-rules.ts:224-230`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L224-L230)

```typescript
//@ pure
export function withoutTrailingColons(text: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === withoutTrailingColons(text)
  if (text.length >= 2 && text.slice(text.length - 2, text.length) === "::") return text.slice(0, text.length - 2);
  return text;
}
```

**Tests**

<details>
<summary>Scenario: a nested use tree names each path in full, self as the path it is in</summary>

```gherkin
@test @proved @spotUseTreePaths
Scenario: a nested use tree names each path in full, self as the path it is in
  Given the use tree `a::{b,c::{d,self}}`
  When  useTreePaths reads it
  Then  it names a::b, a::c::d and a::c
```

</details>

<details>
<summary>Scenario: a } with no brace open ends the use tree</summary>

```gherkin
@test @proved @spotUseTreeEnds
Scenario: a } with no brace open ends the use tree
  Given the use tree `a}b`
  When  useTreePaths reads it
  Then  it names a only
```

</details>

<details>
<summary>Scenario: self kept as a name</summary>

```gherkin
@test @refuted @refuteUseTreePaths
Scenario: self kept as a name
  Given the use tree `a::{b,c::{d,self}}`
  When  useTreePaths reads it
  Then  Lean can't prove the third path is a::c::self
```

</details>

<details>
<summary>Scenario: read past the tree's end</summary>

```gherkin
@test @refuted @refuteUseTreeEnds
Scenario: read past the tree's end
  Given the use tree `a}b`
  When  useTreePaths reads it
  Then  Lean can't prove it names two paths
```

</details>

<details>
<summary>Scenario: the use tree reader names the paths the reader it replaced named, and meets its contract, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the use tree reader names the paths the reader it replaced named, and meets its contract, astral characters and lone surrogates included
  Given every tree of three pieces among Rust tokens, braces, commas, an astral character and lone surrogates
  When  useTreePaths reads each
  Then  it names the paths the reader it replaced named, as many as leavesFrom counts, none holding a brace or a comma
```

</details>

</details>

<details>
<summary>Every head it reports starts an identifier at an item's place, each after the one before it</summary>

```mermaid
flowchart LR
  C["pub(crate) unsafe fn f(){} x!(); verus!{}"] --> H0["0: pub(crate) unsafe fn"]
  C --> H27["27: x!"]
  C -.-> N["verus!: no head"]
```

**Caption:** itemHeads reads past pub(crate) and unsafe to fn at 0, takes x! after the } at 27, and leaves out verus!'s own call.

**Formal spec**

[`expand-rules.ts:653-659`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L653-L659)

```typescript
export function itemHeads(code: string): Offset[] {
  //@ type at nat
  // Every head it reports starts an identifier at an item's place, each after the one before it
  //@ ensures forall(p: nat, p < \result.length ==> \result[p] < code.length && isNameStart(code.slice(\result[p], \result[p] + 1)) && itemPlace(code, \result[p]))
  //@ ensures forall(p: nat, p + 1 < \result.length ==> \result[p] < \result[p + 1])
  // Note: the reading that runs.
  //@ ensures \result === headsFrom(code, 0)
```

[`expand-rules.ts:628-644`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L628-L644)

```typescript
//@ pure
export function headsFrom(code: string, at: number): Offset[] {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === headsFrom(code, at)
  //@ type at nat
  //@ decreases code.length - at
  if (at >= code.length) return [];
  const c = code.slice(at, at + 1);
  if (isSpaceUnit(c) || !isNameStart(c)) return headsFrom(code, at + 1);
  const tokenEnd = wordRunEnd(code, at);
  if (tokenEnd <= at) return headsFrom(code, at + 1);
  if (!itemPlace(code, at)) return headsFrom(code, tokenEnd);
  const next = later(wordRunEnd(code, headRead(code, at)), wordRunEnd(code, at));
  if (next <= at) return headsFrom(code, at + 1);
  if (headAt(code, at)) return [at].concat(headsFrom(code, next));
  return headsFrom(code, next);
}
```

[`expand-rules.ts:344-351`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L344-L351)

```typescript
//@ pure
export function itemPlace(code: string, at: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === itemPlace(code, at)
  //@ type at nat
  const last = lastNonSpaceBefore(code, at);
  return last === "" || last === ";" || last === "{" || last === "}" || last === "]";
}
```

[`expand-rules.ts:331-341`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L331-L341)

```typescript
//@ pure
export function lastNonSpaceBefore(code: string, at: number): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === lastNonSpaceBefore(code, at)
  //@ type at nat
  //@ decreases at
  if (at === 0) return "";
  const c = code.slice(at - 1, at);
  if (isSpaceUnit(c)) return lastNonSpaceBefore(code, at - 1);
  return c;
}
```

[`expand-rules.ts:511-522`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L511-L522)

```typescript
//@ pure
export function headRead(code: string, start: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === headRead(code, start)
  //@ type start nat
  if (code.slice(start, wordRunEnd(code, start)) !== "pub") return qualifiedFrom(code, start);
  const read = spacesFrom(code, start + 3);
  if (code.slice(read, read + 1) !== "(") return qualifiedFrom(code, read);
  const close = closeParenAt(code, read);
  return qualifiedFrom(code, close >= code.length ? code.length : spacesFrom(code, close + 1));
}
```

[`expand-rules.ts:583-595`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L583-L595)

```typescript
//@ pure
export function headAt(code: string, start: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === headAt(code, start)
  //@ type start nat
  const token = code.slice(start, wordRunEnd(code, start));
  const read = headRead(code, start);
  const current = code.slice(read, wordRunEnd(code, read));
  if (isItemKeyword(current)) return true;
  if (current !== token || current === "" || current === "verus") return false;
  const bang = spacesFrom(code, macroPathEnd(code, read + current.length));
  return code.slice(bang, bang + 1) === "!";
}
```

[`expand-rules.ts:465-480`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L465-L480)

```typescript
//@ pure
export function qualifiedFrom(code: string, read: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === qualifiedFrom(code, read)
  //@ type read nat
  //@ decreases code.length - read
  const current = code.slice(read, wordRunEnd(code, read));
  if (read >= code.length) return read;
  if (!isItemQualifier(current)) return read;
  const after = spacesFrom(code, wordRunEnd(code, read));
  if (after <= read) return read;
  const following = code.slice(after, wordRunEnd(code, after));
  if (current === "const" && !isItemQualifier(following) && !isItemKeyword(following)) return read;
  return qualifiedFrom(code, after);
}
```

[`expand-rules.ts:538-550`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L538-L550)

```typescript
//@ pure
export function macroPathEnd(code: string, after: number): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === macroPathEnd(code, after)
  //@ type after nat
  //@ decreases code.length - after
  if (after >= code.length) return after;
  if (code.slice(after, after + 2) !== "::" || !isNameStart(code.slice(after + 2, after + 3))) return after;
  const next = wordRunEnd(code, after + 2);
  if (next <= after) return after;
  return macroPathEnd(code, next);
}
```

[`expand-rules.ts:26-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L26-L31)

```typescript
//@ pure
export function isNameStart(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isNameStart(c)
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
}
```

**Tests**

<details>
<summary>Scenario: an item's head is found past its visibility and qualifiers, and verus!'s call is no item</summary>

```gherkin
@test @proved @spotItemHeads
Scenario: an item's head is found past its visibility and qualifiers, and verus!'s call is no item
  Given the masked code `pub(crate) unsafe fn f(){} x!(); verus!{}`
  When  itemHeads reads it
  Then  the heads are at 0 and 27
```

</details>

<details>
<summary>Scenario: a macro called by a qualified path is an item's head</summary>

```gherkin
@test @proved @spotQualifiedMacroHead
Scenario: a macro called by a qualified path is an item's head
  Given the masked code `; a::b!{}`
  When  itemHeads reads it
  Then  the head is at 2
```

</details>

<details>
<summary>Scenario: a const no qualifier or keyword follows is the item's own keyword</summary>

```gherkin
@test @proved @spotConstItem
Scenario: a const no qualifier or keyword follows is the item's own keyword
  Given the masked code `; const X: u8 = 1;`
  When  itemHeads reads it
  Then  the head is at 2
```

</details>

<details>
<summary>Scenario: a keyword after a word is at no item's place</summary>

```gherkin
@test @proved @spotNotAtPlace
Scenario: a keyword after a word is at no item's place
  Given the masked code `x fn f`
  When  itemHeads reads it
  Then  there is no head
```

</details>

<details>
<summary>Scenario: verus!'s call an item</summary>

```gherkin
@test @refuted @refuteItemHeads
Scenario: verus!'s call an item
  Given the masked code `pub(crate) unsafe fn f(){} x!(); verus!{}`
  When  itemHeads reads it
  Then  Lean can't prove there are three heads
```

</details>

<details>
<summary>Scenario: a qualified macro call missed</summary>

```gherkin
@test @refuted @refuteQualifiedMacroHead
Scenario: a qualified macro call missed
  Given the masked code `; a::b!{}`
  When  itemHeads reads it
  Then  Lean can't prove there is no head
```

</details>

<details>
<summary>Scenario: a const item missed</summary>

```gherkin
@test @refuted @refuteConstItem
Scenario: a const item missed
  Given the masked code `; const X: u8 = 1;`
  When  itemHeads reads it
  Then  Lean can't prove there is no head
```

</details>

<details>
<summary>Scenario: a keyword after a word a head</summary>

```gherkin
@test @refuted @refuteNotAtPlace
Scenario: a keyword after a word a head
  Given the masked code `x fn f`
  When  itemHeads reads it
  Then  Lean can't prove there is one head
```

</details>

<details>
<summary>Scenario: itemHeads reads masked code as the scanner it replaced did, and meets its contract, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: itemHeads reads masked code as the scanner it replaced did, and meets its contract, astral characters and lone surrogates included
  Given every code of three pieces among Rust tokens and real item heads, astral characters and lone surrogates included
  When  itemHeads reads each
  Then  it finds the heads the scanner it replaced found, each an identifier's start at an item's place, in order
```

</details>

<details>
<summary>Scenario: the trust account's passes over a project's text take time that grows linearly with it</summary>

```gherkin
@integration @passed
Scenario: the trust account's passes over a project's text take time that grows linearly with it
  Given runs of 1,000 and 100,000 adversarial pieces
  When  the item scanner reads them
  Then  its time grows linearly
```

</details>

</details>

<details>
<summary>The trust account audits a function only when vstd doesn't own it and, when the account names a crate, the function's own crate is that one</summary>

```mermaid
flowchart LR
  A["vstd::seq"] -->|vstd owns it| N1["not audited"]
  B["dep::io, account names app"] -->|another crate| N2["not audited"]
  C["app::io, account names app"] --> Y1["audited"]
  D["dep::io, account names no crate"] --> Y2["audited"]
```

**Caption:** The account audits app::io's function for crate app, and every crate's when it names none, but never vstd's.

**Formal spec**

[`trust-list-rules.ts:29-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L29-L35)

```typescript
/**
 * Whether a function of the log is audited, from the module that owns it (`owner`): not vstd's, and in the audited crate when the
 * account names one (`named`, with its name in `crate`).
 */
export function functionAudited(owner: string, crate: string, named: boolean): boolean {
  // The trust account audits a function only when vstd doesn't own it and, when the account names a crate, the function's own crate is that one
  //@ ensures \result <==> (!(owner === "vstd" || owner.slice(0, 6) === "vstd::") && (!named || crateOf(owner) === crate))
```

**Tests**

<details>
<summary>Scenario: spotVstdFunction</summary>

```gherkin
@test @proved @spotVstdFunction
Scenario: spotVstdFunction
  Given a function owned by vstd::seq and an account that names the crate app
  When  the account decides whether it audits the function
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotOtherCrateFunction</summary>

```gherkin
@test @proved @spotOtherCrateFunction
Scenario: spotOtherCrateFunction
  Given a function owned by dep::io and an account that names the crate app
  When  the account decides whether it audits the function
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotOwnFunction</summary>

```gherkin
@test @proved @spotOwnFunction
Scenario: spotOwnFunction
  Given a function owned by app::io and an account that names the crate app
  When  the account decides whether it audits the function
  Then  it does
```

</details>

<details>
<summary>Scenario: spotUnnamedCrate</summary>

```gherkin
@test @proved @spotUnnamedCrate
Scenario: spotUnnamedCrate
  Given a function owned by dep::io and an account that names no crate
  When  the account decides whether it audits the function
  Then  it does
```

</details>

<details>
<summary>Scenario: refuteOtherCrateFunction</summary>

```gherkin
@test @refuted @refuteOtherCrateFunction
Scenario: refuteOtherCrateFunction
  Given a function owned by dep::io and an account that names the crate app
  When  a claim says the account audits it
  Then  the claim doesn't prove: another crate's function isn't audited
```

</details>

<details>
<summary>Scenario: the account lists every assumption the proofs rest on, wherever it is written</summary>

```gherkin
@integration @passed
Scenario: the account lists every assumption the proofs rest on, wherever it is written
  Given a crate whose own spec of a standard-library type and function and an external_body outside the spec module, with vstd's own specs in the log
  When  trustItems reads its account
  Then  every one of the crate's assumptions is listed and none of vstd's is
```

</details>

<details>
<summary>Scenario: the committed script takes --expect and --crate as two words or as --name=value; with each form it compares, so an admit the list doesn't name fails it</summary>

```gherkin
@integration @passed
Scenario: the committed script takes --expect and --crate as two words or as --name=value; with each form it compares, so an admit the list doesn't name fails it
  Given a log of two crates and a trust list that doesn't name an admit
  When  the committed script runs with --crate and --expect in each form
  Then  it compares only the named crate's items and fails on the admit
```

</details>

</details>

<details>
<summary>The trust account audits a type only when neither vstd nor the standard library owns it and, when the account names a crate, the type's own crate is that one</summary>

```mermaid
flowchart LR
  A["std::net"] -->|standard library owns it| N1["not audited"]
  B["vstd::seq"] -->|vstd owns it| N2["not audited"]
  C["app::net, account names app"] --> Y["audited"]
```

**Caption:** The account audits the type app::net owns for crate app, and skips the types std::net and vstd own.

**Formal spec**

[`trust-list-rules.ts:39-42`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L39-L42)

```typescript
/** Whether a datatype of the log is audited, from the module that owns it (`owner`): not vstd's or the toolchain's, and in the audited crate when the account names one. */
export function datatypeAudited(owner: string, crate: string, named: boolean): boolean {
  // The trust account audits a type only when neither vstd nor the standard library owns it and, when the account names a crate, the type's own crate is that one
  //@ ensures \result <==> (!(owner === "vstd" || owner.slice(0, 6) === "vstd::") && !isToolchainCrate(crateOf(owner)) && (!named || crateOf(owner) === crate))
```

**Tests**

<details>
<summary>Scenario: spotStdType</summary>

```gherkin
@test @proved @spotStdType
Scenario: spotStdType
  Given a type owned by std::net and an account that names the crate app
  When  the account decides whether it audits the type
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotOwnType</summary>

```gherkin
@test @proved @spotOwnType
Scenario: spotOwnType
  Given a type owned by app::net and an account that names the crate app
  When  the account decides whether it audits the type
  Then  it does
```

</details>

<details>
<summary>Scenario: spotOtherCrateType</summary>

```gherkin
@test @proved @spotOtherCrateType
Scenario: spotOtherCrateType
  Given a type owned by dep::net and an account that names the crate app
  When  the account decides whether it audits the type
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotUnnamedCrateType</summary>

```gherkin
@test @proved @spotUnnamedCrateType
Scenario: spotUnnamedCrateType
  Given a type owned by dep::net and an account that names no crate
  When  the account decides whether it audits the type
  Then  it does
```

</details>

</details>

<details>
<summary>The trust account audits code Verus ignores only when the standard library and vstd don't own it, Verus doesn't also declare it, and, when the account names a crate, it is in that crate</summary>

```mermaid
flowchart LR
  A["core::fmt::write, ignored"] -->|standard library| N1["not audited"]
  B["app::io::read, ignored and declared"] -->|Verus declares it| N2["not audited as ignored"]
  C["app::io::read, ignored only, account names app"] --> Y["audited"]
```

**Caption:** The account audits app::io::read as ignored code only when Verus doesn't declare it, and never the standard library's.

**Formal spec**

[`trust-list-rules.ts:46-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L46-L52)

```typescript
/**
 * Whether a function or type the log lists as ignored by Verus is audited: not the toolchain's, not also declared to
 * Verus (`declared`: the log holds it as a function or a datatype too), and in the audited crate when the account names one.
 */
export function externalAudited(path: string, declared: boolean, crate: string, named: boolean): boolean {
  // The trust account audits code Verus ignores only when the standard library and vstd don't own it, Verus doesn't also declare it, and, when the account names a crate, it is in that crate
  //@ ensures \result <==> (!isToolchainCrate(crateOf(path)) && !declared && (!named || crateOf(path) === crate))
```

**Tests**

<details>
<summary>Scenario: spotDeclaredExternal</summary>

```gherkin
@test @proved @spotDeclaredExternal
Scenario: spotDeclaredExternal
  Given app::io::read, which Verus ignores and the log also declares, and an account that names the crate app
  When  the account decides whether it audits it as ignored code
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotOwnExternal</summary>

```gherkin
@test @proved @spotOwnExternal
Scenario: spotOwnExternal
  Given app::io::read, which Verus ignores and the log doesn't declare, and an account that names the crate app
  When  the account decides whether it audits it as ignored code
  Then  it does
```

</details>

<details>
<summary>Scenario: spotToolchainExternal</summary>

```gherkin
@test @proved @spotToolchainExternal
Scenario: spotToolchainExternal
  Given core::mem, which Verus ignores and the log doesn't declare, and an account that names no crate
  When  the account decides whether it audits it as ignored code
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotOtherCrateExternal</summary>

```gherkin
@test @proved @spotOtherCrateExternal
Scenario: spotOtherCrateExternal
  Given dep::io::read, which Verus ignores and the log doesn't declare, and an account that names the crate app
  When  the account decides whether it audits it as ignored code
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: spotUnnamedCrateExternal</summary>

```gherkin
@test @proved @spotUnnamedCrateExternal
Scenario: spotUnnamedCrateExternal
  Given dep::io::read, which Verus ignores and the log doesn't declare, and an account that names no crate
  When  the account decides whether it audits it as ignored code
  Then  it does
```

</details>

</details>

<details>
<summary>The trust account adds an item for every attribute Verus prints true that isn't proof strategy, and for every value it doesn't know, so no attribute is passed over unread</summary>

```mermaid
flowchart LR
  A["is_external_body = true"] --> I1["external_body"]
  B["is_external_body = true, bodyless spec fn"] --> Z1["nothing"]
  C["bit_vector = true"] --> Z2["nothing"]
  D["rlimit = true"] --> U1["unknown-attribute"]
  E["is_new_kind_of_trust = true"] --> U2["unknown-attribute"]
  G["new_field = Some(3)"] --> U3["unknown-attribute"]
  H["any flag = false"] --> Z3["nothing"]
```

**Caption:** A trust flag printed true adds its item, proof strategy and false add nothing, and anything unknown adds unknown-attribute.

**Formal spec**

[`trust-list-rules.ts:110-118`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L110-L118)

```typescript
/**
 * What a `FunctionAttrs` field `flag`, which Verus printed as `value`, adds to the account: its trust item's id,
 * `unknown-attribute` for one this audit can't judge, or "" for nothing. `bodyless` is {@link bodylessSpec} of the function.
 */
export function attributeItem(flag: string, value: string, bodyless: boolean): string {
  // The trust account adds an item for every attribute Verus prints true that isn't proof strategy, and for every value it doesn't know, so no attribute is passed over unread
  //@ ensures \result === "" <==> (value === "false" || (value === "true" ? isBenignAttribute(flag) || (flag === "is_external_body" && bodyless) : isStructuralAttribute(flag) || isBenignAttribute(flag) || trustFlagId(flag) !== ""))
  //@ ensures value === "true" && trustFlagId(flag) !== "" && !(flag === "is_external_body" && bodyless) ==> \result === trustFlagId(flag)
  //@ ensures \result !== "" && \result !== trustFlagId(flag) ==> \result === "unknown-attribute"
```

**Tests**

<details>
<summary>Scenario: spotExternalBody</summary>

```gherkin
@test @proved @spotExternalBody
Scenario: spotExternalBody
  Given the flag is_external_body printed true on a function with a body
  When  the account reads the attribute
  Then  it adds external_body
```

</details>

<details>
<summary>Scenario: spotAssumeTermination</summary>

```gherkin
@test @proved @spotAssumeTermination
Scenario: spotAssumeTermination
  Given the flag exec_assume_termination printed true
  When  the account reads the attribute
  Then  it adds assume_termination
```

</details>

<details>
<summary>Scenario: spotBodylessSpec</summary>

```gherkin
@test @proved @spotBodylessSpec
Scenario: spotBodylessSpec
  Given the flag is_external_body printed true on a function of mode Spec and kind "(ItemKind Function)"
  When  the account reads the attribute
  Then  it adds nothing
```

</details>

<details>
<summary>Scenario: spotUnknownFlag</summary>

```gherkin
@test @proved @spotUnknownFlag
Scenario: spotUnknownFlag
  Given the flag is_new_kind_of_trust printed true
  When  the account reads the attribute
  Then  it adds unknown-attribute
```

</details>

<details>
<summary>Scenario: spotUnknownValue</summary>

```gherkin
@test @proved @spotUnknownValue
Scenario: spotUnknownValue
  Given the field new_field printed Some(3)
  When  the account reads the attribute
  Then  it adds unknown-attribute
```

</details>

<details>
<summary>Scenario: spotStructuralTrue</summary>

```gherkin
@test @proved @spotStructuralTrue
Scenario: spotStructuralTrue
  Given the field rlimit printed true
  When  the account reads the attribute
  Then  it adds unknown-attribute
```

</details>

<details>
<summary>Scenario: spotBenignTrue</summary>

```gherkin
@test @proved @spotBenignTrue
Scenario: spotBenignTrue
  Given the flag bit_vector printed true
  When  the account reads the attribute
  Then  it adds nothing
```

</details>

<details>
<summary>Scenario: spotFlagFalse</summary>

```gherkin
@test @proved @spotFlagFalse
Scenario: spotFlagFalse
  Given the flag is_new_kind_of_trust printed false
  When  the account reads the attribute
  Then  it adds nothing
```

</details>

<details>
<summary>Scenario: spotStructuralValue</summary>

```gherkin
@test @proved @spotStructuralValue
Scenario: spotStructuralValue
  Given the field rlimit printed Some(10)
  When  the account reads the attribute
  Then  it adds nothing
```

</details>

<details>
<summary>Scenario: spotKindWholeWord</summary>

```gherkin
@test @proved @spotKindWholeWord
Scenario: spotKindWholeWord
  Given a function of mode Spec and kind "(ItemKind FunctionLike)"
  When  the account decides whether it is a spec function with no body
  Then  it isn't: the kind is read by its whole word
```

</details>

<details>
<summary>Scenario: refuteUnknownFlag</summary>

```gherkin
@test @refuted @refuteUnknownFlag
Scenario: refuteUnknownFlag
  Given the flag is_new_kind_of_trust printed true
  When  a claim says the account adds nothing
  Then  the claim doesn't prove: an unknown flag adds unknown-attribute
```

</details>

<details>
<summary>Scenario: refuteUnknownValue</summary>

```gherkin
@test @refuted @refuteUnknownValue
Scenario: refuteUnknownValue
  Given the field new_field printed Some(3)
  When  a claim says the account adds nothing
  Then  the claim doesn't prove: an unknown value adds unknown-attribute
```

</details>

<details>
<summary>Scenario: on UTF-16 text, lone surrogates and astral characters among it, each rule answers as its contract reads in JavaScript</summary>

```gherkin
@integration @passed
Scenario: on UTF-16 text, lone surrogates and astral characters among it, each rule answers as its contract reads in JavaScript
  Given 3000 generated paths, crate names, modes, kinds and attribute values, with lone surrogates and astral characters, and the names of Object.prototype's members
  When  each rule with a contract answers
  Then  it answers as its contract read in JavaScript does, and a member's name adds unknown-attribute unless printed false
```

</details>

</details>

<details>
<summary>A trust list line names the words left once its comment is taken off, joined by single spaces, so spacing and comments never change which piece it names</summary>

```mermaid
flowchart LR
  A["  external_body \\t app::io::read_input  # stated in the plan"] --> K1["external_body app::io::read_input"]
  B["# the trusted pieces the plan states"] --> K2["(names nothing)"]
  C["x # y CR #z"] --> K3["x #z"]
```

**Caption:** The list drops a line's comment and extra spacing, so each line below names the key on its right.

**Formal spec**

[`trust-list-rules.ts:172-176`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L172-L176)

```typescript
/** The key a line of a trust list names: its words, without its comment, joined by single spaces, or "" for a line that names nothing. */
export function lineKey(line: string): string {
  //@ type i nat
  // A trust list line names the words left once its comment is taken off, joined by single spaces, so spacing and comments never change which piece it names
  //@ ensures \result === keyFrom(line, 0, false, false, false, "")
```

[`trust-list-rules.ts:156-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L156-L170)

```typescript
//@ pure
export function keyFrom(line: string, i: number, inComment: boolean, commentDone: boolean, gap: boolean, key: string): string {
  //@ type i nat
  //@ decreases line.length - i
  if (i >= line.length) return key;
  const c = line.slice(i, i + 1);
  if (inComment) {
    if (endsComment(c)) return keyFrom(line, i + 1, false, true, true, key);
    return keyFrom(line, i + 1, true, commentDone, gap, key);
  }
  if (c === "#" && !commentDone) return keyFrom(line, i + 1, true, commentDone, gap, key);
  if (isListSpace(c)) return keyFrom(line, i + 1, false, commentDone, true, key);
  if (gap && key.length > 0) return keyFrom(line, i + 1, false, commentDone, false, key + " " + c);
  return keyFrom(line, i + 1, false, commentDone, false, key + c);
}
```

**Tests**

<details>
<summary>Scenario: spotLinePlain</summary>

```gherkin
@test @proved @spotLinePlain
Scenario: spotLinePlain
  Given the line "external_body app::io::read_input"
  When  the list reads its key
  Then  the key is "external_body app::io::read_input"
```

</details>

<details>
<summary>Scenario: spotLineSpacing</summary>

```gherkin
@test @proved @spotLineSpacing
Scenario: spotLineSpacing
  Given the line "  external_body \t  app::io::read_input  "
  When  the list reads its key
  Then  the key is "external_body app::io::read_input"
```

</details>

<details>
<summary>Scenario: spotLineComment</summary>

```gherkin
@test @proved @spotLineComment
Scenario: spotLineComment
  Given the line "external_body app::io::read_input  # stated in the plan"
  When  the list reads its key
  Then  the key is "external_body app::io::read_input"
```

</details>

<details>
<summary>Scenario: spotLineCarriageReturn</summary>

```gherkin
@test @proved @spotLineCarriageReturn
Scenario: spotLineCarriageReturn
  Given the line "external_body app::io::read_input\r"
  When  the list reads its key
  Then  the key is "external_body app::io::read_input"
```

</details>

<details>
<summary>Scenario: spotLineOnlyComment</summary>

```gherkin
@test @proved @spotLineOnlyComment
Scenario: spotLineOnlyComment
  Given the line "# the trusted pieces the plan states"
  When  the list reads its key
  Then  the key is "", naming nothing
```

</details>

<details>
<summary>Scenario: spotLineBlank</summary>

```gherkin
@test @proved @spotLineBlank
Scenario: spotLineBlank
  Given the line " \t "
  When  the list reads its key
  Then  the key is "", naming nothing
```

</details>

<details>
<summary>Scenario: spotCommentEndsAtCarriageReturn</summary>

```gherkin
@test @proved @spotCommentEndsAtCarriageReturn
Scenario: spotCommentEndsAtCarriageReturn
  Given the line "x # y\r#z"
  When  the list reads its key
  Then  the key is "x #z"
```

</details>

<details>
<summary>Scenario: refuteLineComment</summary>

```gherkin
@test @refuted @refuteLineComment
Scenario: refuteLineComment
  Given the line "external_body app::io::read_input  # stated in the plan"
  When  a claim says its key keeps the comment
  Then  the claim doesn't prove: the comment is no part of the key
```

</details>

<details>
<summary>Scenario: refuteLineSpacing</summary>

```gherkin
@test @refuted @refuteLineSpacing
Scenario: refuteLineSpacing
  Given the line "  external_body \t  app::io::read_input  "
  When  a claim says its key keeps the spacing
  Then  the claim doesn't prove: the words are joined by single spaces
```

</details>

<details>
<summary>Scenario: refuteLineOnlyComment</summary>

```gherkin
@test @refuted @refuteLineOnlyComment
Scenario: refuteLineOnlyComment
  Given the line "# the trusted pieces the plan states"
  When  a claim says it names a piece
  Then  the claim doesn't prove: a comment line names nothing
```

</details>

<details>
<summary>Scenario: a line's key is its words without its comment, joined by single spaces, as the regular expressions read it</summary>

```gherkin
@integration @passed
Scenario: a line's key is its words without its comment, joined by single spaces, as the regular expressions read it
  Given 2000 generated lines of words, tabs, spaces, #, line ends, lone surrogates and astral characters
  When  lineKey reads each
  Then  its key equals line.replace(/#.*/, "").trim().split(/\s+/).join(" "), the reading it replaced
```

</details>

<details>
<summary>Scenario: the list's white space is \s, and a comment ends where . stops, on every code unit</summary>

```gherkin
@integration @passed
Scenario: the list's white space is \s, and a comment ends where . stops, on every code unit
  Given each of the 65536 UTF-16 code units
  When  isListSpace and endsComment judge it
  Then  isListSpace agrees with /\s/ and endsComment with /./ failing, on every one
```

</details>

</details>

<details>
<summary>Every reported piece other than an assumption is offered to the list once, and every trusted piece is offered before any code Verus ignores, so trusted pieces take lines first</summary>

```mermaid
flowchart LR
  subgraph account["account, in its order"]
    i1["external app::io::helper (ignored)"]
    i2["assume app::io::read_input (assumption)"]
    i3["external_body app::io::read_input"]
    i4["external_body app::io::read_input (again)"]
  end
  subgraph pieces["pieces, in the order they take lines"]
    p1["1: external_body app::io::read_input"]
    p2["2: external app::io::helper"]
  end
  i3 --> p1
  i4 -.->|same identity| p1
  i1 --> p2
  i2 -.->|never a piece| X["(none)"]
```

**Caption:** The trusted reader takes a line before the ignored helper, the repeated item is one piece, and the assumption is none.

**Formal spec**

[`trust-list-rules.ts:222-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L222-L237)

```typescript
/**
 * The pieces of `items` in the order they take lines of the list: each trusted piece, then each piece of code Verus
 * ignores, in the account's order and each identity once. An assumption is never a piece.
 */
export function piecesInOrder(items: ReportedItem[]): Piece[] {
  //@ type i nat
  //@ type j nat
  // Every reported piece other than an assumption is offered to the list once, and every trusted piece is offered before any code Verus ignores, so trusted pieces take lines first
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored ==> \result[b].ignored))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].identity !== \result[b].identity))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption && !items[m].ignored ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path && !\result[p].ignored))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && \result[p].identity === items[m].id + " " + items[m].path && \result[p].key === items[m].id + " " + items[m].name && \result[p].ignored === items[m].ignored))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored === \result[b].ignored ==> forall(n: nat, n < items.length && !items[n].assumption && items[n].id + " " + items[n].path === \result[b].identity && items[n].ignored === \result[b].ignored ==> exists(m: nat, m < n && !items[m].assumption && items[m].id + " " + items[m].path === \result[a].identity && items[m].ignored === \result[a].ignored))))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && items[m].id + " " + items[m].path === \result[p].identity && items[m].ignored === \result[p].ignored && \result[p].key === items[m].id + " " + items[m].name && forall(n: nat, n < m ==> !(!items[n].assumption && items[n].id + " " + items[n].path === \result[p].identity && items[n].ignored === \result[p].ignored))))
```

**Tests**

<details>
<summary>Scenario: spotTrustedFirst</summary>

```gherkin
@test @proved @spotTrustedFirst
Scenario: spotTrustedFirst
  Given the account lists the ignored external app::io::helper, then the trusted external_body app::io::read_input
  When  the match orders the pieces
  Then  there are 2, and the first is not ignored and has key "external_body app::io::read_input", and the second is ignored
```

</details>

<details>
<summary>Scenario: spotAssumptionNoPiece</summary>

```gherkin
@test @proved @spotAssumptionNoPiece
Scenario: spotAssumptionNoPiece
  Given the account lists only the assumption assume app::io::read_input
  When  the match orders the pieces
  Then  there are none
```

</details>

<details>
<summary>Scenario: spotOnePiecePerIdentity</summary>

```gherkin
@test @proved @spotOnePiecePerIdentity
Scenario: spotOnePiecePerIdentity
  Given the account lists external_body app::io::read_input twice
  When  the match orders the pieces
  Then  there is 1
```

</details>

<details>
<summary>Scenario: refuteTrustedFirst</summary>

```gherkin
@test @refuted @refuteTrustedFirst
Scenario: refuteTrustedFirst
  Given the account lists the ignored external app::io::helper, then the trusted external_body app::io::read_input
  When  a claim says the first piece is ignored
  Then  the claim doesn't prove: the trusted piece comes first
```

</details>

<details>
<summary>Scenario: refuteAssumptionNoPiece</summary>

```gherkin
@test @refuted @refuteAssumptionNoPiece
Scenario: refuteAssumptionNoPiece
  Given the account lists only the assumption assume app::io::read_input
  When  a claim says there is 1 piece
  Then  the claim doesn't prove: an assumption is never a piece
```

</details>

<details>
<summary>Scenario: refuteOnePiecePerIdentity</summary>

```gherkin
@test @refuted @refuteOnePiecePerIdentity
Scenario: refuteOnePiecePerIdentity
  Given the account lists external_body app::io::read_input twice
  When  a claim says there are 2 pieces
  Then  the claim doesn't prove: one identity is one piece
```

</details>

<details>
<summary>Scenario: the trust list comparison prints what it printed before, line for line, on generated accounts and lists</summary>

```gherkin
@integration @passed
Scenario: the trust list comparison prints what it printed before, line for line, on generated accounts and lists
  Given 1000 generated accounts and trust lists with repeated, ignored and assumed items and names Verus keeps apart
  When  compareTrust compares each
  Then  it prints exactly what the comparison it replaced printed
```

</details>

<details>
<summary>Scenario: differential, on logs Verus wrote: the committed gate prints exactly what `pdd-kit tool verus trust --expect` prints, and exits 0 only when the tool's last line says the account matches</summary>

```gherkin
@integration @passed
Scenario: differential, on logs Verus wrote: the committed gate prints exactly what `pdd-kit tool verus trust --expect` prints, and exits 0 only when the tool's last line says the account matches
  Given the logs Verus wrote for the fixture crates, with trust lists that match and lists that don't
  When  the committed gate and the tool compare each
  Then  they print the same lines, and the gate exits 0 exactly when the last line says matches
```

</details>

<details>
<summary>Scenario: a crate of the earlier layout has its account compared with its trusted.txt only exactly</summary>

```gherkin
@integration @passed
Scenario: a crate of the earlier layout has its account compared with its trusted.txt only exactly
  Given a crate of the earlier layout with its trusted.txt
  When  prove compares the account with it
  Then  an unlisted external_body, a listed piece Verus doesn't trust, or any assume makes it differ, and ignored code needs no line
```

</details>

</details>

<details>
<summary>Within the trusted pieces and within the code Verus ignores, each piece is offered in the order the account first reports it, and keyed by that first report</summary>

```mermaid
flowchart LR
  subgraph account["account, in its order"]
    r1["external_body app::m%0::read, named app::m::read"]
    r2["external_body app::m%1::read, named app::m::read"]
  end
  subgraph lines["the list names external_body app::m::read once"]
    l1["line 1"]
  end
  r1 -->|first, takes the line| l1
  r2 -.->|second, NOT LISTED| X["no line left"]
```

**Caption:** Of two trusted pieces Rust names alike, the one the account reports first takes the list's only line, and the second is not listed.

**Formal spec**

[`trust-list-rules.ts:222-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L222-L237)

```typescript
/**
 * The pieces of `items` in the order they take lines of the list: each trusted piece, then each piece of code Verus
 * ignores, in the account's order and each identity once. An assumption is never a piece.
 */
export function piecesInOrder(items: ReportedItem[]): Piece[] {
  //@ type i nat
  //@ type j nat
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored ==> \result[b].ignored))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].identity !== \result[b].identity))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption && !items[m].ignored ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path && !\result[p].ignored))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && \result[p].identity === items[m].id + " " + items[m].path && \result[p].key === items[m].id + " " + items[m].name && \result[p].ignored === items[m].ignored))
  // Within the trusted pieces and within the code Verus ignores, each piece is offered in the order the account first reports it, and keyed by that first report
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored === \result[b].ignored ==> forall(n: nat, n < items.length && !items[n].assumption && items[n].id + " " + items[n].path === \result[b].identity && items[n].ignored === \result[b].ignored ==> exists(m: nat, m < n && !items[m].assumption && items[m].id + " " + items[m].path === \result[a].identity && items[m].ignored === \result[a].ignored))))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && items[m].id + " " + items[m].path === \result[p].identity && items[m].ignored === \result[p].ignored && \result[p].key === items[m].id + " " + items[m].name && forall(n: nat, n < m ==> !(!items[n].assumption && items[n].id + " " + items[n].path === \result[p].identity && items[n].ignored === \result[p].ignored))))
```

**Tests**

<details>
<summary>Scenario: spotAccountOrder</summary>

```gherkin
@test @proved @spotAccountOrder
Scenario: spotAccountOrder
  Given the account reports the trusted external_body app::m%0::read, then the trusted external_body app::m%1::read, both named app::m::read
  When  the match orders the pieces
  Then  there are 2, app::m%0::read's first and app::m%1::read's second
```

</details>

<details>
<summary>Scenario: spotFirstReportKeys</summary>

```gherkin
@test @proved @spotFirstReportKeys
Scenario: spotFirstReportKeys
  Given the account reports external_body app::f named app::first, then again named app::second
  When  the match orders the pieces
  Then  there is 1, keyed "external_body app::first"
```

</details>

<details>
<summary>Scenario: refuteAccountOrder</summary>

```gherkin
@test @refuted @refuteAccountOrder
Scenario: refuteAccountOrder
  Given the account reports the trusted external_body app::m%0::read, then the trusted external_body app::m%1::read
  When  a claim says app::m%1::read's piece comes first
  Then  the claim doesn't prove: the pieces keep the account's order
```

</details>

<details>
<summary>Scenario: refuteFirstReportKeys</summary>

```gherkin
@test @refuted @refuteFirstReportKeys
Scenario: refuteFirstReportKeys
  Given the account reports external_body app::f named app::first, then again named app::second
  When  a claim says the piece is keyed "external_body app::second"
  Then  the claim doesn't prove: the first report keys the piece
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
