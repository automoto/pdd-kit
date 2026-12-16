Status: draft

# `pdd-kit tool pulse-c trust` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Checks PAL and F* evidence against the C build, linked function definitions and reasons for trusted assumptions.
- **Entrypoints:**
  - `pdd-kit tool pulse-c trust` → `trust`, `isTargetFact`, `isGlobalFact`, `isLiteralFact`, `isExternalWindow`, `palWrote`, `headKind`, `or`, `func_`, `rec`, `isIndented`, `definesBody`, `symbolClass`, `readPosixLine`, `ruleNames`, `unescapeName`, `palAnnotationAt`, `isAnchorName`, `strippedPlan`, `palAssertAt`, `readPlaces`, `rootVerdict`, `nodeVerdict`, `functionVerdict`, `clang`: Checks PAL and F* evidence against the C build, linked function definitions and reasons for trusted assumptions.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-c/tools/trust.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-c/tools/trust.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-c/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** The account relies on the supplied PAL run, compiler output and repository object symbols. It does not establish what an arbitrary deployment links from outside the repository.

**Boundary case:** Given on Linux, PAL proved push in ring.c, ring.o has the strong symbol T push and another tracked C file builds to shim.o with W push, I run pdd-kit tool pulse-c trust --run out/ring ring.c. The required outcome: the gate reports a LINK failure for push naming shim.o and exits 1.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool pulse-c trust` → [`trust`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-c/tools.ts#L209), [`isTargetFact`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L88-L90), `isGlobalFact`, `isLiteralFact`, `isExternalWindow`, `palWrote`, `headKind`, `or`, `func_`, `rec`, `isIndented`, `definesBody`, `symbolClass`, `readPosixLine`, `ruleNames`, `unescapeName`, `palAnnotationAt`, `isAnchorName`, `strippedPlan`, `palAssertAt`, `readPlaces`, `rootVerdict`, `nodeVerdict`, `functionVerdict`, `clang`

- **Description:** Checks PAL and F* evidence against the C build, linked function definitions and reasons for trusted assumptions.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`pal-output-rules.ts:88-90`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L88-L90)

```typescript
export function isTargetFact(line: string): boolean {
  // A target fact is little_endian or ptr_64 set to true or false, or max_align set to one or more ASCII digits, and nothing else on the line
  //@ ensures \result <==> (line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true" || line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == false" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == false" || (line.length > 77 && line.slice(0, 77) === "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == " && forall(k: nat, 77 <= k && k < line.length ==> isDigit(line.slice(k, k + 1)))))
```

[`pal-output-rules.ts:101-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L101-L103)

```typescript
export function isGlobalFact(line: string, name: string): boolean {
  // A global's fact is an assume val of addr_var, addr_var then _not_null, var, acquire_var, elem_off_var or acquire_elem_var with the global's own name, then a space and a colon
  //@ ensures \result <==> (startsWithText(line, "assume val addr_var_" + name + " :") || startsWithText(line, "assume val addr_var_" + name + "_not_null :") || startsWithText(line, "assume val var_" + name + " :") || startsWithText(line, "assume val acquire_var_" + name + " :") || startsWithText(line, "assume val elem_off_var_" + name + " :") || startsWithText(line, "assume val acquire_elem_var_" + name + " :"))
```

[`pal-output-rules.ts:116-118`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L116-L118)

```typescript
export function isLiteralFact(line: string): boolean {
  // A literal's fact is assume val acquire_literal_, one or more ASCII digits, then the ghost step's type and nothing after it
  //@ ensures \result <==> (line.length > 67 && line.slice(0, 27) === "assume val acquire_literal_" && line.slice(line.length - 40, line.length) === " : unit -> stt_ghost unit emp_inames emp" && forall(k: nat, 27 <= k && k < line.length - 40 ==> isDigit(line.slice(k, k + 1))))
```

