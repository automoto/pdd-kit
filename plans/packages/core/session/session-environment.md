Status: draft

# `sessionEnvironment` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Gives an agent session the folders to put first on its PATH, the pinned Verus then pdd-kit's command, and prints them as shell lines.
- **Entrypoints:**
  - `sessionEnvironment`, `shQuote`, `powershellQuote`, `shPathLine`, `powershellPathLine`, `windowsAbsoluteFolders`, `windowsPathText`, `absolutePathText`, `sessionFolders`, `verusZ3Setting`, `shellQuoteWord`, `isPlainWord`, `commandAction`, `continuationRefused`, `insertionVerdict`, `optionsEndAfter`, `parameterLength`, `pathOperand`: Gives an agent session the folders to put first on its PATH, the pinned Verus then pdd-kit's command, and prints them as shell lines.

[Module](__plan__.md) · [Research](../../../../research/packages/core/session/session-environment.md) · [Proof strategy](../../../../research/packages/core/session/session-environment.md#proof-strategy) · [Source](../../../../packages/core/src/session.ts)

[PDD Kit scope and limits](../../../../research/verification-scope.md)

**Conditions and security:** Resolve the caller’s environment and tool locations without installing tools. Do not put a project directory first on PATH. All adapters use the same folder order.

Related operations: [`pdd-kit tool env`](env.md), [`pdd-kit-atomic`](../../../apps/atomic-extension/pdd-kit.md).

## Decisions

[Review: PDD Kit](../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. [`sessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L216-L229), [`shQuote`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L156-L161), `powershellQuote`, `shPathLine`, `powershellPathLine`, `windowsAbsoluteFolders`, `windowsPathText`, `absolutePathText`, `sessionFolders`, `verusZ3Setting`, `shellQuoteWord`, `isPlainWord`, `commandAction`, `continuationRefused`, `insertionVerdict`, `optionsEndAfter`, `parameterLength`, `pathOperand`

- **Description:** Gives an agent session the folders to put first on its PATH, the pinned Verus then pdd-kit's command, and prints them as shell lines.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`shell-words.ts:156-161`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L156-L161)

```typescript
export function shQuote(text: string): string {
  //@ type i nat
  // The sh quoting turns each path or value into one sh word that sh reads back as exactly that text
  //@ ensures forall(p: string, readShWord(\result, p).ok && readShWord(\result, p).text === text)
  // Note: the exact word, which the PATH line's proof builds on.
  //@ ensures \result === "'" + shQuotedPrefix(text, text.length) + "'"
```

[`shell-words.ts:177-182`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L177-L182)

```typescript
export function powershellQuote(text: string): string {
  //@ type i nat
  // The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text
  //@ ensures forall(s: string, forall(p: string, readPowershellExpression(\result, s, p).ok && readPowershellExpression(\result, s, p).text === text))
  // Note: the exact string, which the PATH line's proof builds on.
  //@ ensures \result === "'" + powershellQuotedPrefix(text, text.length) + "'"
```

[`shell-words.ts:198-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L198-L202)

```typescript
export function shPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(p: string, readShPathLine(\result, p).ok && readShPathLine(\result, p).text === folders.join(":") + ":" + p)
```

[`shell-words.ts:217-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L217-L221)

```typescript
export function powershellPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(s: string, forall(p: string, readPowershellPathLine(\result, s, p).ok && readPowershellPathLine(\result, s, p).text === folders.join(s) + s + p))
```

[`path-folders.ts:197-201`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L197-L201)

```typescript
export function windowsAbsoluteFolders(path: string): string[] {
  // The PATH rule takes a folder from PATH only when it is absolute by the platform's rule, keeps PATH's order, and keeps a quoted semicolon inside its folder
  //@ ensures \result === keptQualified(readWindowsFrom(path, 0, false, "", []))
  // Note: each folder it gives names its drive or share, the condition the folders have to meet.
  //@ ensures forall(k: nat, k < \result.length ==> qualified(\result[k]))
```

[`path-folders.ts:240-244`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L240-L244)

```typescript
export function windowsPathText(folders: string[]): string {
  // The PATH writer encodes folders as a Windows PATH that reads back as exactly those folders, in their order, when each folder is plain
  //@ ensures forall(k: nat, k < folders.length ==> plainFolder(folders[k])) ==> readWindowsFrom(\result, 0, false, "", []) === folders
  // Note: the encoding itself, so a caller can tell the text it gets.
  //@ ensures \result === windowsText(folders)
```

[`path-folders.ts:276-283`](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/backends/path-folders.ts#L276-L283)

```typescript
export function absolutePathText(path: string, windows: boolean): string {
  // A started program's PATH reads back as exactly PATH's absolute folders, in their order, whenever there is one
  //@ ensures windows ==> readWindowsFrom(\result, 0, false, "", []) === keptQualified(readWindowsFrom(path, 0, false, "", []))
  //@ ensures !windows && keptRooted(readPosixFrom(path, 0, "", [])).length > 0 ==> readPosixFrom(\result, 0, "", []) === keptRooted(readPosixFrom(path, 0, "", []))
  // A started program's PATH is empty, and so left out, exactly when PATH has no absolute folder
  //@ ensures \result === "" <==> (windows ? keptQualified(readWindowsFrom(path, 0, false, "", [])).length === 0 : keptRooted(readPosixFrom(path, 0, "", [])).length === 0)
  // Note: the text itself, so a caller can tell the text it gets.
  //@ ensures \result === (windows ? windowsText(keptQualified(readWindowsFrom(path, 0, false, "", []))) : posixText(keptRooted(readPosixFrom(path, 0, "", []))))
```

[`session-rules.ts:7-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session-rules.ts#L7-L12)

```typescript
export function sessionFolders(hasVerus: boolean, verusFolder: string, hasLsc: boolean, lscFolder: string, binFolder: string): string[] {
  // The session rule puts the pinned Verus folder first when installed, then the lsc launcher folder when lsc passed its checks, then pdd-kit's bin folder, and adds no other folder to PATH
  //@ ensures (hasVerus && hasLsc) ==> (\result.length === 3 && \result[0] === verusFolder && \result[1] === lscFolder && \result[2] === binFolder)
  //@ ensures (hasVerus && !hasLsc) ==> (\result.length === 2 && \result[0] === verusFolder && \result[1] === binFolder)
  //@ ensures (!hasVerus && hasLsc) ==> (\result.length === 2 && \result[0] === lscFolder && \result[1] === binFolder)
  //@ ensures (!hasVerus && !hasLsc) ==> (\result.length === 1 && \result[0] === binFolder)
```

[`session-rules.ts:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session-rules.ts#L23-L26)

```typescript
export function verusZ3Setting(hasVerus: boolean, z3Exists: boolean, current: string, z3: string): string {
  // The session rule names the pinned Verus's Z3 in VERUS_Z3_PATH only when Verus is installed, that Z3 exists, and VERUS_Z3_PATH is unset or empty
  //@ ensures (hasVerus && z3Exists && current === "") ==> \result === z3
  //@ ensures !(hasVerus && z3Exists && current === "") ==> \result === ""
```

[`shell-line-rules.ts:89-94`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L89-L94)

```typescript
export function shellQuoteWord(word: string, quoted: string): string {
  //@ requires quoted === "'" + quotedBody(word, word.length) + "'"
  // Every word shellQuote writes is one sh argument that the shell reads back as exactly that word
  //@ ensures readArgument(\result).ok && readArgument(\result).text === word
  // Note: which of the two it writes.
  //@ ensures \result === (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))) ? word : quoted)
```

[`shell-line-rules.ts:69-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L69-L72)

```typescript
export function isPlainWord(word: string): boolean {
  //@ type i nat
  // A word goes unquoted only when it is not empty and every character of it is a letter, a digit or one of _@%+=:,./-
  //@ ensures \result <==> (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))))
```

[`shell-line-rules.ts:110-112`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L110-L112)

```typescript
export function commandAction(c: string, next: string, started: boolean): string {
  // The reader gives each character a POSIX shell reads as syntax in a command its action, and reads every other character as part of a word
  //@ ensures \result === (c === "'" ? "single-quote" : c === "\"" ? "double-quote" : c === "\\" ? "escape" : c === "`" ? "backtick" : c === "$" ? "expansion" : c === "#" && !started ? "comment" : c === " " || c === "\t" ? "word-end" : c === "\n" || c === ";" || c === "&" || c === "|" ? "command-end" : c === "(" ? "subshell" : c === ")" ? "subshell-end" : c === "<" && next === "<" ? "here-document" : (c === "<" || c === ">") && (next === "&" || next === ">" || next === "|") ? "redirection-pair" : c === "<" || c === ">" ? "redirection" : c === "*" || c === "?" || c === "[" || c === "~" ? "glob" : "literal")
```

[`shell-line-rules.ts:134-136`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L134-L136)

```typescript
export function continuationRefused(c: string, next: string, frame: string): boolean {
  // A backslash before a newline is refused wherever the shell removes it, everywhere but inside single quotes, in a comment or right after another backslash
  //@ ensures \result <==> (c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape")
```

[`shell-line-rules.ts:147-151`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L147-L151)

```typescript
export function insertionVerdict(wordFrame: boolean, afterLoneDollar: boolean, dash: boolean, literal: number, optionsEnded: boolean, redirect: boolean): string {
  // A value lands only where the shell reads a word, never right after a lone $, and one that starts with - only after a literal character or a -- that ended the options
  //@ ensures \result === "not-a-word" <==> (!wordFrame || afterLoneDollar)
  //@ ensures \result === "option" <==> (wordFrame && !afterLoneDollar && dash && literal === 0 && !(optionsEnded && !redirect))
  //@ ensures \result === "word" || \result === "not-a-word" || \result === "option"
```

[`shell-line-rules.ts:161-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L161-L163)

```typescript
export function optionsEndAfter(word: string, quoted: boolean, redirect: boolean, optionsEnded: boolean): boolean {
  // A word ends a command's options only when it is an unquoted -- that is not a redirection's operand, and options that ended stay ended
  //@ ensures \result <==> (optionsEnded || (!redirect && !quoted && word === "--"))
```

[`shell-line-rules.ts:203-207`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L203-L207)

```typescript
export function parameterLength(text: string, i: number): number {
  //@ type i nat
  //@ type j nat
  // A parameter expansion takes its $, then a name's letters, digits and underscores, or one special or positional character, and nothing more
  //@ ensures \result === (isNameStart(text.slice(i + 1, i + 2)) ? nameEnd(text, i + 2) - i : isSpecialParameter(text.slice(i + 1, i + 2)) ? 2 : 1)
```

[`shell-line-rules.ts:225-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L225-L228)

```typescript
export function pathOperand(path: string): string {
  // A path sh.path writes never starts with -: one that does gets ./ before it, and any other stays as it is
  //@ ensures \result.slice(0, 1) !== "-"
  //@ ensures \result === (path.slice(0, 1) === "-" ? "./" + path : path)
```

</details>

### Invariants

<details>
<summary>The sh quoting turns each path or value into one sh word that sh reads back as exactly that text</summary>

```mermaid
flowchart LR
    p["/home/ada/it's mine"] --> q["sh quoting"] --> w["'/home/ada/it'\\''s mine'"] --> back["sh reads: /home/ada/it's mine"]
```

**Caption:** A folder named with a space and a quote comes back from sh as the same folder name. Value domain: Strings are proved as sequences of Unicode characters and tested in Node on UTF-16, astral characters and lone surrogates included; the only numbers are loop indices and string or array lengths, which the code computes itself and which stay below 2^53, so no number comes in from outside. The committed test: [`shell-words.test.ts:1-157`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/shell-words.test.ts#L1-L157).

**Formal spec**

[`shell-words.ts:156-161`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L156-L161)

```typescript
export function shQuote(text: string): string {
  //@ type i nat
  // The sh quoting turns each path or value into one sh word that sh reads back as exactly that text
  //@ ensures forall(p: string, readShWord(\result, p).ok && readShWord(\result, p).text === text)
  // Note: the exact word, which the PATH line's proof builds on.
  //@ ensures \result === "'" + shQuotedPrefix(text, text.length) + "'"
```

[`shell-words.ts:45-49`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L45-L49)

```typescript
export function readShWord(word: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readShWord(word, path)
  return readShFrom(word, 0, 0, "", path);
}
```

[`shell-words.ts:23-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L23-L41)

```typescript
export function readShFrom(word: string, i: number, state: number, acc: string, path: string): WordReading {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return state === 0 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = word.slice(i, i + 1);
  if (state === 1) {
    if (c === "'") return readShFrom(word, i + 1, 0, acc, path);
    return readShFrom(word, i + 1, 1, acc + c, path);
  }
  if (state === 2) {
    if (c === "\n") return { ok: false, text: "" };
    return readShFrom(word, i + 1, 0, acc + c, path);
  }
  if (c === "'") return readShFrom(word, i + 1, 1, acc, path);
  if (c === "\\") return readShFrom(word, i + 1, 2, acc, path);
  if (c === ":") return readShFrom(word, i + 1, 0, acc + ":", path);
  if (word.slice(i, i + 7) === "\"$PATH\"") return readShFrom(word, i + 7, 0, acc + path, path);
  return { ok: false, text: "" };
}
```

[`shell-words.ts:117-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L117-L123)

```typescript
export function shQuotedPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return shQuotedPrefix(text, n - 1) + (c === "'" ? "'\\''" : c);
}
```

[`shell-words.spec.lean:142-149`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.spec.lean#L142-L149)

```lean
theorem readShWord_quote (t : String) (path : String) :
    Pure.readShWord ("'" ++ Pure.shQuotedPrefix t t.length ++ "'") path = { ok := true, text := t } := by
  rw [Pure.readShWord, readShFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.shQuotedPrefix t t.length ++ "'").toList = '\'' :: (shBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, shQuotedPrefix_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, shRun_word]
  simp [shRun]
```

**Tests**

<details>
<summary>Scenario: spotShQuoteApostrophe</summary>

```gherkin
@test @proved @spotShQuoteApostrophe
Scenario: spotShQuoteApostrophe
  Given the value it's
  When  the sh quoting writes it
  Then  the word is 'it'\''s'
```

</details>

<details>
<summary>Scenario: refuteShQuoteApostrophe</summary>

```gherkin
@test @refuted @refuteShQuoteApostrophe
Scenario: refuteShQuoteApostrophe
  Given the value it's
  When  the sh quoting writes it
  Then  the word is 'it's'
```

</details>

<details>
<summary>Scenario: spotShQuoteEmpty</summary>

```gherkin
@test @proved @spotShQuoteEmpty
Scenario: spotShQuoteEmpty
  Given an empty value
  When  the sh quoting writes it
  Then  the word is ''
```

</details>

<details>
<summary>Scenario: spotShReaderRefusesSpace</summary>

```gherkin
@test @proved @spotShReaderRefusesSpace
Scenario: spotShReaderRefusesSpace
  Given the word a b, with an unquoted space
  When  the sh reader reads it
  Then  it doesn't read it
```

</details>

<details>
<summary>Scenario: spotShReaderPath</summary>

```gherkin
@test @proved @spotShReaderPath
Scenario: spotShReaderPath
  Given the word 'x':"$PATH" and the PATH /p
  When  the sh reader reads it
  Then  it reads x:/p
```

</details>

<details>
<summary>Scenario: spotShQuoteRoundTrip</summary>

```gherkin
@test @proved @spotShQuoteRoundTrip
Scenario: spotShQuoteRoundTrip
  Given the value a'b c
  When  sh reads the word the sh quoting writes, with the PATH /p
  Then  it reads a'b c
```

</details>

</details>

<details>
<summary>The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text</summary>

```mermaid
flowchart LR
    p["C:\\Users\\Ada\\it’s"] --> q["PowerShell quoting"] --> w["'C:\\Users\\Ada\\it’’s'"] --> back["PowerShell reads: C:\\Users\\Ada\\it’s"]
```

**Caption:** A curly quote, which PowerShell also reads as a quote, is doubled, so the name comes back whole. Value domain: Strings are proved as sequences of Unicode characters and tested in Node on UTF-16, astral characters and lone surrogates included; the only numbers are loop indices and string or array lengths, which the code computes itself and which stay below 2^53, so no number comes in from outside. The committed test: [`shell-words.test.ts:1-157`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/shell-words.test.ts#L1-L157).

**Formal spec**

[`shell-words.ts:177-182`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L177-L182)

```typescript
export function powershellQuote(text: string): string {
  //@ type i nat
  // The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text
  //@ ensures forall(s: string, forall(p: string, readPowershellExpression(\result, s, p).ok && readPowershellExpression(\result, s, p).text === text))
  // Note: the exact string, which the PATH line's proof builds on.
  //@ ensures \result === "'" + powershellQuotedPrefix(text, text.length) + "'"
```

[`shell-words.ts:100-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L100-L104)

```typescript
export function readPowershellExpression(expr: string, separator: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readPowershellExpression(expr, separator, path)
  return readPowershellFrom(expr, 0, 0, "", separator, path);
}
```

[`shell-words.ts:75-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L75-L96)

```typescript
export function readPowershellFrom(expr: string, i: number, state: number, acc: string, separator: string, path: string): WordReading {
  //@ type i nat
  //@ decreases expr.length - i
  if (i >= expr.length) return state === 2 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = expr.slice(i, i + 1);
  if (state === 1) {
    if (isPowershellQuote(c)) {
      const next = expr.slice(i + 1, i + 2);
      if (isPowershellQuote(next)) return readPowershellFrom(expr, i + 2, 1, acc + next, separator, path);
      return readPowershellFrom(expr, i + 1, 2, acc, separator, path);
    }
    return readPowershellFrom(expr, i + 1, 1, acc + c, separator, path);
  }
  if (state === 2) {
    if (expr.slice(i, i + 3) === " + ") return readPowershellFrom(expr, i + 3, 0, acc, separator, path);
    return { ok: false, text: "" };
  }
  if (isPowershellQuote(c)) return readPowershellFrom(expr, i + 1, 1, acc, separator, path);
  if (expr.slice(i, i + 24) === "[IO.Path]::PathSeparator") return readPowershellFrom(expr, i + 24, 2, acc + separator, separator, path);
  if (expr.slice(i, i + 9) === "$env:PATH") return readPowershellFrom(expr, i + 9, 2, acc + path, separator, path);
  return { ok: false, text: "" };
}
```

[`shell-words.ts:62-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L62-L66)

```typescript
export function isPowershellQuote(c: string): boolean {
  // Note: the call is the function itself, which the quoting loop's proof relies on.
  //@ ensures \result === isPowershellQuote(c)
  return c === "'" || c === "‘" || c === "’" || c === "‚" || c === "‛";
}
```

[`shell-words.ts:127-133`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L127-L133)

```typescript
export function powershellQuotedPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return powershellQuotedPrefix(text, n - 1) + (isPowershellQuote(c) ? c + c : c);
}
```

[`shell-words.spec.lean:304-312`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.spec.lean#L304-L312)

```lean
theorem readPowershellExpression_quote (t separator path : String) :
    Pure.readPowershellExpression ("'" ++ Pure.powershellQuotedPrefix t t.length ++ "'") separator path =
      { ok := true, text := t } := by
  rw [Pure.readPowershellExpression, readPowershellFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.powershellQuotedPrefix t t.length ++ "'").toList = '\'' :: (psBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, powershellQuotedPrefix_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, psRun_string _ _ _ _ _ (by simp [noQuoteFirst, isPowershellQuote_empty])]
  simp [psRun]
```

**Tests**

<details>
<summary>Scenario: spotPowershellQuoteSmartQuote</summary>

```gherkin
@test @proved @spotPowershellQuoteSmartQuote
Scenario: spotPowershellQuoteSmartQuote
  Given the value a’b, with a right single quotation mark
  When  the PowerShell quoting writes it
  Then  the string is 'a’’b'
```

</details>

<details>
<summary>Scenario: refutePowershellQuoteSmartQuote</summary>

```gherkin
@test @refuted @refutePowershellQuoteSmartQuote
Scenario: refutePowershellQuoteSmartQuote
  Given the value a’b, with a right single quotation mark
  When  the PowerShell quoting writes it
  Then  the string is 'a’b'
```

</details>

<details>
<summary>Scenario: spotPowershellQuoteRoundTrip</summary>

```gherkin
@test @proved @spotPowershellQuoteRoundTrip
Scenario: spotPowershellQuoteRoundTrip
  Given the value O‘Neil’s
  When  PowerShell reads the string the PowerShell quoting writes, with the separator ; and the PATH C:/x
  Then  it reads O‘Neil’s
```

</details>

</details>

<details>
<summary>The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them</summary>

```mermaid
flowchart LR
    f["verus folder, pdd-kit bin"] --> line["export PATH=verus:pdd-kit:$PATH"] --> after["the old PATH, after them"]
```

**Caption:** The pinned Verus comes first, then pdd-kit's folder, then everything PATH held before. Value domain: Strings are proved as sequences of Unicode characters and tested in Node on UTF-16, astral characters and lone surrogates included; the only numbers are loop indices and string or array lengths, which the code computes itself and which stay below 2^53, so no number comes in from outside. The committed test: [`shell-words.test.ts:1-157`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/shell-words.test.ts#L1-L157).

**Formal specs**

[`shell-words.ts:198-202`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L198-L202)

```typescript
export function shPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(p: string, readShPathLine(\result, p).ok && readShPathLine(\result, p).text === folders.join(":") + ":" + p)
```

[`shell-words.ts:217-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L217-L221)

```typescript
export function powershellPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(s: string, forall(p: string, readPowershellPathLine(\result, s, p).ok && readPowershellPathLine(\result, s, p).text === folders.join(s) + s + p))
```

[`shell-words.ts:53-58`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L53-L58)

```typescript
export function readShPathLine(line: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readShPathLine(line, path)
  if (line.slice(0, 12) !== "export PATH=") return { ok: false, text: "" };
  return readShFrom(line, 12, 0, "", path);
}
```

[`shell-words.ts:108-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L108-L113)

```typescript
export function readPowershellPathLine(line: string, separator: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readPowershellPathLine(line, separator, path)
  if (line.slice(0, 12) !== "$env:PATH = ") return { ok: false, text: "" };
  return readPowershellFrom(line, 12, 0, "", separator, path);
}
```

[`shell-words.ts:137-143`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L137-L143)

```typescript
export function shPathPrefix(folders: string[], k: number): string {
  //@ type k nat
  //@ decreases k
  if (k === 0) return "export PATH=";
  const folder = k <= folders.length ? folders[k - 1]! : "";
  return shPathPrefix(folders, k - 1) + (k > 1 ? ":" : "") + "'" + shQuotedPrefix(folder, folder.length) + "'";
}
```

[`shell-words.ts:147-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L147-L153)

```typescript
export function powershellPathPrefix(folders: string[], k: number): string {
  //@ type k nat
  //@ decreases k
  if (k === 0) return "$env:PATH = ";
  const folder = k <= folders.length ? folders[k - 1]! : "";
  return powershellPathPrefix(folders, k - 1) + "'" + powershellQuotedPrefix(folder, folder.length) + "' + [IO.Path]::PathSeparator + ";
}
```

[`shell-words.spec.lean:393-413`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.spec.lean#L393-L413)

```lean
theorem readShPathLine_line (folders : Array String) (path : String) (h : 0 < folders.size) :
    Pure.readShPathLine (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") path =
      { ok := true, text := String.intercalate ":" folders.toList ++ ":" ++ path } := by
  have e : (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"").toList =
      "export PATH=".toList ++ (shJoin folders.toList ++ ":\"$PATH\"".toList) := by
    rw [String.toList_append, shPathPrefix_eq folders folders.size (Nat.le_refl _), ← Array.length_toList,
      List.take_length, List.append_assoc]
  have hhead : JSString.slice (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") 0 12 = "export PATH=" := by
    have hs := slice_nat (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") 0 12 (by omega)
    rw [Nat.cast_zero] at hs
    rw [hs, e]
    simp
  rw [Pure.readShPathLine]
  simp only [hhead, ne_eq, not_true_eq_false, ↓reduceIte]
  rw [readShFrom_eq, e, List.drop_left' (by decide)]
  obtain ⟨f, fs, hfs⟩ : ∃ f fs, folders.toList = f :: fs := by
    cases hl : folders.toList with
    | nil => simp [← Array.length_toList, hl] at h
    | cons f fs => exact ⟨f, fs, rfl⟩
  rw [hfs, shRun_shJoin]
  simp (config := { decide := true }) [shRun, String.append_assoc]
```

[`shell-words.spec.lean:483-503`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.spec.lean#L483-L503)

```lean
theorem readPowershellPathLine_line (folders : Array String) (separator path : String) (h : 0 < folders.size) :
    Pure.readPowershellPathLine (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") separator path =
      { ok := true, text := String.intercalate separator folders.toList ++ separator ++ path } := by
  have e : (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH").toList =
      "$env:PATH = ".toList ++ (psTerms folders.toList ++ "$env:PATH".toList) := by
    rw [String.toList_append, powershellPathPrefix_eq folders folders.size (Nat.le_refl _), ← Array.length_toList,
      List.take_length, List.append_assoc]
  have hhead : JSString.slice (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") 0 12 = "$env:PATH = " := by
    have hs := slice_nat (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") 0 12 (by omega)
    rw [Nat.cast_zero] at hs
    rw [hs, e]
    simp
  rw [Pure.readPowershellPathLine]
  simp only [hhead, ne_eq, not_true_eq_false, ↓reduceIte]
  rw [readPowershellFrom_eq, e, List.drop_left' (by decide), psRun_terms]
  obtain ⟨f, fs, hfs⟩ : ∃ f fs, folders.toList = f :: fs := by
    cases hl : folders.toList with
    | nil => simp [← Array.length_toList, hl] at h
    | cons f fs => exact ⟨f, fs, rfl⟩
  rw [hfs, join_separated]
  simp (config := { decide := true }) [psRun, String.append_assoc]
```

**Tests**

<details>
<summary>Scenario: spotShPathLineOrder</summary>

```gherkin
@test @proved @spotShPathLineOrder
Scenario: spotShPathLineOrder
  Given the folders /a b and /c
  And   the shell's PATH /usr/bin
  When  sh reads the sh PATH line
  Then  it reads the line, and PATH is /a b:/c:/usr/bin
```

</details>

<details>
<summary>Scenario: refuteShPathLineOrder</summary>

```gherkin
@test @refuted @refuteShPathLineOrder
Scenario: refuteShPathLineOrder
  Given the folders /a b and /c
  And   the shell's PATH /usr/bin
  When  sh reads the sh PATH line
  Then  PATH is /usr/bin:/a b:/c
```

</details>

<details>
<summary>Scenario: spotPowershellPathLineOrder</summary>

```gherkin
@test @proved @spotPowershellPathLineOrder
Scenario: spotPowershellPathLineOrder
  Given the folders C:/a and D:/b, the separator ; and the PATH C:/Windows
  When  PowerShell reads the PowerShell PATH line
  Then  it reads the line, and PATH is C:/a;D:/b;C:/Windows
```

</details>

<details>
<summary>Scenario: spotShPathLineOneFolder</summary>

```gherkin
@test @proved @spotShPathLineOneFolder
Scenario: spotShPathLineOneFolder
  Given the one folder /x and the shell's PATH /usr/bin
  When  sh reads the sh PATH line
  Then  PATH is /x:/usr/bin
```

</details>

<details>
<summary>Scenario: spotPowershellPathLineOneFolder</summary>

```gherkin
@test @proved @spotPowershellPathLineOneFolder
Scenario: spotPowershellPathLineOneFolder
  Given the one folder C:/x, the separator ; and the PATH C:/Windows
  When  PowerShell reads the PowerShell PATH line
  Then  PATH is C:/x;C:/Windows
```

</details>

<details>
<summary>Scenario: spotShPathLineReaderRefusesOtherLine</summary>

```gherkin
@test @proved @spotShPathLineReaderRefusesOtherLine
Scenario: spotShPathLineReaderRefusesOtherLine
  Given the line export PATHS='/x', which sets another variable
  When  the sh PATH line reader reads it
  Then  it doesn't read it as a PATH line
```

</details>

<details>
<summary>Scenario: spotPowershellPathLineReaderRefusesOtherLine</summary>

```gherkin
@test @proved @spotPowershellPathLineReaderRefusesOtherLine
Scenario: spotPowershellPathLineReaderRefusesOtherLine
  Given the line $env:PATHS = '/x', which sets another variable
  When  the PowerShell PATH line reader reads it
  Then  it doesn't read it as a PATH line
```

</details>

Still open: A folder that holds the path separator (: for sh, ; on Windows) is written and read back exactly, but a shell then splits PATH there, so it can't stand as one folder; an empty folder would be the session's folder. The folders sessionEnvironment gives are absolute paths, and that is tested, not proved.

</details>

<details>
<summary>pdd-kit tool env writes the PATH line, then one line per variable, with each path and value quoted by the proved rules</summary>

```mermaid
flowchart LR
    env["pdd-kit tool env"] --> lines["export lines"] --> sh["sh sources them"] --> path["PATH and VERUS_Z3_PATH as intended"]
```

**Caption:** Sourcing the printed lines gives the PATH and VERUS_Z3_PATH the session should have.

**Tests**

<details>
<summary>Scenario: the PowerShell lines assign $env:PATH and $env:VERUS_Z3_PATH, doubling a quote inside a folder's name</summary>

```gherkin
@integration @passed
Scenario: the PowerShell lines assign $env:PATH and $env:VERUS_Z3_PATH, doubling a quote inside a folder's name
  Given a folder name holding a quote
  When  pdd-kit tool env --shell powershell runs
  Then  the quote is doubled inside the value
```

</details>

<details>
<summary>Scenario: the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote</summary>

```gherkin
@integration @passed
Scenario: the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote
  Given a tools folder named Ada's tools with the pinned Verus
  When  sh sources pdd-kit tool env's lines
  Then  PATH starts with Verus's folder, then pdd-kit's, then the old PATH
```

</details>

<details>
<summary>Scenario: PowerShell runs the lines to the same PATH and VERUS_Z3_PATH whatever quotes a folder's name holds</summary>

```gherkin
@integration @passed
Scenario: PowerShell runs the lines to the same PATH and VERUS_Z3_PATH whatever quotes a folder's name holds
  Given a tools folder named O’Neil‘s ‚tools‛ and Ada's
  When  PowerShell runs pdd-kit tool env --shell powershell's lines
  Then  PATH is Verus's folder, pdd-kit's, then /usr/bin, and VERUS_Z3_PATH names its Z3
```

</details>

<details>
<summary>Scenario: the proved quoting writes exactly what the previous quoting wrote, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the proved quoting writes exactly what the previous quoting wrote, astral characters and lone surrogates included
  Given 2920 texts built from quotes of each kind, $, newlines, 😀, lone surrogates and empty strings
  When  the proved functions and the previous ones quote them and build PATH lines
  Then  both write the same text
```

</details>

<details>
<summary>Scenario: each POSIX shell reads every quoted value back as exactly that text</summary>

```gherkin
@integration @passed
Scenario: each POSIX shell reads every quoted value back as exactly that text
  Given every text without a lone surrogate
  When  sh, dash and bash read export X=<quoted text>
  Then  X is exactly the text
```

</details>

<details>
<summary>Scenario: each POSIX shell reads the PATH line as the folders first, in order, then the PATH it had</summary>

```gherkin
@integration @passed
Scenario: each POSIX shell reads the PATH line as the folders first, in order, then the PATH it had
  Given pairs of those texts as folders and the PATH /old:/x
  When  sh, dash and bash run the sh PATH line
  Then  PATH is the folders joined by :, then :/old:/x
```

</details>

<details>
<summary>Scenario: on each word the test builds that the sh reader reads, each POSIX shell reads the same text</summary>

```gherkin
@integration @passed
Scenario: on each word the test builds that the sh reader reads, each POSIX shell reads the same text
  Given words of quoted text, escapes, colons and "$PATH"
  When  the sh reader reads a word
  Then  sh, dash and bash read the same text from it
```

</details>

<details>
<summary>Scenario: PowerShell reads every quoted value back as exactly that text, and its PATH line as the folders first</summary>

```gherkin
@integration @passed
Scenario: PowerShell reads every quoted value back as exactly that text, and its PATH line as the folders first
  Given 160 texts and the folders C:/O’Neil and D:/a 'b'
  When  PowerShell 7.5.4 reads their quoted strings and runs the PATH line
  Then  it reads each text back, and PATH is the folders first, then old
```

</details>

<details>
<summary>Scenario: on each expression the test builds, PowerShell evaluates it to the same text the PowerShell reader reads</summary>

```gherkin
@integration @passed
Scenario: on each expression the test builds, PowerShell evaluates it to the same text the PowerShell reader reads
  Given expressions of quoted strings with doubled quotes of each kind, [IO.Path]::PathSeparator and $env:PATH
  When  the PowerShell reader reads each one
  Then  PowerShell 7.5.4 evaluates it to the same text
```

</details>

</details>

<details>
<summary>sessionEnvironment puts the pinned Verus first only from pdd-kit's tools folder or ~/.local/verus, never from the session's project or another release</summary>

```mermaid
flowchart LR
    look["where is Verus 0.2026.11.29?"] --> tools{"tools folder or ~/.local/verus?"}
    tools -- yes --> first["first on PATH"]
    tools -- "only ./.verus in the project" --> no["not on PATH"]
```

**Caption:** A Verus bundle in the project's own .verus folder never reaches PATH; only the pinned one where only the person writes does.

**Tests**

<details>
<summary>Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release</summary>

```gherkin
@integration @passed
Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release
  Given a project holding its own .verus folder
  When  a session starts
  Then  PATH starts with the tools folder's pinned Verus, not the project's
```

</details>

</details>

<details>
<summary>sessionEnvironment names VERUS_Z3_PATH only when it is unset and the pinned Verus bundle holds z3</summary>

```mermaid
flowchart LR
    z["VERUS_Z3_PATH already /opt/z3"] --> set{"unset?"}
    set -- no --> keep["stays /opt/z3"]
    set -- yes --> name["the bundle's z3"]
```

**Caption:** A Z3 the person already named stays theirs.

**Tests**

<details>
<summary>Scenario: without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs</summary>

```gherkin
@integration @passed
Scenario: without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs
  Given VERUS_Z3_PATH set by the person and no pinned Verus
  When  pdd-kit tool env runs
  Then  only pdd-kit's folder goes on PATH
  And   VERUS_Z3_PATH is not printed
```

</details>

</details>

<details>
<summary>pdd-kit tool env always exits 0, and a problem prints a note on stderr and nothing on stdout</summary>

```mermaid
flowchart LR
    run["pdd-kit tool env --shell fish"] --> err["stderr: a note"] --> code["exit 0, stdout empty"]
```

**Caption:** A call it can't serve still exits 0, so a session hook never fails.

**Tests**

<details>
<summary>Scenario: a call it can't read still exits 0, for a session hook, with a note on stderr and nothing on stdout</summary>

```gherkin
@integration @passed
Scenario: a call it can't read still exits 0, for a session hook, with a note on stderr and nothing on stdout
  Given a call with an unknown shell
  When  pdd-kit tool env runs
  Then  it exits 0
  And   stdout is empty
```

</details>

</details>

<details>
<summary>The PATH rule takes a folder from PATH only when it is absolute by the platform's rule, keeps PATH's order, and keeps a quoted semicolon inside its folder</summary>

```mermaid
flowchart LR
  P["Windows PATH: C:\Git\cmd;#quot;D:\x;y#quot;;tools;C:tools;\\server\share\bin;;"] --> A["C:\Git\cmd"]
  P --> B["D:\x;y"]
  P --> C["tools"]
  P --> E["C:tools"]
  P --> S["\\server\share\bin"]
  A --> K["folders a program may come from: C:\Git\cmd, D:\x;y, \\server\share\bin"]
  B --> K
  S --> K
  C --> X["never taken"]
  E --> X
  classDef kept fill:#d4edda,stroke:#2e7d32
  classDef dropped fill:#f8d7da,stroke:#c62828
  class A,B,S,K kept
  class C,E,X dropped
```

**Caption:** The rule reads this Windows PATH and keeps the green folders, in PATH's order: the drive folder, the quoted D:\x;y whole, and the server and share folder. The red entries, the relative tools and the drive-relative C:tools, are never taken, and neither are the empty ones.

**Formal spec**

[`path-folders.ts:197-201`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L197-L201)

```typescript
export function windowsAbsoluteFolders(path: string): string[] {
  // The PATH rule takes a folder from PATH only when it is absolute by the platform's rule, keeps PATH's order, and keeps a quoted semicolon inside its folder
  //@ ensures \result === keptQualified(readWindowsFrom(path, 0, false, "", []))
  // Note: each folder it gives names its drive or share, the condition the folders have to meet.
  //@ ensures forall(k: nat, k < \result.length ==> qualified(\result[k]))
```

[`path-folders.ts:206-209`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L206-L209)

```typescript
export function posixAbsoluteFolders(path: string): string[] {
  // Note: the POSIX side of the PATH rule.
  //@ ensures \result === keptRooted(readPosixFrom(path, 0, "", []))
  //@ ensures forall(k: nat, k < \result.length ==> rooted(\result[k]))
```

[`path-folders.ts:91-93`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L91-L93)

```typescript
export function windowsPathFolders(path: string): string[] {
  //@ type i nat
  //@ ensures \result === readWindowsFrom(path, 0, false, "", [])
```

[`path-folders.ts:128-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L128-L130)

```typescript
export function posixPathFolders(path: string): string[] {
  //@ type i nat
  //@ ensures \result === readPosixFrom(path, 0, "", [])
```

[`path-folders.ts:164-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L164-L165)

```typescript
export function qualified(path: string): boolean {
  //@ ensures \result <==> ((isDriveLetter(path.slice(0, 1)) && path.slice(1, 2) === ":" && isSeparator(path.slice(2, 3))) || (isSeparator(path.slice(0, 1)) && isSeparator(path.slice(1, 2)) && exists(j: nat, 3 <= j && isSeparator(path.slice(j, j + 1)) && forall(k: nat, 2 <= k && k < j ==> !isSeparator(path.slice(k, k + 1))) && path.slice(j + 1, j + 2) !== "" && !isSeparator(path.slice(j + 1, j + 2)))))
```

[`path-folders.ts:42-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L42-L45)

```typescript
export function trimmed(text: string): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === trimSpec(text)
```

[`path-folders.ts:80-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L80-L88)

```typescript
export function readWindowsFrom(path: string, i: number, quoted: boolean, folder: string, folders: string[]): string[] {
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return keptFolder(folders, folder);
  const c = path.slice(i, i + 1);
  if (c === "\"") return readWindowsFrom(path, i + 1, !quoted, folder, folders);
  if (c === ";" && !quoted) return readWindowsFrom(path, i + 1, quoted, "", keptFolder(folders, folder));
  return readWindowsFrom(path, i + 1, quoted, folder + c, folders);
}
```

[`path-folders.ts:118-125`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L118-L125)

```typescript
export function readPosixFrom(path: string, i: number, folder: string, folders: string[]): string[] {
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return [...folders, folder];
  const c = path.slice(i, i + 1);
  if (c === ":") return readPosixFrom(path, i + 1, "", [...folders, folder]);
  return readPosixFrom(path, i + 1, folder + c, folders);
}
```

[`path-folders.ts:186-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L186-L188)

```typescript
export function keptQualified(folders: string[]): string[] {
  return folders.filter(qualified);
}
```

[`path-folders.ts:192-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L192-L194)

```typescript
export function keptRooted(folders: string[]): string[] {
  return folders.filter(rooted);
}
```

[`path-folders.ts:37-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L37-L39)

```typescript
export function trimSpec(text: string): string {
  return text.slice(firstKept(text, 0), lastKept(text, firstKept(text, 0), text.length));
}
```

**Tests**

<details>
<summary>Scenario: Windows PATH's folders come out in PATH's order</summary>

```gherkin
@test @proved @spotWindowsOrder
Scenario: Windows PATH's folders come out in PATH's order
  Given the Windows PATH "C:\\a;D:\\b"
  When  the PATH rule reads its folders a program may come from
  Then  they are ["C:\\a", "D:\\b"]
```

</details>

<details>
<summary>Scenario: refuted: Windows PATH's folders come out reversed</summary>

```gherkin
@test @refuted @refuteWindowsOrder
Scenario: refuted: Windows PATH's folders come out reversed
  Given the Windows PATH "C:\\a;D:\\b"
  When  the PATH rule reads its folders a program may come from
  Then  they are ["D:\\b", "C:\\a"]
```

</details>

<details>
<summary>Scenario: a semicolon inside double quotes stays inside its folder, and the quotes are no part of it</summary>

```gherkin
@test @proved @spotQuotedSemicolon
Scenario: a semicolon inside double quotes stays inside its folder, and the quotes are no part of it
  Given the Windows PATH "\"D:\\x;y\";C:\\z"
  When  the PATH rule reads its folders a program may come from
  Then  they are ["D:\\x;y", "C:\\z"]
```

</details>

<details>
<summary>Scenario: refuted: a quoted semicolon splits its folder</summary>

```gherkin
@test @refuted @refuteQuotedSemicolon
Scenario: refuted: a quoted semicolon splits its folder
  Given the Windows PATH "\"D:\\x;y\";C:\\z"
  When  the PATH rule reads its folders a program may come from
  Then  they are ["D:\\x", "C:\\z"]
```

</details>

<details>
<summary>Scenario: an empty or relative entry is never taken</summary>

```gherkin
@test @proved @spotRelativeDropped
Scenario: an empty or relative entry is never taken
  Given the Windows PATH ".;tools;\\tools;C:tools;;"
  When  the PATH rule reads its folders a program may come from
  Then  there are none
```

</details>

<details>
<summary>Scenario: refuted: an empty or relative entry is taken</summary>

```gherkin
@test @refuted @refuteRelativeDropped
Scenario: refuted: an empty or relative entry is taken
  Given the Windows PATH ".;tools;\\tools;C:tools;;"
  When  the PATH rule reads its folders a program may come from
  Then  there is at least one
```

</details>

<details>
<summary>Scenario: a server and share folder is taken</summary>

```gherkin
@test @proved @spotShareKept
Scenario: a server and share folder is taken
  Given the Windows PATH "\\\\server\\share\\bin"
  When  the PATH rule reads its folders a program may come from
  Then  they are ["\\\\server\\share\\bin"]
```

</details>

<details>
<summary>Scenario: a folder is read without the spaces around it</summary>

```gherkin
@test @proved @spotFolderTrimmed
Scenario: a folder is read without the spaces around it
  Given the Windows PATH " C:\\a ;"
  When  windowsPathFolders reads it
  Then  its folders are ["C:\\a"]
```

</details>

<details>
<summary>Scenario: the trim takes tabs, spaces and line ends off both ends and nothing else</summary>

```gherkin
@test @proved @spotTrimmed
Scenario: the trim takes tabs, spaces and line ends off both ends and nothing else
  Given the text "\t a b \n"
  When  trimmed reads it
  Then  it is "a b"
```

</details>

<details>
<summary>Scenario: a drive with a forward slash is qualified</summary>

```gherkin
@test @proved @spotDriveSlash
Scenario: a drive with a forward slash is qualified
  Given the Windows path "C:/x"
  When  qualified reads it
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a drive with no separator after it names a folder relative to that drive's current one</summary>

```gherkin
@test @proved @spotDriveRelative
Scenario: a drive with no separator after it names a folder relative to that drive's current one
  Given the Windows path "C:x"
  When  qualified reads it
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: a drive with no separator after it is qualified</summary>

```gherkin
@test @refuted @refuteDriveRelative
Scenario: refuted: a drive with no separator after it is qualified
  Given the Windows path "C:x"
  When  qualified reads it
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a server with no share isn't qualified</summary>

```gherkin
@test @proved @spotServerOnly
Scenario: a server with no share isn't qualified
  Given the Windows path "\\\\server"
  When  qualified reads it
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: a server with no share is qualified</summary>

```gherkin
@test @refuted @refuteServerOnly
Scenario: refuted: a server with no share is qualified
  Given the Windows path "\\\\server"
  When  qualified reads it
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a server whose share is empty isn't qualified</summary>

```gherkin
@test @proved @spotShareEmpty
Scenario: a server whose share is empty isn't qualified
  Given the Windows path "//server//x"
  When  qualified reads it
  Then  it answers false
```

</details>

<details>
<summary>Scenario: POSIX PATH keeps only folders that start with /, in order, and doesn't trim them</summary>

```gherkin
@test @proved @spotPosixFolders
Scenario: POSIX PATH keeps only folders that start with /, in order, and doesn't trim them
  Given the POSIX PATH "/usr/bin::.:rel:/opt/a b "
  When  the PATH rule reads its folders a program may come from
  Then  they are ["/usr/bin", "/opt/a b "]
```

</details>

<details>
<summary>Scenario: refuted: a POSIX PATH's relative entry is taken</summary>

```gherkin
@test @refuted @refutePosixFolders
Scenario: refuted: a POSIX PATH's relative entry is taken
  Given the POSIX PATH "/usr/bin::.:rel:/opt/a b "
  When  the PATH rule reads its folders a program may come from
  Then  they are ["/usr/bin", ".", "/opt/a b "]
```

</details>

<details>
<summary>Scenario: a POSIX PATH that ends in : has an empty folder last</summary>

```gherkin
@test @proved @spotPosixTrailingColon
Scenario: a POSIX PATH that ends in : has an empty folder last
  Given the POSIX PATH "a:"
  When  posixPathFolders splits it
  Then  its folders are ["a", ""]
```

</details>

<details>
<summary>Scenario: on Windows, a PATH folder counts only when it names its drive or share, whatever case PATH's name has and with ; inside quotes</summary>

```gherkin
@integration @passed
Scenario: on Windows, a PATH folder counts only when it names its drive or share, whatever case PATH's name has and with ; inside quotes
  Given a Windows PATH with drive, quoted, drive-relative, relative, drive-current, share and empty entries, named Path or PATH
  When  absolutePathFolders reads it for win32, and a POSIX PATH for linux
  Then  it keeps only the drive and share folders, the quoted one whole, and the POSIX folders that start with /, in order
```

</details>

<details>
<summary>Scenario: the PATH rule agrees with its contracts on generated PATHs, with characters outside the BMP and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the PATH rule agrees with its contracts on generated PATHs, with characters outside the BMP and lone surrogates
  Given 2,000 generated PATHs of drives, shares, separators, quotes, semicolons, colons, trim spaces, astral characters and lone surrogates
  When  windowsPathFolders, qualified and absolutePathFolders read each, for win32 and for linux
  Then  each answers as its contract says, read on JavaScript strings, and a million separators read in a loop
```

</details>

<details>
<summary>Scenario: trimmed takes off exactly what JavaScript's trim does, for every one of the 65,536 code units at either end</summary>

```gherkin
@integration @passed
Scenario: trimmed takes off exactly what JavaScript's trim does, for every one of the 65,536 code units at either end
  Given each of the 65,536 UTF-16 code units at the start and at the end of a text
  When  trimmed reads it
  Then  it answers as String.prototype.trim does
```

</details>

<details>
<summary>Scenario: a program comes only from PATH's absolute folders: never a relative or empty entry, a file that can't run, or a folder of its name</summary>

```gherkin
@integration @passed
Scenario: a program comes only from PATH's absolute folders: never a relative or empty entry, a file that can't run, or a folder of its name
  Given a PATH of an empty, a ., a relative, a not-executable, a folder-named and two executable entries
  When  programOnPath looks up tool
  Then  it gives the first executable file in an absolute folder, and nothing for a PATH of relative entries or none
```

</details>

<details>
<summary>Scenario: a launch starts a program as its argv names it, except a bare name on Windows, which only PATH's drive or share folders can supply</summary>

```gherkin
@integration @passed
Scenario: a launch starts a program as its argv names it, except a bare name on Windows, which only PATH's drive or share folders can supply
  Given bare names and paths, on win32 and linux
  When  launchFile resolves each
  Then  a bare name on win32 comes only from a drive or share folder, and nothing starts with none
```

</details>

</details>

<details>
<summary>The PATH writer encodes folders as a Windows PATH that reads back as exactly those folders, in their order, when each folder is plain</summary>

```mermaid
flowchart LR
  F["folders: C:\a, D:\x;y"] -->|windowsPathText writes| T["text: C:\a;#quot;D:\x;y#quot;"]
  T -->|the PATH rule reads back| R["folders: C:\a, D:\x;y"]
```

**Caption:** windowsPathText writes C:\a and D:\x;y as one PATH text, putting the folder that holds a semicolon in double quotes, and reading that text back gives the same two folders in the same order.

**Formal spec**

[`path-folders.ts:240-244`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L240-L244)

```typescript
export function windowsPathText(folders: string[]): string {
  // The PATH writer encodes folders as a Windows PATH that reads back as exactly those folders, in their order, when each folder is plain
  //@ ensures forall(k: nat, k < folders.length ==> plainFolder(folders[k])) ==> readWindowsFrom(\result, 0, false, "", []) === folders
  // Note: the encoding itself, so a caller can tell the text it gets.
  //@ ensures \result === windowsText(folders)
```

[`path-folders.ts:262-266`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L262-L266)

```typescript
export function posixPathText(folders: string[]): string {
  // Note: the POSIX side of the PATH writer: every folder, and nothing else, read back in order.
  //@ ensures folders.length > 0 && forall(k: nat, k < folders.length ==> rooted(folders[k]) && folders[k].indexOf(":") < 0) ==> readPosixFrom(\result, 0, "", []) === folders
  // Note: the encoding itself, so a caller can tell the text it gets.
  //@ ensures \result === posixText(folders)
```

[`path-folders.ts:214-216`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L214-L216)

```typescript
export function plainFolder(folder: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
  //@ ensures \result <==> (folder.length > 0 && folder.indexOf("\"") < 0 && !isTrimSpace(folder.slice(0, 1)) && !isTrimSpace(folder.slice(folder.length - 1, folder.length)))
```

[`path-folders.ts:221-223`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L221-L223)

```typescript
export function quotedFolder(folder: string): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
  //@ ensures \result === (folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder)
```

[`path-folders.ts:229-234`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L229-L234)

```typescript
export function windowsText(folders: string[]): string {
  //@ decreases folders.length
  if (folders.length === 0) return "";
  if (folders.length === 1) return quotedFolder(folders[0]!);
  return quotedFolder(folders[0]!) + ";" + windowsText(folders.slice(1));
}
```

[`path-folders.ts:250-255`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L250-L255)

```typescript
export function posixText(folders: string[]): string {
  //@ decreases folders.length
  if (folders.length === 0) return "";
  if (folders.length === 1) return folders[0]!;
  return folders[0] + ":" + posixText(folders.slice(1));
}
```

**Tests**

<details>
<summary>Scenario: the Windows writer quotes a folder with a semicolon and leaves the others as they are</summary>

```gherkin
@test @proved @spotWindowsText
Scenario: the Windows writer quotes a folder with a semicolon and leaves the others as they are
  Given the folders ["C:\\a", "D:\\x;y"]
  When  windowsPathText writes them
  Then  the text is "C:\\a;\"D:\\x;y\""
```

</details>

<details>
<summary>Scenario: what the Windows writer writes reads back as the same folders</summary>

```gherkin
@test @proved @spotWindowsRoundTrip
Scenario: what the Windows writer writes reads back as the same folders
  Given the folders ["C:\\a", "D:\\x;y"]
  When  windowsPathText writes them and the PATH rule reads the text back
  Then  the folders are ["C:\\a", "D:\\x;y"]
```

</details>

<details>
<summary>Scenario: refuted: the Windows writer's text splits a folder with a semicolon</summary>

```gherkin
@test @refuted @refuteWindowsRoundTrip
Scenario: refuted: the Windows writer's text splits a folder with a semicolon
  Given the folders ["C:\\a", "D:\\x;y"]
  When  windowsPathText writes them and the PATH rule reads the text back
  Then  the folders are ["C:\\a", "D:\\x", "y"]
```

</details>

<details>
<summary>Scenario: the POSIX writer joins the folders with :</summary>

```gherkin
@test @proved @spotPosixText
Scenario: the POSIX writer joins the folders with :
  Given the folders ["/a", "/b"]
  When  posixPathText writes them
  Then  the text is "/a:/b"
```

</details>

<details>
<summary>Scenario: what the POSIX writer writes reads back, unfiltered, as the same folders and nothing else</summary>

```gherkin
@test @proved @spotPosixRoundTrip
Scenario: what the POSIX writer writes reads back, unfiltered, as the same folders and nothing else
  Given the folders ["/a", "/b c"]
  When  posixPathText writes them and posixPathFolders splits the text
  Then  the folders are ["/a", "/b c"]
```

</details>

<details>
<summary>Scenario: one folder, so a PATH with no : at all, reads back as that folder</summary>

```gherkin
@test @proved @spotPosixOneFolder
Scenario: one folder, so a PATH with no : at all, reads back as that folder
  Given the folders ["/a"]
  When  posixPathText writes them and posixPathFolders splits the text
  Then  the folders are ["/a"]
```

</details>

<details>
<summary>Scenario: no folders encode to an empty text; a caller with no admissible folder refuses PATH lookup instead</summary>

```gherkin
@test @proved @spotPosixEmpty
Scenario: no folders encode to an empty text; a caller with no admissible folder refuses PATH lookup instead
  Given no folders
  When  posixPathText writes them
  Then  the text is ""
```

</details>

<details>
<summary>Scenario: a child's PATH written from absolute folders reads back as exactly those folders, in their order</summary>

```gherkin
@integration @passed
Scenario: a child's PATH written from absolute folders reads back as exactly those folders, in their order
  Given 1,000 generated lists of drive, share and POSIX folders, with semicolons, spaces inside, astral characters and lone surrogates
  When  windowsPathText and posixPathText write them and the PATH rule reads the text back
  Then  it gives the same folders, in their order, and the POSIX text splits back unfiltered
```

</details>

</details>

<details>
<summary>A started program's PATH reads back as exactly PATH's absolute folders, in their order, whenever there is one</summary>

```mermaid
flowchart LR
  W["C:\a;tools;#quot;D:\x;y#quot;;;"] -->|Windows| W1["C:\a;#quot;D:\x;y#quot;"]
  P["/usr/bin::.:rel:/opt/a"] -->|POSIX| P1["/usr/bin:/opt/a"]
```

**Caption:** Windows reads back the same absolute folders even when none remain. POSIX reads them back when at least one remains, as in [these examples](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/backends/path-folders.ts#L399-L409).

**Formal spec**

[`path-folders.ts:276-283`](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/backends/path-folders.ts#L276-L283)

```typescript
export function absolutePathText(path: string, windows: boolean): string {
  // A started program's PATH reads back as exactly PATH's absolute folders, in their order, whenever there is one
  //@ ensures windows ==> readWindowsFrom(\result, 0, false, "", []) === keptQualified(readWindowsFrom(path, 0, false, "", []))
  //@ ensures !windows && keptRooted(readPosixFrom(path, 0, "", [])).length > 0 ==> readPosixFrom(\result, 0, "", []) === keptRooted(readPosixFrom(path, 0, "", []))
  //@ ensures \result === "" <==> (windows ? keptQualified(readWindowsFrom(path, 0, false, "", [])).length === 0 : keptRooted(readPosixFrom(path, 0, "", [])).length === 0)
  // Note: the text itself, so a caller can tell the text it gets.
  //@ ensures \result === (windows ? windowsText(keptQualified(readWindowsFrom(path, 0, false, "", []))) : posixText(keptRooted(readPosixFrom(path, 0, "", []))))
```

**Tests**

<details>
<summary>Scenario: Windows keeps the quoted semicolon and drops the relative folder</summary>

```gherkin
@test @proved @spotChildPathWindows
Scenario: Windows keeps the quoted semicolon and drops the relative folder
  Given the PATH C:\a;tools;"D:\x;y";;
  When  absolutePathText reads it with windows set to true
  Then  it returns C:\a;"D:\x;y"
```

</details>

<details>
<summary>Scenario: the Windows result cannot keep tools</summary>

```gherkin
@test @refuted @refuteChildPathWindows
Scenario: the Windows result cannot keep tools
  Given the PATH C:\a;tools;"D:\x;y";;
  When  a test claims the Windows result is C:\a;tools;"D:\x;y"
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: POSIX keeps the two absolute folders in order</summary>

```gherkin
@test @proved @spotChildPathPosix
Scenario: POSIX keeps the two absolute folders in order
  Given the PATH /usr/bin::.:rel:/opt/a
  When  absolutePathText reads it with windows set to false
  Then  it returns /usr/bin:/opt/a
```

</details>

<details>
<summary>Scenario: the POSIX result cannot keep the empty entry</summary>

```gherkin
@test @refuted @refuteChildPathPosix
Scenario: the POSIX result cannot keep the empty entry
  Given the PATH /usr/bin::.:rel:/opt/a
  When  a test claims the POSIX result is /usr/bin::/opt/a
  Then  Lean refuses the claim
```

</details>

</details>

<details>
<summary>A started program's PATH is empty, and so left out, exactly when PATH has no absolute folder</summary>

```mermaid
flowchart LR
  W["Windows: .;tools;C:tools"] --> A["absolutePathText"]
  P["POSIX: bin::."] --> A
  A --> E["empty string"]
```

**Caption:** The proof checks the empty string that absolutePathText returns. [programEnvironment](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/program-launch.ts#L141-L149) omits that value, but on Windows [childEnv](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/program-launch.ts#L52-L58) supplies a system folder instead.

**Formal spec**

[`path-folders.ts:276-283`](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/backends/path-folders.ts#L276-L283)

```typescript
export function absolutePathText(path: string, windows: boolean): string {
  //@ ensures windows ==> readWindowsFrom(\result, 0, false, "", []) === keptQualified(readWindowsFrom(path, 0, false, "", []))
  //@ ensures !windows && keptRooted(readPosixFrom(path, 0, "", [])).length > 0 ==> readPosixFrom(\result, 0, "", []) === keptRooted(readPosixFrom(path, 0, "", []))
  // A started program's PATH is empty, and so left out, exactly when PATH has no absolute folder
  //@ ensures \result === "" <==> (windows ? keptQualified(readWindowsFrom(path, 0, false, "", [])).length === 0 : keptRooted(readPosixFrom(path, 0, "", [])).length === 0)
  // Note: the text itself, so a caller can tell the text it gets.
  //@ ensures \result === (windows ? windowsText(keptQualified(readWindowsFrom(path, 0, false, "", []))) : posixText(keptRooted(readPosixFrom(path, 0, "", []))))
```

**Tests**

<details>
<summary>Scenario: neither PATH contains an absolute folder</summary>

```gherkin
@test @proved @spotChildPathNone
Scenario: neither PATH contains an absolute folder
  Given the Windows PATH .;tools;C:tools and the POSIX PATH bin::.
  When  the test joins the two absolutePathText results without a separator
  Then  the combined text is ""
```

</details>

<details>
<summary>Scenario: the combined result cannot keep the relative POSIX path</summary>

```gherkin
@test @refuted @refuteChildPathNone
Scenario: the combined result cannot keep the relative POSIX path
  Given the Windows PATH .;tools;C:tools and the POSIX PATH bin::.
  When  a test claims the two absolutePathText results joined without a separator give bin::.
  Then  Lean refuses the claim
```

</details>

</details>

<details>
<summary>The session rule puts the pinned Verus folder first when installed, then the lsc launcher folder when lsc passed its checks, then pdd-kit's bin folder, and adds no other folder to PATH</summary>

```mermaid
flowchart LR
  A["Verus in /home/me/.pdd-kit/tools/verus, lsc checked"] -->|sessionFolders| A1["/home/me/.pdd-kit/tools/verus, /opt/pdd-kit/bin/pinned-lsc, /opt/pdd-kit/bin"]
  B["Verus installed, lsc not checked"] -->|sessionFolders| B1["/home/me/.pdd-kit/tools/verus, /opt/pdd-kit/bin"]
  C["no pinned Verus, lsc checked"] -->|sessionFolders| C1["/opt/pdd-kit/bin/pinned-lsc, /opt/pdd-kit/bin"]
  D["neither, /work/repo and /work/repo/bin passed in"] -->|sessionFolders| D1["/opt/pdd-kit/bin alone"]
```

**Caption:** A session's PATH starts with the pinned Verus in /home/me/.pdd-kit/tools/verus when it is installed, then the lsc launcher folder /opt/pdd-kit/bin/pinned-lsc when lsc passed its checks, then /opt/pdd-kit/bin; a folder passed for a tool that isn't there, such as /work/repo, never reaches it. Value domain: no numbers; the rules pass strings through unchanged and compare one with "", so the proof's Unicode-character strings and Node's UTF-16 agree on every well-formed string, astral characters included. Strings with a lone surrogate have no Lean value; packages/core/test/session-rules-domain.test.ts checks the contract on them in Node. The committed test: [`session-rules-domain.test.ts:1-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/session-rules-domain.test.ts#L1-L41).

**Formal spec**

[`session-rules.ts:7-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session-rules.ts#L7-L12)

```typescript
export function sessionFolders(hasVerus: boolean, verusFolder: string, hasLsc: boolean, lscFolder: string, binFolder: string): string[] {
  // The session rule puts the pinned Verus folder first when installed, then the lsc launcher folder when lsc passed its checks, then pdd-kit's bin folder, and adds no other folder to PATH
  //@ ensures (hasVerus && hasLsc) ==> (\result.length === 3 && \result[0] === verusFolder && \result[1] === lscFolder && \result[2] === binFolder)
  //@ ensures (hasVerus && !hasLsc) ==> (\result.length === 2 && \result[0] === verusFolder && \result[1] === binFolder)
  //@ ensures (!hasVerus && hasLsc) ==> (\result.length === 2 && \result[0] === lscFolder && \result[1] === binFolder)
  //@ ensures (!hasVerus && !hasLsc) ==> (\result.length === 1 && \result[0] === binFolder)
```

**Tests**

<details>
<summary>Scenario: the pinned Verus comes first, then pdd-kit's bin folder</summary>

```gherkin
@test @proved @spotVerusThenBin
Scenario: the pinned Verus comes first, then pdd-kit's bin folder
  Given the pinned Verus is installed in /home/me/.pdd-kit/tools/verus
  And   lsc didn't pass its checks
  And   pdd-kit's bin folder is /opt/pdd-kit/bin
  When  the session rule lists its folders
  Then  they are /home/me/.pdd-kit/tools/verus, then /opt/pdd-kit/bin, and no other
```

</details>

<details>
<summary>Scenario: without the pinned Verus or a checked lsc, only pdd-kit's bin folder</summary>

```gherkin
@test @proved @spotBinOnly
Scenario: without the pinned Verus or a checked lsc, only pdd-kit's bin folder
  Given the pinned Verus isn't installed and lsc didn't pass its checks
  When  the session rule lists its folders
  Then  they are /opt/pdd-kit/bin alone
```

</details>

<details>
<summary>Scenario: a folder given without Verus or a checked lsc, such as the session's own, never reaches PATH</summary>

```gherkin
@test @proved @spotFolderWithoutVerusDropped
Scenario: a folder given without Verus or a checked lsc, such as the session's own, never reaches PATH
  Given the pinned Verus isn't installed and lsc didn't pass its checks
  And   /work/repo is passed in Verus's place and /work/repo/bin in the lsc launcher folder's
  When  the session rule lists its folders
  Then  they are /opt/pdd-kit/bin alone
```

</details>

<details>
<summary>Scenario: the pinned Verus, then the lsc launcher folder, then pdd-kit's bin folder</summary>

```gherkin
@test @proved @spotVerusThenLscThenBin
Scenario: the pinned Verus, then the lsc launcher folder, then pdd-kit's bin folder
  Given the pinned Verus is installed in /home/me/.pdd-kit/tools/verus
  And   lsc passed its checks, with its launcher folder /opt/pdd-kit/bin/pinned-lsc
  When  the session rule lists its folders
  Then  they are /home/me/.pdd-kit/tools/verus, /opt/pdd-kit/bin/pinned-lsc, then /opt/pdd-kit/bin
```

</details>

<details>
<summary>Scenario: without the pinned Verus, the lsc launcher folder comes first, then pdd-kit's bin folder</summary>

```gherkin
@test @proved @spotLscThenBin
Scenario: without the pinned Verus, the lsc launcher folder comes first, then pdd-kit's bin folder
  Given the pinned Verus isn't installed, with /work/repo passed in its place
  And   lsc passed its checks, with its launcher folder /opt/pdd-kit/bin/pinned-lsc
  When  the session rule lists its folders
  Then  they are /opt/pdd-kit/bin/pinned-lsc, then /opt/pdd-kit/bin
```

</details>

<details>
<summary>Scenario: pdd-kit's bin folder before the pinned Verus</summary>

```gherkin
@test @refuted @refuteBinBeforeVerus
Scenario: pdd-kit's bin folder before the pinned Verus
  Given the pinned Verus is installed
  When  the session rule lists its folders
  Then  Lean can't prove the first one is /opt/pdd-kit/bin
```

</details>

<details>
<summary>Scenario: a second folder without the pinned Verus or a checked lsc</summary>

```gherkin
@test @refuted @refuteVerusFolderWithoutVerus
Scenario: a second folder without the pinned Verus or a checked lsc
  Given the pinned Verus isn't installed and lsc didn't pass its checks
  When  the session rule lists its folders
  Then  Lean can't prove there are two
```

</details>

<details>
<summary>Scenario: a third folder without a checked lsc</summary>

```gherkin
@test @refuted @refuteThirdFolder
Scenario: a third folder without a checked lsc
  Given the pinned Verus is installed and lsc didn't pass its checks
  When  the session rule lists its folders
  Then  Lean can't prove there are three
```

</details>

<details>
<summary>Scenario: the lsc launcher folder before the pinned Verus</summary>

```gherkin
@test @refuted @refuteLscBeforeVerus
Scenario: the lsc launcher folder before the pinned Verus
  Given the pinned Verus is installed and lsc passed its checks
  When  the session rule lists its folders
  Then  Lean can't prove the first one is /opt/pdd-kit/bin/pinned-lsc
```

</details>

<details>
<summary>Scenario: an lsc folder without a checked lsc</summary>

```gherkin
@test @refuted @refuteLscFolderWithoutLsc
Scenario: an lsc folder without a checked lsc
  Given lsc didn't pass its checks and /work/repo/bin is passed as its launcher folder
  When  the session rule lists its folders
  Then  Lean can't prove there are two
```

</details>

<details>
<summary>Scenario: a fourth folder</summary>

```gherkin
@test @refuted @refuteFourthFolder
Scenario: a fourth folder
  Given the pinned Verus is installed and lsc passed its checks
  When  the session rule lists its folders
  Then  Lean can't prove there are four
```

</details>

</details>

<details>
<summary>The session rule names the pinned Verus's Z3 in VERUS_Z3_PATH only when Verus is installed, that Z3 exists, and VERUS_Z3_PATH is unset or empty</summary>

```mermaid
flowchart LR
  A["Verus installed, /v/z3 exists, VERUS_Z3_PATH unset or empty"] -->|verusZ3Setting| A1["VERUS_Z3_PATH = /v/z3"]
  B["VERUS_Z3_PATH = /usr/bin/z3"] -->|verusZ3Setting| B1["left alone, /usr/bin/z3 stays"]
  C["Verus installed, /v/z3 missing"] -->|verusZ3Setting| C1["left alone"]
  D["no pinned Verus"] -->|verusZ3Setting| D1["left alone"]
```

**Caption:** A session names /v/z3 in VERUS_Z3_PATH only when the pinned Verus is installed, /v/z3 exists and the variable is unset or empty; a VERUS_Z3_PATH of /usr/bin/z3, a missing /v/z3 or no pinned Verus leaves the variable alone. Value domain: no numbers; the rules pass strings through unchanged and compare one with "", so the proof's Unicode-character strings and Node's UTF-16 agree on every well-formed string, astral characters included. Strings with a lone surrogate have no Lean value; packages/core/test/session-rules-domain.test.ts checks the contract on them in Node. The committed test: [`session-rules-domain.test.ts:1-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/session-rules-domain.test.ts#L1-L41).

**Formal spec**

[`session-rules.ts:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session-rules.ts#L23-L26)

```typescript
export function verusZ3Setting(hasVerus: boolean, z3Exists: boolean, current: string, z3: string): string {
  // The session rule names the pinned Verus's Z3 in VERUS_Z3_PATH only when Verus is installed, that Z3 exists, and VERUS_Z3_PATH is unset or empty
  //@ ensures (hasVerus && z3Exists && current === "") ==> \result === z3
  //@ ensures !(hasVerus && z3Exists && current === "") ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: Verus installed, its Z3 there, VERUS_Z3_PATH empty</summary>

```gherkin
@test @proved @spotZ3Named
Scenario: Verus installed, its Z3 there, VERUS_Z3_PATH empty
  Given the pinned Verus is installed and /v/z3 exists
  And   VERUS_Z3_PATH is empty
  When  the session rule chooses VERUS_Z3_PATH
  Then  it is /v/z3
```

</details>

<details>
<summary>Scenario: a VERUS_Z3_PATH the shell sets is left alone</summary>

```gherkin
@test @proved @spotZ3KeepsExisting
Scenario: a VERUS_Z3_PATH the shell sets is left alone
  Given the pinned Verus is installed and /v/z3 exists
  And   VERUS_Z3_PATH is /usr/bin/z3
  When  the session rule chooses VERUS_Z3_PATH
  Then  it leaves it alone
```

</details>

<details>
<summary>Scenario: a Z3 that isn't there is never named</summary>

```gherkin
@test @proved @spotZ3Missing
Scenario: a Z3 that isn't there is never named
  Given the pinned Verus is installed but /v/z3 doesn't exist
  When  the session rule chooses VERUS_Z3_PATH
  Then  it leaves it alone
```

</details>

<details>
<summary>Scenario: without the pinned Verus, no Z3 is named</summary>

```gherkin
@test @proved @spotZ3WithoutVerus
Scenario: without the pinned Verus, no Z3 is named
  Given the pinned Verus isn't installed
  When  the session rule chooses VERUS_Z3_PATH
  Then  it leaves it alone
```

</details>

<details>
<summary>Scenario: the shell's Z3 overridden</summary>

```gherkin
@test @refuted @refuteExistingZ3Overridden
Scenario: the shell's Z3 overridden
  Given VERUS_Z3_PATH is /usr/bin/z3
  When  the session rule chooses VERUS_Z3_PATH
  Then  Lean can't prove it is /v/z3
```

</details>

<details>
<summary>Scenario: a missing Z3 named</summary>

```gherkin
@test @refuted @refuteMissingZ3Named
Scenario: a missing Z3 named
  Given /v/z3 doesn't exist
  When  the session rule chooses VERUS_Z3_PATH
  Then  Lean can't prove it is /v/z3
```

</details>

<details>
<summary>Scenario: a Z3 named without the pinned Verus</summary>

```gherkin
@test @refuted @refuteZ3WithoutVerus
Scenario: a Z3 named without the pinned Verus
  Given the pinned Verus isn't installed
  When  the session rule chooses VERUS_Z3_PATH
  Then  Lean can't prove it is /v/z3
```

</details>

<details>
<summary>Scenario: the Z3 left unnamed when every condition holds</summary>

```gherkin
@test @refuted @refuteZ3LeftUnnamed
Scenario: the Z3 left unnamed when every condition holds
  Given the pinned Verus is installed, /v/z3 exists and VERUS_Z3_PATH is empty
  When  the session rule chooses VERUS_Z3_PATH
  Then  Lean can't prove it leaves it alone
```

</details>

</details>

<details>
<summary>pdd-kit derives no PATH folder from the session's folder: the folders it adds are the configured tools folder's Verus, ~/.local/verus's, and the package's own lsc launcher and bin folders</summary>

```mermaid
flowchart LR
  R["session folder /work/repo, holding its own .verus"] -.->|no folder derived| P["the session's PATH"]
  T["tools folder ~/.pdd-kit/tools: the pinned Verus"] --> P
  B["the package's own bin folder"] --> P
  P --> O["the pinned Verus, then the bin folder, then /usr/bin and /bin"]
```

**Caption:** A session in /work/repo, whose project holds its own .verus, gets the pinned Verus from pdd-kit's tools folder and the package's own bin folder, then the shell's /usr/bin and /bin; no folder on its PATH is derived from /work/repo.

**Tests**

<details>
<summary>Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release</summary>

```gherkin
@integration @passed
Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release
  Given a session in a worktree whose project holds its own Verus
  When  sessionEnvironment lists the session's folders
  Then  only the pinned Verus from pdd-kit's tools folder or ~/.local/verus, then pdd-kit's bin folder, are on it
```

</details>

<details>
<summary>Scenario: the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote</summary>

```gherkin
@integration @passed
Scenario: the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote
  Given the pinned Verus installed in a tools folder whose name holds a space and a quote
  When  sh sources pdd-kit tool env's lines over PATH /usr/bin:/bin
  Then  PATH is the Verus folder, pdd-kit's bin folder, /usr/bin and /bin
  And   VERUS_Z3_PATH is the Verus folder's Z3
```

</details>

<details>
<summary>Scenario: without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs</summary>

```gherkin
@integration @passed
Scenario: without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs
  Given no pinned Verus
  When  pdd-kit tool env writes its sh lines
  Then  the one line puts pdd-kit's bin folder before the shell's PATH
  And   with Verus installed and VERUS_Z3_PATH set, no VERUS_Z3_PATH line is written
```

</details>

<details>
<summary>Scenario: without the pinned Verus, a session reads no VERUS_Z3_PATH from the environment it is given</summary>

```gherkin
@integration @passed
Scenario: without the pinned Verus, a session reads no VERUS_Z3_PATH from the environment it is given
  Given no pinned Verus
  And   an environment whose VERUS_Z3_PATH throws when it is read
  When  sessionEnvironment runs
  Then  it puts only pdd-kit's bin folder first and sets no variable
```

</details>

<details>
<summary>Scenario: each plugin's session-start hook gives the shell exactly the session rule's folders, then the shell's own PATH, and no folder of the session's own</summary>

```gherkin
@integration @passed
Scenario: each plugin's session-start hook gives the shell exactly the session rule's folders, then the shell's own PATH, and no folder of the session's own
  Given each plugin's own copy of session-env.mjs and the real pdd-kit on PATH
  And   an empty tools folder: no pinned Verus and no lsc
  When  sh sources the env file the hook wrote, over PATH /usr/bin:/bin
  Then  PATH is sessionFolders(false, "", false, "", pddKitBinDirectory), then /usr/bin and /bin
  And   the session's folder isn't on it
```

</details>

</details>

<details>
<summary>Every word shellQuote writes is one sh argument that the shell reads back as exactly that word</summary>

```mermaid
flowchart LR
  W["word"] --> P{"plain: not empty, every character a letter, digit or _@%+=:,./-"}
  P -- yes --> S["the word itself"]
  P -- "no: 'a b', '', it's" --> Q["shQuote's word: ' body '"]
  S --> R["readArgument: the word"]
  Q --> R
```

**Caption:** Every word shellQuote writes, plain or quoted, is read by the shell as exactly that word. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:89-94`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L89-L94)

```typescript
export function shellQuoteWord(word: string, quoted: string): string {
  //@ requires quoted === "'" + quotedBody(word, word.length) + "'"
  // Every word shellQuote writes is one sh argument that the shell reads back as exactly that word
  //@ ensures readArgument(\result).ok && readArgument(\result).text === word
  // Note: which of the two it writes.
  //@ ensures \result === (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))) ? word : quoted)
```

**Tests**

<details>
<summary>Scenario: a plain word goes unquoted.</summary>

```gherkin
@test @proved @spotPlainWordStays
Scenario: a plain word goes unquoted.
  Given the plain word Z_9@%+=:,./- and shQuote's word for it
  When  shellQuote writes it
  Then  it is the word itself
```

</details>

<details>
<summary>Scenario: a word with a space is quoted.</summary>

```gherkin
@test @proved @spotSpaceQuoted
Scenario: a word with a space is quoted.
  Given the word "a b" and shQuote's word for it
  When  shellQuote writes it
  Then  it is the quoted 'a b'
```

</details>

<details>
<summary>Scenario: the empty word is quoted.</summary>

```gherkin
@test @proved @spotEmptyQuoted
Scenario: the empty word is quoted.
  Given the empty word
  When  shellQuote writes it
  Then  it is ''
```

</details>

<details>
<summary>Scenario: a word with a quote reads back through the shell.</summary>

```gherkin
@test @proved @spotQuoteReadsBack
Scenario: a word with a quote reads back through the shell.
  Given the word it's, quoted as 'it'\''s'
  When  a shell reads shellQuote's word back
  Then  it reads it's
```

</details>

<details>
<summary>Scenario: a shell reads an unquoted $ as an expansion, not as the word.</summary>

```gherkin
@test @proved @spotDollarExpands
Scenario: a shell reads an unquoted $ as an expansion, not as the word.
  Given the unquoted argument $x
  When  a shell reads it
  Then  it doesn't read it as a word
```

</details>

<details>
<summary>Scenario: empty_unquoted</summary>

```gherkin
@test @refuted @refuteEmptyUnquoted
Scenario: empty_unquoted
  Given the empty word
  When  shellQuote writes it
  Then  it is empty, which it can't be
```

</details>

<details>
<summary>Scenario: shellQuote leaves a word as the regular expression did, and every word it writes reads back as itself, on 120,000 generated words</summary>

```gherkin
@integration @passed
Scenario: shellQuote leaves a word as the regular expression did, and every word it writes reads back as itself, on 120,000 generated words
  Given 120,000 generated words, astral characters and lone surrogates among them
  When  shellQuote writes each and readArgument reads it in Node
  Then  it is plain exactly as before, and reads back as the word
```

</details>

<details>
<summary>Scenario: each POSIX shell reads every word shellQuote writes, as an argument, back as exactly that word</summary>

```gherkin
@integration @passed
Scenario: each POSIX shell reads every word shellQuote writes, as an argument, back as exactly that word
  Given words of up to three pieces of shell syntax, letters and non-ASCII text
  When  sh, dash and bash read each word shellQuote writes
  Then  each prints the word
```

</details>

</details>

<details>
<summary>A word goes unquoted only when it is not empty and every character of it is a letter, a digit or one of _@%+=:,./-</summary>

```mermaid
flowchart LR
  A["a-b.c"] --> Y[plain]
  B["$x"] --> N[quoted]
  C["~"] --> N
  D["empty"] --> N
```

**Caption:** Only a non-empty word of plain characters goes unquoted. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:69-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L69-L72)

```typescript
export function isPlainWord(word: string): boolean {
  //@ type i nat
  // A word goes unquoted only when it is not empty and every character of it is a letter, a digit or one of _@%+=:,./-
  //@ ensures \result <==> (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))))
```

**Tests**

<details>
<summary>Scenario: a $ is not plain.</summary>

```gherkin
@test @proved @spotDollarNotPlain
Scenario: a $ is not plain.
  Given the word $x
  When  the plain-word rule reads it
  Then  it is not plain
```

</details>

<details>
<summary>Scenario: a ~ is not plain.</summary>

```gherkin
@test @proved @spotTildeNotPlain
Scenario: a ~ is not plain.
  Given the word ~
  When  the plain-word rule reads it
  Then  it is not plain
```

</details>

<details>
<summary>Scenario: dollar_plain</summary>

```gherkin
@test @refuted @refuteDollarPlain
Scenario: dollar_plain
  Given the word $x
  When  the plain-word rule reads it
  Then  it is plain, which it can't be
```

</details>

</details>

<details>
<summary>The reader gives each character a POSIX shell reads as syntax in a command its action, and reads every other character as part of a word</summary>

```mermaid
flowchart LR
  C["character in a command"] --> Q["' #quot; \\ ` $: quote, escape, backtick, expansion"]
  C --> H["# at a word's start: comment"]
  C --> E["blank: word end; newline ; & |: command end; ( ): subshell"]
  C --> R["<< here-document; < >: redirection; >& >> >| <>: one operator"]
  C --> G["* ? [ ~: glob"]
  C --> L["anything else: literal"]
```

**Caption:** Each character the shell reads as syntax gets its action; every other one is part of the word. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:110-112`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L110-L112)

```typescript
export function commandAction(c: string, next: string, started: boolean): string {
  // The reader gives each character a POSIX shell reads as syntax in a command its action, and reads every other character as part of a word
  //@ ensures \result === (c === "'" ? "single-quote" : c === "\"" ? "double-quote" : c === "\\" ? "escape" : c === "`" ? "backtick" : c === "$" ? "expansion" : c === "#" && !started ? "comment" : c === " " || c === "\t" ? "word-end" : c === "\n" || c === ";" || c === "&" || c === "|" ? "command-end" : c === "(" ? "subshell" : c === ")" ? "subshell-end" : c === "<" && next === "<" ? "here-document" : (c === "<" || c === ">") && (next === "&" || next === ">" || next === "|") ? "redirection-pair" : c === "<" || c === ">" ? "redirection" : c === "*" || c === "?" || c === "[" || c === "~" ? "glob" : "literal")
```

**Tests**

<details>
<summary>Scenario: a quote starts a quoted part of a word.</summary>

```gherkin
@test @proved @spotSingleQuote
Scenario: a quote starts a quoted part of a word.
  Given a ' in a command
  When  the reader reads it
  Then  it starts a single-quoted part
```

</details>

<details>
<summary>Scenario: a # where a word starts begins a comment.</summary>

```gherkin
@test @proved @spotHashStartsComment
Scenario: a # where a word starts begins a comment.
  Given a # where no word has started
  When  the reader reads it
  Then  it starts a comment
```

</details>

<details>
<summary>Scenario: a # inside a word is part of it.</summary>

```gherkin
@test @proved @spotHashInWord
Scenario: a # inside a word is part of it.
  Given a # inside a word
  When  the reader reads it
  Then  it is part of the word
```

</details>

<details>
<summary>Scenario: a ; ends the command.</summary>

```gherkin
@test @proved @spotSemicolonEndsCommand
Scenario: a ; ends the command.
  Given a ; in a command
  When  the reader reads it
  Then  it ends the command
```

</details>

<details>
<summary>Scenario: << is a here-document.</summary>

```gherkin
@test @proved @spotHereDocument
Scenario: << is a here-document.
  Given << in a command
  When  the reader reads it
  Then  it is a here-document, which sh refuses
```

</details>

<details>
<summary>Scenario: >& is one redirection operator.</summary>

```gherkin
@test @proved @spotRedirectionPair
Scenario: >& is one redirection operator.
  Given >& in a command
  When  the reader reads it
  Then  it is one redirection operator
```

</details>

<details>
<summary>Scenario: > alone is a redirection.</summary>

```gherkin
@test @proved @spotRedirection
Scenario: > alone is a redirection.
  Given a > at the end of a command
  When  the reader reads it
  Then  it is a redirection
```

</details>

<details>
<summary>Scenario: a ~ can expand the word.</summary>

```gherkin
@test @proved @spotTildeGlob
Scenario: a ~ can expand the word.
  Given a ~ in a command
  When  the reader reads it
  Then  it is a glob, which can expand the word
```

</details>

<details>
<summary>Scenario: hash_in_word_comment</summary>

```gherkin
@test @refuted @refuteHashInWordComment
Scenario: hash_in_word_comment
  Given a # inside a word
  When  the reader reads it
  Then  it starts a comment, which it can't
```

</details>

<details>
<summary>Scenario: tilde_literal</summary>

```gherkin
@test @refuted @refuteTildeLiteral
Scenario: tilde_literal
  Given a ~ in a command
  When  the reader reads it
  Then  it is literal, which it can't be
```

</details>

<details>
<summary>Scenario: each character of a command, with each character after it or none, gets the action readCommand gave it</summary>

```gherkin
@integration @passed
Scenario: each character of a command, with each character after it or none, gets the action readCommand gave it
  Given 138 characters, each with every next character or none, at a word's start or not
  When  the rule and readCommand's earlier branches read each
  Then  they give the same action
```

</details>

</details>

<details>
<summary>A backslash before a newline is refused wherever the shell removes it, everywhere but inside single quotes, in a comment or right after another backslash</summary>

```mermaid
flowchart LR
  B["backslash before a newline"] --> F{frame}
  F -- "single quotes, comment, after a backslash" --> T["text"]
  F -- "anywhere else" --> X["refused"]
```

**Caption:** A line continuation is refused wherever the shell would join the lines. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:134-136`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L134-L136)

```typescript
export function continuationRefused(c: string, next: string, frame: string): boolean {
  // A backslash before a newline is refused wherever the shell removes it, everywhere but inside single quotes, in a comment or right after another backslash
  //@ ensures \result <==> (c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape")
```

**Tests**

<details>
<summary>Scenario: a line continuation inside double quotes is refused.</summary>

```gherkin
@test @proved @spotContinuationInDouble
Scenario: a line continuation inside double quotes is refused.
  Given a backslash and a newline inside double quotes
  When  the reader reads them
  Then  the line continuation is refused
```

</details>

<details>
<summary>Scenario: inside single quotes a backslash and a newline are text.</summary>

```gherkin
@test @proved @spotContinuationInSingle
Scenario: inside single quotes a backslash and a newline are text.
  Given a backslash and a newline inside single quotes
  When  the reader reads them
  Then  they are text, not refused
```

</details>

<details>
<summary>Scenario: continuation_in_double_quotes_kept</summary>

```gherkin
@test @refuted @refuteContinuationInDoubleKept
Scenario: continuation_in_double_quotes_kept
  Given a backslash and a newline inside double quotes
  When  the reader reads them
  Then  they are kept, which they can't be
```

</details>

<details>
<summary>Scenario: a line continuation is refused exactly where read() refused it</summary>

```gherkin
@integration @passed
Scenario: a line continuation is refused exactly where read() refused it
  Given 138 characters, each with every next character or none, in each of the eight frames
  When  the rule and read()'s earlier test decide
  Then  they agree
```

</details>

</details>

<details>
<summary>A value lands only where the shell reads a word, never right after a lone $, and one that starts with - only after a literal character or a -- that ended the options</summary>

```mermaid
flowchart TD
  V["value"] --> W{"in a command, not right after a lone $?"}
  W -- no --> N["not a word: refused"]
  W -- yes --> D{"starts with -, no literal before it in the word, and no -- ended the options (or it is a redirection's operand)?"}
  D -- yes --> O["option: refused"]
  D -- no --> K["word"]
```

**Caption:** A value lands only as a word, and a value that starts with - only where no program reads it as an option. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:147-151`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L147-L151)

```typescript
export function insertionVerdict(wordFrame: boolean, afterLoneDollar: boolean, dash: boolean, literal: number, optionsEnded: boolean, redirect: boolean): string {
  // A value lands only where the shell reads a word, never right after a lone $, and one that starts with - only after a literal character or a -- that ended the options
  //@ ensures \result === "not-a-word" <==> (!wordFrame || afterLoneDollar)
  //@ ensures \result === "option" <==> (wordFrame && !afterLoneDollar && dash && literal === 0 && !(optionsEnded && !redirect))
  //@ ensures \result === "word" || \result === "not-a-word" || \result === "option"
```

**Tests**

<details>
<summary>Scenario: a value lands where a word starts.</summary>

```gherkin
@test @proved @spotValueInWord
Scenario: a value lands where a word starts.
  Given a value where a word starts in a command
  When  sh inserts it
  Then  it lands as a word
```

</details>

<details>
<summary>Scenario: a value inside quotes is not a word.</summary>

```gherkin
@test @proved @spotValueInQuotes
Scenario: a value inside quotes is not a word.
  Given a value inside quotes
  When  sh inserts it
  Then  it is not a word, and sh refuses it
```

</details>

<details>
<summary>Scenario: a value right after a lone $ is not a word.</summary>

```gherkin
@test @proved @spotValueAfterLoneDollar
Scenario: a value right after a lone $ is not a word.
  Given a value right after a lone $
  When  sh inserts it
  Then  it is not a word, and sh refuses it
```

</details>

<details>
<summary>Scenario: a value that starts with - where a word starts is refused.</summary>

```gherkin
@test @proved @spotDashStartsWord
Scenario: a value that starts with - where a word starts is refused.
  Given a value that starts with - where a word starts
  When  sh inserts it
  Then  it would be an option, and sh refuses it
```

</details>

<details>
<summary>Scenario: after a --, a - value is a word.</summary>

```gherkin
@test @proved @spotDashAfterOptionsEnd
Scenario: after a --, a - value is a word.
  Given a value that starts with - after a -- ended the options
  When  sh inserts it
  Then  it lands as a word
```

</details>

<details>
<summary>Scenario: a - value as a redirection's operand is still refused.</summary>

```gherkin
@test @proved @spotDashAsRedirectionOperand
Scenario: a - value as a redirection's operand is still refused.
  Given a value that starts with - as a redirection's operand, after a --
  When  sh inserts it
  Then  it is still refused as an option
```

</details>

<details>
<summary>Scenario: after a literal character, a - value is inside the word.</summary>

```gherkin
@test @proved @spotDashAfterLiteral
Scenario: after a literal character, a - value is inside the word.
  Given a value that starts with - after a literal character of the word
  When  sh inserts it
  Then  it lands inside the word
```

</details>

<details>
<summary>Scenario: dash_starts_word</summary>

```gherkin
@test @refuted @refuteDashStartsWord
Scenario: dash_starts_word
  Given a value that starts with - where a word starts
  When  sh inserts it
  Then  it lands as a word, which it can't
```

</details>

<details>
<summary>Scenario: an insertion and the end of a word decide as check() and endWord() did</summary>

```gherkin
@integration @passed
Scenario: an insertion and the end of a word decide as check() and endWord() did
  Given every combination of an insertion's facts, and words such as --, a--b and \--
  When  the rules and the earlier check() and endWord() decide
  Then  they agree
```

</details>

<details>
<summary>Scenario: a value that starts with - is refused where it starts a word, unless a -- word came before it in the same command; sh.path writes ./ before it, and sh.arg passes a flag on</summary>

```gherkin
@integration @passed
Scenario: a value that starts with - is refused where it starts a word, unless a -- word came before it in the same command; sh.path writes ./ before it, and sh.arg passes a flag on
  Given sh templates with - values, -- words, redirections, expansions and globs
  When  sh builds each
  Then  each - value is refused or kept as the test lists
```

</details>

</details>

<details>
<summary>A word ends a command's options only when it is an unquoted -- that is not a redirection's operand, and options that ended stay ended</summary>

```mermaid
flowchart LR
  A["unquoted --, not a redirection's operand"] --> E["options ended"]
  B["quoted --, a--b, > --"] --> S["unchanged"]
  E --> K["stay ended until the command ends"]
```

**Caption:** Only an unquoted -- word ends a command's options. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:161-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L161-L163)

```typescript
export function optionsEndAfter(word: string, quoted: boolean, redirect: boolean, optionsEnded: boolean): boolean {
  // A word ends a command's options only when it is an unquoted -- that is not a redirection's operand, and options that ended stay ended
  //@ ensures \result <==> (optionsEnded || (!redirect && !quoted && word === "--"))
```

**Tests**

<details>
<summary>Scenario: an unquoted -- ends the options.</summary>

```gherkin
@test @proved @spotDoubleDashEnds
Scenario: an unquoted -- ends the options.
  Given the unquoted word --
  When  it ends
  Then  the command's options have ended
```

</details>

<details>
<summary>Scenario: a quoted -- ends nothing.</summary>

```gherkin
@test @proved @spotQuotedDoubleDash
Scenario: a quoted -- ends nothing.
  Given a quoted --
  When  it ends
  Then  the options have not ended
```

</details>

<details>
<summary>Scenario: a -- that is a redirection's operand ends nothing.</summary>

```gherkin
@test @proved @spotRedirectionDoubleDash
Scenario: a -- that is a redirection's operand ends nothing.
  Given a -- that is a redirection's operand
  When  it ends
  Then  the options have not ended
```

</details>

<details>
<summary>Scenario: options that ended stay ended.</summary>

```gherkin
@test @proved @spotOptionsStayEnded
Scenario: options that ended stay ended.
  Given options that had ended, and a quoted redirection operand x
  When  it ends
  Then  the options stay ended
```

</details>

<details>
<summary>Scenario: redirection_operand_ends_options</summary>

```gherkin
@test @refuted @refuteRedirectionDoubleDashEnds
Scenario: redirection_operand_ends_options
  Given a -- that is a redirection's operand
  When  it ends
  Then  the options have ended, which they can't
```

</details>

</details>

<details>
<summary>A parameter expansion takes its $, then a name's letters, digits and underscores, or one special or positional character, and nothing more</summary>

```mermaid
flowchart LR
  D["$"] --> N{"next character"}
  N -- "letter or _" --> A["$ and the name: $name is 5"]
  N -- "digit or @*#?$!-" --> B["2: $1, $@"]
  N -- "anything else" --> C["1: a lone $"]
```

**Caption:** A parameter expansion takes exactly its $ and its name or one special character. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:203-207`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L203-L207)

```typescript
export function parameterLength(text: string, i: number): number {
  //@ type i nat
  //@ type j nat
  // A parameter expansion takes its $, then a name's letters, digits and underscores, or one special or positional character, and nothing more
  //@ ensures \result === (isNameStart(text.slice(i + 1, i + 2)) ? nameEnd(text, i + 2) - i : isSpecialParameter(text.slice(i + 1, i + 2)) ? 2 : 1)
```

**Tests**

<details>
<summary>Scenario: $name takes the $ and its name.</summary>

```gherkin
@test @proved @spotNameParameter
Scenario: $name takes the $ and its name.
  Given $name rest
  When  the reader takes the parameter at 0
  Then  it takes 5 characters
```

</details>

<details>
<summary>Scenario: $1x takes the $ and one digit.</summary>

```gherkin
@test @proved @spotPositionalParameter
Scenario: $1x takes the $ and one digit.
  Given $1x
  When  the reader takes the parameter at 0
  Then  it takes 2 characters
```

</details>

<details>
<summary>Scenario: a $ before a space counts one.</summary>

```gherkin
@test @proved @spotLoneDollar
Scenario: a $ before a space counts one.
  Given "$ x"
  When  the reader takes the parameter at 0
  Then  it takes 1 character
```

</details>

<details>
<summary>Scenario: ${ counts one: the brace opens an expansion the reader reads on.</summary>

```gherkin
@test @proved @spotBraceParameter
Scenario: ${ counts one: the brace opens an expansion the reader reads on.
  Given ${x}
  When  the reader takes the parameter at 0
  Then  it takes 1 character, and the brace opens an expansion
```

</details>

<details>
<summary>Scenario: positional_takes_two</summary>

```gherkin
@test @refuted @refutePositionalTakesTwo
Scenario: positional_takes_two
  Given $1x
  When  the reader takes the parameter at 0
  Then  it takes 3 characters, which it can't
```

</details>

<details>
<summary>Scenario: a parameter expansion's length, and sh.path's operand, are as the regular expression and startsWith gave them, on 120,000 generated texts</summary>

```gherkin
@integration @passed
Scenario: a parameter expansion's length, and sh.path's operand, are as the regular expression and startsWith gave them, on 120,000 generated texts
  Given 120,000 generated texts of names, digits, special characters, braces, astral characters and lone surrogates
  When  the rules and the earlier regular expression and startsWith read each
  Then  they agree at every position
```

</details>

</details>

<details>
<summary>A path sh.path writes never starts with -: one that does gets ./ before it, and any other stays as it is</summary>

```mermaid
flowchart LR
  P["path"] --> D{"starts with -?"}
  D -- yes --> A["./-rf"]
  D -- no --> B["the path"]
```

**Caption:** A path sh.path writes never starts with -. Value domain: literal is a count, a whole number of 0 or more. Strings: the reader passes one UTF-16 unit, compared to ASCII characters or looked up in an ASCII string, so a lone surrogate is none of them in Node or Lean; readArgument's round trip is checked in Node on astral characters and lone surrogates.

**Formal spec**

[`shell-line-rules.ts:225-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L225-L228)

```typescript
export function pathOperand(path: string): string {
  // A path sh.path writes never starts with -: one that does gets ./ before it, and any other stays as it is
  //@ ensures \result.slice(0, 1) !== "-"
  //@ ensures \result === (path.slice(0, 1) === "-" ? "./" + path : path)
```

**Tests**

<details>
<summary>Scenario: a path that starts with - gets ./ before it.</summary>

```gherkin
@test @proved @spotDashPath
Scenario: a path that starts with - gets ./ before it.
  Given the path -rf
  When  sh.path writes it
  Then  it is ./-rf
```

</details>

<details>
<summary>Scenario: another path stays as it is.</summary>

```gherkin
@test @proved @spotPlainPath
Scenario: another path stays as it is.
  Given the path "/a b"
  When  sh.path writes it
  Then  it is the path itself
```

</details>

<details>
<summary>Scenario: dash_path_kept</summary>

```gherkin
@test @refuted @refuteDashPathKept
Scenario: dash_path_kept
  Given the path -rf
  When  sh.path writes it
  Then  it is -rf, which it can't be
```

</details>

</details>

<details>
<summary>Every agent session gets the folders sessionEnvironment names first on its PATH, and never a folder of the session's own project</summary>

```mermaid
flowchart LR
    se["sessionEnvironment"] --> atomic["Atomic, Pi: session_start; OpenCode: shell.env"]
    se --> hook["Claude Code, Droid: pdd-kit tool env hook"]
    atomic --> path["PATH: verus, pdd-kit, rest"]
    hook --> path
```

**Caption:** Both kinds of agent take the same folders from the same function.

**Tests**

<details>
<summary>Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release</summary>

```gherkin
@integration @passed
Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release
  Given a project with its own .verus folder
  When  a session starts
  Then  PATH starts with the pinned Verus from the tools folder
```

</details>

<details>
<summary>Scenario: a session's shell finds the pdd-kit command after session start</summary>

```gherkin
@integration @passed
Scenario: a session's shell finds the pdd-kit command after session start
  Given the Pi extension loaded
  When  a session starts and its shell runs pdd-kit
  Then  the command runs
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