[`pal-output-rules.ts:127-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L127-L130)

```typescript
export function isExternalWindow(lines: readonly string[], index: number): boolean {
  //@ type index nat
  // An external body is the assume of pure False, after an opening brace and the comment that the contract is assumed, and before unreachable and a closing brace
  //@ ensures \result <==> (index >= 2 && lineAt(lines, index) === "  assume (pure False);" && lineAt(lines, index - 1) === "  (* external: the contract is assumed *)" && lineAt(lines, index - 2) === "{" && lineAt(lines, index + 1) === "  unreachable ()" && lineAt(lines, index + 2) === "}")
```

[`pal-output-rules.ts:141-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L141-L144)

```typescript
export function palWrote(lines: readonly string[], index: number, module: string, declName: string, known: boolean): string {
  //@ type index nat
  // A line is PAL's if a target fact, its global's fact in that global's module, or a literal's fact in its function's module, where a pure declaration or external body is assumed; else none
  //@ ensures \result === (isTargetFact(lineAt(lines, index)) ? "pal" : !known ? "" : module === "Global_" + declName && isGlobalFact(lineAt(lines, index), declName) ? "pal" : module !== "Func_" + declName ? "" : isLiteralFact(lineAt(lines, index)) ? "pal" : startsWithText(lineAt(lines, index), "assume val func_" + declName + " ") ? "pure" : isExternalWindow(lines, index) ? "external" : "")
```

[`pal-output-rules.ts:160-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L160-L163)

```typescript
export function headKind(line: string, name: string): number {
  //@ type \result nat
  // A definition's head is fn or let, maybe then rec, then func_ and the function's name, then a space or the line's end
  //@ ensures \result === (line === "fn func_" + name || startsWithText(line, "fn func_" + name + " ") || line === "fn rec func_" + name || startsWithText(line, "fn rec func_" + name + " ") ? 1 : line === "let func_" + name || startsWithText(line, "let func_" + name + " ") || line === "let rec func_" + name || startsWithText(line, "let rec func_" + name + " ") ? 2 : 0)
```

[`pal-output-rules.ts:172-174`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L172-L174)

```typescript
export function isIndented(line: string): boolean {
  // An indented line starts with one or more white space characters and then has a character that isn't white space
  //@ ensures \result <==> exists(j: nat, 1 <= j && j < line.length && !isSpace(line.slice(j, j + 1)) && forall(i: nat, i < j ==> isSpace(line.slice(i, i + 1))))
```

[`pal-output-rules.ts:219-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L219-L221)

```typescript
export function definesBody(lines: readonly string[], name: string): boolean {
  // A module defines a function's body when a line starts its fn, followed past the indented lines by a lone brace, or its let, with a line ending in an equals sign before the next empty line
  //@ ensures \result <==> exists(pos: nat, pos < lines.length && bodyAt(lines, name, pos))
```

[`nm-line.ts:51-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L51-L57)

```typescript
export function symbolClass(c: string): string {
  // Any text reads as a strong, weak, undefined or local nm -P letter exactly as the ELF letter table GNU and LLVM nm document lists it, and as unknown otherwise.
  //@ ensures \result === "strong" <==> isStrongLetter(c)
  //@ ensures \result === "weak" <==> isWeakLetter(c)
  //@ ensures \result === "undefined" <==> isUndefinedLetter(c)
  //@ ensures \result === "local" <==> isLocalLetter(c)
  //@ ensures \result === "unknown" <==> !(isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c))
```

[`nm-line.ts:93-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L93-L110)

```typescript
export function readPosixLine(line: string): PosixLine {
  //@ type at nat
  //@ type end nat
  //@ type valueEnd nat
  //@ type sizeEnd nat
  //@ type i nat
  // Any line of text reads as an nm -P symbol exactly when it is spaces, a name, a space, an nm letter, a hex value with an optional hex size or neither, then spaces, with a value unless it is needed.
  //@ ensures \result.at <= line.length && forall(i: nat, i < \result.at ==> line.slice(i, i + 1) === " ") && (\result.at === line.length || line.slice(\result.at, \result.at + 1) !== " ")
  //@ ensures \result.at + \result.name.length <= line.length && \result.name === line.slice(\result.at, \result.at + \result.name.length)
  //@ ensures forall(i: nat, \result.at <= i && i < \result.at + \result.name.length ==> line.slice(i, i + 1) !== " ") && (\result.at + \result.name.length === line.length || line.slice(\result.at + \result.name.length, \result.at + \result.name.length + 1) === " ")
  //@ ensures \result.letter === line.slice(\result.at + \result.name.length + 1, \result.at + \result.name.length + 2)
  //@ ensures (\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.at + \result.name.length + 3 + \result.value.length <= line.length && \result.value === line.slice(\result.at + \result.name.length + 3, \result.at + \result.name.length + 3 + \result.value.length) && forall(i: nat, i < \result.value.length ==> isHexDigit(\result.value.slice(i, i + 1))) && (\result.at + \result.name.length + 3 + \result.value.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length)))
  //@ ensures !(\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.value === ""
  //@ ensures (\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= line.length && \result.size === line.slice(\result.at + \result.name.length + 4 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length) && forall(i: nat, i < \result.size.length ==> isHexDigit(\result.size.slice(i, i + 1))) && (\result.at + \result.name.length + 4 + \result.value.length + \result.size.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 4 + \result.value.length + \result.size.length, \result.at + \result.name.length + 5 + \result.value.length + \result.size.length)))
  //@ ensures !(\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.size === ""
  //@ ensures \result.value === "" ==> (\result.ok <==> (\result.name.length > 0 && \result.at + \result.name.length + 2 <= line.length && isUndefinedLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 2 <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  //@ ensures \result.value !== "" && \result.size === "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 3 + \result.value.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  //@ ensures \result.size !== "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
```

[`depfile-names.ts:46-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L46-L59)

```typescript
export function ruleNames(rule: string): RuleNames {
  //@ type i nat
  //@ type start nat
  // Any rule text splits in order into names at exactly the blanks no backslash escapes, every other character kept in its name, and an unescaped backslash at its end left over as dangling.
  //@ ensures \result.escapes.length === rule.length && (rule.length > 0 ==> \result.escapes[0] === false)
  //@ ensures forall(p: nat, p + 1 < rule.length ==> (\result.escapes[p + 1] <==> (rule.slice(p, p + 1) === "\\" && !\result.escapes[p])))
  //@ ensures \result.dangling <==> (rule.length > 0 && rule.slice(rule.length - 1, rule.length) === "\\" && !\result.escapes[rule.length - 1])
  //@ ensures \result.names.length === \result.spans.length
  //@ ensures forall(k: nat, k < \result.names.length ==> \result.spans[k].start < \result.spans[k].end && \result.spans[k].end <= rule.length && \result.names[k] === rule.slice(\result.spans[k].start, \result.spans[k].end))
  //@ ensures forall(k: nat, k < \result.names.length ==> forall(p: nat, \result.spans[k].start <= p && p < \result.spans[k].end ==> !(isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) && !(\result.dangling && p + 1 === rule.length)))
  //@ ensures forall(k: nat, k + 1 < \result.names.length ==> \result.spans[k].end < \result.spans[k + 1].start && forall(p: nat, \result.spans[k].end <= p && p < \result.spans[k + 1].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]))
  //@ ensures \result.names.length > 0 ==> forall(p: nat, p < \result.spans[0].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p])
  //@ ensures \result.names.length > 0 ==> forall(p: nat, \result.spans[\result.names.length - 1].end <= p && p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
  //@ ensures \result.names.length === 0 ==> forall(p: nat, p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
```

[`depfile-names.ts:111-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L111-L115)

```typescript
export function unescapeName(word: string): string {
  //@ type i nat
  //@ type j nat
  // Any name with no blank, no #, no $ and no backslash at its end, such as a Windows path with none of these, reads back exactly as written, every backslash kept.
  //@ ensures (forall(k: nat, k < word.length ==> !isBlank(word.slice(k, k + 1)) && word.slice(k, k + 1) !== "#" && word.slice(k, k + 1) !== "$") && (word === "" || word.slice(word.length - 1, word.length) !== "\\")) ==> \result === word
```

[`pal-annotation-rules.ts:283-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L283-L287)

```typescript
export function palAnnotationAt(tokens: readonly PlainToken[], values: readonly string[], at: number): string {
  //@ type at nat
  // A token starts a PAL annotation exactly when it is an annotate keyword, an opening parenthesis follows, and the string literals after that join to a value that starts with pal-
  //@ ensures \result === ((textAt(tokens, at) === "annotate" || textAt(tokens, at) === "__annotate__") && textAt(tokens, at + 1) === "(" && isPalValue(stringsFrom(tokens, values, at + 2)) ? stringsFrom(tokens, values, at + 2) : "")
  //@ ensures \result === palValue(tokens, values, at)
```

[`pal-annotation-rules.ts:188-190`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L188-L190)

```typescript
export function isAnchorName(s: string): boolean {
  // The anchor name rule accepts a name exactly when it is the anchor prefix, then one or more word characters, then the anchor infix, then one or more digits
  //@ ensures \result <==> exists(w: string, exists(d: string, s === "__pal_" + w + "_anchor_" + d && w.length >= 1 && forall(k: nat, k < w.length ==> isAnchorWordChar(w.slice(k, k + 1))) && d.length >= 1 && forall(k: nat, k < d.length ==> isAnchorDigit(d.slice(k, k + 1)))))
```

[`pal-annotation-rules.ts:463-468`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L463-L468)

```typescript
export function strippedPlan(tokens: readonly PlainToken[], values: readonly string[]): number[] {
  //@ type i nat
  // The stripping plan lists, in increasing order, the index of each token outside every PAL annotation group and PAL statement, and the first index of each PAL statement
  //@ ensures \result === strippedFrom(tokens, values, 0)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k] >= 0 && \result[k] < tokens.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
```

[`pal-annotation-rules.ts:496-499`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L496-L499)

```typescript
export function palAssertAt(tokens: readonly PlainToken[], i: number): boolean {
  //@ type i nat
  // PAL's assert reads as C's assert exactly at a PAL assert token that an opening parenthesis follows
  //@ ensures \result <==> (textAt(tokens, i) === "__pal_c_assert" && textAt(tokens, i + 1) === "(")
```

[`clang-ast-rules.ts:61-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L61-L66)

```typescript
export function readPlaces(places: PrintedPlace[]): ReadPlace[] {
  //@ type i nat
  // Each place clang printed is in the file and on the line printed last at or before it, and one before any file or line is in no file
  //@ ensures \result.length === places.length
  //@ ensures forall(k: nat, k < places.length ==> \result[k].known === (fileBefore(places, k + 1) && lineBefore(places, k + 1)) && \result[k].offset === places[k].offset)
  //@ ensures forall(k: nat, k < places.length ==> \result[k].file === lastFile(places, k + 1) && \result[k].line === lastLine(places, k + 1))
```

[`clang-ast-rules.ts:101-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L101-L104)

```typescript
export function rootVerdict(translationUnit: boolean, listed: boolean): string {
  // A tree is read only when its root is a translation unit that lists its declarations
  //@ ensures \result === "read" <==> (translationUnit && listed)
  //@ ensures \result === (!translationUnit ? "not-a-translation-unit" : !listed ? "no-declarations" : "read")
```

[`clang-ast-rules.ts:114-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L114-L117)

```typescript
export function nodeVerdict(object: boolean, childrenGiven: boolean, childrenListed: boolean): string {
  // A node of the tree is read only when it is an object whose children, when it has any, are a list, and is unread otherwise
  //@ ensures \result === "read" <==> (object && (!childrenGiven || childrenListed))
  //@ ensures \result === (!object ? "not-a-node" : childrenGiven && !childrenListed ? "children-not-listed" : "read")
```

[`clang-ast-rules.ts:129-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L129-L134)

```typescript
export function functionVerdict(implicit: boolean, idText: boolean, nameText: boolean, earlierGiven: boolean, earlierText: boolean, started: boolean): string {
  // A function clang made up is left out, and any other is a record exactly when it has an id, a name, an earlier declaration as clang names one, and a start, and is unread otherwise
  //@ ensures \result === "left-out" <==> implicit
  //@ ensures \result === "record" <==> (!implicit && idText && nameText && (!earlierGiven || earlierText) && started)
  // Note: the exact verdict, with the first unread reason that holds.
  //@ ensures \result === (implicit ? "left-out" : !(idText && nameText) ? "no-id-or-name" : earlierGiven && !earlierText ? "bad-earlier" : !started ? "no-start" : "record")
```

</details>

### Invariants

<details>
<summary>A second repository C object defining a proved external function makes the gate fail even if the second definition is weak.</summary>

```mermaid
flowchart LR
    before["on Linux, PAL proved push in ring.c, ring.o has the strong symbol T push and another tracked C file builds to shim.o with W push"] --> call["I run pdd-kit tool pulse-c trust --run out/ring ring.c"] --> result["the gate reports a LINK failure for push naming shim.o and exits 1"]
```

**Caption:** A second repository C object defining a proved external function makes the gate fail even if the second definition is weak.

**Tests**

<details>
<summary>Scenario: the gate reports a LINK failure for push naming shim.o and exits 1</summary>

```gherkin
@integration @planned
Scenario: the gate reports a LINK failure for push naming shim.o and exits 1
  Given on Linux, PAL proved push in ring.c, ring.o has the strong symbol T push and another tracked C file builds to shim.o with W push
  When I run pdd-kit tool pulse-c trust --run out/ring ring.c
  Then the gate reports a LINK failure for push naming shim.o and exits 1
```

</details>

</details>

<details>
<summary>A target fact is little_endian or ptr_64 set to true or false, or max_align set to one or more ASCII digits, and nothing else on the line</summary>

```mermaid
flowchart LR
  A["little_endian == true"] --> Y1["a target fact"]
  B["max_align == 16"] --> Y2["a target fact"]
  C["max_align == and no number"] --> N1["none"]
  D["ptr_64 == true, then more text"] --> N2["none"]
```

**Caption:** max_align == 16 is a target fact PAL states; max_align with no number, or ptr_64 == true with anything after it, isn't. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal spec**

[`pal-output-rules.ts:88-90`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L88-L90)

```typescript
export function isTargetFact(line: string): boolean {
  // A target fact is little_endian or ptr_64 set to true or false, or max_align set to one or more ASCII digits, and nothing else on the line
  //@ ensures \result <==> (line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true" || line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == false" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == false" || (line.length > 77 && line.slice(0, 77) === "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == " && forall(k: nat, 77 <= k && k < line.length ==> isDigit(line.slice(k, k + 1)))))
```

[`pal-output-rules.ts:38-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L38-L41)

```typescript
//@ pure
export function isDigit(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isDigit(c)
```

**Tests**

<details>
<summary>Scenario: a target fact PAL states is PAL's, in any module</summary>

```gherkin
@test @proved @spotTargetFact
Scenario: a target fact PAL states is PAL's, in any module
  When  it runs palWrote(["assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true"], 0, "Global_g", "f", true)
  Then  it gives "pal"
```

</details>

<details>
<summary>Scenario: max_align is a target fact with a number after it</summary>

```gherkin
@test @proved @spotMaxAlign
Scenario: max_align is a target fact with a number after it
  When  it runs isTargetFact("assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == 16")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: max_align with no number after it is no target fact</summary>

```gherkin
@test @proved @spotMaxAlignNoNumber
Scenario: max_align with no number after it is no target fact
  When  it runs isTargetFact("assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == ")
  Then  it gives false
```

</details>

<details>
<summary>Scenario: anything after a target fact makes it none</summary>

```gherkin
@test @proved @spotTargetFactLonger
Scenario: anything after a target fact makes it none
  When  it runs isTargetFact("assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true /\\ False")
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that max align without number is refused</summary>

```gherkin
@test @refuted @refuteMaxAlignWithoutNumber
Scenario: a claim that max align without number is refused
  Given the SPOT spotMaxAlignNoNumber, proved as written above
  When  a proof claims it gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: pal-output-rules-domain.test.ts: isTargetFact reads max_align's number at its edges as the regular expression did</summary>

```gherkin
@integration @passed
Scenario: pal-output-rules-domain.test.ts: isTargetFact reads max_align's number at its edges as the regular expression did
  Given max_align lines with no number, ASCII and non-ASCII digits, a 5,000-digit number and a lone surrogate after digits
  When  isTargetFact and the regular expression read each
  Then  they agree on every one
```

</details>

</details>

<details>
<summary>A global's fact is an assume val of addr_var, addr_var then _not_null, var, acquire_var, elem_off_var or acquire_elem_var with the global's own name, then a space and a colon</summary>

```mermaid
flowchart LR
  A["assume val addr_var_g_not_null : …"] --> Y["g's fact"]
  B["assume val acquire_elem_var_g : …"] --> Y2["g's fact"]
  C["assume val addr_var_gx : …"] --> N1["none: another name"]
  D["assume val addr_var_g: …, no space before the colon"] --> N2["none"]
```

**Caption:** assume val addr_var_g_not_null : … is one of g's facts; a name that only starts with g's, or one with no space before its colon, isn't. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal spec**

[`pal-output-rules.ts:101-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L101-L103)

```typescript
export function isGlobalFact(line: string, name: string): boolean {
  // A global's fact is an assume val of addr_var, addr_var then _not_null, var, acquire_var, elem_off_var or acquire_elem_var with the global's own name, then a space and a colon
  //@ ensures \result <==> (startsWithText(line, "assume val addr_var_" + name + " :") || startsWithText(line, "assume val addr_var_" + name + "_not_null :") || startsWithText(line, "assume val var_" + name + " :") || startsWithText(line, "assume val acquire_var_" + name + " :") || startsWithText(line, "assume val elem_off_var_" + name + " :") || startsWithText(line, "assume val acquire_elem_var_" + name + " :"))
```

[`pal-output-rules.ts:22-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L22-L25)

```typescript
//@ pure
export function startsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === startsWithText(s, p)
```

**Tests**

<details>
<summary>Scenario: a global's addr_var_..._not_null is PAL's in that global's module</summary>

```gherkin
@test @proved @spotGlobalFact
Scenario: a global's addr_var_..._not_null is PAL's in that global's module
  When  it runs palWrote(["assume val addr_var_g_not_null : squash (not (is_null addr_var_g))"], 0, "Global_g", "g", true)
  Then  it gives "pal"
```

</details>

<details>
<summary>Scenario: the same line in a function's module is none of PAL's, beside a line that is</summary>

```gherkin
@test @proved @spotGlobalFactElsewhere
Scenario: the same line in a function's module is none of PAL's, beside a line that is
  When  it runs palWrote(["assume val addr_var_g_not_null : squash (not (is_null addr_var_g))", "assume val func_g : int"], 0, "Func_g", "g", true)
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a claim that global fact in function module is refused</summary>

```gherkin
@test @refuted @refuteGlobalFactInFunction
Scenario: a claim that global fact in function module is refused
  Given the SPOT spotGlobalFactElsewhere, proved as written above
  When  a proof claims it gives "pal"
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A literal's fact is assume val acquire_literal_, one or more ASCII digits, then the ghost step's type and nothing after it</summary>

```mermaid
flowchart LR
  A["assume val acquire_literal_3 : unit -> stt_ghost unit emp_inames emp"] --> Y["a literal's step"]
  B["the same with emp_inames pure_false"] --> N1["none: another type"]
  C["acquire_literal_ with no number"] --> N2["none"]
```

**Caption:** acquire_literal_3 with the ghost step's exact type is a literal's step PAL writes; another type after it, or no number, isn't. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal spec**

[`pal-output-rules.ts:116-118`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L116-L118)

```typescript
export function isLiteralFact(line: string): boolean {
  // A literal's fact is assume val acquire_literal_, one or more ASCII digits, then the ghost step's type and nothing after it
  //@ ensures \result <==> (line.length > 67 && line.slice(0, 27) === "assume val acquire_literal_" && line.slice(line.length - 40, line.length) === " : unit -> stt_ghost unit emp_inames emp" && forall(k: nat, 27 <= k && k < line.length - 40 ==> isDigit(line.slice(k, k + 1))))
```

[`pal-output-rules.ts:38-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L38-L41)

```typescript
//@ pure
export function isDigit(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isDigit(c)
```

[`pal-output-rules.ts:22-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L22-L25)

```typescript
//@ pure
export function startsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === startsWithText(s, p)
```

[`pal-output-rules.ts:30-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L30-L33)

```typescript
//@ pure
export function endsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === endsWithText(s, p)
```

**Tests**

<details>
<summary>Scenario: a literal's ghost step is PAL's in its function's module</summary>

```gherkin
@test @proved @spotLiteralFact
Scenario: a literal's ghost step is PAL's in its function's module
  When  it runs palWrote(["assume val acquire_literal_3 : unit -> stt_ghost unit emp_inames emp"], 0, "Func_f", "f", true)
  Then  it gives "pal"
```

</details>

<details>
<summary>Scenario: a literal's ghost step with another type is none of PAL's</summary>

```gherkin
@test @proved @spotLiteralOtherType
Scenario: a literal's ghost step with another type is none of PAL's
  When  it runs palWrote(["assume val acquire_literal_3 : unit -> stt_ghost unit emp_inames pure_false"], 0, "Func_f", "f", true)
  Then  it gives ""
```

</details>

</details>

<details>
<summary>An external body is the assume of pure False, after an opening brace and the comment that the contract is assumed, and before unreachable and a closing brace</summary>

```mermaid
flowchart TD
  O["{"] --> C["(* external: the contract is assumed *)"] --> A["assume (pure False);"] --> U["unreachable ()"] --> E["}"]
  A -->|all five lines, in this order| Y["the external body"]
  A -->|any line around it otherwise| N["none: an escape"]
```

**Caption:** assume (pure False) is the external body only between {, the comment that the contract is assumed, unreachable () and }, exactly as PAL writes them. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal spec**

[`pal-output-rules.ts:127-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L127-L130)

```typescript
export function isExternalWindow(lines: readonly string[], index: number): boolean {
  //@ type index nat
  // An external body is the assume of pure False, after an opening brace and the comment that the contract is assumed, and before unreachable and a closing brace
  //@ ensures \result <==> (index >= 2 && lineAt(lines, index) === "  assume (pure False);" && lineAt(lines, index - 1) === "  (* external: the contract is assumed *)" && lineAt(lines, index - 2) === "{" && lineAt(lines, index + 1) === "  unreachable ()" && lineAt(lines, index + 2) === "}")
```

[`pal-output-rules.ts:12-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L12-L16)

```typescript
//@ pure
export function lineAt(lines: readonly string[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === lineAt(lines, i)
```

**Tests**

<details>
<summary>Scenario: the external body, with its four lines around it, is an assumed contract</summary>

```gherkin
@test @proved @spotExternalBody
Scenario: the external body, with its four lines around it, is an assumed contract
  When  it runs palWrote(["{", "  (* external: the contract is assumed *)", "  assume (pure False)
  Then  it gives "external"
```

</details>

<details>
<summary>Scenario: assume (pure False) without the comment before it is none, between lines that are PAL's</summary>

```gherkin
@test @proved @spotExternalWithoutComment
Scenario: assume (pure False) without the comment before it is none, between lines that are PAL's
  When  it runs palWrote(["{", "assume val func_f : int", "  assume (pure False)
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a claim that external without comment is refused</summary>

```gherkin
@test @refuted @refuteExternalWithoutComment
Scenario: a claim that external without comment is refused
  Given the SPOT spotExternalWithoutComment, proved as written above
  When  a proof claims it gives "external"
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A line is PAL's if a target fact, its global's fact in that global's module, or a literal's fact in its function's module, where a pure declaration or external body is assumed; else none</summary>

```mermaid
flowchart TD
  L["a line of a module PAL wrote"] --> T{"a target fact?"}
  T -->|yes| P1["pal"]
  T -->|no| K{"the module's source known?"}
  K -->|no| N1["none: an escape"]
  K -->|yes| G{"in Global_g, one of g's names?"}
  G -->|yes| P2["pal"]
  G -->|no| F{"in Func_f?"}
  F -->|no| N2["none: an escape"]
  F -->|yes| X{"which line?"}
  X -->|acquire_literal_3| P3["pal"]
  X -->|assume val func_f, then a space| U["pure"]
  X -->|the external body's five lines| E["external"]
  X -->|anything else| N3["none: an escape"]
```

**Caption:** In Func_f's module, assume val func_f : x:int -> int is f's assumed contract; the same line with no known source, or addr_var_g_not_null outside Global_g, is an escape the account refuses. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal specs**

[`pal-output-rules.ts:141-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L141-L144)

```typescript
export function palWrote(lines: readonly string[], index: number, module: string, declName: string, known: boolean): string {
  //@ type index nat
  // A line is PAL's if a target fact, its global's fact in that global's module, or a literal's fact in its function's module, where a pure declaration or external body is assumed; else none
  //@ ensures \result === (isTargetFact(lineAt(lines, index)) ? "pal" : !known ? "" : module === "Global_" + declName && isGlobalFact(lineAt(lines, index), declName) ? "pal" : module !== "Func_" + declName ? "" : isLiteralFact(lineAt(lines, index)) ? "pal" : startsWithText(lineAt(lines, index), "assume val func_" + declName + " ") ? "pure" : isExternalWindow(lines, index) ? "external" : "")
```

[`pal-output-rules.ts:88-90`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L88-L90)

```typescript
export function isTargetFact(line: string): boolean {
  //@ ensures \result <==> (line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == true" || line === "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == false" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == true" || line === "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == false" || (line.length > 77 && line.slice(0, 77) === "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == " && forall(k: nat, 77 <= k && k < line.length ==> isDigit(line.slice(k, k + 1)))))
```

[`pal-output-rules.ts:101-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L101-L103)

```typescript
export function isGlobalFact(line: string, name: string): boolean {
  //@ ensures \result <==> (startsWithText(line, "assume val addr_var_" + name + " :") || startsWithText(line, "assume val addr_var_" + name + "_not_null :") || startsWithText(line, "assume val var_" + name + " :") || startsWithText(line, "assume val acquire_var_" + name + " :") || startsWithText(line, "assume val elem_off_var_" + name + " :") || startsWithText(line, "assume val acquire_elem_var_" + name + " :"))
```

[`pal-output-rules.ts:116-118`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L116-L118)

```typescript
export function isLiteralFact(line: string): boolean {
  //@ ensures \result <==> (line.length > 67 && line.slice(0, 27) === "assume val acquire_literal_" && line.slice(line.length - 40, line.length) === " : unit -> stt_ghost unit emp_inames emp" && forall(k: nat, 27 <= k && k < line.length - 40 ==> isDigit(line.slice(k, k + 1))))
```

[`pal-output-rules.ts:127-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L127-L130)

```typescript
export function isExternalWindow(lines: readonly string[], index: number): boolean {
  //@ type index nat
  //@ ensures \result <==> (index >= 2 && lineAt(lines, index) === "  assume (pure False);" && lineAt(lines, index - 1) === "  (* external: the contract is assumed *)" && lineAt(lines, index - 2) === "{" && lineAt(lines, index + 1) === "  unreachable ()" && lineAt(lines, index + 2) === "}")
```

[`pal-output-rules.ts:12-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L12-L16)

```typescript
//@ pure
export function lineAt(lines: readonly string[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === lineAt(lines, i)
```

[`pal-output-rules.ts:22-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L22-L25)

```typescript
//@ pure
export function startsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === startsWithText(s, p)
```

**Tests**

<details>
<summary>Scenario: a _pure function's declaration is its assumed contract</summary>

```gherkin
@test @proved @spotPureDeclaration
Scenario: a _pure function's declaration is its assumed contract
  When  it runs palWrote(["assume val func_f : x:int -> int"], 0, "Func_f", "f", true)
  Then  it gives "pure"
```

</details>

<details>
<summary>Scenario: another function's name that starts with the function's is none</summary>

```gherkin
@test @proved @spotPureOtherName
Scenario: another function's name that starts with the function's is none
  When  it runs palWrote(["assume val func_fg : x:int -> int"], 0, "Func_f", "f", true)
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a name is read as written, never as a pattern: a.b names no aXb</summary>

```gherkin
@test @proved @spotNameAsWritten
Scenario: a name is read as written, never as a pattern: a.b names no aXb
  When  it runs palWrote(["assume val func_aXb : int"], 0, "Func_a.b", "a.b", true)
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: with no declaration PAL names as the module's source, only a target fact is PAL's</summary>

```gherkin
@test @proved @spotUnknownSource
Scenario: with no declaration PAL names as the module's source, only a target fact is PAL's
  When  it runs palWrote(["assume val func_f : x:int -> int"], 0, "Func_f", "f", false)
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: a claim that name read as pattern is refused</summary>

```gherkin
@test @refuted @refuteNameReadAsPattern
Scenario: a claim that name read as pattern is refused
  Given the SPOT spotNameAsWritten, proved as written above
  When  a proof claims it gives "pure"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that unknown source trusted is refused</summary>

```gherkin
@test @refuted @refuteUnknownSourceTrusted
Scenario: a claim that unknown source trusted is refused
  Given the SPOT spotUnknownSource, proved as written above
  When  a proof claims it gives "pure"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: pal-output-rules-domain.test.ts: palWrote reads 400,000 generated lines as the regular expressions it replaced did, names with their characters</summary>

```gherkin
@integration @passed
Scenario: pal-output-rules-domain.test.ts: palWrote reads 400,000 generated lines as the regular expressions it replaced did, names with their characters
  Given 400,000 generated lines and windows, with names holding the regular expressions' characters, empty names, astral characters and lone surrogates
  When  palWrote and the code it replaced read each
  Then  they give the same answer every time
```

</details>

</details>

<details>
<summary>A definition's head is fn or let, maybe then rec, then func_ and the function's name, then a space or the line's end</summary>

```mermaid
flowchart LR
  A["fn func_f, or fn rec func_f, then a space or the end"] --> F["1: a fn"]
  B["let func_f, or let rec func_f, then a space or the end"] --> L["2: a let"]
  C["fn func_fg, or fnfunc_f"] --> N["0: none"]
```

**Caption:** let rec func_f (x: int) : int = starts a let of f, and fn func_f a fn of it; fn func_fg starts neither. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal spec**

[`pal-output-rules.ts:160-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L160-L163)

```typescript
export function headKind(line: string, name: string): number {
  //@ type \result nat
  // A definition's head is fn or let, maybe then rec, then func_ and the function's name, then a space or the line's end
  //@ ensures \result === (line === "fn func_" + name || startsWithText(line, "fn func_" + name + " ") || line === "fn rec func_" + name || startsWithText(line, "fn rec func_" + name + " ") ? 1 : line === "let func_" + name || startsWithText(line, "let func_" + name + " ") || line === "let rec func_" + name || startsWithText(line, "let rec func_" + name + " ") ? 2 : 0)
```

[`pal-output-rules.ts:22-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L22-L25)

```typescript
//@ pure
export function startsWithText(s: string, p: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === startsWithText(s, p)
```

**Tests**

<details>
<summary>Scenario: a let whose line ends in an equals sign defines its value</summary>

```gherkin
@test @proved @spotLetValue
Scenario: a let whose line ends in an equals sign defines its value
  When  it runs definesBody(["let rec func_f (x: int) : int =", "  x"], "f")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: an equals sign after the blank line ending a let is none of its</summary>

```gherkin
@test @proved @spotLetDeclarationOnly
Scenario: an equals sign after the blank line ending a let is none of its
  When  it runs definesBody(["let func_f : int -> int", "", "let other_f ="], "f")
  Then  it gives false
```

</details>

</details>

<details>
<summary>An indented line starts with one or more white space characters and then has a character that isn't white space</summary>

```mermaid
flowchart LR
  A["two spaces, then (x: int)"] --> Y["indented"]
  B["a tab, then x"] --> Y2["indented"]
  C["an empty line"] --> N1["not indented"]
  D["spaces only"] --> N2["not indented"]
  E["x at its start"] --> N3["not indented"]
```

**Caption:** A fn's signature lines are indented: white space, as \s reads it, then something else; an empty line or one of spaces only ends them. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal spec**

[`pal-output-rules.ts:172-174`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L172-L174)

```typescript
export function isIndented(line: string): boolean {
  // An indented line starts with one or more white space characters and then has a character that isn't white space
  //@ ensures \result <==> exists(j: nat, 1 <= j && j < line.length && !isSpace(line.slice(j, j + 1)) && forall(i: nat, i < j ==> isSpace(line.slice(i, i + 1))))
```

[`pal-output-rules.ts:57-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L57-L60)

```typescript
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isSpace(c)
```

**Tests**

<details>
<summary>Scenario: a fn followed by a blank line defines no body</summary>

```gherkin
@test @proved @spotFnWithoutBody
Scenario: a fn followed by a blank line defines no body
  When  it runs definesBody(["fn func_f", "  (x: int)", "", "{"], "f")
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that fn without body defines is refused</summary>

```gherkin
@test @refuted @refuteFnWithoutBody
Scenario: a claim that fn without body defines is refused
  Given the SPOT spotFnWithoutBody, proved as written above
  When  a proof claims it gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A module defines a function's body when a line starts its fn, followed past the indented lines by a lone brace, or its let, with a line ending in an equals sign before the next empty line</summary>

```mermaid
flowchart LR
  A["fn func_f, indented signature, a lone brace"] --> Y1["defines its body"]
  B["fn func_f, indented signature, an empty line, a brace"] --> N1["no body"]
  C["let rec func_f (x: int) : int ="] --> Y2["defines its value"]
  D["let func_f : int -> int, an empty line, let other_f ="] --> N2["no value"]
```

**Caption:** A fn of f is a body when its indented signature lines end at a lone brace, and a let of f is a value when a line ends with = before the empty line after it. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the rules give the same results either way, since every character they compare is one code unit, and a C name is compared as a whole.

**Formal specs**

[`pal-output-rules.ts:219-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L219-L221)

```typescript
export function definesBody(lines: readonly string[], name: string): boolean {
  // A module defines a function's body when a line starts its fn, followed past the indented lines by a lone brace, or its let, with a line ending in an equals sign before the next empty line
  //@ ensures \result <==> exists(pos: nat, pos < lines.length && bodyAt(lines, name, pos))
```

[`pal-output-rules.ts:205-209`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L205-L209)

```typescript
//@ pure
export function bodyAt(lines: readonly string[], name: string, pos: number): boolean {
  //@ type pos nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === bodyAt(lines, name, pos)
```

[`pal-output-rules.ts:160-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L160-L163)

```typescript
export function headKind(line: string, name: string): number {
  //@ type \result nat
  //@ ensures \result === (line === "fn func_" + name || startsWithText(line, "fn func_" + name + " ") || line === "fn rec func_" + name || startsWithText(line, "fn rec func_" + name + " ") ? 1 : line === "let func_" + name || startsWithText(line, "let func_" + name + " ") || line === "let rec func_" + name || startsWithText(line, "let rec func_" + name + " ") ? 2 : 0)
```

[`pal-output-rules.ts:172-174`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L172-L174)

```typescript
export function isIndented(line: string): boolean {
  //@ ensures \result <==> exists(j: nat, 1 <= j && j < line.length && !isSpace(line.slice(j, j + 1)) && forall(i: nat, i < j ==> isSpace(line.slice(i, i + 1))))
```

[`pal-output-rules.ts:180-184`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L180-L184)

```typescript
//@ pure
export function indentedEnd(lines: readonly string[], k: number): number {
  //@ type k nat
  //@ type \result nat
  //@ decreases lines.length - k
```

[`pal-output-rules.ts:191-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-output-rules.ts#L191-L194)

```typescript
//@ pure
export function letValueFrom(lines: readonly string[], k: number): boolean {
  //@ type k nat
  //@ decreases lines.length - k
```

**Tests**

<details>
<summary>Scenario: a fn whose indented signature is followed by its brace defines its body</summary>

```gherkin
@test @proved @spotFnBody
Scenario: a fn whose indented signature is followed by its brace defines its body
  When  it runs definesBody(["fn func_f", "  (x: int)", "  returns int", "{", "  x", "}"], "f")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: pal-output-rules-domain.test.ts: definesBody reads 150,000 generated modules as the regular expressions did, with every white space \s reads and F*'s comments and strings blanked first</summary>

```gherkin
@integration @passed
Scenario: pal-output-rules-domain.test.ts: definesBody reads 150,000 generated modules as the regular expressions did, with every white space \s reads and F*'s comments and strings blanked first
  Given 150,000 generated modules of fn and let heads, indented lines in every white space, braces, blank lines, comments and strings
  When  definesBody and the code it replaced read each, after blankFStar
  Then  they agree on every one
```

</details>

</details>

<details>
<summary>Any text reads as a strong, weak, undefined or local nm -P letter exactly as the ELF letter table GNU and LLVM nm document lists it, and as unknown otherwise</summary>

```mermaid
flowchart LR
  T["T"] --> S["strong"]
  W["W"] --> K["weak"]
  w["w"] --> U["undefined"]
  t["t"] --> L["local"]
  i["i"] --> X["unknown"]
  TT["TT"] --> X
```

**Caption:** symbolClass reads T as strong, W as weak, w as undefined and t as local, and both i and TT as unknown.

**Formal spec**

[`nm-line.ts:51-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L51-L57)

```typescript
export function symbolClass(c: string): string {
  // Any text reads as a strong, weak, undefined or local nm -P letter exactly as the ELF letter table GNU and LLVM nm document lists it, and as unknown otherwise.
  //@ ensures \result === "strong" <==> isStrongLetter(c)
  //@ ensures \result === "weak" <==> isWeakLetter(c)
  //@ ensures \result === "undefined" <==> isUndefinedLetter(c)
  //@ ensures \result === "local" <==> isLocalLetter(c)
  //@ ensures \result === "unknown" <==> !(isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c))
```

[`nm-line.ts:8-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L8-L10)

```typescript
export function isStrongLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "T" || c === "D" || c === "B" || c === "R" || c === "G" || c === "S" || c === "A")
```

[`nm-line.ts:15-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L15-L17)

```typescript
export function isWeakLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "W" || c === "V" || c === "C" || c === "c")
```

[`nm-line.ts:22-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L22-L24)

```typescript
export function isUndefinedLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "U" || c === "w" || c === "v")
```

[`nm-line.ts:29-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L29-L31)

```typescript
export function isLocalLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "t" || c === "d" || c === "b" || c === "r" || c === "g" || c === "s" || c === "a")
```

**Tests**

<details>
<summary>Scenario: spotStrongT</summary>

```gherkin
@test @proved @spotStrongT
Scenario: spotStrongT
  Given the letter T
  When  symbolClass reads it
  Then  it gives strong
```

</details>

<details>
<summary>Scenario: spotWeakW</summary>

```gherkin
@test @proved @spotWeakW
Scenario: spotWeakW
  Given the letter W
  When  symbolClass reads it
  Then  it gives weak
```

</details>

<details>
<summary>Scenario: spotUndefinedWeakReference</summary>

```gherkin
@test @proved @spotUndefinedWeakReference
Scenario: spotUndefinedWeakReference
  Given the letter w, a weak reference
  When  symbolClass reads it
  Then  it gives undefined
```

</details>

<details>
<summary>Scenario: spotLocalT</summary>

```gherkin
@test @proved @spotLocalT
Scenario: spotLocalT
  Given the letter t, a static function
  When  symbolClass reads it
  Then  it gives local
```

</details>

<details>
<summary>Scenario: spotIndirectUnknown</summary>

```gherkin
@test @proved @spotIndirectUnknown
Scenario: spotIndirectUnknown
  Given the letter i, an indirect function
  When  symbolClass reads it
  Then  it gives unknown
```

</details>

<details>
<summary>Scenario: refuteIndirectStrong</summary>

```gherkin
@test @refuted @refuteIndirectStrong
Scenario: refuteIndirectStrong
  Given the letter i
  When  a proof claims symbolClass gives strong
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotUniqueUnknown</summary>

```gherkin
@test @proved @spotUniqueUnknown
Scenario: spotUniqueUnknown
  Given the letter u, a unique global
  When  symbolClass reads it
  Then  it gives unknown
```

</details>

<details>
<summary>Scenario: spotTwoLettersUnknown</summary>

```gherkin
@test @proved @spotTwoLettersUnknown
Scenario: spotTwoLettersUnknown
  Given the text TT
  When  symbolClass reads it
  Then  it gives unknown
```

</details>

<details>
<summary>Scenario: readers: every letter GNU and LLVM nm document has a class, and anything else is unknown</summary>

```gherkin
@integration @passed
Scenario: readers: every letter GNU and LLVM nm document has a class, and anything else is unknown
  Given every letter GNU and LLVM nm -P document, and text that isn't one
  When  the nm reader classes each
  Then  each letter has its class, and the other text is unknown
```

</details>

</details>

<details>
<summary>Any line of text reads as an nm -P symbol exactly when it is spaces, a name, a space, an nm letter, a hex value with an optional hex size or neither, then spaces, with a value unless it is needed</summary>

```mermaid
flowchart LR
  A["strong_fn T 0 f"] -->|symbol| A1["name strong_fn, letter T, value 0, size f"]
  B["undef_fn U, then nine spaces"] -->|symbol| B1["name undef_fn, letter U, no value"]
  C["weak_fn W"] -->|not a symbol| C1["a definition needs a value"]
  D["name with spaces T 0 0"] -->|not a symbol| D1["a name holds no space"]
```

**Caption:** readPosixLine reads strong_fn T 0 f and a padded undef_fn U as symbols, and refuses weak_fn W and a name with spaces.

**Formal spec**

[`nm-line.ts:93-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L93-L110)

```typescript
export function readPosixLine(line: string): PosixLine {
  //@ type at nat
  //@ type end nat
  //@ type valueEnd nat
  //@ type sizeEnd nat
  //@ type i nat
  // Any line of text reads as an nm -P symbol exactly when it is spaces, a name, a space, an nm letter, a hex value with an optional hex size or neither, then spaces, with a value unless it is needed.
  //@ ensures \result.at <= line.length && forall(i: nat, i < \result.at ==> line.slice(i, i + 1) === " ") && (\result.at === line.length || line.slice(\result.at, \result.at + 1) !== " ")
  //@ ensures \result.at + \result.name.length <= line.length && \result.name === line.slice(\result.at, \result.at + \result.name.length)
  //@ ensures forall(i: nat, \result.at <= i && i < \result.at + \result.name.length ==> line.slice(i, i + 1) !== " ") && (\result.at + \result.name.length === line.length || line.slice(\result.at + \result.name.length, \result.at + \result.name.length + 1) === " ")
  //@ ensures \result.letter === line.slice(\result.at + \result.name.length + 1, \result.at + \result.name.length + 2)
  //@ ensures (\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.at + \result.name.length + 3 + \result.value.length <= line.length && \result.value === line.slice(\result.at + \result.name.length + 3, \result.at + \result.name.length + 3 + \result.value.length) && forall(i: nat, i < \result.value.length ==> isHexDigit(\result.value.slice(i, i + 1))) && (\result.at + \result.name.length + 3 + \result.value.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length)))
  //@ ensures !(\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.value === ""
  //@ ensures (\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= line.length && \result.size === line.slice(\result.at + \result.name.length + 4 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length) && forall(i: nat, i < \result.size.length ==> isHexDigit(\result.size.slice(i, i + 1))) && (\result.at + \result.name.length + 4 + \result.value.length + \result.size.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 4 + \result.value.length + \result.size.length, \result.at + \result.name.length + 5 + \result.value.length + \result.size.length)))
  //@ ensures !(\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.size === ""
  //@ ensures \result.value === "" ==> (\result.ok <==> (\result.name.length > 0 && \result.at + \result.name.length + 2 <= line.length && isUndefinedLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 2 <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  //@ ensures \result.value !== "" && \result.size === "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 3 + \result.value.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
  //@ ensures \result.size !== "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
```

[`nm-line.ts:40-42`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L40-L42)

```typescript
export function isNmLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c) || c === "i" || c === "I" || c === "N" || c === "n" || c === "p" || c === "u" || c === "-" || c === "?")
```

[`nm-line.ts:22-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L22-L24)

```typescript
export function isUndefinedLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
  //@ ensures \result <==> (c === "U" || c === "w" || c === "v")
```

[`nm-line.ts:66-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L66-L68)

```typescript
export function isHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F"))
```

**Tests**

<details>
<summary>Scenario: spotDefinedLine</summary>

```gherkin
@test @proved @spotDefinedLine
Scenario: spotDefinedLine
  Given the line "strong_fn T 0 f", as GNU nm prints a function
  When  readPosixLine reads it
  Then  it is a symbol at 0 named strong_fn, with letter T, value 0 and size f
```

</details>

<details>
<summary>Scenario: refuteDefinedLineRefused</summary>

```gherkin
@test @refuted @refuteDefinedLineRefused
Scenario: refuteDefinedLineRefused
  Given the line "strong_fn T 0 f"
  When  a proof claims it isn't a symbol
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotWholeValue</summary>

```gherkin
@test @proved @spotWholeValue
Scenario: spotWholeValue
  Given the line "weak_fn W 1e f"
  When  readPosixLine reads it
  Then  it is a symbol with value 1e and size f
```

</details>

<details>
<summary>Scenario: refuteValueCutShort</summary>

```gherkin
@test @refuted @refuteValueCutShort
Scenario: refuteValueCutShort
  Given the line "weak_fn W 1e f"
  When  a proof claims its value is 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotUndefinedPadded</summary>

```gherkin
@test @proved @spotUndefinedPadded
Scenario: spotUndefinedPadded
  Given the line "undef_fn U" and nine spaces, as GNU nm prints a needed symbol
  When  readPosixLine reads it
  Then  it is a symbol named undef_fn, with letter U, no value and no size
```

</details>

<details>
<summary>Scenario: spotUndefinedZeros</summary>

```gherkin
@test @proved @spotUndefinedZeros
Scenario: spotUndefinedZeros
  Given the line "undef_fn U 0 0", as LLVM nm prints the same symbol
  When  readPosixLine reads it
  Then  it is a symbol named undef_fn, with letter U, value 0 and size 0
```

</details>

<details>
<summary>Scenario: spotLeadingSpaces</summary>

```gherkin
@test @proved @spotLeadingSpaces
Scenario: spotLeadingSpaces
  Given the line "  f T 10"
  When  readPosixLine reads it
  Then  it is a symbol at 2 named f, with value 10 and no size
```

</details>

<details>
<summary>Scenario: spotDefinitionWithoutValue</summary>

```gherkin
@test @proved @spotDefinitionWithoutValue
Scenario: spotDefinitionWithoutValue
  Given the line "weak_fn W", a definition with no value
  When  readPosixLine reads it
  Then  it isn't a symbol
```

</details>

<details>
<summary>Scenario: refuteDefinitionWithoutValue</summary>

```gherkin
@test @refuted @refuteDefinitionWithoutValue
Scenario: refuteDefinitionWithoutValue
  Given the line "weak_fn W"
  When  a proof claims it is a symbol
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotUndocumentedLetter</summary>

```gherkin
@test @proved @spotUndocumentedLetter
Scenario: spotUndocumentedLetter
  Given the line "f Z 0 0", whose letter nm doesn't document
  When  readPosixLine reads it
  Then  it isn't a symbol
```

</details>

<details>
<summary>Scenario: spotNameWithSpaces</summary>

```gherkin
@test @proved @spotNameWithSpaces
Scenario: spotNameWithSpaces
  Given the line "name with spaces T 0 0"
  When  readPosixLine reads it
  Then  it isn't a symbol
```

</details>

<details>
<summary>Scenario: refuteNameWithSpaces</summary>

```gherkin
@test @refuted @refuteNameWithSpaces
Scenario: refuteNameWithSpaces
  Given the line "name with spaces T 0 0"
  When  a proof claims it is a symbol
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotTextAfterValue</summary>

```gherkin
@test @proved @spotTextAfterValue
Scenario: spotTextAfterValue
  Given the line "f T 0 zz"
  When  readPosixLine reads it
  Then  it isn't a symbol
```

</details>

<details>
<summary>Scenario: readers: the nm -P line grammar reads every line as the regular expression it replaced, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: readers: the nm -P line grammar reads every line as the regular expression it replaced, astral characters and lone surrogates included
  Given 5,000 lines drawn from nm-shaped lines and from pieces such as T, U, w, hex digits, 😀 and lone surrogates
  When  readPosixLine and the regular expression it replaced read each
  Then  they agree on whether it is a symbol, and on a symbol's name, letter, value and size
```

</details>

<details>
<summary>Scenario: the line grammar reads names in astral characters, a lone surrogate or a tab in a name as written, and a lone surrogate is never a letter</summary>

```gherkin
@integration @passed
Scenario: the line grammar reads names in astral characters, a lone surrogate or a tab in a name as written, and a lone surrogate is never a letter
  Given the lines "\ud800f T 0 0", "a\tb T 0 0", "f\tT 0 0" and "f \ud800 0 0"
  When  readPosixLine reads each
  Then  the names \ud800f and a\tb read as written
  And   a tab after the name and a lone surrogate as the letter are refused
```

</details>

<details>
<summary>Scenario: readers: nm -P lines are read whole: a line that isn't a symbol with a letter nm documents is unread, never dropped</summary>

```gherkin
@integration @passed
Scenario: readers: nm -P lines are read whole: a line that isn't a symbol with a letter nm documents is unread, never dropped
  Given an nm -P listing that holds a line that isn't a symbol
  When  the nm reader reads the listing
  Then  that line is in its unread lines
```

</details>

</details>

<details>
<summary>Any rule text splits in order into names at exactly the blanks no backslash escapes, every other character kept in its name, and an unescaped backslash at its end left over as dangling</summary>

```mermaid
flowchart LR
  R["my\ file.h x.h"] --> N1["my\ file.h: the escaped space stays in the name"]
  R --> N2["x.h"]
  D["a.c, a space and a backslash"] --> D1["a.c"]
  D --> D2["dangling: true"]
```

**Caption:** ruleNames splits my\ file.h x.h into two names, and reads a.c before a final backslash with that backslash dangling.

**Formal spec**

[`depfile-names.ts:46-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L46-L59)

```typescript
export function ruleNames(rule: string): RuleNames {
  //@ type i nat
  //@ type start nat
  // Any rule text splits in order into names at exactly the blanks no backslash escapes, every other character kept in its name, and an unescaped backslash at its end left over as dangling.
  //@ ensures \result.escapes.length === rule.length && (rule.length > 0 ==> \result.escapes[0] === false)
  //@ ensures forall(p: nat, p + 1 < rule.length ==> (\result.escapes[p + 1] <==> (rule.slice(p, p + 1) === "\\" && !\result.escapes[p])))
  //@ ensures \result.dangling <==> (rule.length > 0 && rule.slice(rule.length - 1, rule.length) === "\\" && !\result.escapes[rule.length - 1])
  //@ ensures \result.names.length === \result.spans.length
  //@ ensures forall(k: nat, k < \result.names.length ==> \result.spans[k].start < \result.spans[k].end && \result.spans[k].end <= rule.length && \result.names[k] === rule.slice(\result.spans[k].start, \result.spans[k].end))
  //@ ensures forall(k: nat, k < \result.names.length ==> forall(p: nat, \result.spans[k].start <= p && p < \result.spans[k].end ==> !(isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) && !(\result.dangling && p + 1 === rule.length)))
  //@ ensures forall(k: nat, k + 1 < \result.names.length ==> \result.spans[k].end < \result.spans[k + 1].start && forall(p: nat, \result.spans[k].end <= p && p < \result.spans[k + 1].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]))
  //@ ensures \result.names.length > 0 ==> forall(p: nat, p < \result.spans[0].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p])
  //@ ensures \result.names.length > 0 ==> forall(p: nat, \result.spans[\result.names.length - 1].end <= p && p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
  //@ ensures \result.names.length === 0 ==> forall(p: nat, p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
```

[`depfile-names.ts:8-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L8-L10)

```typescript
export function isBlank(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c === " " || c === "\t")
```

[`depfile-names.ts:34-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L34-L37)

```typescript
export function nameSpan(start: number, end: number): NameSpan {
  //@ type start nat
  //@ type end nat
  //@ ensures \result.start === start && \result.end === end
```

**Tests**

<details>
<summary>Scenario: spotTwoNames</summary>

```gherkin
@test @proved @spotTwoNames
Scenario: spotTwoNames
  Given the rule "a.c b.h"
  When  ruleNames splits it
  Then  it gives the names a.c and b.h, in that order
```

</details>

<details>
<summary>Scenario: spotEscapedBlank</summary>

```gherkin
@test @proved @spotEscapedBlank
Scenario: spotEscapedBlank
  Given the rule "my\ file.h x.h"
  When  ruleNames splits it
  Then  it gives the names "my\ file.h" and x.h
```

</details>

<details>
<summary>Scenario: refuteEscapedBlankSplits</summary>

```gherkin
@test @refuted @refuteEscapedBlankSplits
Scenario: refuteEscapedBlankSplits
  Given the rule "my\ file.h x.h"
  When  a proof claims it splits into 3 names
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotDangling</summary>

```gherkin
@test @proved @spotDangling
Scenario: spotDangling
  Given the rule "a.c \", ending in a backslash
  When  ruleNames splits it
  Then  it gives the one name a.c, and the backslash dangles
```

</details>

<details>
<summary>Scenario: spotDanglingBackslash</summary>

```gherkin
@test @proved @spotDanglingBackslash
Scenario: spotDanglingBackslash
  Given the rule "a.c \"
  When  ruleNames splits it
  Then  its backslash dangles
```

</details>

<details>
<summary>Scenario: refuteFinalBackslashKept</summary>

```gherkin
@test @refuted @refuteFinalBackslashKept
Scenario: refuteFinalBackslashKept
  Given the rule "a.c \"
  When  a proof claims no backslash dangles
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotNoDangling</summary>

```gherkin
@test @proved @spotNoDangling
Scenario: spotNoDangling
  Given the rule " a.c b\ c.h"
  When  ruleNames splits it
  Then  no backslash dangles
```

</details>

<details>
<summary>Scenario: refuteDanglingWithoutBackslash</summary>

```gherkin
@test @refuted @refuteDanglingWithoutBackslash
Scenario: refuteDanglingWithoutBackslash
  Given the rule " a.c b\ c.h"
  When  a proof claims a backslash dangles
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: readers: a rule's names split and unescape as the regular expressions they replaced read them, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: readers: a rule's names split and unescape as the regular expressions they replaced read them, astral characters and lone surrogates included
  Given 5,000 rules drawn from spaces, tabs, backslashes, #, $, letters, 😀 and lone surrogates
  When  ruleNames, unescapeName and the regular expressions they replaced read each
  Then  they agree on the names, on whether a backslash dangles, and on each name unescaped
```

</details>

<details>
<summary>Scenario: a rule's names are the runs between the blanks no backslash escapes, and each reads back with Make's escapes undone</summary>

```gherkin
@integration @passed
Scenario: a rule's names are the runs between the blanks no backslash escapes, and each reads back with Make's escapes undone
  Given rules such as "a.c b.h" and "my\ file.h x.h"
  When  ruleNames splits each and unescapeName reads each name
  Then  the names are the runs between unescaped blanks, each with Make's escapes undone
```

</details>

</details>

<details>
<summary>Any name with no blank, no #, no $ and no backslash at its end, such as a Windows path with none of these, reads back exactly as written, every backslash kept</summary>

```mermaid
flowchart LR
  W["C:\Users\RUNNER~1\a.c"] --> W1["C:\Users\RUNNER~1\a.c, every backslash kept"]
  P["inc/b.h"] --> P1["inc/b.h"]
```

**Caption:** unescapeName gives back a Windows path and a plain name exactly as written, since neither holds a blank, #, $ or final backslash.

**Formal spec**

[`depfile-names.ts:111-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L111-L115)

```typescript
export function unescapeName(word: string): string {
  //@ type i nat
  //@ type j nat
  // Any name with no blank, no #, no $ and no backslash at its end, such as a Windows path with none of these, reads back exactly as written, every backslash kept.
  //@ ensures (forall(k: nat, k < word.length ==> !isBlank(word.slice(k, k + 1)) && word.slice(k, k + 1) !== "#" && word.slice(k, k + 1) !== "$") && (word === "" || word.slice(word.length - 1, word.length) !== "\\")) ==> \result === word
```

[`depfile-names.ts:8-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile-names.ts#L8-L10)

```typescript
export function isBlank(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c === " " || c === "\t")
```

**Tests**

<details>
<summary>Scenario: spotWindowsPathKept</summary>

```gherkin
@test @proved @spotWindowsPathKept
Scenario: spotWindowsPathKept
  Given the name C:\Users\RUNNER~1\a.c
  When  unescapeName reads it
  Then  it gives C:\Users\RUNNER~1\a.c, every backslash kept
```

</details>

<details>
<summary>Scenario: refuteWindowsBackslashesStripped</summary>

```gherkin
@test @refuted @refuteWindowsBackslashesStripped
Scenario: refuteWindowsBackslashesStripped
  Given the name C:\Users\RUNNER~1\a.c
  When  a proof claims it gives C:UsersRUNNER~1a.c
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: spotPlainName</summary>

```gherkin
@test @proved @spotPlainName
Scenario: spotPlainName
  Given the name inc/b.h
  When  unescapeName reads it
  Then  it gives inc/b.h
```

</details>

<details>
<summary>Scenario: a name in astral characters or with a lone surrogate reads back as written</summary>

```gherkin
@integration @passed
Scenario: a name in astral characters or with a lone surrogate reads back as written
  Given names in astral characters and with a lone surrogate
  When  unescapeName reads each
  Then  each reads back as written
```

</details>

</details>

<details>
<summary>A token starts a PAL annotation exactly when it is an annotate keyword, an opening parenthesis follows, and the string literals after that join to a value that starts with pal-</summary>

```mermaid
flowchart LR
  a["annotate ( #quot;pal-requires#quot; )"] --> r1["pal-requires"]
  b["__annotate__ ( #quot;pal-#quot; #quot;ensures#quot; , 1 )"] --> r2["pal-ensures"]
  c["annotate ( #quot;hot#quot; )"] --> r3["no annotation"]
  d["annotate #quot;pal-requires#quot;, no parenthesis"] --> r4["no annotation"]
```

**Caption:** palAnnotationAt reads annotate ( "pal-requires" ) as pal-requires and joins __annotate__'s adjacent strings, and reads no annotation in hot or without the parenthesis.

**Formal spec**

[`pal-annotation-rules.ts:283-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L283-L287)

```typescript
export function palAnnotationAt(tokens: readonly PlainToken[], values: readonly string[], at: number): string {
  //@ type at nat
  // A token starts a PAL annotation exactly when it is an annotate keyword, an opening parenthesis follows, and the string literals after that join to a value that starts with pal-
  //@ ensures \result === ((textAt(tokens, at) === "annotate" || textAt(tokens, at) === "__annotate__") && textAt(tokens, at + 1) === "(" && isPalValue(stringsFrom(tokens, values, at + 2)) ? stringsFrom(tokens, values, at + 2) : "")
  //@ ensures \result === palValue(tokens, values, at)
```

[`pal-annotation-rules.ts:61-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L61-L67)

```typescript
//@ pure
export function stringsFrom(tokens: readonly PlainToken[], values: readonly string[], i: number): string {
  //@ type i nat
  //@ decreases tokens.length - i
  if (i < tokens.length && i < values.length && kindAt(tokens, i) === "string") return valueAt(values, i) + stringsFrom(tokens, values, i + 1);
  return "";
}
```

[`pal-annotation-rules.ts:70-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L70-L75)

```typescript
//@ pure
export function isPalValue(value: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isPalValue(value)
  return value.slice(0, 4) === "pal-";
}
```

[`pal-annotation-rules.ts:18-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L18-L25)

```typescript
//@ pure
export function textAt(tokens: readonly PlainToken[], i: number): string {
  //@ type i nat
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === textAt(tokens, i)
  const one = tokens.slice(i, i + 1);
  return one.length > 0 ? one[0]!.text : "";
}
```

**Tests**

<details>
<summary>Scenario: annotate, a parenthesis and a string starting with pal- read as that annotation.</summary>

```gherkin
@test @proved @spotAnnotation
Scenario: annotate, a parenthesis and a string starting with pal- read as that annotation.
  Given the tokens annotate ( "pal-requires" )
  When  palAnnotationAt reads at 0
  Then  the annotation is "pal-requires"
```

</details>

<details>
<summary>Scenario: __annotate__ reads the same, its adjacent strings joined.</summary>

```gherkin
@test @proved @spotJoinedStrings
Scenario: __annotate__ reads the same, its adjacent strings joined.
  Given the tokens __annotate__ ( "pal-" "ensures" , 1 )
  When  palAnnotationAt reads at 0
  Then  the annotation is "pal-ensures"
```

</details>

<details>
<summary>Scenario: an annotation whose string doesn't start with pal- is none of PAL's.</summary>

```gherkin
@test @proved @spotOtherAnnotation
Scenario: an annotation whose string doesn't start with pal- is none of PAL's.
  Given the tokens annotate ( "hot" )
  When  palAnnotationAt reads at 0
  Then  it is "", no annotation
```

</details>

<details>
<summary>Scenario: refuted: another annotation read as PAL's</summary>

```gherkin
@test @refuted @refuteOtherAnnotationRead
Scenario: refuted: another annotation read as PAL's
  Given the tokens annotate ( "hot" )
  When  palAnnotationAt reads at 0
  Then  it would be "hot", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: annotate without its parenthesis is no annotation.</summary>

```gherkin
@test @proved @spotAnnotateWithoutParenthesis
Scenario: annotate without its parenthesis is no annotation.
  Given the tokens annotate "pal-requires"
  When  palAnnotationAt reads at 0
  Then  it is "", no annotation
```

</details>

</details>

<details>
<summary>The anchor name rule accepts a name exactly when it is the anchor prefix, then one or more word characters, then the anchor infix, then one or more digits</summary>

```mermaid
flowchart LR
  a["__pal_requires_anchor_12"] --> y["an anchor name"]
  b["__pal__anchor_1: no word"] --> n["no anchor name"]
  c["__pal_x_anchor_1a: ends in a letter"] --> n
  d["__pal_x-y_anchor_1: a dash in the word"] --> n
```

**Caption:** anchorNameAt accepts __pal_requires_anchor_12, and refuses a name with no word, one that ends in a letter, and one whose word holds a dash.

**Formal spec**

[`pal-annotation-rules.ts:188-190`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L188-L190)

```typescript
export function isAnchorName(s: string): boolean {
  // The anchor name rule accepts a name exactly when it is the anchor prefix, then one or more word characters, then the anchor infix, then one or more digits
  //@ ensures \result <==> exists(w: string, exists(d: string, s === "__pal_" + w + "_anchor_" + d && w.length >= 1 && forall(k: nat, k < w.length ==> isAnchorWordChar(w.slice(k, k + 1))) && d.length >= 1 && forall(k: nat, k < d.length ==> isAnchorDigit(d.slice(k, k + 1)))))
```

[`pal-annotation-rules.ts:150-155`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L150-L155)

```typescript
//@ pure
export function isAnchorWordChar(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isAnchorWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
```

[`pal-annotation-rules.ts:158-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L158-L163)

```typescript
//@ pure
export function isAnchorDigit(c: string): boolean {
  // Note: a call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === isAnchorDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: pal.h's anchor name reads as one.</summary>

```gherkin
@test @proved @spotAnchorName
Scenario: pal.h's anchor name reads as one.
  Given the name __pal_requires_anchor_12
  When  anchorNameAt reads it
  Then  it is an anchor name
```

</details>

<details>
<summary>Scenario: an anchor name whose word holds A, Z, a, z, 0, 9 and _ and whose counter holds 0 and 9 reads as one.</summary>

```gherkin
@test @proved @spotAnchorNameEdgeCharacters
Scenario: an anchor name whose word holds A, Z, a, z, 0, 9 and _ and whose counter holds 0 and 9 reads as one.
  Given the name __pal_AZaz09__anchor_09
  When  anchorNameAt reads it
  Then  it is an anchor name
```

</details>

<details>
<summary>Scenario: an anchor name with no word between __pal_ and _anchor_ doesn't.</summary>

```gherkin
@test @proved @spotAnchorNameWithoutWord
Scenario: an anchor name with no word between __pal_ and _anchor_ doesn't.
  Given the name __pal__anchor_1
  When  anchorNameAt reads it
  Then  it is no anchor name
```

</details>

<details>
<summary>Scenario: refuted: an anchor with no word accepted</summary>

```gherkin
@test @refuted @refuteAnchorWithoutWordAccepted
Scenario: refuted: an anchor with no word accepted
  Given the name __pal__anchor_1
  When  anchorNameAt reads it
  Then  it would be an anchor name, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an anchor name that ends in a letter doesn't.</summary>

```gherkin
@test @proved @spotAnchorNameEndingInLetter
Scenario: an anchor name that ends in a letter doesn't.
  Given the name __pal_x_anchor_1a
  When  anchorNameAt reads it
  Then  it is no anchor name
```

</details>

<details>
<summary>Scenario: a name that starts _pal_ rather than __pal_ is no anchor name.</summary>

```gherkin
@test @proved @spotAnchorNameWithoutPrefix
Scenario: a name that starts _pal_ rather than __pal_ is no anchor name.
  Given the name _pal__x_anchor_1
  When  anchorNameAt reads it
  Then  it is no anchor name
```

</details>

<details>
<summary>Scenario: a name with no _anchor_ before its digits is no anchor name.</summary>

```gherkin
@test @proved @spotAnchorNameWithoutInfix
Scenario: a name with no _anchor_ before its digits is no anchor name.
  Given the name __pal_x_other__1
  When  anchorNameAt reads it
  Then  it is no anchor name
```

</details>

<details>
<summary>Scenario: a name whose word holds a dash is no anchor name.</summary>

```gherkin
@test @proved @spotAnchorNameWithDash
Scenario: a name whose word holds a dash is no anchor name.
  Given the name __pal_x-y_anchor_1
  When  anchorNameAt reads it
  Then  it is no anchor name
```

</details>

<details>
<summary>Scenario: a name with no digits after _anchor_ is no anchor name.</summary>

```gherkin
@test @proved @spotAnchorNameWithoutDigits
Scenario: a name with no digits after _anchor_ is no anchor name.
  Given the name __pal_x_anchor_
  When  anchorNameAt reads it
  Then  it is no anchor name
```

</details>

</details>

<details>
<summary>The stripping plan lists, in increasing order, the index of each token outside every PAL annotation group and PAL statement, and the first index of each PAL statement</summary>

```mermaid
flowchart LR
  t["int, then __attribute__ ( ( annotate ( #quot;pal-requires#quot; ) ) ), then f ;"] --> p["strippedPlan"] --> k["keeps 0, 10 and 11: int f ;"]
  m["__attribute__ ( ( annotate ( #quot;pal-requires#quot; ) , noinline ) )"] --> p2["strippedPlan"] --> w["keeps every token"]
  s["( { __attribute__ ( ( annotate ( #quot;pal-assert#quot; , 1 ) ) ) { } } ) ;"] --> p3["strippedPlan"] --> v["keeps 0, for ((void)0), and 17, the ;"]
```

**Caption:** The plan drops an attribute that holds only PAL annotations, keeps a mixed one whole, and keeps a PAL statement only at its first index, where ((void)0) goes.

**Formal spec**

[`pal-annotation-rules.ts:463-468`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L463-L468)

```typescript
export function strippedPlan(tokens: readonly PlainToken[], values: readonly string[]): number[] {
  //@ type i nat
  // The stripping plan lists, in increasing order, the index of each token outside every PAL annotation group and PAL statement, and the first index of each PAL statement
  //@ ensures \result === strippedFrom(tokens, values, 0)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k] >= 0 && \result[k] < tokens.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
```

[`pal-annotation-rules.ts:247-259`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L247-L259)

```typescript
//@ pure
export function strippedFrom(tokens: readonly PlainToken[], values: readonly string[], i: number): number[] {
  //@ type i nat
  //@ decreases tokens.length - i
  if (i >= tokens.length) return [];
  const statement = statementEnd(tokens, values, i);
  if (statement > i) return [entryOf(i)].concat(strippedFrom(tokens, values, statement + 1));
  const gnu = gnuGroupEnd(tokens, values, i);
  if (gnu > i) return strippedFrom(tokens, values, gnu + 1);
  const c23 = c23GroupEnd(tokens, values, i);
  if (c23 > i) return strippedFrom(tokens, values, c23 + 1);
  return [entryOf(i)].concat(strippedFrom(tokens, values, i + 1));
}
```

[`pal-annotation-rules.ts:223-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L223-L232)

```typescript
//@ pure
export function statementEnd(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  if (textAt(tokens, at) !== "(" || textAt(tokens, at + 1) !== "{") return 0;
  const group = gnuGroupEnd(tokens, values, at + 2);
  if (group === 0) return 0;
  if (palValue(tokens, values, at + 5) !== "pal-assert" && palValue(tokens, values, at + 5) !== "pal-ghost-stmt") return 0;
  return joinedTexts(tokens, group + 1, group + 5) === "{ } } )" ? group + 4 : 0;
}
```

[`pal-annotation-rules.ts:138-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L138-L147)

```typescript
//@ pure
export function gnuGroupEnd(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  if (textAt(tokens, at) !== "__attribute__" && textAt(tokens, at) !== "__attribute") return 0;
  if (textAt(tokens, at + 1) !== "(" || textAt(tokens, at + 2) !== "(") return 0;
  const inner = closeFrom(tokens, at + 2, 0);
  const outer = closeFrom(tokens, at + 1, 0);
  return outer === inner + 1 && at + 3 < inner && palListFrom(tokens, values, at + 3, inner, false) ? outer : 0;
}
```

[`pal-annotation-rules.ts:208-217`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L208-L217)

```typescript
//@ pure
export function c23GroupEnd(tokens: readonly PlainToken[], values: readonly string[], at: number): number {
  //@ type at nat
  //@ type \result nat
  if (textAt(tokens, at) !== "[" || textAt(tokens, at + 1) !== "[") return 0;
  const inner = closeFrom(tokens, at + 1, 0);
  const outer = closeFrom(tokens, at, 0);
  if (outer !== inner + 1 || at + 2 >= inner || !palListFrom(tokens, values, at + 2, inner, true)) return 0;
  return anchorFollows(tokens, outer) ? outer + 7 : outer;
}
```

**Tests**

<details>
<summary>Scenario: a GNU attribute holding only a PAL annotation goes, and the declaration around it stays.</summary>

```gherkin
@test @proved @spotGnuAttributeGoes
Scenario: a GNU attribute holding only a PAL annotation goes, and the declaration around it stays.
  Given the tokens int __attribute__ ( ( annotate ( "pal-requires" ) ) ) f ;
  When  strippedPlan reads them
  Then  the plan is 0, 10 and 11: int, f and ;
```

</details>

<details>
<summary>Scenario: a GNU attribute holding two PAL annotations goes whole.</summary>

```gherkin
@test @proved @spotTwoAnnotationsGo
Scenario: a GNU attribute holding two PAL annotations goes whole.
  Given the tokens __attribute__ ( ( annotate ( "pal-requires" ) , annotate ( "pal-ensures" ) ) ) x
  When  strippedPlan reads them
  Then  the plan is 14: x
```

</details>

<details>
<summary>Scenario: a GNU attribute mixing a PAL annotation with another attribute stays whole.</summary>

```gherkin
@test @proved @spotMixedAttributeStays
Scenario: a GNU attribute mixing a PAL annotation with another attribute stays whole.
  Given the tokens __attribute__ ( ( annotate ( "pal-requires" ) , noinline ) )
  When  strippedPlan reads them
  Then  the plan is every index, 0 to 10
```

</details>

<details>
<summary>Scenario: refuted: a mixed attribute removed</summary>

```gherkin
@test @refuted @refuteMixedAttributeRemoved
Scenario: refuted: a mixed attribute removed
  Given the tokens __attribute__ ( ( annotate ( "pal-requires" ) , noinline ) )
  When  strippedPlan reads them
  Then  the plan would be empty, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a GNU attribute whose brackets never close stays whole.</summary>

```gherkin
@test @proved @spotUnclosedAttributeStays
Scenario: a GNU attribute whose brackets never close stays whole.
  Given the tokens __attribute__ ( ( annotate ( "pal-requires" ) )
  When  strippedPlan reads them
  Then  the plan is every index, 0 to 7
```

</details>

<details>
<summary>Scenario: refuted: an unclosed attribute removed</summary>

```gherkin
@test @refuted @refuteUnclosedAttributeRemoved
Scenario: refuted: an unclosed attribute removed
  Given the tokens __attribute__ ( ( annotate ( "pal-requires" ) )
  When  strippedPlan reads them
  Then  the plan would be empty, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a C23 attribute holding a PAL annotation goes with the anchor function after it.</summary>

```gherkin
@test @proved @spotC23AttributeAndAnchorGo
Scenario: a C23 attribute holding a PAL annotation goes with the anchor function after it.
  Given the tokens [ [ clang :: annotate ( "pal-type" ) ] ] void __pal_type_anchor_7 ( void ) { } int
  When  strippedPlan reads them
  Then  the plan is 17: int
```

</details>

<details>
<summary>Scenario: a C23 attribute holding a PAL annotation goes, and a function after it that isn't an anchor stays.</summary>

```gherkin
@test @proved @spotC23AttributeBeforeFunction
Scenario: a C23 attribute holding a PAL annotation goes, and a function after it that isn't an anchor stays.
  Given the tokens [ [ clang :: annotate ( "pal-type" ) ] ] void g ( void ) { }
  When  strippedPlan reads them
  Then  the plan is 10 to 16: void g ( void ) { }
```

</details>

<details>
<summary>Scenario: refuted: the function after the attribute removed</summary>

```gherkin
@test @refuted @refuteFunctionAfterAttributeRemoved
Scenario: refuted: the function after the attribute removed
  Given the tokens [ [ clang :: annotate ( "pal-type" ) ] ] void g ( void ) { }
  When  strippedPlan reads them
  Then  the plan would be empty, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the statement pal.h's _assert makes becomes ((void)0) at its first token, and the semicolon after it stays.</summary>

```gherkin
@test @proved @spotAssertStatementPlaces
Scenario: the statement pal.h's _assert makes becomes ((void)0) at its first token, and the semicolon after it stays.
  Given the tokens ( { __attribute__ ( ( annotate ( "pal-assert" , 1 ) ) ) { } } ) ;
  When  strippedPlan reads them
  Then  the plan is 0 and 17
```

</details>

<details>
<summary>Scenario: of those two entries, the statement's ends at its last ), where the caller puts ((void)0), and the semicolon's ends nowhere.</summary>

```gherkin
@test @proved @spotAssertStatementEnds
Scenario: of those two entries, the statement's ends at its last ), where the caller puts ((void)0), and the semicolon's ends nowhere.
  Given the same tokens
  When  statementEndAt reads at 0 and at 17
  Then  the ends are 16 and 0
```

</details>

<details>
<summary>Scenario: refuted: the assert statement missed</summary>

```gherkin
@test @refuted @refuteAssertStatementMissed
Scenario: refuted: the assert statement missed
  Given the same tokens
  When  statementEndAt reads at 0 and at 17
  Then  both would be 0, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the statement pal.h's _ghost_stmt makes ends at its last ), as _assert's does.</summary>

```gherkin
@test @proved @spotGhostStatementEnds
Scenario: the statement pal.h's _ghost_stmt makes ends at its last ), as _assert's does.
  Given the tokens ( { __attribute__ ( ( annotate ( "pal-ghost-stmt" , 1 ) ) ) { } } ) ;
  When  statementEndAt reads at 0 and at 17
  Then  the ends are 16 and 0
```

</details>

<details>
<summary>Scenario: a statement-shaped block whose attribute holds another PAL annotation is no PAL statement: its attribute goes and the rest stays.</summary>

```gherkin
@test @proved @spotStatementShapedOtherAnnotation
Scenario: a statement-shaped block whose attribute holds another PAL annotation is no PAL statement: its attribute goes and the rest stays.
  Given the tokens ( { __attribute__ ( ( annotate ( "pal-requires" ) ) ) { } } ) ;
  When  strippedPlan reads them
  Then  the plan is 0, 1 and 11 to 15
```

</details>

<details>
<summary>Scenario: the __attribute spelling of a GNU attribute holding only a PAL annotation goes too.</summary>

```gherkin
@test @proved @spotShortAttributeSpellingGoes
Scenario: the __attribute spelling of a GNU attribute holding only a PAL annotation goes too.
  Given the tokens __attribute ( ( annotate ( "pal-requires" ) ) ) x
  When  strippedPlan reads them
  Then  the plan is 9: x
```

</details>

<details>
<summary>Scenario: a C23 attribute naming __clang__::annotate goes as clang::annotate does.</summary>

```gherkin
@test @proved @spotUnderscoredClangGoes
Scenario: a C23 attribute naming __clang__::annotate goes as clang::annotate does.
  Given the tokens [ [ __clang__ :: annotate ( "pal-type" ) ] ] int
  When  strippedPlan reads them
  Then  the plan is 10: int
```

</details>

<details>
<summary>Scenario: a C23 attribute mixing a PAL annotation with another attribute stays whole.</summary>

```gherkin
@test @proved @spotC23MixedAttributeStays
Scenario: a C23 attribute mixing a PAL annotation with another attribute stays whole.
  Given the tokens [ [ clang :: annotate ( "pal-type" ) , nodiscard ] ] int
  When  strippedPlan reads them
  Then  the plan is every index, 0 to 12
```

</details>

<details>
<summary>Scenario: a GNU attribute with an empty list holds no PAL annotation and stays.</summary>

```gherkin
@test @proved @spotEmptyAttributeStays
Scenario: a GNU attribute with an empty list holds no PAL annotation and stays.
  Given the tokens __attribute__ ( ( ) ) x
  When  strippedPlan reads them
  Then  the plan is every index, 0 to 5
```

</details>

<details>
<summary>Scenario: an empty stretch of tokens joins to no text.</summary>

```gherkin
@test @proved @spotJoinedTextsEmpty
Scenario: an empty stretch of tokens joins to no text.
  Given the one token a
  When  joinedTexts joins its tokens from 0 up to 0
  Then  the text is ""
```

</details>

<details>
<summary>Scenario: the PAL annotation rules give what their contracts say on strings and names outside ASCII, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the PAL annotation rules give what their contracts say on strings and names outside ASCII, astral characters and lone surrogates included
  Given annotations, anchor names and token lists holding astral characters and lone surrogates
  When  node --test runs pal-annotation-rules.test.ts
  Then  each rule gives what its contract says, read on JavaScript's UTF-16 text
```

</details>

<details>
<summary>Scenario: the PAL annotation rules scan 200,000 tokens and a 200,000-character name without growing the stack</summary>

```gherkin
@integration @passed
Scenario: the PAL annotation rules scan 200,000 tokens and a 200,000-character name without growing the stack
  Given 200,000 tokens and a 200,000-character name
  When  node --test runs pal-annotation-rules.test.ts
  Then  strippedPlan and anchorNameAt return, with no stack overflow
```

</details>

</details>

<details>
<summary>PAL's assert reads as C's assert exactly at a PAL assert token that an opening parenthesis follows</summary>

```mermaid
flowchart LR
  a["__pal_c_assert ( x )"] --> y["reads as assert ( x )"]
  b["x __pal_c_assert, the last token"] --> n["stays __pal_c_assert"]
```

**Caption:** __pal_c_assert reads as assert when an opening parenthesis follows it, and stays as it is at the end of the tokens.

**Formal spec**

[`pal-annotation-rules.ts:496-499`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/pal-annotation-rules.ts#L496-L499)

```typescript
export function palAssertAt(tokens: readonly PlainToken[], i: number): boolean {
  //@ type i nat
  // PAL's assert reads as C's assert exactly at a PAL assert token that an opening parenthesis follows
  //@ ensures \result <==> (textAt(tokens, i) === "__pal_c_assert" && textAt(tokens, i + 1) === "(")
```

**Tests**

<details>
<summary>Scenario: __pal_c_assert called reads as assert.</summary>

```gherkin
@test @proved @spotPalAssert
Scenario: __pal_c_assert called reads as assert.
  Given the tokens __pal_c_assert ( x )
  When  palAssertAt reads at 0
  Then  it reads as assert
```

</details>

<details>
<summary>Scenario: __pal_c_assert as the last token, never called, doesn't.</summary>

```gherkin
@test @proved @spotPalAssertNotCalled
Scenario: __pal_c_assert as the last token, never called, doesn't.
  Given the tokens x __pal_c_assert
  When  palAssertAt reads at 1
  Then  it doesn't read as assert
```

</details>

</details>

<details>
<summary>Each place clang printed is in the file and on the line printed last at or before it, and one before any file or line is in no file</summary>

```mermaid
flowchart LR
  A["a.c line 3, offset 10"] --> RA["a.c:3"]
  B["nothing printed, offset 20"] --> RB["a.c:3"]
  C["line 5, offset 30"] --> RC["a.c:5"]
  D["b.h, offset 40"] --> RD["b.h:5"]
```

**Caption:** Each place takes the file and line printed last at or before it.

**Formal spec**

[`clang-ast-rules.ts:61-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L61-L66)

```typescript
export function readPlaces(places: PrintedPlace[]): ReadPlace[] {
  //@ type i nat
  // Each place clang printed is in the file and on the line printed last at or before it, and one before any file or line is in no file
  //@ ensures \result.length === places.length
  //@ ensures forall(k: nat, k < places.length ==> \result[k].known === (fileBefore(places, k + 1) && lineBefore(places, k + 1)) && \result[k].offset === places[k].offset)
  //@ ensures forall(k: nat, k < places.length ==> \result[k].file === lastFile(places, k + 1) && \result[k].line === lastLine(places, k + 1))
```

**Tests**

<details>
<summary>Scenario: the first place is on the line it printed.</summary>

```gherkin
@test @proved @spotFirstLine
Scenario: the first place is on the line it printed.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the first is on line 3
```

</details>

<details>
<summary>Scenario: a place that prints nothing keeps its own offset.</summary>

```gherkin
@test @proved @spotSecondOffset
Scenario: a place that prints nothing keeps its own offset.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the second keeps its offset, 20
```

</details>

<details>
<summary>Scenario: a place that prints a line alone keeps its own offset.</summary>

```gherkin
@test @proved @spotThirdOffset
Scenario: a place that prints a line alone keeps its own offset.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the third keeps its offset, 30
```

</details>

<details>
<summary>Scenario: a place that prints no file is in the file printed before it.</summary>

```gherkin
@test @proved @spotCarriedFile
Scenario: a place that prints no file is in the file printed before it.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the second is in a.c
```

</details>

<details>
<summary>Scenario: a place that prints a line alone keeps the file and takes the line.</summary>

```gherkin
@test @proved @spotCarriedLine
Scenario: a place that prints a line alone keeps the file and takes the line.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the third is on line 5
```

</details>

<details>
<summary>Scenario: a place that prints a new file alone keeps the line printed before it.</summary>

```gherkin
@test @proved @spotNewFileKeepsLine
Scenario: a place that prints a new file alone keeps the line printed before it.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the fourth, in b.h, is still on line 5
```

</details>

<details>
<summary>Scenario: a place keeps its own offset.</summary>

```gherkin
@test @proved @spotOwnOffset
Scenario: a place keeps its own offset.
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the fourth keeps its offset, 40
```

</details>

<details>
<summary>Scenario: a place before any file is in no file.</summary>

```gherkin
@test @proved @spotNoFileYet
Scenario: a place before any file is in no file.
  Given one place that prints line 1 and no file
  When  readPlaces reads it
  Then  it is in no file
```

</details>

<details>
<summary>Scenario: carried_file_lost</summary>

```gherkin
@test @refuted @refuteCarriedFileLost
Scenario: carried_file_lost
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the second is in no named file, which it can't be
```

</details>

<details>
<summary>Scenario: new_file_resets_line</summary>

```gherkin
@test @refuted @refuteNewFileResetsLine
Scenario: new_file_resets_line
  Given the places a.c:3 at 10, one with no file or line at 20, line 5 alone at 30, and b.h alone at 40
  When  readPlaces reads them
  Then  the fourth is on line 0, which it can't be
```

</details>

<details>
<summary>Scenario: place_before_any_file_known</summary>

```gherkin
@test @refuted @refuteNoFileKnown
Scenario: place_before_any_file_known
  Given one place that prints line 1 and no file
  When  readPlaces reads it
  Then  it is known, which it can't be
```

</details>

<details>
<summary>Scenario: each place is read from the places before it as the walk read it, on 120,000 generated runs of places</summary>

```gherkin
@integration @passed
Scenario: each place is read from the places before it as the walk read it, on 120,000 generated runs of places
  Given 120,000 generated runs of up to six places, with and without files and lines, empty and non-ASCII names
  When  readPlaces and the walk's earlier inline reading read each
  Then  every place reads the same
```

</details>

</details>

<details>
<summary>A tree is read only when its root is a translation unit that lists its declarations</summary>

```mermaid
flowchart LR
  R["root"] --> T{"translation unit?"}
  T -- no --> N["unread: not a translation unit"]
  T -- yes --> L{"lists its declarations?"}
  L -- no --> C["unread: cut short"]
  L -- yes --> Y["read"]
```

**Caption:** Only a translation unit that lists its declarations is read.

**Formal spec**

[`clang-ast-rules.ts:101-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L101-L104)

```typescript
export function rootVerdict(translationUnit: boolean, listed: boolean): string {
  // A tree is read only when its root is a translation unit that lists its declarations
  //@ ensures \result === "read" <==> (translationUnit && listed)
  //@ ensures \result === (!translationUnit ? "not-a-translation-unit" : !listed ? "no-declarations" : "read")
```

**Tests**

<details>
<summary>Scenario: a translation unit that lists its declarations is read.</summary>

```gherkin
@test @proved @spotRootRead
Scenario: a translation unit that lists its declarations is read.
  Given a translation unit that lists its declarations
  When  the root rule reads it
  Then  it is read
```

</details>

<details>
<summary>Scenario: a root that isn't a translation unit is unread.</summary>

```gherkin
@test @proved @spotRootNotTranslationUnit
Scenario: a root that isn't a translation unit is unread.
  Given a root that is not a translation unit
  When  the root rule reads it
  Then  it is not a translation unit's AST
```

</details>

<details>
<summary>Scenario: a translation unit with no list of declarations is cut short.</summary>

```gherkin
@test @proved @spotRootCutShort
Scenario: a translation unit with no list of declarations is cut short.
  Given a translation unit with no list of declarations
  When  the root rule reads it
  Then  it holds no declarations: cut short
```

</details>

<details>
<summary>Scenario: cut_short_tree_read</summary>

```gherkin
@test @refuted @refuteCutShortRead
Scenario: cut_short_tree_read
  Given a translation unit with no list of declarations
  When  the root rule reads it
  Then  it is read, which it can't be
```

</details>

</details>

<details>
<summary>A node of the tree is read only when it is an object whose children, when it has any, are a list, and is unread otherwise</summary>

```mermaid
flowchart LR
  N["node"] --> O{"object?"}
  O -- no --> X["unread: not a node"]
  O -- yes --> I{"children, not a list?"}
  I -- yes --> U["unread: children not listed"]
  I -- no --> R["read"]
```

**Caption:** A node is read only as an object whose children, if any, are a list.

**Formal spec**

[`clang-ast-rules.ts:114-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L114-L117)

```typescript
export function nodeVerdict(object: boolean, childrenGiven: boolean, childrenListed: boolean): string {
  // A node of the tree is read only when it is an object whose children, when it has any, are a list, and is unread otherwise
  //@ ensures \result === "read" <==> (object && (!childrenGiven || childrenListed))
  //@ ensures \result === (!object ? "not-a-node" : childrenGiven && !childrenListed ? "children-not-listed" : "read")
```

**Tests**

<details>
<summary>Scenario: an object node with no children is read.</summary>

```gherkin
@test @proved @spotNodeRead
Scenario: an object node with no children is read.
  Given an object node with no children
  When  the node rule reads it
  Then  it is read
```

</details>

<details>
<summary>Scenario: a node that isn't an object is unread.</summary>

```gherkin
@test @proved @spotNodeNotObject
Scenario: a node that isn't an object is unread.
  Given a node that is not an object
  When  the node rule reads it
  Then  it is not a node
```

</details>

<details>
<summary>Scenario: a node whose children aren't a list is unread.</summary>

```gherkin
@test @proved @spotNodeChildrenNotListed
Scenario: a node whose children aren't a list is unread.
  Given an object node whose children are not a list
  When  the node rule reads it
  Then  its children are not listed
```

</details>

<details>
<summary>Scenario: children_not_listed_read</summary>

```gherkin
@test @refuted @refuteChildrenNotListedRead
Scenario: children_not_listed_read
  Given an object node whose children are not a list
  When  the node rule reads it
  Then  it is read, which it can't be
```

</details>

</details>

<details>
<summary>A function clang made up is left out, and any other is a record exactly when it has an id, a name, an earlier declaration as clang names one, and a start, and is unread otherwise</summary>

```mermaid
flowchart TD
  F["FunctionDecl"] --> M{"implicit?"}
  M -- yes --> L["left out"]
  M -- no --> I{"string id and name?"}
  I -- no --> U1["unread: no id or name"]
  I -- yes --> E{"earlier declaration given, not a string?"}
  E -- yes --> U2["unread: bad earlier"]
  E -- no --> S{"start in a file?"}
  S -- no --> U3["unread: no start"]
  S -- yes --> R["record"]
```

**Caption:** Every function declaration is left out, read or reported unread.

**Formal spec**

[`clang-ast-rules.ts:129-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L129-L134)

```typescript
export function functionVerdict(implicit: boolean, idText: boolean, nameText: boolean, earlierGiven: boolean, earlierText: boolean, started: boolean): string {
  // A function clang made up is left out, and any other is a record exactly when it has an id, a name, an earlier declaration as clang names one, and a start, and is unread otherwise
  //@ ensures \result === "left-out" <==> implicit
  //@ ensures \result === "record" <==> (!implicit && idText && nameText && (!earlierGiven || earlierText) && started)
  // Note: the exact verdict, with the first unread reason that holds.
  //@ ensures \result === (implicit ? "left-out" : !(idText && nameText) ? "no-id-or-name" : earlierGiven && !earlierText ? "bad-earlier" : !started ? "no-start" : "record")
```

**Tests**

<details>
<summary>Scenario: a function with an id, a name, an earlier declaration and a start is a record.</summary>

```gherkin
@test @proved @spotFunctionRecord
Scenario: a function with an id, a name, an earlier declaration and a start is a record.
  Given a function with an id, a name, an earlier declaration as a string and a start
  When  the function rule reads it
  Then  it is a record
```

</details>

<details>
<summary>Scenario: a first declaration with no earlier one is a record.</summary>

```gherkin
@test @proved @spotFirstDeclaration
Scenario: a first declaration with no earlier one is a record.
  Given a function with an id, a name, no earlier declaration and a start
  When  the function rule reads it
  Then  it is a record
```

</details>

<details>
<summary>Scenario: a builtin clang declares itself is left out, whatever else it lacks.</summary>

```gherkin
@test @proved @spotImplicitLeftOut
Scenario: a builtin clang declares itself is left out, whatever else it lacks.
  Given an implicit function with no id, no name and no start
  When  the function rule reads it
  Then  it is left out
```

</details>

<details>
<summary>Scenario: a function with no name is unread.</summary>

```gherkin
@test @proved @spotNoName
Scenario: a function with no name is unread.
  Given a function with an id and no name
  When  the function rule reads it
  Then  it is unread: no id or name
```

</details>

<details>
<summary>Scenario: an earlier declaration named in no way clang does is unread.</summary>

```gherkin
@test @proved @spotBadEarlier
Scenario: an earlier declaration named in no way clang does is unread.
  Given a function whose earlier declaration is not a string
  When  the function rule reads it
  Then  it is unread: a bad earlier declaration
```

</details>

<details>
<summary>Scenario: a function that starts at no place in a file is unread.</summary>

```gherkin
@test @proved @spotNoStart
Scenario: a function that starts at no place in a file is unread.
  Given a function that starts at no place in a file
  When  the function rule reads it
  Then  it is unread: no start
```

</details>

<details>
<summary>Scenario: a function with an earlier declaration but no start in a file is unread for its start.</summary>

```gherkin
@test @proved @spotEarlierNoStart
Scenario: a function with an earlier declaration but no start in a file is unread for its start.
  Given a function with an earlier declaration as a string but no start in a file
  When  the function rule reads it
  Then  it is unread: no start
```

</details>

<details>
<summary>Scenario: implicit_recorded</summary>

```gherkin
@test @refuted @refuteImplicitRecorded
Scenario: implicit_recorded
  Given an implicit function
  When  the function rule reads it
  Then  it is a record, which it can't be
```

</details>

<details>
<summary>Scenario: bad_earlier_recorded</summary>

```gherkin
@test @refuted @refuteBadEarlierRecorded
Scenario: bad_earlier_recorded
  Given a function whose earlier declaration is not a string
  When  the function rule reads it
  Then  it is a record, which it can't be
```

</details>

<details>
<summary>Scenario: no_start_recorded</summary>

```gherkin
@test @refuted @refuteNoStartRecorded
Scenario: no_start_recorded
  Given a function that starts at no place in a file
  When  the function rule reads it
  Then  it is a record, which it can't be
```

</details>

<details>
<summary>Scenario: the root, each node and each function declaration are read, left out or unread as the walk decided</summary>

```gherkin
@integration @passed
Scenario: the root, each node and each function declaration are read, left out or unread as the walk decided
  Given every combination of facts for the root, a node and a function declaration
  When  the rules and the earlier inline checks decide
  Then  they agree
```

</details>

<details>
<summary>Scenario: pulse-c: an AST that isn't JSON or a translation unit's, a tree cut short, and a function declaration with no name or no start in a file, are unread</summary>

```gherkin
@integration @passed
Scenario: pulse-c: an AST that isn't JSON or a translation unit's, a tree cut short, and a function declaration with no name or no start in a file, are unread
  Given malformed ASTs
  When  readClangAst reads each
  Then  each is unread with its reason, and nothing is read as an empty translation unit
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
