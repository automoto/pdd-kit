Status: draft

# `pdd-kit tool <backend> <tool>` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Runs one proof backend's tool, installing its pinned toolchain first when it is missing.
- **Entrypoints:**
  - `pdd-kit tool <backend> <tool>` → `runTool`, `pinnedInstallLines`, `isSafeGroupId`, `readCText`, `agreeMask`, `agreeStarts`, `agreeReadings`, `commentLines`, `justified`, `problemCount`, `maskText`, `attributeLineFlags`, `fromRelative`, `slashedPrefix`, `char`, `treeText`, `platformName`, `buildFor`, `rowFor`, `platformLabel`, `nullFile`, `statGroupId`, `blockStart`, `anchorIndex`, `siteOrder`, `siteStanding`, `strayComments`, `strayInSource`, `isTrustedText`, `commentOnlyLine`, `quotedEnd`, `channelOf`, `rustFiles`, `entryStep`, `linkStep`, `stepVerdict`, `trustLine`, `configFolders`, `splitOutput`, `readLine`, `issueLine`, `describeReport`, `toolStep`, `planCall`, `verifiedDownloadLines`, `truncationNote`, `stderrExcerpt`, `processFailure`, `isEscapeName`, `isSolverOverride`, `isHarmlessOption`, `optionNames`, `isIndentedLang`, `isFenceLine`, `hasHiddenChar`, `lineOf`, `isFieldName`, `fstarMarks`, `step`, `pick`, `tokenEnd`, `close`, `lineEnd`, `line`, `linkFailure`, `readEntries`, `readSdkLines`, `sdkVersion`, `trimmed`, `withSource`, `withObligation`, `withEvidence`, `withRefusal`, `withUnread`, `withIncomplete`: Runs one proof backend's tool, installing its pinned toolchain first when it is missing.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/tool-cli/run-tool.md) · [Proof strategy](../../../../../research/packages/core/backends/tool-cli/run-tool.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/tool-cli.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md)

**Conditions and security:** Dispatch a known backend and tool with the supplied arguments. Do not run a partially installed tool.

Related operations: [`pdd-kit uninstall`](../../../setup/uninstall/uninstall.md), [`pdd-kit tool backend`](../resolve/backend.md), [`pdd-kit tool <backend> install`](../verifier-archives/install.md), [`pdd-kit tool <backend> source`](../source/source.md), [`pdd-kit tool <backend> mutate`](../spec-quality-tools/mutate.md), [`pdd-kit tool <backend> spec-quality`](../spec-quality-tools/spec-quality.md), [`pdd-kit tool <backend> differential`](../spec-quality-tools/differential.md), [`pdd-kit tool pulse-c trust`](../pulse-c/tools/trust.md), [`pdd-kit tool lemmascript trust`](../lemmascript/tools/trust.md), [`pdd-kit tool verus trust`](../verus/tools/trust.md), [`pdd-kit tool verus report`](../verus/tools/report.md), [`pdd-kit tool tla tlc`](../tla/tools/tlc.md), [`pdd-kit tool tla cfg`](../tla/tools/cfg.md), [`pdd-kit tool lemmascript report`](../lemmascript/tools/report.md), [`pdd-kit tool pulse-csharp trust`](../pulse-csharp/tools/trust.md).

## Decisions

For TLA+, check the configurations directly in the unit beside the owning source. The [folder selector](../../../../../packages/core/src/backends/tla/unit.ts) also accepts the two earlier layouts. The `configFolders` examples below describe those compatibility cases, not where to create a model.

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool <backend> <tool>` → [`runTool`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-cli.ts#L254-L314), [`pinnedInstallLines`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L102-L108), `isSafeGroupId`, `readCText`, `agreeMask`, `agreeStarts`, `agreeReadings`, `commentLines`, `justified`, `problemCount`, `maskText`, `attributeLineFlags`, `fromRelative`, `slashedPrefix`, `char`, `treeText`, `platformName`, `buildFor`, `rowFor`, `platformLabel`, `nullFile`, `statGroupId`, `blockStart`, `anchorIndex`, `siteOrder`, `siteStanding`, `strayComments`, `strayInSource`, `isTrustedText`, `commentOnlyLine`, `quotedEnd`, `channelOf`, `rustFiles`, `entryStep`, `linkStep`, `stepVerdict`, `trustLine`, `configFolders`, `splitOutput`, `readLine`, `issueLine`, `describeReport`, `toolStep`, `planCall`, `verifiedDownloadLines`, `truncationNote`, `stderrExcerpt`, `processFailure`, `isEscapeName`, `isSolverOverride`, `isHarmlessOption`, `optionNames`, `isIndentedLang`, `isFenceLine`, `hasHiddenChar`, `lineOf`, `isFieldName`, `fstarMarks`, `step`, `pick`, `tokenEnd`, `close`, `lineEnd`, `line`, `linkFailure`, `readEntries`, `readSdkLines`, `sdkVersion`, `trimmed`, `withSource`, `withObligation`, `withEvidence`, `withRefusal`, `withUnread`, `withIncomplete`

- **Description:** Runs one proof backend's tool, installing its pinned toolchain first when it is missing.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`pinned-download-rules.ts:102-108`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L102-L108)

```typescript
export function pinnedInstallLines(part: string, file: string, url: string, sha256: string, after: string[]): string[] {
  //@ type k nat
  // A tool download that pdd-kit pins by SHA-256 is unpacked or kept only after its SHA-256 matches the pin
  //@ ensures \result.length === 5 + after.length
  //@ ensures \result[0] === "set -eu"
  //@ ensures forall(k: nat, k < 4 && k < verifiedDownloadLines(part, file, url, sha256).length ==> \result[k + 1] === verifiedDownloadLines(part, file, url, sha256)[k])
  //@ ensures forall(k: nat, k < after.length ==> \result[k + 5] === after[k])
```

[`process-group-rules.ts:7-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group-rules.ts#L7-L10)

```typescript
export function isSafeGroupId(pid: number, ownPid: number, ownGroup: number | undefined): boolean {
  // The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known
  //@ ensures \result ==> (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup))
  //@ ensures (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup)) ==> \result
```

[`c-rules.ts:1376-1389`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1376-L1389)

```typescript
export function readCText(text: string, r: CRead): CMasks {
  //@ type p nat
  //@ type next nat
  // The reading records the line comments and blanks the characters its rules read
  //@ ensures \result.starts.length === readComments(text, r).length
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] === readComments(text, r)[i])
  //@ ensures \result.code === readMask(text, r, false)
  //@ ensures \result.uncommented === readMask(text, r, true)
  // The comments come in the order they start
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.starts.length ==> \result.starts[i] < \result.starts[j]))
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] < text.length)
  // Each comment ends at the newline that ends its line
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(i: nat, i < \result.ends.length ==> \result.ends[i] === lineEndFrom(text, r, readComments(text, r)[i], readComments(text, r)[i]))
```

[`c-rules.ts:1458-1462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1458-L1462)

```typescript
export function agreeMask(text: string, a: string, b: string): string {
  //@ type k nat
  // Where both readings blank a character the agreed text blanks it, and elsewhere it keeps the text's own
  //@ ensures \result.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.slice(i, i + 1) === (a.slice(i, i + 1) === " " && b.slice(i, i + 1) === " " ? " " : text.slice(i, i + 1)))
```

[`c-rules.ts:1488-1499`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1488-L1499)

```typescript
export function agreeStarts(starts: number[], ends: number[], rStarts: number[], rEnds: number[]): CComments {
  //@ type i nat
  //@ type j nat
  //@ requires ends.length === starts.length && rEnds.length === rStarts.length
  //@ requires forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
  //@ requires forall(a: nat, forall(b: nat, a < b && b < rStarts.length ==> rStarts[a] < rStarts[b]))
  // A comment is kept exactly when the other reading records it from the same slash to the same newline, in the order the comments start
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> exists(a: nat, a < starts.length && starts[a] === \result.starts[k] && ends[a] === \result.ends[k]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> exists(b: nat, b < rStarts.length && rStarts[b] === \result.starts[k] && rEnds[b] === \result.ends[k]))
  //@ ensures forall(a: nat, a < starts.length ==> exists(b: nat, b < rStarts.length && rStarts[b] === starts[a] && rEnds[b] === ends[a]) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === starts[a] && \result.ends[k] === ends[a]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
```

[`c-rules.ts:1556-1567`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1556-L1567)

```typescript
export function agreeReadings(text: string): CAgreed {
  //@ type n nat
  // A character is blanked exactly where every reading blanks it, and kept as the text's own elsewhere
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.code.slice(i, i + 1) === (allBlank(text, false, i, 12) ? " " : text.slice(i, i + 1)))
  //@ ensures forall(i: nat, i < text.length ==> \result.uncommented.slice(i, i + 1) === (allBlank(text, true, i, 12) ? " " : text.slice(i, i + 1)))
  // A line comment counts exactly when every reading records it from the same slash to the same newline
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === \result.starts[k] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === \result.ends[k])))
  //@ ensures forall(a: nat, a < readComments(text, readingOf(0)).length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === readComments(text, readingOf(0))[a] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a]))) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === readComments(text, readingOf(0))[a] && \result.ends[k] === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a])))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> \result.starts[k] >= 0 && \result.starts[k] < text.length)
```

[`c-rules.ts:1606-1614`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1606-L1614)

```typescript
export function commentLines(text: string, starts: number[]): number[] {
  //@ type k nat
  //@ type c nat
  //@ type line nat
  //@ requires forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
  //@ requires forall(a: nat, a < starts.length ==> starts[a] >= 0 && starts[a] < text.length)
  // Each start's line is one more than the lines that end before it
  //@ ensures \result.length === starts.length
  //@ ensures forall(d: nat, d < starts.length ==> exists(j: nat, starts[d] === j && \result[d] === 1 + lineBreaks(text, j)))
```

[`ledger-rules.ts:136-138`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L136-L138)

```typescript
export function justified(ledger: Ledger): boolean {
  // A trust account is justified when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
  //@ ensures \result <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
```

[`ledger-rules.ts:122-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L122-L126)

```typescript
export function problemCount(ledger: Ledger): number {
  // Note: a count, never negative, which the verdict's last line names.
  //@ ensures \result >= 0
  // A trust account counts no problem when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
  //@ ensures \result === 0 <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
```

[`trust-mask-rules.ts:451-462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L451-L462)

```typescript
export function maskText(text: string, cLike: boolean, csharp: boolean): Masked {
  // Masking keeps the text's length and every newline, changes a character only to a space, and blanks in the uncommented text only what it blanks in the code
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
  //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
  // The uncommented text is the text with each comment the masking rule reads blanked to spaces, newlines kept, and nothing else changed
  //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
  // Masking records a line comment exactly where the masking rule starts one, so never inside a literal or another comment, with its line and where that line ends
  //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
  // Each line comment that masking records runs from two slashes to the end of its line, and both masked texts blank it
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
```

[`trust-mask-rules.ts:822-826`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L822-L826)

```typescript
export function attributeLineFlags(code: string): boolean[] {
  //@ type k nat
  // A line is an attribute line exactly when it holds code and every character of code on it lies in a list opened after only spaces and tabs on its line, or after such a list and white space
  //@ ensures \result.length === attributeLinesRule(code, 0, 0, 0, false, true).length
  //@ ensures forall(i: nat, i < \result.length ==> \result[i] === attributeLinesRule(code, 0, 0, 0, false, true)[i])
```

[`path-rules.ts:21-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/path-rules.ts#L21-L27)

```typescript
export function fromRelative(relativePath: string, isAbsolute: boolean, separator: string): string | undefined {
  //@ type at nat
  //@ requires separator === "/" || separator === "\\"
  // A path as a repository shows it is . for the folder itself, nothing for a path that is absolute or whose first name up to the system's separator is .., and otherwise its names with / for the separator
  //@ ensures relativePath === "" ==> \result === "."
  //@ ensures relativePath !== "" && (isAbsolute || relativePath === ".." || relativePath.slice(0, 3) === ".." + separator) ==> \result === undefined
  //@ ensures relativePath !== "" && !isAbsolute && relativePath !== ".." && relativePath.slice(0, 3) !== ".." + separator ==> \result === slashedPrefix(relativePath, separator, relativePath.length)
```

[`path-rules.ts:1-9`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/path-rules.ts#L1-L9)

```typescript
/** The first `n` characters of `text`, each `separator` among them written as `/`. */
//@ pure
export function slashedPrefix(text: string, separator: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const char = text.slice(n - 1, n);
  return slashedPrefix(text, separator, n - 1) + (char === separator ? "/" : char);
}
```

[`tree-digest-rules.ts:116-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.ts#L116-L123)

```typescript
export function treeText(entries: TreeEntry[]): TreeText {
  //@ type i nat
  // The tree text is the line of each entry in the order given, and it is refused when a path holds a line feed or a file's SHA-256 isn't 64 lowercase hex digits
  //@ ensures \result.ok <==> forall(i: nat, i < entries.length ==> isWritable(entries[i]))
  //@ ensures \result.ok ==> \result.text === linesFrom(entries, 0)
  //@ ensures !\result.ok ==> \result.text === ""
  // Two lists of entries that the tree text accepts give the same text only when they are the same list
  //@ ensures \result.ok ==> forall(other: EntryList, (forall(i: nat, i < other.entries.length ==> isWritable(other.entries[i])) && linesFrom(other.entries, 0) === \result.text) ==> (other.entries.length === entries.length && forall(i: nat, i < entries.length ==> other.entries[i].path === entries[i].path && other.entries[i].isFile === entries[i].isFile && other.entries[i].digest === entries[i].digest)))
```

[`platform-rules.ts:10-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L10-L13)

```typescript
export function platformName(platform: string, arch: string, musl: boolean): string {
  // The platform rule names a machine by its os and arch, with -musl after them exactly when its C library is musl
  //@ ensures musl ==> \result === platform + "-" + arch + "-musl"
  //@ ensures !musl ==> \result === platform + "-" + arch
```

[`platform-rules.ts:25-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L25-L31)

```typescript
export function buildFor(platforms: string[], here: string): Pick {
  // The build rule takes a pin's build only when it is named exactly for this machine, or win32-x64 for an ARM64 Windows, which runs it emulated, so a musl machine never gets a glibc build
  //@ ensures \result.found <==> ((here in platforms) || (here === "win32-arm64" && ("win32-x64" in platforms)))
  //@ ensures (here in platforms) ==> \result.build === here
  //@ ensures \result.found ==> (\result.build === here || (here === "win32-arm64" && \result.build === "win32-x64"))
  //@ ensures \result.found ==> (\result.build in platforms)
  //@ ensures !\result.found ==> \result.build === ""
```

[`platform-rules.ts:45-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L45-L50)

```typescript
export function rowFor(platform: string, patterns: string, arm64Patterns: string, platforms: string[]): Row {
  // The install's machine check has a platform's row only when the pin has that platform's build, and an ARM64 Windows joins the win32-x64 row only when the pin has no win32-arm64 build
  //@ ensures \result.listed <==> (platform in platforms)
  //@ ensures !\result.listed ==> \result.patterns === ""
  //@ ensures (platform in platforms) && platform === "win32-x64" && !("win32-arm64" in platforms) ==> \result.patterns === arm64Patterns + " | " + patterns
  //@ ensures (platform in platforms) && (platform !== "win32-x64" || ("win32-arm64" in platforms)) ==> \result.patterns === patterns
```

[`platform-rules.ts:57-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L57-L60)

```typescript
export function platformLabel(platform: string): string {
  // A Linux platform named with no C library reads as a glibc one, and every other platform reads as its own name
  //@ ensures platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0 ==> \result === platform + " with glibc"
  //@ ensures !(platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0) ==> \result === platform
```

[`null-file.ts:8-11`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/null-file.ts#L8-L11)

```typescript
export function nullFile(platform: string): string {
  // The empty file pdd-kit names is NUL on Windows and /dev/null on every other platform
  //@ ensures platform === "win32" ==> \result === "NUL"
  //@ ensures platform !== "win32" ==> \result === "/dev/null"
```

[`process-stat-rules.ts:209-211`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L209-L211)

```typescript
export function statGroupId(stat: string): number {
  // The stat reader takes the third field after the last closing parenthesis and returns 0 unless it is ASCII digits that spell a number from 1 to 2147483647
  //@ ensures \result === statGroupOf(stat)
```

[`site-rules.ts:62-74`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L62-L74)

```typescript
/**
 * The first line of the block of comments directly above `line`: the run of lines just above it that are
 * comment-only or attribute lines (`inBlock[k]` says so of line k + 1), or `line` itself when the line above isn't one.
 */
export function blockStart(inBlock: boolean[], line: number): number {
  //@ type line nat
  //@ type top nat
  //@ requires line >= 1
  //@ requires line <= inBlock.length + 1
  // The block above a line is the run of comment-only and attribute lines directly above it, ending at the first line that is neither or at the file's start
  //@ ensures \result >= 1 && \result <= line
  //@ ensures forall(k: number, k >= \result && k < line ==> inBlock[k - 1])
  //@ ensures \result === 1 || !inBlock[\result - 2]
```

[`site-rules.ts:85-95`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L85-L95)

```typescript
/**
 * Which of a site's anchors, in order of preference, it sits at: the first whose block holds a TRUSTED comment
 * (`trusted[k]` is how many the block of anchor k holds), else the first.
 */
export function anchorIndex(trusted: number[]): number {
  //@ requires trusted.length >= 1
  //@ type k nat
  // A site sits at the first of its anchors whose block holds a TRUSTED comment, and at its first anchor when none does
  //@ ensures \result >= 0 && \result < trusted.length
  //@ ensures forall(j: nat, j < \result ==> trusted[j] <= 0)
  //@ ensures trusted[\result] > 0 || (\result === 0 && forall(j: nat, j < trusted.length ==> trusted[j] <= 0))
```

[`site-rules.ts:106-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L106-L111)

```typescript
/** How two sites that share one block order: required before optional, then by line. Negative puts `a` first. */
export function siteOrder(aOptional: boolean, aLine: number, bOptional: boolean, bLine: number): number {
  // The gate takes a group's required sites before its optional ones, and sites of one kind by their line
  //@ ensures (!aOptional && bOptional) ==> \result === 0 - 1
  //@ ensures (aOptional && !bOptional) ==> \result === 1
  //@ ensures aOptional === bOptional ==> \result === aLine - bLine
```

[`site-rules.ts:116-125`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L116-L125)

```typescript
/**
 * The standing of the site in place `index` (from 0, in the group's order) of a group whose block holds `comments`
 * TRUSTED comments: "justified" by the comment in the same place, else "MISSING" for a required site, else "unclaimed".
 */
export function siteStanding(index: number, optional: boolean, comments: number): string {
  //@ requires index >= 0
  // The site in place k of a group is justified exactly when the group's block holds more than k TRUSTED comments, and a required site that isn't is MISSING
  //@ ensures \result === "justified" <==> index < comments
  //@ ensures \result === "MISSING" <==> (index >= comments && !optional)
  //@ ensures \result === "justified" || \result === "MISSING" || \result === "unclaimed"
```

[`site-rules.ts:130-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L130-L134)

```typescript
/** How many of the `comments` TRUSTED comments in the block of a group of `sites` sites sit past one for each site. */
export function strayComments(sites: number, comments: number): number {
  // Every TRUSTED comment in a group's block past one for each of its sites is a STRAY problem, so within a group one comment never covers two of its sites
  //@ ensures comments <= sites ==> \result === 0
  //@ ensures comments > sites ==> \result === comments - sites
```

[`site-rules.ts:138-141`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L138-L141)

```typescript
/** Whether a comment in a source is a STRAY: a TRUSTED comment in a source the run owns that no site claimed. */
export function strayInSource(owned: boolean, trusted: boolean, claimed: boolean): boolean {
  // A TRUSTED comment in a source the run owns is a STRAY problem exactly when no site claimed it
  //@ ensures \result <==> (owned && trusted && !claimed)
```

[`site-rules.ts:48-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L48-L54)

```typescript
/**
 * Whether the text of a line comment is a TRUSTED one, as the gates read it once its ends are trimmed: `//`, optional
 * white space, `TRUSTED:`, optional white space, then a reason, at least one character that isn't white space.
 */
export function isTrustedText(text: string): boolean {
  // A comment counts as TRUSTED exactly when, past any white space, it reads two slashes, optional white space, TRUSTED and a colon, optional white space and then a reason
  //@ ensures \result <==> exists(s: nat, exists(w: nat, w >= s + 2 && forall(k: nat, k < s ==> isSpace(text.slice(k, k + 1))) && text.slice(s, s + 2) === "//" && forall(k: nat, k >= s + 2 && k < w ==> isSpace(text.slice(k, k + 1))) && text.slice(w, w + 8) === "TRUSTED:" && exists(r: nat, r >= w + 8 && r < text.length && !isSpace(text.slice(r, r + 1)))))
```

[`site-rules.ts:41-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L41-L44)

```typescript
/** Whether a line holds a comment and no code: its code, with comments and literal contents blanked, is all white space, and the line itself isn't. */
export function commentOnlyLine(code: string, line: string): boolean {
  // A line is comment-only exactly when its code is all white space and the line itself is not
  //@ ensures \result <==> (forall(k: nat, k < code.length ==> isSpace(code.slice(k, k + 1))) && exists(k: nat, k < line.length && !isSpace(line.slice(k, k + 1))))
```

[`site-rules.ts:145-160`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L145-L160)

```typescript
/**
 * Where a quoted literal that opens at `at` on `quote` ends: past its closing quote, a backslash escaping the next
 * character; a literal on a quote other than a backtick also ends at the end of its line, and any literal at the end
 * of the text. A quote or newline is escaped exactly when an odd number of backslashes run directly before it, after
 * the opening quote. `quote` is one of the three quotes the masking opens a literal on: `"`, `'` or a backtick, each one
 * UTF-16 code unit, so JavaScript and the proof read it alike. Positions count the host string's units: UTF-16 code
 * units in JavaScript and characters in the proof, which number alike only on text with no astral character.
 */
export function quotedEnd(text: string, at: number, quote: string): number {
  //@ type at nat
  //@ requires quote === "\"" || quote === "'" || quote === "`"
  //@ type end nat
  //@ ensures \result <= text.length
  // A quoted literal ends just past the first quote, or newline unless it opened on a backtick, that no odd run of backslashes escapes, or else at the end of the text
  //@ ensures \result === text.length || ((text.slice(\result - 1, \result) === quote || (quote !== "`" && text.slice(\result - 1, \result) === "\n")) && exists(j: nat, j > at && j <= \result - 1 && forall(m: nat, m >= j && m + 1 < \result ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") && (\result - 1 - j) % 2 === 0))
  //@ ensures forall(k: nat, k > at && k + 1 < \result && (text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n")) ==> forall(j: nat, j > at && j <= k && forall(m: nat, m >= j && m < k ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") ==> (k - j) % 2 === 1))
```

[`SpecQualityJobsSpec.tla:39-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L39-L44)

```tla
\* A worker refreshes its tree only while no check of its runs there, and the reruns wait for every worker to stop
RefreshesOnlyFree == \A w \in Workers : Starts(w) => ~treeWork[w]
RerunsAfterWorkers == phase \in {"rerun", "report", "done"} => \A w \in Workers : wst[w] = "done" /\ ~treeWork[w]
TreeWorksWhileUsed == \A w \in Workers : treeWork[w] <=> wst[w] \in {"prep", "running"}
\* A tree works exactly while its worker prepares or checks a mutant in it, and the reruns use tree 1 only once every worker has stopped, so no two checks ever share a tree
TreeFreeBeforeRefresh == [][RefreshesOnlyFree]_vars /\ []RerunsAfterWorkers /\ []TreeWorksWhileUsed
```

[`SpecQualityJobsSpec.tla:46-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L46-L57)

```tla
\* In each step, a worker starts only a mutant not yet started, before the stop, the budget and a cancel; a check, only before its stop, the budget and a cancel; a rerun, before the last two
StartsWithinLimits ==
    /\ \A w \in Workers :
        /\ Starts(w) => (wpos'[w] \notin started /\ wpos'[w] < stopAt /\ ~timeUp /\ ~cancelled)
        /\ ChecksStart(w) => (~stop[w] /\ ~timeUp /\ ~cancelled)
    /\ (~rerunning /\ rerunning') => (~timeUp /\ ~cancelled)
\* Each mutant starts at most once, none after a published survivor before it, the budget or a cancel; no check starts once a signal for it fired; no rerun begins after either
StartsOnceWithinLimits == [][StartsWithinLimits]_vars

\* A survivor's published stop reaches every worker then preparing or checking a later mutant
StopReachesLater == stopAt' # stopAt => \A w \in Workers : (wst'[w] \in {"prep", "running"} /\ wpos'[w] > stopAt') => stop'[w]
SurvivorStopsLaterMutants == [][StopReachesLater]_vars
```

[`SpecQualityJobsSpec.tla:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L59-L66)

```tla
\* In each step, an outcome changes only in a rerun of a run of more than one worker, at the loop's mutant, from one not settled, and to none only once the budget ran out
OnlyRerunChanges ==
    \A p \in Positions : (results[p] # "none" /\ results'[p] # results[p]) =>
        /\ phase = "rerun" /\ W > 1 /\ results[p] \notin Settled
        /\ rerunI <= Len(rerunList) /\ p = rerunList[rerunI]
        /\ results'[p] = "none" => timeUp
\* A recorded outcome changes only in the alone-rerun loop, for the mutant it is at, and only from a timeout or an abnormal end: to its rerun's outcome, or to none once the budget ran out
OutcomesKeptButUnsettled == [][OnlyRerunChanges]_vars
```

[`SpecQualityJobsSpec.tla:68-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L68-L76)

```tla
\* The report lists the first mutants tried, each with its outcome, up to the first with none, the last mutant, or an iteration run's first survivor
ReportListsTheOrderedPrefix ==
    phase = "done" =>
        /\ Len(report) <= N
        /\ \A i \in 1..Len(report) : report[i] # "none" /\ report[i] = results[i - 1]
        /\ Iterating => \A i \in 1..(Len(report) - 1) : report[i] # "survived"
        /\ \/ Len(report) = N
           \/ results[Len(report)] = "none"
           \/ Iterating /\ Len(report) > 0 /\ report[Len(report)] = "survived"
```

[`SpecQualityJobsSpec.tla:78-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L78-L82)

```tla
\* A run fails only when the caller cancelled it, and then writes no report
FailsOnlyWhenCancelled == phase = "failed" => cancelled /\ report = <<>>

\* A run the caller cancels before its last look fails and writes no report, even when no check was running to reject
CancelledRunWritesNoReport == [](cancelled /\ phase \in {"parallel", "rerun"} => [](phase # "done"))
```

[`SpecQualityJobsSpec.tla:84-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobsSpec.tla#L84-L88)

```tla
\* Every run ends, by writing its report or failing, and a failed one leaves no worker working in a tree and no rerun under way
RunEnds ==
    /\ <>(phase \in {"done", "failed"})
    /\ phase = "failed" ~> (\A w \in Workers : wst[w] = "done" /\ ~treeWork[w]) /\ ~rerunning
=============================================================================
```

[`backend-rules.ts:61-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L61-L64)

```typescript
export function channelOf(toolchain: string): string {
  // The channel rule names the Rust channel by the toolchain's text before its first dash, 1.100.0 from 1.100.0-x86_64-unknown-linux-gnu, and by the whole name when it has no dash
  //@ ensures toolchain.indexOf("-") < 0 ==> \result === toolchain
  //@ ensures toolchain.indexOf("-") >= 0 ==> \result === toolchain.slice(0, toolchain.indexOf("-"))
```

[`backend-rules.ts:73-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L73-L75)

```typescript
export function rustFiles(files: string[]): string[] {
  // The unit rule selects each of the unit's files that ends in .rs, in the unit's order with its repeats, and no other
  //@ ensures \result === rustFrom(files, 0)
```

[`backend-rules.ts:93-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L93-L101)

```typescript
export function entryStep(name: string, kind: EntryKind): EntryStep {
  // The crate walk skips build output and version control by name, walks each folder, reads each regular .rs file, stats each other link, refuses any other .rs entry, and passes the rest by
  //@ ensures isSkippedName(name) ==> \result === "skip"
  //@ ensures !isSkippedName(name) && kind === "folder" ==> \result === "walk"
  //@ ensures !isSkippedName(name) && kind === "file" && isRustName(name) ==> \result === "read"
  //@ ensures !isSkippedName(name) && kind === "file" && !isRustName(name) ==> \result === "pass"
  //@ ensures !isSkippedName(name) && kind === "link" ==> \result === "statLink"
  //@ ensures !isSkippedName(name) && kind === "other" && isRustName(name) ==> \result === "refuseOther"
  //@ ensures !isSkippedName(name) && kind === "other" && !isRustName(name) ==> \result === "pass"
```

[`backend-rules.ts:110-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L110-L113)

```typescript
export function linkStep(name: string, toFolder: boolean): LinkStep {
  // The crate walk refuses a link named .rs or to a folder, which it doesn't follow, and passes any other link by
  //@ ensures (isRustName(name) || toFolder) ==> \result === "refuseLink"
  //@ ensures !(isRustName(name) || toFolder) ==> \result === "pass"
```

[`backend-rules.ts:122-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L122-L130)

```typescript
export function stepVerdict(unusable: number, refuted: number, packagesListed: boolean, packageFound: boolean, outcome: RefuteOutcome): StepVerdict {
  // The refuted-test step fails on a test or source it can't read and on a refuted test Verus verifies, passes with none or when Verus rejects each, and can't judge a crate cargo names no package at
  //@ ensures unusable > 0 ==> \result === "fail"
  //@ ensures unusable <= 0 && refuted <= 0 ==> \result === "pass"
  //@ ensures unusable <= 0 && refuted > 0 && !(packagesListed && packageFound) ==> \result === "unjudged"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "refuted" ==> \result === "pass"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "verified" ==> \result === "fail"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "unattributed" ==> \result === "unjudged"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "interrupted" ==> \result === "interrupted"
```

[`backend-rules.ts:145-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L145-L148)

```typescript
export function trustLine(hasFiles: boolean): string {
  // The prove rule checks a crate against its trusted.txt when [ -s trusted.txt ] succeeds, and otherwise against its TRUSTED comments, over the unit's files when the unit names any
  //@ ensures hasFiles ==> \result === "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate . --files \"$files\"; fi"
  //@ ensures !hasFiles ==> \result === "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate .; fi"
```

[`tla-backend-rules.ts:96-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L96-L102)

```typescript
export function configFolders(paths: string[], root: string, legacyRoot: string, unitFolder: string, legacyFolder: string): string[] {
  //@ type k nat
  // The legacy TLC rule selects each named unit folder once in file order, or both supplied fallback folders when no file names a unit
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> \result === foldersFrom(paths, root, legacyRoot, 0, [])
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> forall(f: string, (f in \result) <==> exists(k: nat, k < paths.length && f !== "" && (f === configFolder(paths[k], root) || f === configFolder(paths[k], legacyRoot))))
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> forall(i: nat, forall(j: nat, i < j && j < \result.length ==> \result[i] !== \result[j]))
  //@ ensures !exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> \result.length === 2 && \result[0] === unitFolder && \result[1] === legacyFolder
```

[`fstar-rules.ts:71-74`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L71-L74)

```typescript
export function splitOutput(output: string): string[] {
  //@ type i nat
  // The F* output rule splits F*'s output at each line feed, and drops one carriage return before each line feed and no other character.
  //@ ensures \result === linesFrom(piecesFrom(output, 0, "", []), 0, [])
```

[`fstar-rules.ts:208-216`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L208-L216)

```typescript
export function readLine(line: string): OutputLine {
  // The F* line rule reads a line as an issue to check only when it starts with {, and as a module verified, an error count or every condition discharged only when the whole line is in F*'s own form.
  //@ ensures \result.kind === "blank" <==> line === ""
  //@ ensures \result.kind === "issue" <==> line.slice(0, 1) === "{"
  //@ ensures \result.kind === "verified" <==> (nameRule(line, "Verified module: ") !== "" || nameRule(line, "Verified i'face (or impl+i'face): ") !== "")
  //@ ensures \result.kind === "verified" ==> \result.iface === (nameRule(line, "Verified module: ") === "") && \result.name === (\result.iface ? nameRule(line, "Verified i'face (or impl+i'face): ") : nameRule(line, "Verified module: "))
  //@ ensures \result.kind === "errors" <==> errorCount(line) >= 0
  //@ ensures \result.kind === "errors" ==> \result.count === errorCount(line)
  //@ ensures \result.kind === "unread" <==> (line !== "" && line.slice(0, 1) !== "{" && nameRule(line, "Verified module: ") === "" && nameRule(line, "Verified i'face (or impl+i'face): ") === "" && errorCount(line) < 0)
```

[`fstar-rules.ts:253-258`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L253-L258)

```typescript
export function issueLine(issue: IssueFacts): string {
  // The F* report writes a line for an issue exactly when it is an error, a reported assumption (335) or an admitted goal (296), with its number (-1 for none), file (? for none), line and text.
  //@ ensures issue.level === "Error" ==> \result === "ERROR " + (issue.numbered ? issue.number : -1) + " " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 335 ==> \result === "ASSUMPTION reported (335) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 296 ==> \result === "ADMITTED GOAL reported (296) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && !(issue.numbered && (issue.number === 335 || issue.number === 296)) ==> \result === ""
```

[`fstar-rules.ts:294-299`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L294-L299)

```typescript
export function describeReport(verified: VerifiedFacts[], issues: IssueFacts[], unread: number): string[] {
  //@ type i nat
  //@ type k nat
  // The F* report lists each module or interface F* verified, then every error, reported assumption (335) and admitted goal (296) in F*'s order, then how many lines it couldn't read.
  //@ ensures unread > 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, [])).concat([unreadNote(unread)])
  //@ ensures unread <= 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, []))
```

[`dispatch-rules.ts:36-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L36-L64)

```typescript
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  // The tool command runs a backend's tool only when it knows the backend and the tool by name and no word after them asks for help
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  // The tool command hands every word after env to env, which reads its own options and help
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  // The tool command refuses a backend or a tool it doesn't know, whatever words follow it, and runs nothing
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  // The tool command prints help and runs nothing when a call names nothing, only plan or a known backend, -h or --help as its backend or a known backend's tool, or either after a command or a known tool
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  // The tool command hands a plan check's words to the plan check and the backend command's to the backend rule, and refuses any other plan command
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
```

[`dispatch-rules.ts:106-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L106-L111)

```typescript
export function planCall(words: string[]): PlanCall {
  // The plan check checks only the plans a call names, in the folder --repo names when it names one, and refuses a call that names no plan or whose plan or folder starts with --
  //@ ensures !("--repo" in words) ==> \result.files === words && !\result.hasRepo
  //@ ensures forall(p: nat, p < words.length && words[p] === "--repo" && forall(k: nat, k < p ==> words[k] !== "--repo") ==> \result.files === words.slice(0, p).concat(words.slice(p + 2)) && (\result.hasRepo <==> p + 1 < words.length) && (\result.hasRepo ==> \result.repo === words[p + 1]))
  //@ ensures !\result.hasRepo ==> \result.repo === ""
  //@ ensures \result.ok <==> (\result.files.length > 0 && forall(k: nat, k < \result.files.length ==> \result.files[k].slice(0, 2) !== "--") && (("--repo" in words) ==> (\result.hasRepo && \result.repo.slice(0, 2) !== "--")))
```

[`pinned-download-rules.ts:83-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L83-L89)

```typescript
export function verifiedDownloadLines(part: string, file: string, url: string, sha256: string): string[] {
  // A pinned download goes to a file of its own and becomes the destination only by its last line, after one that exits 1 unless its SHA-256 is the pinned one
  //@ ensures \result.length === 4
  //@ ensures \result[0] === "curl -sSfL --retry 3 -o " + part + " " + url
  //@ ensures \result[1] === "sum=$( (sha256sum " + part + " 2>/dev/null || shasum -a 256 " + part + ") | cut -d' ' -f1)"
  //@ ensures \result[2] === "if [ \"$sum\" != " + sha256 + " ]; then echo " + file + "\" from \"" + url + "\" has sha256 $sum, not the pinned " + sha256 + "\" >&2; rm -f " + part + "; exit 1; fi"
  //@ ensures \result[3] === "mv " + part + " " + file
```

[`process-result-rules.ts:10-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L10-L12)

```typescript
export function truncationNote(stdoutCut: boolean, stderrCut: boolean, stderrKept: number): string {
  // A command's note on its cut output names its stdout and then its stderr, each only when it was cut, and is empty only when neither was
  //@ ensures \result === (stdoutCut && stderrCut ? "its stdout was cut short and only the last " + stderrKept + " characters of its stderr were kept" : stdoutCut ? "its stdout was cut short" : stderrCut ? "only the last " + stderrKept + " characters of its stderr were kept" : "")
```

[`process-result-rules.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L23-L25)

```typescript
export function stderrExcerpt(stderr: string, stderrCut: boolean): string {
  // A failed command shows the last 500 characters of its stderr, and says it cut them when the stderr was longer or already cut
  //@ ensures \result === (stderr === "" ? "" : stderr.length > 500 ? " (stderr cut to its last 500 characters): " + stderr.slice(stderr.length - 500, stderr.length) : stderrCut ? " (stderr cut to its last " + stderr.length + " characters): " + stderr : ": " + stderr)
```

[`process-result-rules.ts:38-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L38-L40)

```typescript
export function processFailure(error: string, timedOut: boolean, timeoutText: string, leftRunning: string, failed: boolean, exitText: string, excerpt: string, stdoutCut: boolean): string {
  // A command's failure is the first that holds of a start error, a timeout, an exit other than 0 and cut stdout, and there is none only when none holds
  //@ ensures \result === (error !== "" ? "could not start: " + error : timedOut ? (leftRunning === "" ? "timed out after " + timeoutText + " ms" : "timed out after " + timeoutText + " ms, and " + leftRunning) : failed ? "exited " + exitText + excerpt : stdoutCut ? "printed more output than is kept, so its output was cut short" : "")
```

[`fstar-scan-rules.ts:11-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L11-L13)

```typescript
export function isEscapeName(name: string): boolean {
  // The F* escape scan counts a name as an escape hatch exactly when it is one of the escape names.
  //@ ensures \result <==> (name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic")
```

[`fstar-scan-rules.ts:18-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L18-L20)

```typescript
export function isSolverOverride(name: string): boolean {
  // The F* escape scan counts a name as setting solver options from inside a module exactly when it is one of the solver override names.
  //@ ensures \result <==> (name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options")
```

[`fstar-scan-rules.ts:25-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L25-L27)

```typescript
export function isHarmlessOption(option: string): boolean {
  // The F* escape scan marks every option name a pragma's option string holds but the solver tuning options.
  //@ ensures \result <==> (option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries")
```

[`fstar-scan-rules.ts:72-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L72-L76)

```typescript
export function optionNames(text: string): string[] {
  //@ type k nat
  //@ type start nat
  // The F* pragma reader reads as an option name the word characters after each -- in a pragma's option string that a word character follows, in order.
  //@ ensures \result === optionsFrom(text, 0, [], 0, false)
```

[`fstar-scan-rules.ts:129-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L129-L131)

```typescript
export function isIndentedLang(line: string): boolean {
  // The F* escape scan marks a blanked line that starts with white space and then #lang-, a candidate for a directive a grammar reads as opaque.
  //@ ensures \result <==> (spacesEnd(line, 0) > 0 && line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 6) === "#lang-")
```

[`fstar-scan-rules.ts:137-139`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L137-L139)

```typescript
export function isFenceLine(line: string): boolean {
  // The F* escape scan marks a blanked line that starts, after any white space, with three backticks, a candidate for a fenced block.
  //@ ensures \result <==> line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 3) === "```"
```

[`fstar-scan-rules.ts:145-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L145-L148)

```typescript
export function hasHiddenChar(line: string): boolean {
  //@ type k nat
  // The F* escape scan marks each line that holds a bidirectional control or a white space character outside ASCII.
  //@ ensures \result <==> exists(k: nat, k < line.length && isHiddenChar(line.slice(k, k + 1)))
```

[`fstar-scan-rules.ts:167-172`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L167-L172)

```typescript
export function lineOf(feeds: number[], at: number): number {
  //@ requires forall(a: nat, forall(b: nat, a < b && b < feeds.length ==> feeds[a] <= feeds[b]))
  // The F* escape scan puts a mark on the line one more than the number of the source's line feeds before where the mark starts.
  //@ ensures 1 <= \result && \result <= feeds.length + 1
  //@ ensures forall(j: nat, j + 1 < \result ==> feeds[j] < at)
  //@ ensures forall(j: nat, j + 1 >= \result && j < feeds.length ==> feeds[j] >= at)
```

[`fstar-scan-rules.ts:196-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L196-L198)

```typescript
export function isFieldName(dot: string, touchesName: boolean, touchesBefore: boolean, beforeCapitalized: boolean): boolean {
  // The F* escape scan leaves out a name right after a dot that comes right after a token other than a capitalized name, a record's field.
  //@ ensures \result <==> (dot === "." && touchesName && touchesBefore && !beforeCapitalized)
```

[`fstar-lexer-rules.ts:1057-1059`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L1057-L1059)

```typescript
export function fstarMarks(units: string, t: Tables): string {
  // The F* lexer rule marks the text a token at a time from its start, taking F*'s longest match each time, as the recursive reader does
  //@ ensures \result === marksFrom(units, t, 0, units.length, false)
```

[`fstar-lexer-rules.ts:1011-1036`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L1011-L1036)

```typescript
function step(units: string, t: Tables, at: number, limit: number, pending: boolean): Step {
  //@ type at nat
  //@ type limit nat
  // The step rule blanks a comment to its close, nested ones included, and a string's body to its closing quote, and marks any other token F* reads as code
  //@ ensures \result === stepRule(units, t, at, limit, pending)
  if (at >= limit) return { next: at + 3, limit: units.length, pending: false, part: "k--" };
  const pick = choose(units, t, limit, at, scans(units, t, limit, at));
  const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
  if (pick.rule === R_COMMENT) {
    const close = commentEnd(units, t, limit, tokenEnd);
    return { next: close, limit: limit, pending: pending, part: fill("#", at, close) };
  }
  let stop: Offset = tokenEnd;
  if (pick.rule === R_OPERATOR || pick.rule === R_KEYWORD) {
    stop = cut(units, at, tokenEnd);
  } else if (pick.rule === R_GREATER) {
    stop = cut(units, at + 1, tokenEnd);
  }
  if (pick.rule === R_LINE_COMMENT || at === stop) {
    const lineEnd = run(units, t, limit, at, K_LINE);
    const line = at < lineEnd ? lineEnd : at + 1;
    return { next: line, limit: limit, pending: pending, part: fill("#", at, line) };
  }
  if (pick.rule === R_BLOCK) return { next: tokenEnd, limit: closeFrom(units, tokenEnd), pending: false, part: "k" + fill("-", at + 1, tokenEnd) };
  return tokenSteps(units, t, limit, at, stop, pick.rule, pending, tokenEnd);
}
```

[`new-file-rules.ts:8-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/new-file-rules.ts#L8-L24)

```typescript
/**
 * What a failed hard link's error code says: "taken", "unsupported" or "other". EEXIST is a taken name. Six codes are a
 * volume without hard links ("unsupported"): EPERM (Linux's FAT, vfat and exFAT), ENOTSUP and EOPNOTSUPP (macOS's FAT
 * and exFAT, and a Linux filesystem without links), ENOSYS (no link call at all), EXDEV (`path` on another volume than
 * the folder written in first), and EISDIR, which Node reports for Windows' ERROR_INVALID_FUNCTION on FAT and exFAT.
 * Every other code is "other": a permission error (EACCES), a full volume (ENOSPC), a read-only one (EROFS), a code no
 * one knows yet, or none. The caller rethrows those as they were.
 */
export function linkFailure(code: string): string {
  // The link rule reads EEXIST as a taken name, six codes as a volume without hard links, and any other code, unknown ones and none included, as an error to rethrow
  //@ ensures \result === "taken" <==> code === "EEXIST"
  //@ ensures \result === "unsupported" <==> (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR")
  //@ ensures \result === "taken" || \result === "unsupported" || \result === "other"
  if (code === "EEXIST") return "taken";
  if (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR") return "unsupported";
  return "other";
}
```

[`git-list-entries.ts:38-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/git-list-entries.ts#L38-L43)

```typescript
export function readEntries(text: string, separator: string): Entries {
  //@ type i nat
  // Any listing reads, in order, as each entry the separator ends, every non-empty one a record and every empty one unread, with an entry no separator ends left over.
  //@ ensures \result === entriesFrom(text, separator, 0, "", 0, [], [])
  //@ ensures \result.rest === "" <==> (text === "" || text.slice(text.length - 1, text.length) === separator)
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
```

[`dotnet-sdk-lines.ts:181-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L181-L185)

```typescript
export function readSdkLines(text: string): SdkListing {
  //@ type i nat
  // Any listing reads, line by line in order, as the version of each line that is a version and a bracketed folder, and every other line that isn't blank, unread.
  //@ ensures \result === sdkListingFrom(text, 0, "", { records: [], unread: [] })
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
```

[`dotnet-sdk-lines.ts:119-124`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L119-L124)

```typescript
export function sdkVersion(line: string): string {
  //@ type w nat
  //@ type p nat
  //@ type last nat
  // Any line names a version exactly when it is a run of non-white-space characters, a space, [, at least one character that ends no line, and ], and the version is that run.
  //@ ensures \result === sdkVersionSpec(line)
```

[`dotnet-sdk-lines.ts:59-63`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L59-L63)

```typescript
export function trimmed(text: string): string {
  //@ type start nat
  //@ type end nat
  // Any text loses exactly the white space and line ends JavaScript's trim takes off its two ends, and keeps everything between.
  //@ ensures \result === trimSpec(text)
```

[`ledger-record-rules.ts:32-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L32-L39)

```typescript
export function withSource(name: string, ledger: Ledger): Ledger {
  // Recording a source adds it at the end only when the ledger doesn't hold it, so each source is recorded once
  //@ ensures \result.sources.includes(name)
  //@ ensures ledger.sources.includes(name) ==> \result === ledger
  //@ ensures !ledger.sources.includes(name) ==> \result.sources === ledger.sources.concat([name])
  //@ ensures \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  // Note: a ledger whose sources are each recorded once keeps them so.
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < ledger.sources.length ==> ledger.sources[i] !== ledger.sources[j])) ==> forall(i: nat, forall(j: nat, i < j && j < \result.sources.length ==> \result.sources[i] !== \result.sources[j]))
```

[`ledger-record-rules.ts:12-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L12-L17)

```typescript
export function withObligation(fact: TrustFact, ledger: Ledger, unknown: string): Ledger {
  // Recording an obligation adds it with the kind, key and source given, so only evidence of that kind and key covers it, and a refusal exactly when its source wasn't given
  //@ ensures \result.obligations === ledger.obligations.concat([fact])
  //@ ensures ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals
  //@ ensures !ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals.concat([unknown])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L23-L26)

```typescript
export function withEvidence(fact: TrustFact, ledger: Ledger): Ledger {
  // Recording evidence adds it with the kind and key given and no source, so it covers only an obligation of that kind and key, whatever source the obligation came from
  //@ ensures \result.evidence === ledger.evidence.concat([{ kind: fact.kind, key: fact.key, source: "", where: fact.where }])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:61-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L61-L64)

```typescript
export function withRefusal(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.refusals === ledger.refusals.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:69-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L69-L72)

```typescript
export function withUnread(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.unread === ledger.unread.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:77-80`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L77-L80)

```typescript
export function withIncomplete(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.incomplete === ledger.incomplete.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread
```

</details>

### Invariants

<details>
<summary>A tool download that pdd-kit pins by SHA-256 is unpacked or kept only after its SHA-256 matches the pin</summary>

```mermaid
flowchart LR
    d["verus-0.2026.11.29-x86-linux.zip"] --> sum{"SHA-256 is the pinned one?"}
    sum -- no --> stop["stops, naming both hashes; nothing installed"]
    sum -- yes --> unpack["unpacked, then moved into the tools folder"]
```

**Caption:** A download whose SHA-256 isn't the pinned one stops the install before anything is unpacked.

**Formal spec**

[`pinned-download-rules.ts:102-108`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L102-L108)

```typescript
export function pinnedInstallLines(part: string, file: string, url: string, sha256: string, after: string[]): string[] {
  //@ type k nat
  // A tool download that pdd-kit pins by SHA-256 is unpacked or kept only after its SHA-256 matches the pin
  //@ ensures \result.length === 5 + after.length
  //@ ensures \result[0] === "set -eu"
  //@ ensures forall(k: nat, k < 4 && k < verifiedDownloadLines(part, file, url, sha256).length ==> \result[k + 1] === verifiedDownloadLines(part, file, url, sha256)[k])
  //@ ensures forall(k: nat, k < after.length ==> \result[k + 5] === after[k])
```

**Tests**

<details>
<summary>Scenario: Apalache's archive is unpacked only after its download is checked and moved into place</summary>

```gherkin
@test @proved @spotApalacheInstall
Scenario: Apalache's archive is unpacked only after its download is checked and moved into place
  Given Apalache's archive, its pin, and tar xzf then rm as what follows
  When  the install lines are written
  Then  they are set -eu, the four download lines, tar xzf apalache.tgz and rm apalache.tgz, in that order
```

</details>

<details>
<summary>Scenario: refuted: the archive is unpacked before the download</summary>

```gherkin
@test @refuted @refuteUnpackFirst
Scenario: refuted: the archive is unpacked before the download
  Given the same install
  When  the install lines are written
  Then  the second line would be tar xzf, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the install goes on after a failed line</summary>

```gherkin
@test @refuted @refuteNoErrexit
Scenario: refuted: the install goes on after a failed line
  Given the same install
  When  the install lines are written
  Then  the first line would be set -u, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the unpack line is dropped</summary>

```gherkin
@test @refuted @refuteUnpackDropped
Scenario: refuted: the unpack line is dropped
  Given the same install
  When  the install lines are written
  Then  the sixth line would be rm apalache.tgz, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the jar's install ends with the move</summary>

```gherkin
@test @proved @spotJarInstall
Scenario: the jar's install ends with the move
  Given the jar and nothing to follow
  When  the install lines are written
  Then  there are five, the last moving tla2tools.jar.part to tla2tools.jar
```

</details>

<details>
<summary>Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks anything</summary>

```gherkin
@integration @passed
Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks anything
  Given a Verus download
  When  the documented install runs
  Then  it checks the SHA-256 before it unpacks
```

</details>

<details>
<summary>Scenario: a download whose SHA-256 isn't the pinned one is never installed: the install stops naming both hashes</summary>

```gherkin
@integration @passed
Scenario: a download whose SHA-256 isn't the pinned one is never installed: the install stops naming both hashes
  Given a TLA+ tools download with the wrong SHA-256
  When  the install runs
  Then  it stops naming both hashes
  And   nothing is installed
```

</details>

<details>
<summary>Scenario: the TLA+ tools jar's and Apalache's downloads are what tla/pins.ts ran before the rule: the same lines, and a check that prints the same message</summary>

```gherkin
@integration @passed
Scenario: the TLA+ tools jar's and Apalache's downloads are what tla/pins.ts ran before the rule: the same lines, and a check that prints the same message
  Given the jar's and Apalache's pins
  When  their download lines are written and their checks run in sh with another SHA-256
  Then  the lines are the ones tla/pins.ts wrote, but for the message line, which prints the same message, exits 1 and removes the download
```

</details>

<details>
<summary>Scenario: a download whose SHA-256 isn't the pin says so with its name and address as they are, removes it and exits 1, and runs nothing they hold</summary>

```gherkin
@integration @passed
Scenario: a download whose SHA-256 isn't the pin says so with its name and address as they are, removes it and exits 1, and runs nothing they hold
  Given a name holding $(touch ran) and an address holding `touch ran` and $HOME
  When  the check runs in sh with another SHA-256
  Then  it prints them as they are, removes the download and exits 1
  And   nothing named ran is made
```

</details>

<details>
<summary>Scenario: the pinned download rules keep their contracts in Node on edge words, lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the pinned download rules keep their contracts in Node on edge words, lone surrogates included
  Given 144 pairs of edge words, astral characters and lone surrogates among them
  When  the download and install lines are written and the pin check decides
  Then  each is what its contract says
```

</details>

</details>

<details>
<summary>The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known</summary>

```mermaid
flowchart LR
    pid["PID 4242, own PID 100, own group 100"] --> r{"2..2147483647, not 100?"}
    r -- yes --> ok["signal group 4242"]
    r -- "0, 1, 100, 2147483648" --> no["refused"]
```

**Caption:** Group 4242 may be signalled; 0, 1, pdd-kit's own 100 and 2147483648 are refused. Value domain: isSafeGroupId's numbers are whole numbers, proved over Lean's integers; its caller refuses every non-integer first (typeof and Number.isInteger), and the rule's own bounds, 2 to 2147483647, refuse NaN and anything past 2^31 in JavaScript too; it takes no strings.

**Formal spec**

[`process-group-rules.ts:7-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group-rules.ts#L7-L10)

```typescript
export function isSafeGroupId(pid: number, ownPid: number, ownGroup: number | undefined): boolean {
  // The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known
  //@ ensures \result ==> (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup))
  //@ ensures (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup)) ==> \result
```

**Tests**

<details>
<summary>Scenario: spotLowestPid</summary>

```gherkin
@test @proved @spotLowestPid
Scenario: spotLowestPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: spotInitPid</summary>

```gherkin
@test @proved @spotInitPid
Scenario: spotInitPid
  Given own PID 100 and an unknown own group
  When  the rule checks 1
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotHighestPid</summary>

```gherkin
@test @proved @spotHighestPid
Scenario: spotHighestPid
  Given own PID 100 and own group 200
  When  the rule checks 2147483647
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: spotWrappingPid</summary>

```gherkin
@test @proved @spotWrappingPid
Scenario: spotWrappingPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2147483648
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotOwnPid</summary>

```gherkin
@test @proved @spotOwnPid
Scenario: spotOwnPid
  Given own PID 100 and an unknown own group
  When  the rule checks 100
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotKnownOwnGroup</summary>

```gherkin
@test @proved @spotKnownOwnGroup
Scenario: spotKnownOwnGroup
  Given own PID 100 and own group 200
  When  the rule checks 200
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotOtherGroup</summary>

```gherkin
@test @proved @spotOtherGroup
Scenario: spotOtherGroup
  Given own PID 100 and own group 200
  When  the rule checks 300
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: spotUnknownGroup</summary>

```gherkin
@test @proved @spotUnknownGroup
Scenario: spotUnknownGroup
  Given own PID 100 and an unknown own group
  When  the rule checks 200
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteKnownOwnGroup</summary>

```gherkin
@test @refuted @refuteKnownOwnGroup
Scenario: refuteKnownOwnGroup
  Given own PID 100 and own group 200
  When  the rule checks 200
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteWrappingPid</summary>

```gherkin
@test @refuted @refuteWrappingPid
Scenario: refuteWrappingPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2147483648
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteOwnPid</summary>

```gherkin
@test @refuted @refuteOwnPid
Scenario: refuteOwnPid
  Given own PID 100 and an unknown own group
  When  the rule checks 100
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteUnknownGroup</summary>

```gherkin
@test @refuted @refuteUnknownGroup
Scenario: refuteUnknownGroup
  Given own PID 100 and an unknown own group
  When  the rule checks 200
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: refuteHighestPid</summary>

```gherkin
@test @refuted @refuteHighestPid
Scenario: refuteHighestPid
  Given own PID 100 and own group 200
  When  the rule checks 2147483647
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: refuteOtherGroup</summary>

```gherkin
@test @refuted @refuteOtherGroup
Scenario: refuteOtherGroup
  Given own PID 100 and own group 200
  When  the rule checks 300
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: refuteInitPid</summary>

```gherkin
@test @refuted @refuteInitPid
Scenario: refuteInitPid
  Given own PID 100 and an unknown own group
  When  the rule checks 1
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteLowestPid</summary>

```gherkin
@test @refuted @refuteLowestPid
Scenario: refuteLowestPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: isSafeGroupId refuses NaN, a number the proof's integers don't include</summary>

```gherkin
@unit @passed
Scenario: isSafeGroupId refuses NaN, a number the proof's integers don't include
  Given own PID 100, with the own group unknown and with own group 200
  When  the rule checks NaN
  Then  it refuses it both times
```

</details>

Still open: Off Linux, or when /proc/self/stat can't be read, the own group is unknown and the rule promises nothing about it: a PID that is the real own group is accepted there. Reading it on macOS needs getpgrp(), through the native module or a spawn.

</details>

<details>
<summary>pdd-kit checks every process group it signals with that rule, and refuses a PID that isn't an integer</summary>

```mermaid
flowchart LR
    stop["stop a tool's commands"] --> check["process group rule"] --> kill["process.kill(-4242)"]
    check -- refused --> none["no signal sent"]
```

**Caption:** Every process group signal goes through the rule first, and a refused PID sends nothing.

**Tests**

<details>
<summary>Scenario: isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids</summary>

```gherkin
@integration @passed
Scenario: isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids
  Given the PIDs 0, 1, -5, 2.5, 4294967296, its own PID and its own group
  When  each is checked
  Then  each is refused
```

</details>

<details>
<summary>Scenario: packages/core/src/process-group.ts is the sole tracked JS/TS file calling process.kill with a negated or unsafe pid, and no tracked shell script uses kill -- -PGID</summary>

```gherkin
@integration @passed
Scenario: packages/core/src/process-group.ts is the sole tracked JS/TS file calling process.kill with a negated or unsafe pid, and no tracked shell script uses kill -- -PGID
  Given the repository's tracked files
  When  the scan runs
  Then  only process-group.ts signals a process group
```

</details>

</details>

<details>
<summary>The reading records the line comments and blanks the characters its rules read</summary>

```mermaid
flowchart LR
  T["a C text"] --> R["readCText with one reading"]
  T --> Rules["readComments and readMask"]
  R --> Same["the same comment starts and masked texts"]
  Rules --> Same
```

**Caption:** One loop over the text records the comments and blanks the characters a reading's rules give.

**Formal spec**

[`c-rules.ts:1376-1389`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1376-L1389)

```typescript
export function readCText(text: string, r: CRead): CMasks {
  //@ type p nat
  //@ type next nat
  // The reading records the line comments and blanks the characters its rules read
  //@ ensures \result.starts.length === readComments(text, r).length
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] === readComments(text, r)[i])
  //@ ensures \result.code === readMask(text, r, false)
  //@ ensures \result.uncommented === readMask(text, r, true)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.starts.length ==> \result.starts[i] < \result.starts[j]))
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] < text.length)
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(i: nat, i < \result.ends.length ==> \result.ends[i] === lineEndFrom(text, r, readComments(text, r)[i], readComments(text, r)[i]))
```

[`c-rules.ts:510-513`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L510-L513)

```typescript
/** A rule: where the line comments `r` reads in `text` start. */
export function readComments(text: string, r: CRead): Offset[] {
  return commentsFrom(text, r, 0, 0, splicesFrom(text, r, 0, 0), true, 0);
}
```

[`c-rules.ts:515-518`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L515-L518)

```typescript
/** A rule: `text` with each character `r` blanks in the code (or, with `commentsOnly`, in the uncommented text) a space. */
export function readMask(text: string, r: CRead, commentsOnly: boolean): string {
  return maskFrom(text, r, commentsOnly, 0, 0, splicesFrom(text, r, 0, 0), true, 0, 0, 0, false);
}
```

[`c-rules.ts:473-489`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L473-L489)

```typescript
/**
 * A rule: where the line comments `r` reads from `p` on start. `tokenEnd` is where the token `p` is in ends, `next`
 * where the logical character at or after `p` starts, `lineStart` whether the next token starts its logical line, and
 * `prev` what the logical characters before `p` end in (prevAfter).
 */
export function commentsFrom(text: string, r: CRead, p: number, tokenEnd: number, next: number, lineStart: boolean, prev: Prev): Offset[] {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return [];
  if (p < next) return commentsFrom(text, r, p + 1, tokenEnd, next, lineStart, prev);
  const c = logicalChar(text, r, p);
  if (p < tokenEnd) return commentsFrom(text, r, p + 1, tokenEnd, logicalNext(text, r, p), lineStart, prevAfter(prev, c));
  const t = cSpan(text, r, p, lineStart, prev);
  const rest = commentsFrom(text, r, p + 1, t.end, logicalNext(text, r, p), t.lineStart, prevAfter(prev, c));
  return t.lineComment ? [p].concat(rest) : rest;
}
```

[`c-rules.ts:491-508`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L491-L508)

```typescript
/**
 * A rule: `text` from `p` on with each character `r` blanks a space: in the code, every character of a comment, a
 * literal's contents or a preprocessor line; in the uncommented text (`commentsOnly`), a comment's. Newlines and
 * carriage returns stay. `from`, `to` and `comment` are those of the token `p` is in.
 */
export function maskFrom(text: string, r: CRead, commentsOnly: boolean, p: number, tokenEnd: number, next: number, lineStart: boolean, prev: Prev, from: number, to: number, comment: boolean): string {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return "";
  const ch = text.slice(p, p + 1);
  const keep = ch === "\n" || ch === "\r";
  if (p < next) return ((!keep && p >= from && p < to && (comment || !commentsOnly)) ? " " : ch) + maskFrom(text, r, commentsOnly, p + 1, tokenEnd, next, lineStart, prev, from, to, comment);
  const c = logicalChar(text, r, p);
  if (p < tokenEnd) return ((!keep && p >= from && p < to && (comment || !commentsOnly)) ? " " : ch) + maskFrom(text, r, commentsOnly, p + 1, tokenEnd, logicalNext(text, r, p), lineStart, prevAfter(prev, c), from, to, comment);
  const t = cSpan(text, r, p, lineStart, prev);
  return ((!keep && p >= t.from && p < t.to && (t.comment || !commentsOnly)) ? " " : ch) + maskFrom(text, r, commentsOnly, p + 1, t.end, logicalNext(text, r, p), t.lineStart, prevAfter(prev, c), t.from, t.to, t.comment);
}
```

[`c-rules.ts:455-471`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L455-L471)

```typescript
/**
 * A rule: the token of `text` that starts at `p` as `r` reads it: a preprocessor line, opened by `#` or its digraph `%:`
 * first on its logical line, runs to the newline that ends it, and where the reading stops inside one, it runs to the end
 * of the text and blanks nothing; any other token is plainSpan's.
 */
export function cSpan(text: string, r: CRead, p: number, lineStart: boolean, prev: Prev): CToken {
  //@ type p nat
  const c = logicalChar(text, r, p);
  const p1 = logicalNext(text, r, p);
  if (lineStart && (c === "#" || (c === "%" && logicalChar(text, r, p1) === ":"))) {
    const name = c === "#" ? p1 : logicalNext(text, r, p1);
    const directiveEnd = directiveEndFrom(text, r, name, name, name, 0);
    const stopped = directiveEnd < text.length && logicalChar(text, r, directiveEnd) !== "\n";
    return { end: stopped ? text.length : directiveEnd, from: p, to: stopped ? p : directiveEnd, comment: false, lineComment: false, lineStart: false };
  }
  return plainSpan(text, r, p, lineStart, prev);
}
```

[`c-rules.ts:393-435`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L393-L435)

```typescript
/**
 * A rule: the token of `text` that starts at `p` as `r` reads it, but a preprocessor line, of the kind plainKind reads
 * there: `lineStart` says whether only white space and block comments come before it on its logical line, and `prev`
 * what the logical characters before it end in (prevAfter). Where the reading stops, the token runs to the end of the
 * text and blanks nothing.
 */
export function plainSpan(text: string, r: CRead, p: number, lineStart: boolean, prev: Prev): CToken {
  //@ type p nat
  const kind = plainKind(text, r, p, prev);
  const p1 = logicalNext(text, r, p);
  if (kind === 0) return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: true };
  if (kind === 1) return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: lineStart };
  if (kind === 2) {
    const lineEndAt = lineEndFrom(text, r, p, p);
    return { end: lineEndAt, from: p, to: lineEndAt, comment: true, lineComment: true, lineStart: false };
  }
  if (kind === 3) {
    const contents = logicalNext(text, r, p1);
    const blockEndAt = blockEndFrom(text, r, contents, contents, false);
    return { end: blockEndAt, from: p, to: blockEndAt, comment: true, lineComment: false, lineStart: lineStart };
  }
  if (kind === 8) return { end: text.length, from: p, to: p, comment: false, lineComment: false, lineStart: false };
  if (kind === 4) {
    const contentsStart = rawQuoteAt(text, r, p) + 1;
    const delimiterEnd = delimiterEndFrom(text, r, contentsStart, contentsStart);
    const valid = text.slice(delimiterEnd, delimiterEnd + 1) === "(";
    const close = valid ? ")" + text.slice(contentsStart, delimiterEnd) + "\"" : "\"";
    const closing = findFrom(text, close, valid ? delimiterEnd : contentsStart);
    const rawEnd = closing >= text.length ? text.length : closing + close.length;
    return { end: rawEnd + splicesFrom(text, r, rawEnd, 0), from: contentsStart, to: closing >= text.length ? text.length : rawEnd - 1, comment: false, lineComment: false, lineStart: false };
  }
  if (kind === 5) {
    const quote = logicalChar(text, r, p);
    const contentsEnd = quoteCloseFrom(text, r, quote, p1, p1, false);
    const quoted = contentsEnd < text.length && logicalChar(text, r, contentsEnd) === quote ? logicalNext(text, r, contentsEnd) : contentsEnd;
    return { end: quoted, from: p1, to: contentsEnd, comment: false, lineComment: false, lineStart: false };
  }
  if (kind === 6) {
    const numberEndAt = numberEndFrom(text, r, p1, p1, false);
    return { end: numberEndAt, from: p, to: p, comment: false, lineComment: false, lineStart: false };
  }
  return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: false };
}
```

**Tests**

<details>
<summary>Scenario: spotURawPrefix</summary>

```gherkin
@test @proved @spotURawPrefix
Scenario: spotURawPrefix
  Given the C text uR"(\n// t )"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotUpperURawPrefix</summary>

```gherkin
@test @proved @spotUpperURawPrefix
Scenario: spotUpperURawPrefix
  Given the C text UR"(\n// t )"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotLRawPrefix</summary>

```gherkin
@test @proved @spotLRawPrefix
Scenario: spotLRawPrefix
  Given the C text LR"(\n// t )"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotRawAfterIdentifier</summary>

```gherkin
@test @proved @spotRawAfterIdentifier
Scenario: spotRawAfterIdentifier
  Given the C text xR"(\n// t )"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteRawAfterIdentifier</summary>

```gherkin
@test @refuted @refuteRawAfterIdentifier
Scenario: refuteRawAfterIdentifier
  Given the C text xR"(\n// t )"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotRawAfterIdentifier proves 1
```

</details>

<details>
<summary>Scenario: spotSpaceDelimiter</summary>

```gherkin
@test @proved @spotSpaceDelimiter
Scenario: spotSpaceDelimiter
  Given the C text R"a b(\n"\n// t )a b"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteSpaceDelimiter</summary>

```gherkin
@test @refuted @refuteSpaceDelimiter
Scenario: refuteSpaceDelimiter
  Given the C text R"a b(\n"\n// t )a b"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment, which it can't: spotSpaceDelimiter proves 1
```

</details>

<details>
<summary>Scenario: spotAtDelimiterGcc</summary>

```gherkin
@test @proved @spotAtDelimiterGcc
Scenario: spotAtDelimiterGcc
  Given the C text R"@(\n"\n// t )@"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteAtDelimiterGcc</summary>

```gherkin
@test @refuted @refuteAtDelimiterGcc
Scenario: refuteAtDelimiterGcc
  Given the C text R"@(\n"\n// t )@"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotAtDelimiterGcc proves 1
```

</details>

<details>
<summary>Scenario: spotAtDelimiterClang</summary>

```gherkin
@test @proved @spotAtDelimiterClang
Scenario: spotAtDelimiterClang
  Given the C text R"@(\n"\n// t )@"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotBacktickDelimiterGcc</summary>

```gherkin
@test @proved @spotBacktickDelimiterGcc
Scenario: spotBacktickDelimiterGcc
  Given the C text R"`(\n"\n// t )`"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: spotBacktickDelimiterClang</summary>

```gherkin
@test @proved @spotBacktickDelimiterClang
Scenario: spotBacktickDelimiterClang
  Given the C text R"`(\n"\n// t )`"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotMidLineHashNotDirective</summary>

```gherkin
@test @proved @spotMidLineHashNotDirective
Scenario: spotMidLineHashNotDirective
  Given the C text x # // t
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteMidLineHashNotDirective</summary>

```gherkin
@test @refuted @refuteMidLineHashNotDirective
Scenario: refuteMidLineHashNotDirective
  Given the C text x # // t
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotMidLineHashNotDirective proves 1
```

</details>

<details>
<summary>Scenario: spotTrigraphDirective</summary>

```gherkin
@test @proved @spotTrigraphDirective
Scenario: spotTrigraphDirective
  Given the C text ??=define M // t
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteTrigraphDirective</summary>

```gherkin
@test @refuted @refuteTrigraphDirective
Scenario: refuteTrigraphDirective
  Given the C text ??=define M // t
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotTrigraphDirective proves 0
```

</details>

<details>
<summary>Scenario: spotNoTrigraphDirective</summary>

```gherkin
@test @proved @spotNoTrigraphDirective
Scenario: spotNoTrigraphDirective
  Given the C text ??=define M // t
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: spotDigitAfterLetter</summary>

```gherkin
@test @proved @spotDigitAfterLetter
Scenario: spotDigitAfterLetter
  Given the C text a1'0' // t'
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteDigitAfterLetter</summary>

```gherkin
@test @refuted @refuteDigitAfterLetter
Scenario: refuteDigitAfterLetter
  Given the C text a1'0' // t'
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotDigitAfterLetter proves 1
```

</details>

<details>
<summary>Scenario: spotDotDigitNumber</summary>

```gherkin
@test @proved @spotDotDigitNumber
Scenario: spotDotDigitNumber
  Given the C text .1'0' // t'
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotExponentSign</summary>

```gherkin
@test @proved @spotExponentSign
Scenario: spotExponentSign
  Given the C text 1e+0'1' // t'
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotBlanksToTextEnd</summary>

```gherkin
@test @proved @spotBlanksToTextEnd
Scenario: spotBlanksToTextEnd
  Given the text of a space and a tab
  When  blanksLength counts the spaces and tabs from 0
  Then  it counts 2, to the end of the text
```

</details>

<details>
<summary>Scenario: spotNewlineToken</summary>

```gherkin
@test @proved @spotNewlineToken
Scenario: spotNewlineToken
  Given the C text \nx
  When  the GNU C17 reading with gcc's lexer reads the token at 0
  Then  the token is no comment
```

</details>

<details>
<summary>Scenario: spotNumberStopsAtQuote</summary>

```gherkin
@test @proved @spotNumberStopsAtQuote
Scenario: spotNumberStopsAtQuote
  Given the C text 1"+ // a"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteNumberStopsAtQuote</summary>

```gherkin
@test @refuted @refuteNumberStopsAtQuote
Scenario: refuteNumberStopsAtQuote
  Given the C text 1"+ // a"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotNumberStopsAtQuote proves 0
```

</details>

<details>
<summary>Scenario: spotTildeDelimiter</summary>

```gherkin
@test @proved @spotTildeDelimiter
Scenario: spotTildeDelimiter
  Given the C text R"~(\n"\n// t )~"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteTildeDelimiter</summary>

```gherkin
@test @refuted @refuteTildeDelimiter
Scenario: refuteTildeDelimiter
  Given the C text R"~(\n"\n// t )~"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotTildeDelimiter proves 0
```

</details>

<details>
<summary>Scenario: spotRawStringHidesComment</summary>

```gherkin
@test @proved @spotRawStringHidesComment
Scenario: spotRawStringHidesComment
  Given the C text R"x(\n// t )x"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteRawStringHidesComment</summary>

```gherkin
@test @refuted @refuteRawStringHidesComment
Scenario: refuteRawStringHidesComment
  Given the C text R"x(\n// t )x"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotRawStringHidesComment proves 0
```

</details>

<details>
<summary>Scenario: spotNoRawStringInIsoC</summary>

```gherkin
@test @proved @spotNoRawStringInIsoC
Scenario: spotNoRawStringInIsoC
  Given the C text R"x(\n// t )x"
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteNoRawStringInIsoC</summary>

```gherkin
@test @refuted @refuteNoRawStringInIsoC
Scenario: refuteNoRawStringInIsoC
  Given the C text R"x(\n// t )x"
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotNoRawStringInIsoC proves 1
```

</details>

<details>
<summary>Scenario: spotPrefixedRawString</summary>

```gherkin
@test @proved @spotPrefixedRawString
Scenario: spotPrefixedRawString
  Given the C text u8R"(\n// t )"
  When  the GNU C23 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotSplicedRawPrefix</summary>

```gherkin
@test @proved @spotSplicedRawPrefix
Scenario: spotSplicedRawPrefix
  Given the C text R\\\n"x(\n// t )x"
  When  the GNU C17 reading with the standard's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotRefusedDelimiter</summary>

```gherkin
@test @proved @spotRefusedDelimiter
Scenario: spotRefusedDelimiter
  Given the C text R"0123456789abcdef0(\n// t\n"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteRefusedDelimiter</summary>

```gherkin
@test @refuted @refuteRefusedDelimiter
Scenario: refuteRefusedDelimiter
  Given the C text R"0123456789abcdef0(\n// t\n"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotRefusedDelimiter proves 0
```

</details>

<details>
<summary>Scenario: spotDollarDelimiterGcc</summary>

```gherkin
@test @proved @spotDollarDelimiterGcc
Scenario: spotDollarDelimiterGcc
  Given the C text R"$(\n"\n// t )$"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteDollarDelimiterGcc</summary>

```gherkin
@test @refuted @refuteDollarDelimiterGcc
Scenario: refuteDollarDelimiterGcc
  Given the C text R"$(\n"\n// t )$"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotDollarDelimiterGcc proves 1
```

</details>

<details>
<summary>Scenario: spotDollarDelimiterClang</summary>

```gherkin
@test @proved @spotDollarDelimiterClang
Scenario: spotDollarDelimiterClang
  Given the C text R"$(\n"\n// t )$"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotMultiCharConstant</summary>

```gherkin
@test @proved @spotMultiCharConstant
Scenario: spotMultiCharConstant
  Given the C text 'ab'"' // x
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteMultiCharConstant</summary>

```gherkin
@test @refuted @refuteMultiCharConstant
Scenario: refuteMultiCharConstant
  Given the C text 'ab'"' // x
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotMultiCharConstant proves 0
```

</details>

<details>
<summary>Scenario: spotDigitSeparator</summary>

```gherkin
@test @proved @spotDigitSeparator
Scenario: spotDigitSeparator
  Given the C text 1'0' // x'
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteDigitSeparator</summary>

```gherkin
@test @refuted @refuteDigitSeparator
Scenario: refuteDigitSeparator
  Given the C text 1'0' // x'
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotDigitSeparator proves 0
```

</details>

<details>
<summary>Scenario: spotNoDigitSeparator</summary>

```gherkin
@test @proved @spotNoDigitSeparator
Scenario: spotNoDigitSeparator
  Given the C text 1'0' // x'
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: spotGnu17NoDigitSeparator</summary>

```gherkin
@test @proved @spotGnu17NoDigitSeparator
Scenario: spotGnu17NoDigitSeparator
  Given the C text 1'0' // x'
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteGnu17NoDigitSeparator</summary>

```gherkin
@test @refuted @refuteGnu17NoDigitSeparator
Scenario: refuteGnu17NoDigitSeparator
  Given the C text 1'0' // x'
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotGnu17NoDigitSeparator proves 1
```

</details>

<details>
<summary>Scenario: spotTrigraphEscape</summary>

```gherkin
@test @proved @spotTrigraphEscape
Scenario: spotTrigraphEscape
  Given the C text "??/" // x"
  When  the ISO C17 reading with the standard's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteTrigraphEscape</summary>

```gherkin
@test @refuted @refuteTrigraphEscape
Scenario: refuteTrigraphEscape
  Given the C text "??/" // x"
  When  the ISO C17 reading with the standard's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotTrigraphEscape proves 0
```

</details>

<details>
<summary>Scenario: spotDigraphDirective</summary>

```gherkin
@test @proved @spotDigraphDirective
Scenario: spotDigraphDirective
  Given the C text %:define M \\\n// t
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteDigraphDirective</summary>

```gherkin
@test @refuted @refuteDigraphDirective
Scenario: refuteDigraphDirective
  Given the C text %:define M \\\n// t
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotDigraphDirective proves 0
```

</details>

<details>
<summary>Scenario: spotBlockBeforeHash</summary>

```gherkin
@test @proved @spotBlockBeforeHash
Scenario: spotBlockBeforeHash
  Given the C text /* a */ # x // t
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteBlockBeforeHash</summary>

```gherkin
@test @refuted @refuteBlockBeforeHash
Scenario: refuteBlockBeforeHash
  Given the C text /* a */ # x // t
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotBlockBeforeHash proves 0
```

</details>

<details>
<summary>Scenario: spotMaskedCode</summary>

```gherkin
@test @proved @spotMaskedCode
Scenario: spotMaskedCode
  Given the C text "ab" // c d\n# define\nx
  When  the ISO C23 reading with gcc's lexer masks its code
  Then  the code is ""  "       \n        \nx"
```

</details>

<details>
<summary>Scenario: spotMaskedComments</summary>

```gherkin
@test @proved @spotMaskedComments
Scenario: spotMaskedComments
  Given the C text "ab" // c d\n# define\nx
  When  the ISO C23 reading with gcc's lexer masks its uncommented text
  Then  the uncommented text is ""ab"       \n# define\nx"
```

</details>

<details>
<summary>Scenario: spotDollarBeforeRaw</summary>

```gherkin
@test @proved @spotDollarBeforeRaw
Scenario: spotDollarBeforeRaw
  Given the C text $R"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteDollarBeforeRaw</summary>

```gherkin
@test @refuted @refuteDollarBeforeRaw
Scenario: refuteDollarBeforeRaw
  Given the C text $R"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotDollarBeforeRaw proves 0
```

</details>

<details>
<summary>Scenario: spotNonAsciiBeforeRaw</summary>

```gherkin
@test @proved @spotNonAsciiBeforeRaw
Scenario: spotNonAsciiBeforeRaw
  Given the C text \u00e9R"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteNonAsciiBeforeRaw</summary>

```gherkin
@test @refuted @refuteNonAsciiBeforeRaw
Scenario: refuteNonAsciiBeforeRaw
  Given the C text \u00e9R"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotNonAsciiBeforeRaw proves 0
```

</details>

<details>
<summary>Scenario: spotBraceBeforeRaw</summary>

```gherkin
@test @proved @spotBraceBeforeRaw
Scenario: spotBraceBeforeRaw
  Given the C text }R"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteBraceBeforeRaw</summary>

```gherkin
@test @refuted @refuteBraceBeforeRaw
Scenario: refuteBraceBeforeRaw
  Given the C text }R"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotBraceBeforeRaw proves 0
```

</details>

<details>
<summary>Scenario: spotUcnBeforeRaw</summary>

```gherkin
@test @proved @spotUcnBeforeRaw
Scenario: spotUcnBeforeRaw
  Given the C text \\u00A9R"(\n// t )"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteUcnBeforeRaw</summary>

```gherkin
@test @refuted @refuteUcnBeforeRaw
Scenario: refuteUcnBeforeRaw
  Given the C text \\u00A9R"(\n// t )"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotUcnBeforeRaw proves 0
```

</details>

<details>
<summary>Scenario: spotPartUcnBeforeRaw</summary>

```gherkin
@test @proved @spotPartUcnBeforeRaw
Scenario: spotPartUcnBeforeRaw
  Given the C text \\u00R"(\n// t )"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refutePartUcnBeforeRaw</summary>

```gherkin
@test @refuted @refutePartUcnBeforeRaw
Scenario: refutePartUcnBeforeRaw
  Given the C text \\u00R"(\n// t )"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment, which it can't: spotPartUcnBeforeRaw proves 1
```

</details>

<details>
<summary>Scenario: spotNonAsciiInNumber</summary>

```gherkin
@test @proved @spotNonAsciiInNumber
Scenario: spotNonAsciiInNumber
  Given the C text 1\u00e9'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteNonAsciiInNumber</summary>

```gherkin
@test @refuted @refuteNonAsciiInNumber
Scenario: refuteNonAsciiInNumber
  Given the C text 1\u00e9'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotNonAsciiInNumber proves 0
```

</details>

<details>
<summary>Scenario: spotDollarInNumber</summary>

```gherkin
@test @proved @spotDollarInNumber
Scenario: spotDollarInNumber
  Given the C text 1$'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteDollarInNumber</summary>

```gherkin
@test @refuted @refuteDollarInNumber
Scenario: refuteDollarInNumber
  Given the C text 1$'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotDollarInNumber proves 0
```

</details>

<details>
<summary>Scenario: spotUcnInNumber</summary>

```gherkin
@test @proved @spotUcnInNumber
Scenario: spotUcnInNumber
  Given the C text 1\\u00e9'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteUcnInNumber</summary>

```gherkin
@test @refuted @refuteUcnInNumber
Scenario: refuteUcnInNumber
  Given the C text 1\\u00e9'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotUcnInNumber proves 0
```

</details>

<details>
<summary>Scenario: spotUcnBeforeNumber</summary>

```gherkin
@test @proved @spotUcnBeforeNumber
Scenario: spotUcnBeforeNumber
  Given the C text \\u00A91'a "' // t"
  When  the ISO C23 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteUcnBeforeNumber</summary>

```gherkin
@test @refuted @refuteUcnBeforeNumber
Scenario: refuteUcnBeforeNumber
  Given the C text \\u00A91'a "' // t"
  When  the ISO C23 reading with clang's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotUcnBeforeNumber proves 0
```

</details>

<details>
<summary>Scenario: spotNoStopInC17</summary>

```gherkin
@test @proved @spotNoStopInC17
Scenario: spotNoStopInC17
  Given the C text 1\u00e9'a "' // t"
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteNoStopInC17</summary>

```gherkin
@test @refuted @refuteNoStopInC17
Scenario: refuteNoStopInC17
  Given the C text 1\u00e9'a "' // t"
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotNoStopInC17 proves 1
```

</details>

<details>
<summary>Scenario: spotStopInDirective</summary>

```gherkin
@test @proved @spotStopInDirective
Scenario: spotStopInDirective
  Given the C text #d $R"\nx
  When  the GNU C17 reading with gcc's lexer masks its code
  Then  the code is "#d $R"\nx"
```

</details>

<details>
<summary>Scenario: refuteStopInDirective</summary>

```gherkin
@test @refuted @refuteStopInDirective
Scenario: refuteStopInDirective
  Given the C text #d $R"\nx
  When  the GNU C17 reading with gcc's lexer masks its code
  Then  the code is "      \nx", which it can't: spotStopInDirective proves "#d $R"\nx"
```

</details>

<details>
<summary>Scenario: spotDotNumberStops</summary>

```gherkin
@test @proved @spotDotNumberStops
Scenario: spotDotNumberStops
  Given the C text .1$'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteDotNumberStops</summary>

```gherkin
@test @refuted @refuteDotNumberStops
Scenario: refuteDotNumberStops
  Given the C text .1$'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotDotNumberStops proves 0
```

</details>

<details>
<summary>Scenario: spotLongUcnBeforeRaw</summary>

```gherkin
@test @proved @spotLongUcnBeforeRaw
Scenario: spotLongUcnBeforeRaw
  Given the C text \\U0001F600R"(\n// t )"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteLongUcnBeforeRaw</summary>

```gherkin
@test @refuted @refuteLongUcnBeforeRaw
Scenario: refuteLongUcnBeforeRaw
  Given the C text \\U0001F600R"(\n// t )"
  When  the GNU C17 reading with clang's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotLongUcnBeforeRaw proves 0
```

</details>

<details>
<summary>Scenario: spotLongUcnInNumber</summary>

```gherkin
@test @proved @spotLongUcnInNumber
Scenario: spotLongUcnInNumber
  Given the C text 1\\U0001F600'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteLongUcnInNumber</summary>

```gherkin
@test @refuted @refuteLongUcnInNumber
Scenario: refuteLongUcnInNumber
  Given the C text 1\\U0001F600'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotLongUcnInNumber proves 0
```

</details>

<details>
<summary>Scenario: spotNamedUcnInNumber</summary>

```gherkin
@test @proved @spotNamedUcnInNumber
Scenario: spotNamedUcnInNumber
  Given the C text 1\\N{X}'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteNamedUcnInNumber</summary>

```gherkin
@test @refuted @refuteNamedUcnInNumber
Scenario: refuteNamedUcnInNumber
  Given the C text 1\\N{X}'a "' // t"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotNamedUcnInNumber proves 0
```

</details>

<details>
<summary>Scenario: spotBackslashBeforeURaw</summary>

```gherkin
@test @proved @spotBackslashBeforeURaw
Scenario: spotBackslashBeforeURaw
  Given the C text \\uR"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteBackslashBeforeURaw</summary>

```gherkin
@test @refuted @refuteBackslashBeforeURaw
Scenario: refuteBackslashBeforeURaw
  Given the C text \\uR"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotBackslashBeforeURaw proves 0
```

</details>

<details>
<summary>Scenario: spotBackslashBeforeUpperURaw</summary>

```gherkin
@test @proved @spotBackslashBeforeUpperURaw
Scenario: spotBackslashBeforeUpperURaw
  Given the C text \\UR"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: refuteBackslashBeforeUpperURaw</summary>

```gherkin
@test @refuted @refuteBackslashBeforeUpperURaw
Scenario: refuteBackslashBeforeUpperURaw
  Given the C text \\UR"\nR"(\n// t\n)"
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotBackslashBeforeUpperURaw proves 0
```

</details>

<details>
<summary>Scenario: spotStopInDirectiveLiteral</summary>

```gherkin
@test @proved @spotStopInDirectiveLiteral
Scenario: spotStopInDirectiveLiteral
  Given the C text #d "ab" $R"\nx
  When  the GNU C17 reading with gcc's lexer masks its code
  Then  the code is "#d "ab" $R"\nx"
```

</details>

<details>
<summary>Scenario: refuteStopInDirectiveLiteral</summary>

```gherkin
@test @refuted @refuteStopInDirectiveLiteral
Scenario: refuteStopInDirectiveLiteral
  Given the C text #d "ab" $R"\nx
  When  the GNU C17 reading with gcc's lexer masks its code
  Then  the code is "#d "  " $R"\nx", which it can't: spotStopInDirectiveLiteral proves "#d "ab" $R"\nx"
```

</details>

<details>
<summary>Scenario: spotNoRawStringInIsoC23</summary>

```gherkin
@test @proved @spotNoRawStringInIsoC23
Scenario: spotNoRawStringInIsoC23
  Given the C text R"(\n// t )"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteNoRawStringInIsoC23</summary>

```gherkin
@test @refuted @refuteNoRawStringInIsoC23
Scenario: refuteNoRawStringInIsoC23
  Given the C text R"(\n// t )"
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records no line comment, which it can't: spotNoRawStringInIsoC23 proves 1
```

</details>

<details>
<summary>Scenario: spotUnclosedRawEnd</summary>

```gherkin
@test @proved @spotUnclosedRawEnd
Scenario: spotUnclosedRawEnd
  Given the C text R"x(ab
  When  the GNU C17 reading with gcc's lexer reads the token at 0
  Then  the token ends at 6
```

</details>

<details>
<summary>Scenario: refuteUnclosedRawEnd</summary>

```gherkin
@test @refuted @refuteUnclosedRawEnd
Scenario: refuteUnclosedRawEnd
  Given the C text R"x(ab
  When  the GNU C17 reading with gcc's lexer reads the token at 0
  Then  the token ends at 10, which it can't: spotUnclosedRawEnd proves 6
```

</details>

<details>
<summary>Scenario: spotStopToken</summary>

```gherkin
@test @proved @spotStopToken
Scenario: spotStopToken
  Given the C text $1
  When  the ISO C23 reading with gcc's lexer reads the token at 1
  Then  the token is no comment
```

</details>

<details>
<summary>Scenario: refuteStopToken</summary>

```gherkin
@test @refuted @refuteStopToken
Scenario: refuteStopToken
  Given the C text $1
  When  the ISO C23 reading with gcc's lexer reads the token at 1
  Then  the token is a comment, which it can't: spotStopToken proves false
```

</details>

<details>
<summary>Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say</summary>

```gherkin
@integration @passed
Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say
  Given 1,500 seeded C texts of slashes, stars, quotes, backslashes, newlines and carriage returns, trigraphs, raw-string prefixes and delimiters, digits, $ and letters past ASCII
  When  each reading's loops, the agreement and commentLines run in Node
  Then  each reading records and blanks what readComments and readMask say
```

</details>

<details>
<summary>Scenario: in each C dialect, the reading records a line comment exactly where clang's raw lexer starts one</summary>

```gherkin
@integration @passed
Scenario: in each C dialect, the reading records a line comment exactly where clang's raw lexer starts one
  Given C sources with comments in strings, character constants, raw strings and preprocessor lines
  When  clang -cc1 -dump-raw-tokens lexes each in C17, GNU C17, C23 and GNU C23
  Then  each reading records a line comment exactly where clang's raw lexer starts one
```

</details>

<details>
<summary>Scenario: a C source's line comments are comments in every dialect clang reads, preprocessor lines and trigraphs among them</summary>

```gherkin
@integration @passed
Scenario: a C source's line comments are comments in every dialect clang reads, preprocessor lines and trigraphs among them
  Given C sources with preprocessor lines and trigraphs
  When  clang lexes each in every dialect
  Then  every comment the readings agree on is a comment in each
```

</details>

</details>

<details>
<summary>The comments come in the order they start</summary>

```mermaid
flowchart LR
  A["comment at 2"] --> B["comment at 9"] --> C["comment at 17"]
  C --> E["each start inside the text"]
```

**Caption:** A reading's comments come in increasing order of their starts, each inside the text.

**Formal spec**

[`c-rules.ts:1376-1389`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1376-L1389)

```typescript
export function readCText(text: string, r: CRead): CMasks {
  //@ type p nat
  //@ type next nat
  //@ ensures \result.starts.length === readComments(text, r).length
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] === readComments(text, r)[i])
  //@ ensures \result.code === readMask(text, r, false)
  //@ ensures \result.uncommented === readMask(text, r, true)
  // The comments come in the order they start
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.starts.length ==> \result.starts[i] < \result.starts[j]))
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] < text.length)
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(i: nat, i < \result.ends.length ==> \result.ends[i] === lineEndFrom(text, r, readComments(text, r)[i], readComments(text, r)[i]))
```

**Tests**

<details>
<summary>Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say</summary>

```gherkin
@integration @passed
Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say
  Given 1,500 seeded C texts of slashes, stars, quotes, backslashes, newlines and carriage returns, trigraphs, raw-string prefixes and delimiters, digits, $ and letters past ASCII
  When  each reading's loops, the agreement and commentLines run in Node
  Then  each reading's comment starts are readComments' list, in the order they start
```

</details>

<details>
<summary>Scenario: in each C dialect, the reading records a line comment exactly where clang's raw lexer starts one</summary>

```gherkin
@integration @passed
Scenario: in each C dialect, the reading records a line comment exactly where clang's raw lexer starts one
  Given C sources with comments in strings, character constants, raw strings and preprocessor lines
  When  clang -cc1 -dump-raw-tokens lexes each in C17, GNU C17, C23 and GNU C23
  Then  each reading's comment starts, in order, are the ones clang's raw lexer starts
```

</details>

</details>

<details>
<summary>Each comment ends at the newline that ends its line</summary>

```mermaid
flowchart LR
  S["// a, a backslash, a newline, b"] -->|splice| L["one logical line"]
  L --> E["the comment ends at the next newline"]
```

**Caption:** A comment ends at the newline that ends its logical line, past any line splice.

**Formal spec**

[`c-rules.ts:1376-1389`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1376-L1389)

```typescript
export function readCText(text: string, r: CRead): CMasks {
  //@ type p nat
  //@ type next nat
  //@ ensures \result.starts.length === readComments(text, r).length
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] === readComments(text, r)[i])
  //@ ensures \result.code === readMask(text, r, false)
  //@ ensures \result.uncommented === readMask(text, r, true)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.starts.length ==> \result.starts[i] < \result.starts[j]))
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] < text.length)
  // Each comment ends at the newline that ends its line
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(i: nat, i < \result.ends.length ==> \result.ends[i] === lineEndFrom(text, r, readComments(text, r)[i], readComments(text, r)[i]))
```

[`c-rules.ts:212-224`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L212-L224)

```typescript
/**
 * A rule: where the logical line that holds `p` ends: at the first logical newline from `p` on, or at the end of the
 * text. `next` is where the logical character at or after `p` starts.
 */
export function lineEndFrom(text: string, r: CRead, p: number, next: number): Offset {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return text.length;
  if (p < next) return lineEndFrom(text, r, p + 1, next);
  if (logicalChar(text, r, p) === "\n") return p;
  return lineEndFrom(text, r, p + 1, logicalNext(text, r, p));
}
```

[`c-rules.ts:136-142`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L136-L142)

```typescript
/** A rule: where the logical character after the one at `p` starts: past it and the line splices after it. */
export function logicalNext(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === logicalNext(text, r, p)
  return p + charLength(text, r, p) + splicesFrom(text, r, p + charLength(text, r, p), 0);
}
```

[`c-rules.ts:97-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L97-L109)

```typescript
/**
 * A rule: how many characters the line splices that run from `p` take, `left` characters of the one before `p` still to
 * come.
 */
export function splicesFrom(text: string, r: CRead, p: number, left: number): Offset {
  //@ type p nat
  //@ type left nat
  //@ decreases text.length - p
  if (p >= text.length) return 0;
  if (left > 0) return 1 + splicesFrom(text, r, p + 1, left - 1);
  if (spliceLength(text, r, p) === 0) return 0;
  return 1 + splicesFrom(text, r, p + 1, spliceLength(text, r, p) - 1);
}
```

[`c-rules.ts:73-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L73-L88)

```typescript
/**
 * A rule: how many characters the line splice at `p` takes, `blanks` being how many blanks follow its backslash, or 0
 * when none starts there: a backslash (or `??/` where the reading takes trigraphs), then, for gcc and clang, the blanks,
 * then a newline; clang takes a line feed and a carriage return after the backslash as one newline.
 */
export function spliceWith(text: string, r: CRead, p: number, blanks: number): Offset {
  //@ type p nat
  //@ type blanks nat
  //@ ensures \result === spliceWith(text, r, p, blanks)
  const backslash = backslashLength(text, r, p);
  if (backslash === 0) return 0;
  const spaced = r.lexer === 0 ? 0 : blanks;
  const after = p + backslash + spaced;
  const newline = r.lexer === 2 && text.slice(after, after + 1) === "\n" && text.slice(after + 1, after + 2) === "\r" ? 2 : newlineLength(text, after);
  return newline === 0 ? 0 : backslash + spaced + newline;
}
```

[`c-rules.ts:43-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L43-L51)

```typescript
/** A rule: how many characters the newline at `p` takes: two for a carriage return and line feed, one for either alone, none for anything else. */
export function newlineLength(text: string, p: number): Offset {
  //@ type p nat
  //@ ensures \result === newlineLength(text, p)
  const c = text.slice(p, p + 1);
  if (c === "\r" && text.slice(p + 1, p + 2) === "\n") return 2;
  if (c === "\r" || c === "\n") return 1;
  return 0;
}
```

**Tests**

<details>
<summary>Scenario: spotCrLfSplice</summary>

```gherkin
@test @proved @spotCrLfSplice
Scenario: spotCrLfSplice
  Given the C text // a\\\r\nb // c
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteCrLfSplice</summary>

```gherkin
@test @refuted @refuteCrLfSplice
Scenario: refuteCrLfSplice
  Given the C text // a\\\r\nb // c
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 2 line comments, which it can't: spotCrLfSplice proves 1
```

</details>

<details>
<summary>Scenario: spotSpacedSplice</summary>

```gherkin
@test @proved @spotSpacedSplice
Scenario: spotSpacedSplice
  Given the C text // a \\ \n// b
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteSpacedSplice</summary>

```gherkin
@test @refuted @refuteSpacedSplice
Scenario: refuteSpacedSplice
  Given the C text // a \\ \n// b
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 2 line comments, which it can't: spotSpacedSplice proves 1
```

</details>

<details>
<summary>Scenario: spotBareSpliceOnly</summary>

```gherkin
@test @proved @spotBareSpliceOnly
Scenario: spotBareSpliceOnly
  Given the C text // a \\ \n// b
  When  the GNU C17 reading with the standard's lexer reads its line comments
  Then  it records 2 line comments
```

</details>

<details>
<summary>Scenario: spotTabVtFfSplice</summary>

```gherkin
@test @proved @spotTabVtFfSplice
Scenario: spotTabVtFfSplice
  Given the C text // a \\\t\v\f\n// b
  When  the GNU C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: spotTabVtFfBareOnly</summary>

```gherkin
@test @proved @spotTabVtFfBareOnly
Scenario: spotTabVtFfBareOnly
  Given the C text // a \\\t\v\f\n// b
  When  the GNU C17 reading with the standard's lexer reads its line comments
  Then  it records 2 line comments
```

</details>

<details>
<summary>Scenario: spotTrigraphSplice</summary>

```gherkin
@test @proved @spotTrigraphSplice
Scenario: spotTrigraphSplice
  Given the C text // a ??/\n// b
  When  the ISO C17 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: spotLfCrSpliceClang</summary>

```gherkin
@test @proved @spotLfCrSpliceClang
Scenario: spotLfCrSpliceClang
  Given the C text // a \\\n\r// b
  When  the ISO C23 reading with clang's lexer reads its line comments
  Then  it records 1 line comment
```

</details>

<details>
<summary>Scenario: refuteLfCrSpliceClang</summary>

```gherkin
@test @refuted @refuteLfCrSpliceClang
Scenario: refuteLfCrSpliceClang
  Given the C text // a \\\n\r// b
  When  the ISO C23 reading with clang's lexer reads its line comments
  Then  it records 2 line comments, which it can't: spotLfCrSpliceClang proves 1
```

</details>

<details>
<summary>Scenario: spotLfCrSpliceGcc</summary>

```gherkin
@test @proved @spotLfCrSpliceGcc
Scenario: spotLfCrSpliceGcc
  Given the C text // a \\\n\r// b
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 2 line comments
```

</details>

<details>
<summary>Scenario: spotLoneCarriageReturn</summary>

```gherkin
@test @proved @spotLoneCarriageReturn
Scenario: spotLoneCarriageReturn
  Given the C text // a\r// b
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 2 line comments
```

</details>

<details>
<summary>Scenario: refuteLoneCarriageReturn</summary>

```gherkin
@test @refuted @refuteLoneCarriageReturn
Scenario: refuteLoneCarriageReturn
  Given the C text // a\r// b
  When  the ISO C23 reading with gcc's lexer reads its line comments
  Then  it records 1 line comment, which it can't: spotLoneCarriageReturn proves 2
```

</details>

<details>
<summary>Scenario: spotCrLfOneCharacter</summary>

```gherkin
@test @proved @spotCrLfOneCharacter
Scenario: spotCrLfOneCharacter
  Given the C text \r\nx
  When  the GNU C17 reading with gcc's lexer steps past the logical character at 0
  Then  the next one starts at 2
```

</details>

<details>
<summary>Scenario: spotSpliceAtTextEnd</summary>

```gherkin
@test @proved @spotSpliceAtTextEnd
Scenario: spotSpliceAtTextEnd
  Given the C text a\\\n
  When  the GNU C17 reading with gcc's lexer skips the line splices at 1
  Then  they take 2 characters, to the end of the text
```

</details>

</details>

<details>
<summary>Where both readings blank a character the agreed text blanks it, and elsewhere it keeps the text's own</summary>

```mermaid
flowchart LR
  A["reading a blanks it"] --> B{"and reading b?"}
  B -->|yes| S["a space"]
  B -->|no| K["the text's own character"]
```

**Caption:** Two readings agree on a blank only where both blank the character; elsewhere the text's character stays.

**Formal spec**

[`c-rules.ts:1458-1462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1458-L1462)

```typescript
export function agreeMask(text: string, a: string, b: string): string {
  //@ type k nat
  // Where both readings blank a character the agreed text blanks it, and elsewhere it keeps the text's own
  //@ ensures \result.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.slice(i, i + 1) === (a.slice(i, i + 1) === " " && b.slice(i, i + 1) === " " ? " " : text.slice(i, i + 1)))
```

**Tests**

<details>
<summary>Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say</summary>

```gherkin
@integration @passed
Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say
  Given 1,500 seeded C texts of slashes, stars, quotes, backslashes, newlines and carriage returns, trigraphs, raw-string prefixes and delimiters, digits, $ and letters past ASCII
  When  each reading's loops, the agreement and commentLines run in Node
  Then  agreeMask's text is the two readings' blanks agreed
```

</details>

</details>

<details>
<summary>A comment is kept exactly when the other reading records it from the same slash to the same newline, in the order the comments start</summary>

```mermaid
flowchart LR
  C["comment from slash to newline"] --> Q{"the other reading records the same?"}
  Q -->|yes| K["kept, in start order"]
  Q -->|no| D["dropped"]
```

**Caption:** A comment survives agreeing two readings only when both record it from the same slash to the same newline.

**Formal spec**

[`c-rules.ts:1488-1499`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1488-L1499)

```typescript
export function agreeStarts(starts: number[], ends: number[], rStarts: number[], rEnds: number[]): CComments {
  //@ type i nat
  //@ type j nat
  //@ requires ends.length === starts.length && rEnds.length === rStarts.length
  //@ requires forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
  //@ requires forall(a: nat, forall(b: nat, a < b && b < rStarts.length ==> rStarts[a] < rStarts[b]))
  // A comment is kept exactly when the other reading records it from the same slash to the same newline, in the order the comments start
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> exists(a: nat, a < starts.length && starts[a] === \result.starts[k] && ends[a] === \result.ends[k]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> exists(b: nat, b < rStarts.length && rStarts[b] === \result.starts[k] && rEnds[b] === \result.ends[k]))
  //@ ensures forall(a: nat, a < starts.length ==> exists(b: nat, b < rStarts.length && rStarts[b] === starts[a] && rEnds[b] === ends[a]) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === starts[a] && \result.ends[k] === ends[a]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
```

**Tests**

<details>
<summary>Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say</summary>

```gherkin
@integration @passed
Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say
  Given 1,500 seeded C texts of slashes, stars, quotes, backslashes, newlines and carriage returns, trigraphs, raw-string prefixes and delimiters, digits, $ and letters past ASCII
  When  each reading's loops, the agreement and commentLines run in Node
  Then  the agreed comments are reading 0's comments that every reading records from the same slash to the same newline, in the order they start
```

</details>

</details>

<details>
<summary>A character is blanked exactly where every reading blanks it, and kept as the text's own elsewhere</summary>

```mermaid
flowchart LR
  R["twelve readings"] --> Q{"all twelve blank it?"}
  Q -->|yes| S["a space"]
  Q -->|no| K["the text's own character"]
```

**Caption:** The agreed texts blank a character only where all twelve readings blank it.

**Formal spec**

[`c-rules.ts:1556-1567`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1556-L1567)

```typescript
export function agreeReadings(text: string): CAgreed {
  //@ type n nat
  // A character is blanked exactly where every reading blanks it, and kept as the text's own elsewhere
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.code.slice(i, i + 1) === (allBlank(text, false, i, 12) ? " " : text.slice(i, i + 1)))
  //@ ensures forall(i: nat, i < text.length ==> \result.uncommented.slice(i, i + 1) === (allBlank(text, true, i, 12) ? " " : text.slice(i, i + 1)))
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === \result.starts[k] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === \result.ends[k])))
  //@ ensures forall(a: nat, a < readComments(text, readingOf(0)).length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === readComments(text, readingOf(0))[a] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a]))) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === readComments(text, readingOf(0))[a] && \result.ends[k] === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a])))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> \result.starts[k] >= 0 && \result.starts[k] < text.length)
```

[`c-rules.ts:1540-1547`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1540-L1547)

```typescript
/** A rule: whether readings 0 to `n` - 1 all blank character `i` of `text` (in the uncommented text, with `commentsOnly`). */
export function allBlank(text: string, commentsOnly: boolean, i: number, n: number): boolean {
  //@ type i nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  return allBlank(text, commentsOnly, i, n - 1) && readMask(text, readingOf(n - 1), commentsOnly).slice(i, i + 1) === " ";
}
```

[`c-rules.ts:1527-1538`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1527-L1538)

```typescript
/**
 * A rule: the reading numbered `n` of the twelve the trust gates agree: ISO C17, GNU C17, ISO C23 and GNU C23 in turn,
 * each read with the standard's lexer, gcc's and clang's.
 */
export function readingOf(n: number): CRead {
  //@ type n nat
  //@ ensures \result === readingOf(n)
  if (n < 3) return isoC17(n);
  if (n < 6) return gnuC17(n - 3);
  if (n < 9) return isoC23(n - 6);
  return gnuC23(n - 9);
}
```

**Tests**

<details>
<summary>Scenario: spotAgreedCodeBlanksLiteral</summary>

```gherkin
@test @proved @spotAgreedCodeBlanksLiteral
Scenario: spotAgreedCodeBlanksLiteral
  Given the C text "a"
  When  the twelve readings are agreed
  Then  character 1 of the agreed code is " "
```

</details>

<details>
<summary>Scenario: refuteAgreedCodeBlanksLiteral</summary>

```gherkin
@test @refuted @refuteAgreedCodeBlanksLiteral
Scenario: refuteAgreedCodeBlanksLiteral
  Given the C text "a"
  When  the twelve readings are agreed
  Then  character 1 of the agreed code is "a", which it can't: spotAgreedCodeBlanksLiteral proves " "
```

</details>

<details>
<summary>Scenario: spotAgreedUncommentedKeepsLiteral</summary>

```gherkin
@test @proved @spotAgreedUncommentedKeepsLiteral
Scenario: spotAgreedUncommentedKeepsLiteral
  Given the C text "a"
  When  the twelve readings are agreed
  Then  character 1 of the agreed uncommented text is "a"
```

</details>

<details>
<summary>Scenario: refuteAgreedUncommentedKeepsLiteral</summary>

```gherkin
@test @refuted @refuteAgreedUncommentedKeepsLiteral
Scenario: refuteAgreedUncommentedKeepsLiteral
  Given the C text "a"
  When  the twelve readings are agreed
  Then  character 1 of the agreed uncommented text is " ", which it can't: spotAgreedUncommentedKeepsLiteral proves "a"
```

</details>

<details>
<summary>Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say</summary>

```gherkin
@integration @passed
Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say
  Given 1,500 seeded C texts of slashes, stars, quotes, backslashes, newlines and carriage returns, trigraphs, raw-string prefixes and delimiters, digits, $ and letters past ASCII
  When  each reading's loops, the agreement and commentLines run in Node
  Then  the agreed code and uncommented text blank exactly what all twelve readings blank
```

</details>

<details>
<summary>Scenario: a C source's masked texts keep its length one UTF-16 code unit at a time, astral characters and lone surrogates among them</summary>

```gherkin
@integration @passed
Scenario: a C source's masked texts keep its length one UTF-16 code unit at a time, astral characters and lone surrogates among them
  Given C sources with astral characters and lone surrogates
  When  maskSource masks each
  Then  both masked texts keep the length, one UTF-16 code unit at a time
```

</details>

<details>
<summary>Scenario: a large C source masks in a small heap, since the readings of its dialects are agreed one at a time</summary>

```gherkin
@integration @passed
Scenario: a large C source masks in a small heap, since the readings of its dialects are agreed one at a time
  Given a C source of about two million code units
  When  it masks in a child Node limited to 64 MB
  Then  it finishes, since one reading at a time is agreed
```

</details>

</details>

<details>
<summary>A line comment counts exactly when every reading records it from the same slash to the same newline</summary>

```mermaid
flowchart LR
  C["a comment in reading 0"] --> Q{"recorded the same by all twelve?"}
  Q -->|yes| K["it counts"]
  Q -->|no| N["it counts in no agreement"]
```

**Caption:** A TRUSTED comment that one reading sees inside a literal never counts, since every reading must record it.

**Formal spec**

[`c-rules.ts:1556-1567`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1556-L1567)

```typescript
export function agreeReadings(text: string): CAgreed {
  //@ type n nat
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.code.slice(i, i + 1) === (allBlank(text, false, i, 12) ? " " : text.slice(i, i + 1)))
  //@ ensures forall(i: nat, i < text.length ==> \result.uncommented.slice(i, i + 1) === (allBlank(text, true, i, 12) ? " " : text.slice(i, i + 1)))
  // A line comment counts exactly when every reading records it from the same slash to the same newline
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === \result.starts[k] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === \result.ends[k])))
  //@ ensures forall(a: nat, a < readComments(text, readingOf(0)).length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === readComments(text, readingOf(0))[a] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a]))) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === readComments(text, readingOf(0))[a] && \result.ends[k] === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a])))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> \result.starts[k] >= 0 && \result.starts[k] < text.length)
```

[`c-rules.ts:1527-1538`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1527-L1538)

```typescript
/**
 * A rule: the reading numbered `n` of the twelve the trust gates agree: ISO C17, GNU C17, ISO C23 and GNU C23 in turn,
 * each read with the standard's lexer, gcc's and clang's.
 */
export function readingOf(n: number): CRead {
  //@ type n nat
  //@ ensures \result === readingOf(n)
  if (n < 3) return isoC17(n);
  if (n < 6) return gnuC17(n - 3);
  if (n < 9) return isoC23(n - 6);
  return gnuC23(n - 9);
}
```

**Tests**

<details>
<summary>Scenario: spotAgreedRawStringHidesComment</summary>

```gherkin
@test @proved @spotAgreedRawStringHidesComment
Scenario: spotAgreedRawStringHidesComment
  Given the C text R"(\n// t )"
  When  the twelve readings are agreed
  Then  no line comment counts
```

</details>

<details>
<summary>Scenario: refuteAgreedRawStringHidesComment</summary>

```gherkin
@test @refuted @refuteAgreedRawStringHidesComment
Scenario: refuteAgreedRawStringHidesComment
  Given the C text R"(\n// t )"
  When  the twelve readings are agreed
  Then  1 line comment counts, which it can't: spotAgreedRawStringHidesComment proves 0
```

</details>

<details>
<summary>Scenario: spotAgreedComment</summary>

```gherkin
@test @proved @spotAgreedComment
Scenario: spotAgreedComment
  Given the C text x // t
  When  the twelve readings are agreed
  Then  the first comment that counts starts at 2
```

</details>

<details>
<summary>Scenario: refuteAgreedComment</summary>

```gherkin
@test @refuted @refuteAgreedComment
Scenario: refuteAgreedComment
  Given the C text x // t
  When  the twelve readings are agreed
  Then  the first comment that counts starts at 0, which it can't: spotAgreedComment proves 2
```

</details>

<details>
<summary>Scenario: gcc and clang read inside a literal a TRUSTED comment that $, a letter past ASCII or a universal character name before a raw string or in a C23 number hides</summary>

```gherkin
@integration @passed
Scenario: gcc and clang read inside a literal a TRUSTED comment that $, a letter past ASCII or a universal character name before a raw string or in a C23 number hides
  Given a TRUSTED comment after $, a letter past ASCII or a universal character name, before a raw string or in a C23 number
  When  gcc and clang compile it in each dialect
  Then  where either reads it inside a literal, no agreed comment counts
```

</details>

<details>
<summary>Scenario: a C preprocessor line opened by %:, the digraph of #, reads as one opened by #: the same line comments, on the same lines</summary>

```gherkin
@integration @passed
Scenario: a C preprocessor line opened by %:, the digraph of #, reads as one opened by #: the same line comments, on the same lines
  Given a preprocessor line opened by %: and the same line opened by #
  When  the readings agree each
  Then  both give the same line comments on the same lines
```

</details>

</details>

<details>
<summary>Each start's line is one more than the lines that end before it</summary>

```mermaid
flowchart LR
  T["a, CR LF, b, CR, // c"] --> B["two line ends before 5"]
  B --> L["the comment is on line 3"]
```

**Caption:** A comment's line is one more than the lines that end before it, a CR LF counting once.

**Formal spec**

[`c-rules.ts:1606-1614`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1606-L1614)

```typescript
export function commentLines(text: string, starts: number[]): number[] {
  //@ type k nat
  //@ type c nat
  //@ type line nat
  //@ requires forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
  //@ requires forall(a: nat, a < starts.length ==> starts[a] >= 0 && starts[a] < text.length)
  // Each start's line is one more than the lines that end before it
  //@ ensures \result.length === starts.length
  //@ ensures forall(d: nat, d < starts.length ==> exists(j: nat, starts[d] === j && \result[d] === 1 + lineBreaks(text, j)))
```

[`c-rules.ts:1596-1603`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1596-L1603)

```typescript
/** A rule: how many lines end in the first `n` characters of `text`: one at each carriage return, and at each line feed no carriage return comes before. */
export function lineBreaks(text: string, n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  const c = text.slice(n - 1, n);
  return lineBreaks(text, n - 1) + (c === "\r" || (c === "\n" && (n < 2 || text.slice(n - 2, n - 1) !== "\r")) ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: spotCommentLineAfterCrLf</summary>

```gherkin
@test @proved @spotCommentLineAfterCrLf
Scenario: spotCommentLineAfterCrLf
  Given the text a\r\nb\r// c and a comment starting at 5
  When  commentLines reads the comment's line
  Then  it is line 3
```

</details>

<details>
<summary>Scenario: refuteCommentLineAfterCrLf</summary>

```gherkin
@test @refuted @refuteCommentLineAfterCrLf
Scenario: refuteCommentLineAfterCrLf
  Given the text a\r\nb\r// c and a comment starting at 5
  When  commentLines reads the comment's line
  Then  it is line 2, which it can't: spotCommentLineAfterCrLf proves 3
```

</details>

<details>
<summary>Scenario: spotAgreedCommentLine</summary>

```gherkin
@test @proved @spotAgreedCommentLine
Scenario: spotAgreedCommentLine
  Given the C text x\r\n// t
  When  the twelve readings are agreed and commentLines reads the agreed comments' lines
  Then  the first agreed comment is on line 2
```

</details>

<details>
<summary>Scenario: refuteAgreedCommentLine</summary>

```gherkin
@test @refuted @refuteAgreedCommentLine
Scenario: refuteAgreedCommentLine
  Given the C text x\r\n// t
  When  the twelve readings are agreed and commentLines reads the agreed comments' lines
  Then  the first agreed comment is on line 3, which it can't: spotAgreedCommentLine proves 2
```

</details>

<details>
<summary>Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say</summary>

```gherkin
@integration @passed
Scenario: in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say
  Given 1,500 seeded C texts of slashes, stars, quotes, backslashes, newlines and carriage returns, trigraphs, raw-string prefixes and delimiters, digits, $ and letters past ASCII
  When  each reading's loops, the agreement and commentLines run in Node
  Then  each agreed comment is on 1 + lineBreaks of its start
```

</details>

</details>

<details>
<summary>A trust account is justified when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match</summary>

```mermaid
flowchart LR
  S["source src/lib.rs"] --> O["obligation: proof, key lib.rs:12 sum"]
  O --> E{"evidence of kind proof, key lib.rs:12 sum?"}
  E -- yes --> R{"nothing refused, unread or read in part?"}
  R -- yes --> J["justified"]
  E -- no --> N["not justified"]
  R -- no --> N
```

**Caption:** An account with one source, src/lib.rs, whose one obligation has evidence of the same kind and key, with nothing refused, unread or read in part, is justified. Without that evidence, or with one line left unread, it is not.

**Formal spec**

[`ledger-rules.ts:136-138`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L136-L138)

```typescript
export function justified(ledger: Ledger): boolean {
  // A trust account is justified when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
  //@ ensures \result <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
```

[`ledger-rules.ts:72-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L72-L96)

```typescript
export function accountedFor(name: string, obligations: TrustFact[], empty: string[]): boolean {
  //@ type k nat
  //@ type d nat
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (exists(j: nat, j < obligations.length && obligations[j].source === name) || exists(d: nat, d < empty.length && empty[d] === name))
  let found = false;
  let k = 0;
  while (k < obligations.length) {
    //@ invariant k <= obligations.length
    //@ invariant found <==> exists(j: nat, j < k && obligations[j].source === name)
    //@ decreases obligations.length - k
    if (obligations[k]!.source === name) found = true;
    k = k + 1;
  }
  let listed = false;
  let d = 0;
  while (d < empty.length) {
    //@ invariant d <= empty.length
    //@ invariant listed <==> exists(e: nat, e < d && empty[e] === name)
    //@ decreases empty.length - d
    if (empty[d]! === name) listed = true;
    d = d + 1;
  }
  return found || listed;
}
```

[`ledger-rules.ts:36-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L36-L50)

```typescript
export function hasMatch(fact: TrustFact, among: TrustFact[]): boolean {
  //@ type k nat
  // Note: the match rule itself, by kind and key, so a proof that imports this file can apply it.
  //@ ensures \result <==> exists(j: nat, j < among.length && among[j].kind === fact.kind && among[j].key === fact.key)
  let found = false;
  let k = 0;
  while (k < among.length) {
    //@ invariant k <= among.length
    //@ invariant found <==> exists(j: nat, j < k && among[j].kind === fact.kind && among[j].key === fact.key)
    //@ decreases among.length - k
    if (among[k]!.kind === fact.kind && among[k]!.key === fact.key) found = true;
    k = k + 1;
  }
  return found;
}
```

**Tests**

<details>
<summary>Scenario: spotSameKindAndKeyMatch</summary>

```gherkin
@test @proved @spotSameKindAndKeyMatch
Scenario: spotSameKindAndKeyMatch
  Given an obligation (proof, f) seen at a.ts:1 and evidence (proof, f) seen in the audit
  When  the match rule compares them
  Then  they match
```

</details>

<details>
<summary>Scenario: spotOtherKindNoMatch</summary>

```gherkin
@test @proved @spotOtherKindNoMatch
Scenario: spotOtherKindNoMatch
  Given an obligation (proof, f) and evidence (refuted, f)
  When  the match rule compares them
  Then  they don't match
```

</details>

<details>
<summary>Scenario: spotDeclaredSourceAccounted</summary>

```gherkin
@test @proved @spotDeclaredSourceAccounted
Scenario: spotDeclaredSourceAccounted
  Given the source b.ts, no obligation, and b.ts declared empty
  When  the source rule checks b.ts
  Then  it is accounted for
```

</details>

<details>
<summary>Scenario: spotOtherSourceNotAccounted</summary>

```gherkin
@test @proved @spotOtherSourceNotAccounted
Scenario: spotOtherSourceNotAccounted
  Given the source b.ts, one obligation enumerated from a.ts, and nothing declared empty
  When  the source rule checks b.ts
  Then  it isn't accounted for
```

</details>

<details>
<summary>Scenario: spotCoveredJustified</summary>

```gherkin
@test @proved @spotCoveredJustified
Scenario: spotCoveredJustified
  Given source a.ts, obligation (proof, f) from a.ts, evidence (proof, f), nothing refused, unread or incomplete
  When  the ledger rule decides
  Then  the account is justified
```

</details>

<details>
<summary>Scenario: spotNoSourceRefused</summary>

```gherkin
@test @proved @spotNoSourceRefused
Scenario: spotNoSourceRefused
  Given no source, no obligation, no evidence and nothing else
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotDeclaredEmptyJustified</summary>

```gherkin
@test @proved @spotDeclaredEmptyJustified
Scenario: spotDeclaredEmptyJustified
  Given source a.ts declared empty, no obligation and no evidence
  When  the ledger rule decides
  Then  the account is justified
```

</details>

<details>
<summary>Scenario: spotSkippedSourceRefused</summary>

```gherkin
@test @proved @spotSkippedSourceRefused
Scenario: spotSkippedSourceRefused
  Given sources a.ts and b.ts, obligation (proof, f) from a.ts with evidence (proof, f), and nothing from or declared for b.ts
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotUnreadRefused</summary>

```gherkin
@test @proved @spotUnreadRefused
Scenario: spotUnreadRefused
  Given a covered account and the unread line "nm -P lists a symbol of class ?"
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotIncompleteRefused</summary>

```gherkin
@test @proved @spotIncompleteRefused
Scenario: spotIncompleteRefused
  Given a covered account and the incomplete line "b.o can't be read"
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotRefusalRefused</summary>

```gherkin
@test @proved @spotRefusalRefused
Scenario: spotRefusalRefused
  Given a covered account and the refusal "ESCAPE admit at a.ts:3"
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotOtherKindRefused</summary>

```gherkin
@test @proved @spotOtherKindRefused
Scenario: spotOtherKindRefused
  Given source a.ts, obligation (proof, f) and evidence (refuted, f)
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotUncoveredRefused</summary>

```gherkin
@test @proved @spotUncoveredRefused
Scenario: spotUncoveredRefused
  Given source a.ts, obligations (proof, f) and (proof, g), evidence (proof, f)
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotStrayRefused</summary>

```gherkin
@test @proved @spotStrayRefused
Scenario: spotStrayRefused
  Given source a.ts, obligation (proof, f), evidence (proof, f) and (proof, g)
  When  the ledger rule decides
  Then  the account isn't justified
```

</details>

<details>
<summary>Scenario: spotRepeatedEvidenceJustified</summary>

```gherkin
@test @proved @spotRepeatedEvidenceJustified
Scenario: spotRepeatedEvidenceJustified
  Given source a.ts, obligation (proof, f), evidence (proof, f) seen in the audit and in the log
  When  the ledger rule decides
  Then  the account is justified
```

</details>

<details>
<summary>Scenario: refuteNoSourceJustified</summary>

```gherkin
@test @refuted @refuteNoSourceJustified
Scenario: refuteNoSourceJustified
  Given no source, no obligation, no evidence and nothing else
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteSkippedSourceJustified</summary>

```gherkin
@test @refuted @refuteSkippedSourceJustified
Scenario: refuteSkippedSourceJustified
  Given sources a.ts and b.ts, obligation (proof, f) from a.ts with evidence (proof, f), and nothing for b.ts
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteUnreadJustified</summary>

```gherkin
@test @refuted @refuteUnreadJustified
Scenario: refuteUnreadJustified
  Given a covered account and one unread line
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteIncompleteJustified</summary>

```gherkin
@test @refuted @refuteIncompleteJustified
Scenario: refuteIncompleteJustified
  Given a covered account and one incomplete source
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteRefusalJustified</summary>

```gherkin
@test @refuted @refuteRefusalJustified
Scenario: refuteRefusalJustified
  Given a covered account and one refusal
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteKeyOnlyJustified</summary>

```gherkin
@test @refuted @refuteKeyOnlyJustified
Scenario: refuteKeyOnlyJustified
  Given source a.ts, obligation (proof, f) and evidence (refuted, f)
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteUncoveredJustified</summary>

```gherkin
@test @refuted @refuteUncoveredJustified
Scenario: refuteUncoveredJustified
  Given obligations (proof, f) and (proof, g) and evidence (proof, f)
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteStrayJustified</summary>

```gherkin
@test @refuted @refuteStrayJustified
Scenario: refuteStrayJustified
  Given obligation (proof, f) and evidence (proof, f) and (proof, g)
  When  the ledger rule decides
  Then  the account is justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteDeclaredEmptyRefused</summary>

```gherkin
@test @refuted @refuteDeclaredEmptyRefused
Scenario: refuteDeclaredEmptyRefused
  Given source a.ts declared empty, no obligation and no evidence
  When  the ledger rule decides
  Then  the account isn't justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: refuteRepeatedEvidenceRefused</summary>

```gherkin
@test @refuted @refuteRepeatedEvidenceRefused
Scenario: refuteRepeatedEvidenceRefused
  Given obligation (proof, f) with evidence (proof, f) seen twice
  When  the ledger rule decides
  Then  the account isn't justified, which the contract refutes
```

</details>

<details>
<summary>Scenario: an account whose every source gave obligations, each with evidence of its kind and key, ends justified</summary>

```gherkin
@integration @passed
Scenario: an account whose every source gave obligations, each with evidence of its kind and key, ends justified
  Given a source src/clamp.ts with obligations proof clamp and refuted spotWrong, and evidence of each
  When  the door's verdict decides
  Then  it prints only trust account: justified and holds
```

</details>

<details>
<summary>Scenario: an account given no source isn't justified, and one whose source holds nothing is, on its obligation source's word</summary>

```gherkin
@integration @passed
Scenario: an account given no source isn't justified, and one whose source holds nothing is, on its obligation source's word
  Given a new ledger, and one whose source src/types.ts is declared empty
  When  the door's verdict decides each
  Then  the first prints EMPTY and 1 problem(s), the second trust account: justified
```

</details>

<details>
<summary>Scenario: a source no obligation came from, with no word that it holds none, is named and counted even when every obligation is covered</summary>

```gherkin
@integration @passed
Scenario: a source no obligation came from, with no word that it holds none, is named and counted even when every obligation is covered
  Given sources src/a.c and src/b.c, obligation defined add from src/a.c with its evidence
  When  the door's verdict decides
  Then  it prints SKIPPED src/b.c and 1 problem(s)
```

</details>

<details>
<summary>Scenario: an obligation with no evidence, or evidence of another kind, and evidence for nothing each get a line and count</summary>

```gherkin
@integration @passed
Scenario: an obligation with no evidence, or evidence of another kind, and evidence for nothing each get a line and count
  Given obligations proof clamp and proof wrap, evidence refuted clamp and proof wrap
  When  the door's verdict decides
  Then  it prints UNPROVED for clamp, STRAY for refuted clamp, and 2 problem(s)
```

</details>

<details>
<summary>Scenario: a problem, an unread record or a source read in part gives back its line and keeps a covered account from being justified</summary>

```gherkin
@integration @passed
Scenario: a problem, an unread record or a source read in part gives back its line and keeps a covered account from being justified
  Given a covered account, one refusal, one unread line and one incomplete line
  When  the door's verdict decides
  Then  each line comes back as given, and it prints 3 problem(s)
```

</details>

<details>
<summary>Scenario: the ledger rule agrees with its contract, restated in JavaScript, on 4,000 ledgers of empty, non-BMP and lone-surrogate names</summary>

```gherkin
@integration @passed
Scenario: the ledger rule agrees with its contract, restated in JavaScript, on 4,000 ledgers of empty, non-BMP and lone-surrogate names
  Given 4,000 generated ledgers over empty names, names outside the BMP and lone surrogates
  When  justified and problemCount decide each
  Then  each agrees with the contract restated with every, some and ===
```

</details>

Still open: No account decides through the ledger yet: the LemmaScript, pulse-c, pulse-csharp and Verus accounts and mutate's scorer each move to it in their own pull request, and until then each account's own verdict stands, as the class guard's allowlist records.

</details>

<details>
<summary>A trust account counts no problem when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match</summary>

```mermaid
flowchart LR
  A["1 source, obligations a and b, evidence for a only"] --> B["b has no evidence: 1 problem"]
  B --> C["count 1: not justified"]
  D["1 source, obligation a, evidence for a"] --> E["count 0: justified"]
  F["no source at all"] --> G["count 1: not justified"]
```

**Caption:** The account counts one problem for each thing that keeps it from being justified, such as obligation b with no evidence or no source at all, and counts 0 only when it is justified.

**Formal spec**

[`ledger-rules.ts:122-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L122-L126)

```typescript
export function problemCount(ledger: Ledger): number {
  // Note: a count, never negative, which the verdict's last line names.
  //@ ensures \result >= 0
  // A trust account counts no problem when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
  //@ ensures \result === 0 <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
```

[`ledger-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L99-L115)

```typescript
export function unaccountedCount(sources: string[], obligations: TrustFact[], empty: string[]): number {
  //@ type i nat
  // Note: a count, never negative, that is 0 exactly when every source is accounted for, which problemCount's proof uses.
  //@ ensures \result >= 0
  //@ ensures \result === 0 <==> forall(s: nat, s < sources.length ==> (exists(j: nat, j < obligations.length && obligations[j].source === sources[s]) || exists(d: nat, d < empty.length && empty[d] === sources[s])))
  let count = 0;
  let i = 0;
  while (i < sources.length) {
    //@ invariant i <= sources.length
    //@ invariant count >= 0
    //@ invariant count === 0 <==> forall(s: nat, s < i ==> (exists(j: nat, j < obligations.length && obligations[j].source === sources[s]) || exists(d: nat, d < empty.length && empty[d] === sources[s])))
    //@ decreases sources.length - i
    if (!accountedFor(sources[i]!, obligations, empty)) count = count + 1;
    i = i + 1;
  }
  return count;
}
```

[`ledger-rules.ts:53-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L53-L69)

```typescript
export function unmatchedCount(facts: TrustFact[], among: TrustFact[]): number {
  //@ type i nat
  // Note: a count, never negative, that is 0 exactly when every fact has a match, which problemCount's proof uses.
  //@ ensures \result >= 0
  //@ ensures \result === 0 <==> forall(m: nat, m < facts.length ==> exists(j: nat, j < among.length && among[j].kind === facts[m].kind && among[j].key === facts[m].key))
  let count = 0;
  let i = 0;
  while (i < facts.length) {
    //@ invariant i <= facts.length
    //@ invariant count >= 0
    //@ invariant count === 0 <==> forall(m: nat, m < i ==> exists(j: nat, j < among.length && among[j].kind === facts[m].kind && among[j].key === facts[m].key))
    //@ decreases facts.length - i
    if (!hasMatch(facts[i]!, among)) count = count + 1;
    i = i + 1;
  }
  return count;
}
```

**Tests**

<details>
<summary>Scenario: spotCoveredCountsNone</summary>

```gherkin
@test @proved @spotCoveredCountsNone
Scenario: spotCoveredCountsNone
  Given a covered account: source a.ts, obligation (proof, f) from a.ts, evidence (proof, f)
  When  the ledger rule counts its problems
  Then  it counts 0
```

</details>

<details>
<summary>Scenario: spotNoSourceCounts</summary>

```gherkin
@test @proved @spotNoSourceCounts
Scenario: spotNoSourceCounts
  Given no source, no obligation, no evidence and nothing else
  When  the ledger rule counts its problems
  Then  it counts more than 0
```

</details>

Still open: The contract proves only whether the count is zero; the number the last line prints is tested, not proved.

</details>

<details>
<summary>Masking records a line comment exactly where the masking rule starts one, so never inside a literal or another comment, with its line and where that line ends</summary>

```mermaid
flowchart LR
  K["character k"] -->|inside a token| N[starts nothing]
  K -->|past the last token| T["the token spanRule reads at k"]
  T -->|a line comment| R((recorded at k))
  T -->|a string, literal, block or # line| S[skips to its end]
```

**Caption:** Past each token, the next token starts; only a line comment token is recorded, so slashes inside another token never are.

**Formal spec**

[`trust-mask-rules.ts:451-462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L451-L462)

```typescript
export function maskText(text: string, cLike: boolean, csharp: boolean): Masked {
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
  //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
  //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
  // Masking records a line comment exactly where the masking rule starts one, so never inside a literal or another comment, with its line and where that line ends
  //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
```

[`trust-mask-rules.ts:231-244`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L231-L244)

```typescript
/**
 * A rule: where the line comments masking records from `k` on start, reading the text one character at a time: inside a
 * token that ends at `tokenEnd`, a character starts nothing; past it, the next token starts, `lineStart` saying whether
 * only spaces and tabs come before it on its line.
 */
export function lineCommentsRule(text: string, cLike: boolean, csharp: boolean, k: number, tokenEnd: number, lineStart: boolean): Offset[] {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length) return [];
  if (k < tokenEnd) return lineCommentsRule(text, cLike, csharp, k + 1, tokenEnd, lineStart);
  const t = spanRule(text, k, cLike, csharp, lineStart);
  const rest = lineCommentsRule(text, cLike, csharp, k + 1, t.end, t.lineStart);
  return t.lineComment ? [k].concat(rest) : rest;
}
```

[`trust-mask-rules.ts:187-229`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L187-L229)

```typescript
/**
 * A rule: the token of `text` that starts at `k`, `lineStart` saying whether only spaces and tabs come before it on its
 * line, of the kind tokenKindRule reads there: where it ends, which of its characters masking blanks (`from` to `to`),
 * whether it is a comment and a line comment, and whether the token after it starts a line.
 */
export function spanRule(text: string, k: number, cLike: boolean, csharp: boolean, lineStart: boolean): Token {
  //@ type k nat
  const kind = tokenKindRule(text, k, cLike, csharp, lineStart);
  if (kind <= 1) return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: true };
  if (kind === 2) {
    const lineEnd = lineEndRule(text, cLike, k);
    return { end: lineEnd, from: k, to: lineEnd, comment: true, lineComment: true, lineStart: text.slice(lineEnd - 1, lineEnd) === "\n" };
  }
  if (kind === 3) {
    const close = findRule(text, "*/", k + 2);
    const blockEnd = close >= 0 ? close + 2 : text.length;
    return { end: blockEnd, from: k, to: blockEnd, comment: true, lineComment: false, lineStart: text.slice(blockEnd - 1, blockEnd) === "\n" };
  }
  if (kind === 4) {
    const directive = directiveEndRule(text, k);
    return { end: directive, from: k, to: directive, comment: false, lineComment: false, lineStart: text.slice(directive - 1, directive) === "\n" };
  }
  if (kind === 5) {
    const quotes = quoteRunRule(text, k);
    const close = quotesFromRule(text, quotes, k + quotes);
    const raw = close >= 0 ? close + quotes : text.length;
    return { end: raw, from: k + 1, to: raw - 1, comment: false, lineComment: false, lineStart: text.slice(raw - 1, raw) === "\n" };
  }
  if (kind === 6) {
    const quoteAt = text.slice(k + 1, k + 2) === "\"" ? k + 1 : k + 2;
    const verbatim = verbatimEndRule(text, quoteAt + 1);
    return { end: verbatim, from: quoteAt + 1, to: verbatim - 1, comment: false, lineComment: false, lineStart: text.slice(verbatim - 1, verbatim) === "\n" };
  }
  if (kind === 7) {
    const quoted = closeQuoteRule(text, text.slice(k, k + 1), k + 1);
    return { end: quoted, from: k + 1, to: quoted - 1, comment: false, lineComment: false, lineStart: text.slice(quoted - 1, quoted) === "\n" };
  }
  if (kind === 8) {
    const literal = charLiteralRule(text, k);
    return { end: k + literal, from: k + 1, to: k + literal - 1, comment: false, lineComment: false, lineStart: text.slice(k + literal - 1, k + literal) === "\n" };
  }
  return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: false };
}
```

[`trust-mask-rules.ts:163-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L163-L185)

```typescript
/**
 * A rule: which kind of token of `text` starts at `k`, `lineStart` saying whether only spaces and tabs come before it on
 * its line: 0 a newline, 1 a space or tab that opens a line, 2 a line comment, 3 a block comment, 4 a C preprocessor
 * line, 5 a C# raw string, 6 a C# verbatim string, 7 an ordinary string (or a string or template in TypeScript), 8 a C
 * or C# character literal, 9 any other one character.
 */
export function tokenKindRule(text: string, k: number, cLike: boolean, csharp: boolean, lineStart: boolean): number {
  //@ type k nat
  // Note: the rule itself, so the masking's proof can read which kind a token is.
  //@ ensures \result === tokenKindRule(text, k, cLike, csharp, lineStart)
  const c = text.slice(k, k + 1);
  const next = text.slice(k + 1, k + 2);
  if (c === "\n") return 0;
  if (lineStart && (c === " " || c === "\t")) return 1;
  if (c === "/" && next === "/") return 2;
  if (c === "/" && next === "*") return 3;
  if (cLike && lineStart && c === "#") return 4;
  if (csharp && text.slice(k, k + 3) === "\"\"\"") return 5;
  if (csharp && (c === "@" || c === "$") && opensVerbatim(text, k)) return 6;
  if (c === "\"" || (!cLike && (c === "'" || c === "`"))) return 7;
  if (c === "'" && charLiteralRule(text, k) > 0) return 8;
  return 9;
}
```

**Tests**

<details>
<summary>Scenario: spotSlashesInString</summary>

```gherkin
@test @proved @spotSlashesInString
Scenario: spotSlashesInString
  Given the TypeScript text a = "// b";
  When  maskText masks it
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotSlashesInTemplate</summary>

```gherkin
@test @proved @spotSlashesInTemplate
Scenario: spotSlashesInTemplate
  Given the TypeScript text of a backtick, a, a newline, // b and a backtick
  When  maskText masks it
  Then  it records no line comment: the template runs past the newline
```

</details>

<details>
<summary>Scenario: spotQuoteInCharLiteral</summary>

```gherkin
@test @proved @spotQuoteInCharLiteral
Scenario: spotQuoteInCharLiteral
  Given the C text c = '"'; // x
  When  maskText masks it
  Then  it records one line comment, at 9: the character literal opens no string
```

</details>

<details>
<summary>Scenario: spotSlashesInBlock</summary>

```gherkin
@test @proved @spotSlashesInBlock
Scenario: spotSlashesInBlock
  Given the C text /* // */ a
  When  maskText masks it
  Then  it records no line comment
```

</details>

<details>
<summary>Scenario: spotCommentAfterBlock</summary>

```gherkin
@test @proved @spotCommentAfterBlock
Scenario: spotCommentAfterBlock
  Given the TypeScript text /* a */ // b
  When  maskText masks it
  Then  it records one line comment, at 8: the block ends at its first star and slash
```

</details>

<details>
<summary>Scenario: spotSlashesInDirective</summary>

```gherkin
@test @proved @spotSlashesInDirective
Scenario: spotSlashesInDirective
  Given the C text # a // b
  When  maskText masks it
  Then  it records no line comment: the line is a preprocessor line
```

</details>

<details>
<summary>Scenario: spotHashInTypeScript</summary>

```gherkin
@test @proved @spotHashInTypeScript
Scenario: spotHashInTypeScript
  Given the TypeScript text # a // b
  When  maskText masks it
  Then  it records one line comment, at 4
```

</details>

<details>
<summary>Scenario: spotVerbatimBackslash</summary>

```gherkin
@test @proved @spotVerbatimBackslash
Scenario: spotVerbatimBackslash
  Given the C# text s = @"a\" // b";
  When  maskText masks it
  Then  it records one line comment, at 10: the verbatim string ends at the quote after the backslash
```

</details>

<details>
<summary>Scenario: spotEscapedQuoteInC</summary>

```gherkin
@test @proved @spotEscapedQuoteInC
Scenario: spotEscapedQuoteInC
  Given the C text s = @"a\" // b";
  When  maskText masks it
  Then  it records no line comment: the backslash escapes the quote
```

</details>

<details>
<summary>Scenario: spotVerbatimDoubledQuote</summary>

```gherkin
@test @proved @spotVerbatimDoubledQuote
Scenario: spotVerbatimDoubledQuote
  Given the C# text @"a""// b"
  When  maskText masks it
  Then  it records no line comment: the doubled quote is one quote inside the string
```

</details>

<details>
<summary>Scenario: spotSlashesInRawString</summary>

```gherkin
@test @proved @spotSlashesInRawString
Scenario: spotSlashesInRawString
  Given the C# text """ " // """
  When  maskText masks it
  Then  it records no line comment: the raw string runs to its closing three quotes
```

</details>

<details>
<summary>Scenario: spotNoRawStringInC</summary>

```gherkin
@test @proved @spotNoRawStringInC
Scenario: spotNoRawStringInC
  Given the C text """ " // """
  When  maskText masks it
  Then  it records one line comment, at 6: C has no raw strings
```

</details>

<details>
<summary>Scenario: spotCommentOnSecondLine</summary>

```gherkin
@test @proved @spotCommentOnSecondLine
Scenario: spotCommentOnSecondLine
  Given the TypeScript text a, a newline and b // c
  When  maskText masks it
  Then  it records one line comment, at 4, ending at 8 on line 2
```

</details>

<details>
<summary>Scenario: spotIndentedDirective</summary>

```gherkin
@test @proved @spotIndentedDirective
Scenario: spotIndentedDirective
  Given the C text of two spaces, then # a // b
  When  maskText masks it
  Then  it records no line comment: the # opens a preprocessor line after the spaces
```

</details>

<details>
<summary>Scenario: spotHashMidLine</summary>

```gherkin
@test @proved @spotHashMidLine
Scenario: spotHashMidLine
  Given the C text a # // b
  When  maskText masks it
  Then  it records one line comment, at 4: a # after code opens nothing
```

</details>

<details>
<summary>Scenario: spotDirectiveEndsAtNewline</summary>

```gherkin
@test @proved @spotDirectiveEndsAtNewline
Scenario: spotDirectiveEndsAtNewline
  Given the C text # a // b, a newline and // c
  When  maskText masks it
  Then  it records one line comment, at 9: the preprocessor line ends at its newline
```

</details>

<details>
<summary>Scenario: spotDirectiveContinued</summary>

```gherkin
@test @proved @spotDirectiveContinued
Scenario: spotDirectiveContinued
  Given the C text # a, a backslash, a newline and // b
  When  maskText masks it
  Then  it records no line comment: the backslash continues the preprocessor line
```

</details>

<details>
<summary>Scenario: spotSingleQuotedString</summary>

```gherkin
@test @proved @spotSingleQuotedString
Scenario: spotSingleQuotedString
  Given the TypeScript text '// b'
  When  maskText masks it
  Then  it records no line comment: the single quote opens a string
```

</details>

<details>
<summary>Scenario: spotEscapedCharLiteral</summary>

```gherkin
@test @proved @spotEscapedCharLiteral
Scenario: spotEscapedCharLiteral
  Given the C text c = '\''; // x
  When  maskText masks it
  Then  it records one line comment, at 10: the literal of an escaped quote ends at its closing quote
```

</details>

<details>
<summary>Scenario: spotLoneQuoteInC</summary>

```gherkin
@test @proved @spotLoneQuoteInC
Scenario: spotLoneQuoteInC
  Given the C text x' // y
  When  maskText masks it
  Then  it records one line comment, at 3: a quote that closes no literal opens nothing
```

</details>

<details>
<summary>Scenario: spotInterpolatedVerbatim</summary>

```gherkin
@test @proved @spotInterpolatedVerbatim
Scenario: spotInterpolatedVerbatim
  Given the C# text $@"a\" // b"
  When  maskText masks it
  Then  it records one line comment, at 7: the interpolated verbatim string ends at the quote after the backslash
```

</details>

<details>
<summary>Scenario: spotFourQuoteRaw</summary>

```gherkin
@test @proved @spotFourQuoteRaw
Scenario: spotFourQuoteRaw
  Given the C# text """" """ // """"
  When  maskText masks it
  Then  it records no line comment: the raw string runs past three quotes to its closing four
```

</details>

<details>
<summary>Scenario: spotStringEndsAtNewline</summary>

```gherkin
@test @proved @spotStringEndsAtNewline
Scenario: spotStringEndsAtNewline
  Given the TypeScript text "a, a newline and // b"
  When  maskText masks it
  Then  it records one line comment, at 3: the string ends at its newline
```

</details>

<details>
<summary>Scenario: refuteSlashesInString</summary>

```gherkin
@test @refuted @refuteSlashesInString
Scenario: refuteSlashesInString
  Given the TypeScript text a = "// b";
  When  maskText masks it
  Then  it records one line comment, which it can't: spotSlashesInString proves none
```

</details>

<details>
<summary>Scenario: refuteSlashesInDirective</summary>

```gherkin
@test @refuted @refuteSlashesInDirective
Scenario: refuteSlashesInDirective
  Given the C text # a // b
  When  maskText masks it
  Then  it records one line comment, which it can't: spotSlashesInDirective proves none
```

</details>

<details>
<summary>Scenario: refuteSlashesInRawString</summary>

```gherkin
@test @refuted @refuteSlashesInRawString
Scenario: refuteSlashesInRawString
  Given the C# text """ " // """
  When  maskText masks it
  Then  it records one line comment, which it can't: spotSlashesInRawString proves none
```

</details>

<details>
<summary>Scenario: refuteQuoteOpensString</summary>

```gherkin
@test @refuted @refuteQuoteOpensString
Scenario: refuteQuoteOpensString
  Given the C text c = '"'; // x
  When  maskText masks it
  Then  the comment after the literal goes unrecorded, which it can't: spotQuoteInCharLiteral proves it recorded at 9
```

</details>

<details>
<summary>Scenario: spotHexEscapeLiteral</summary>

```gherkin
@test @proved @spotHexEscapeLiteral
Scenario: spotHexEscapeLiteral
  Given the text '\x41'
  When  charLiteralRule reads the literal at 0
  Then  it is 6 characters long: both hexadecimal digits and the closing quote
```

</details>

<details>
<summary>Scenario: spotOctalEscapeLiteral</summary>

```gherkin
@test @proved @spotOctalEscapeLiteral
Scenario: spotOctalEscapeLiteral
  Given the text '\101'
  When  charLiteralRule reads the literal at 0
  Then  it is 6 characters long: three octal digits and the closing quote
```

</details>

<details>
<summary>Scenario: spotFourOctalDigits</summary>

```gherkin
@test @proved @spotFourOctalDigits
Scenario: spotFourOctalDigits
  Given the text '\1012'
  When  charLiteralRule reads the literal at 0
  Then  it is no literal: an octal escape takes at most three digits
```

</details>

<details>
<summary>Scenario: refuteHexEscapeShort</summary>

```gherkin
@test @refuted @refuteHexEscapeShort
Scenario: refuteHexEscapeShort
  Given the text '\x41'
  When  charLiteralRule reads the literal at 0
  Then  it is 5 characters long, which it can't: spotHexEscapeLiteral proves 6
```

</details>

<details>
<summary>Scenario: refuteFourOctalDigits</summary>

```gherkin
@test @refuted @refuteFourOctalDigits
Scenario: refuteFourOctalDigits
  Given the text '\1012'
  When  charLiteralRule reads the literal at 0
  Then  it is 7 characters long, which it can't: spotFourOctalDigits proves no literal
```

</details>

<details>
<summary>Scenario: spotSingleHexEscape</summary>

```gherkin
@test @proved @spotSingleHexEscape
Scenario: spotSingleHexEscape
  Given the text '\x4'
  When  charLiteralRule reads the literal at 0
  Then  it is 5 characters long: \x takes one hexadecimal digit
```

</details>

<details>
<summary>Scenario: spotUnicodeEscape</summary>

```gherkin
@test @proved @spotUnicodeEscape
Scenario: spotUnicodeEscape
  Given the text '\u0041'
  When  charLiteralRule reads the literal at 0
  Then  it is 8 characters long: \u takes four hexadecimal digits
```

</details>

<details>
<summary>Scenario: spotSimpleEscape</summary>

```gherkin
@test @proved @spotSimpleEscape
Scenario: spotSimpleEscape
  Given the text '\n'
  When  charLiteralRule reads the literal at 0
  Then  it is 4 characters long: a backslash and one character
```

</details>

<details>
<summary>Scenario: refuteSingleHexEscape</summary>

```gherkin
@test @refuted @refuteSingleHexEscape
Scenario: refuteSingleHexEscape
  Given the text '\x4'
  When  charLiteralRule reads the literal at 0
  Then  it is no literal, which it can't: spotSingleHexEscape proves 5
```

</details>

<details>
<summary>Scenario: refuteUnicodeEscape</summary>

```gherkin
@test @refuted @refuteUnicodeEscape
Scenario: refuteUnicodeEscape
  Given the text '\u0041'
  When  charLiteralRule reads the literal at 0
  Then  it is no literal, which it can't: spotUnicodeEscape proves 8
```

</details>

<details>
<summary>Scenario: refuteSimpleEscape</summary>

```gherkin
@test @refuted @refuteSimpleEscape
Scenario: refuteSimpleEscape
  Given the text '\n'
  When  charLiteralRule reads the literal at 0
  Then  it is no literal, which it can't: spotSimpleEscape proves 4
```

</details>

<details>
<summary>Scenario: spotLineSeparatorEndsComment</summary>

```gherkin
@test @proved @spotLineSeparatorEndsComment
Scenario: spotLineSeparatorEndsComment
  Given the TypeScript text // a, a line separator (U+2028) and b
  When  maskText masks it
  Then  it records one line comment, from 0 to the separator at 4, on line 1
```

</details>

<details>
<summary>Scenario: spotParagraphSeparatorLine</summary>

```gherkin
@test @proved @spotParagraphSeparatorLine
Scenario: spotParagraphSeparatorLine
  Given the TypeScript text a, a paragraph separator (U+2029) and // b
  When  maskText masks it
  Then  it records one line comment, from 2 to 6, on line 2
```

</details>

<details>
<summary>Scenario: spotLineSeparatorInString</summary>

```gherkin
@test @proved @spotLineSeparatorInString
Scenario: spotLineSeparatorInString
  Given the TypeScript text of a string holding a, a line separator and // b
  When  maskText masks it
  Then  it records no line comment: the string holds the separator
```

</details>

<details>
<summary>Scenario: spotLineSeparatorInC</summary>

```gherkin
@test @proved @spotLineSeparatorInC
Scenario: spotLineSeparatorInC
  Given the C text // a, a line separator and b
  When  maskText masks it
  Then  it records one line comment, running to the end of the text at 6, on line 1: C ends no line there
```

</details>

<details>
<summary>Scenario: refuteLineSeparatorEndsComment</summary>

```gherkin
@test @refuted @refuteLineSeparatorEndsComment
Scenario: refuteLineSeparatorEndsComment
  Given the TypeScript text // a, a line separator (U+2028) and b
  When  maskText masks it
  Then  the comment is not the one from 0 to 4 on line 1, which it can't: spotLineSeparatorEndsComment proves it is
```

</details>

<details>
<summary>Scenario: refuteParagraphSeparatorLine</summary>

```gherkin
@test @refuted @refuteParagraphSeparatorLine
Scenario: refuteParagraphSeparatorLine
  Given the TypeScript text a, a paragraph separator (U+2029) and // b
  When  maskText masks it
  Then  the comment is not the one from 2 to 6 on line 2, which it can't: spotParagraphSeparatorLine proves it is
```

</details>

<details>
<summary>Scenario: refuteLineSeparatorInString</summary>

```gherkin
@test @refuted @refuteLineSeparatorInString
Scenario: refuteLineSeparatorInString
  Given the TypeScript text of a string holding a, a line separator and // b
  When  maskText masks it
  Then  it records one line comment, which it can't: spotLineSeparatorInString proves none
```

</details>

<details>
<summary>Scenario: refuteLineSeparatorInC</summary>

```gherkin
@test @refuted @refuteLineSeparatorInC
Scenario: refuteLineSeparatorInC
  Given the C text // a, a line separator and b
  When  maskText masks it
  Then  the comment is not the one to 6 on line 1, which it can't: spotLineSeparatorInC proves it is
```

</details>

<details>
<summary>Scenario: in Node, the masking records the line comments and blanks the comments its rules read, one UTF-16 code unit at a time</summary>

```gherkin
@integration @passed
Scenario: in Node, the masking records the line comments and blanks the comments its rules read, one UTF-16 code unit at a time
  Given 3000 seeded texts of up to 15 pieces (slashes, stars, quotes, backticks, #, @, $, escapes, char literals, lone surrogates, an astral character)
  When  maskText and the rules run in Node on each, in TypeScript, C and C#
  Then  the recorded starts, ends and lines and the uncommented text are the rules' answers
```

</details>

<details>
<summary>Scenario: each source masks as it did before the masking had a core of its own: code, uncommented text and line comments, in TypeScript, C and C#</summary>

```gherkin
@integration @passed
Scenario: each source masks as it did before the masking had a core of its own: code, uncommented text and line comments, in TypeScript, C and C#
  Given 3000 seeded texts of up to 30 pieces and four hand-written sources with TRUSTED comments in strings, templates, verbatim and raw strings
  When  maskSource and the masking it replaced read each in TypeScript, C and C#
  Then  both give the same code, uncommented text and line comments
```

</details>

</details>

<details>
<summary>A line is an attribute line exactly when it holds code and every character of code on it lies in a list opened after only spaces and tabs on its line, or after such a list and white space</summary>

```mermaid
flowchart LR
  L1["line [A][B]"] --> Y((attribute line))
  L2["line x[0]"] --> N((not one))
  L3["line [A] x"] --> N
```

**Caption:** A line of only attribute lists is an attribute line; a bracket after code opens none, and code after a list makes the line code.

**Formal spec**

[`trust-mask-rules.ts:822-826`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L822-L826)

```typescript
export function attributeLineFlags(code: string): boolean[] {
  //@ type k nat
  // A line is an attribute line exactly when it holds code and every character of code on it lies in a list opened after only spaces and tabs on its line, or after such a list and white space
  //@ ensures \result.length === attributeLinesRule(code, 0, 0, 0, false, true).length
  //@ ensures forall(i: nat, i < \result.length ==> \result[i] === attributeLinesRule(code, 0, 0, 0, false, true)[i])
```

[`trust-mask-rules.ts:796-816`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L796-L816)

```typescript
/**
 * A rule: from `k` on, for each line of C# `code` (comments and literals blanked) that ends at a newline or at the end
 * of the code, whether it holds code and every character of code on it lies in an attribute list: a `[...]`, brackets
 * nested, that opens after only spaces and tabs on its line, or after such a list and white space. The scan at `k` is
 * in `state` (0 with only spaces and tabs before it on its line, 1 inside a list `depth` brackets deep, 2 past a list
 * with only white space since, 3 past other code); `sawCode` and `allInside` say whether the line's characters before
 * `k` hold code, and whether all of it lies in lists.
 */
export function attributeLinesRule(code: string, k: number, state: number, depth: number, sawCode: boolean, allInside: boolean): boolean[] {
  //@ type k nat
  //@ decreases code.length + 1 - k
  if (k > code.length) return [];
  const c = code.slice(k, k + 1);
  if (k === code.length) return [sawCode ? allInside : false];
  if (c === "\n") return [sawCode ? allInside : false].concat(attributeLinesRule(code, k + 1, state === 1 ? 1 : 0, depth, false, true));
  const white = isWhite(c);
  if (state === 1) return attributeLinesRule(code, k + 1, c === "]" && depth - 1 === 0 ? 2 : 1, c === "[" ? depth + 1 : c === "]" ? depth - 1 : depth, sawCode || !white, allInside);
  if (state !== 3 && c === "[") return attributeLinesRule(code, k + 1, 1, 1, true, allInside);
  if ((state === 0 && (c === " " || c === "\t")) || (state === 2 && white)) return attributeLinesRule(code, k + 1, state, depth, sawCode || !white, allInside && white);
  return attributeLinesRule(code, k + 1, 3, depth, sawCode || !white, allInside && white);
}
```

**Tests**

<details>
<summary>Scenario: spotBracketAfterCode</summary>

```gherkin
@test @proved @spotBracketAfterCode
Scenario: spotBracketAfterCode
  Given the C# code x[0]
  When  attributeLineFlags reads it
  Then  its line is no attribute line: the bracket after code opens no list
```

</details>

<details>
<summary>Scenario: spotSecondAttributeList</summary>

```gherkin
@test @proved @spotSecondAttributeList
Scenario: spotSecondAttributeList
  Given the C# code [A][B]
  When  attributeLineFlags reads it
  Then  its line is an attribute line: the second list follows the first where it closes
```

</details>

<details>
<summary>Scenario: spotAttributeLine</summary>

```gherkin
@test @proved @spotAttributeLine
Scenario: spotAttributeLine
  Given the C# code [A], a newline and x
  When  attributeLineFlags reads it
  Then  line 1 is an attribute line and line 2 is not
```

</details>

<details>
<summary>Scenario: spotSpaceBeforeSecondList</summary>

```gherkin
@test @proved @spotSpaceBeforeSecondList
Scenario: spotSpaceBeforeSecondList
  Given the C# code [A] [B]
  When  attributeLineFlags reads it
  Then  its line is an attribute line: only white space parts the lists
```

</details>

<details>
<summary>Scenario: spotNestedListSpansNewline</summary>

```gherkin
@test @proved @spotNestedListSpansNewline
Scenario: spotNestedListSpansNewline
  Given the C# code [[, a newline and ]]
  When  attributeLineFlags reads it
  Then  both lines are attribute lines: the nested list runs past the newline
```

</details>

<details>
<summary>Scenario: spotMixedLine</summary>

```gherkin
@test @proved @spotMixedLine
Scenario: spotMixedLine
  Given the C# code [A] x
  When  attributeLineFlags reads it
  Then  its line is no attribute line: x is code outside the list
```

</details>

<details>
<summary>Scenario: spotListAfterNoBreakSpace</summary>

```gherkin
@test @proved @spotListAfterNoBreakSpace
Scenario: spotListAfterNoBreakSpace
  Given the C# code of a no-break space, then [A]
  When  attributeLineFlags reads it
  Then  its line is no attribute line: a first list follows only spaces and tabs
```

</details>

<details>
<summary>Scenario: spotWhiteAfterList</summary>

```gherkin
@test @proved @spotWhiteAfterList
Scenario: spotWhiteAfterList
  Given the C# code [A], a no-break space and a space
  When  attributeLineFlags reads it
  Then  its line is an attribute line: white space after a list is no code
```

</details>

<details>
<summary>Scenario: refuteBracketAfterCode</summary>

```gherkin
@test @refuted @refuteBracketAfterCode
Scenario: refuteBracketAfterCode
  Given the C# code x[0]
  When  attributeLineFlags reads it
  Then  its line is an attribute line, which it can't: spotBracketAfterCode proves it is not
```

</details>

<details>
<summary>Scenario: refuteAttributeLine</summary>

```gherkin
@test @refuted @refuteAttributeLine
Scenario: refuteAttributeLine
  Given the C# code [A], a newline and x
  When  attributeLineFlags reads it
  Then  line 1 is no attribute line, which it can't: spotAttributeLine proves it is
```

</details>

<details>
<summary>Scenario: refuteMixedLine</summary>

```gherkin
@test @refuted @refuteMixedLine
Scenario: refuteMixedLine
  Given the C# code [A] x
  When  attributeLineFlags reads it
  Then  its line is an attribute line, which it can't: spotMixedLine proves it is not
```

</details>

<details>
<summary>Scenario: in Node, the attribute scan flags the lines its rule flags, one UTF-16 code unit at a time, with JavaScript's white space</summary>

```gherkin
@integration @passed
Scenario: in Node, the attribute scan flags the lines its rule flags, one UTF-16 code unit at a time, with JavaScript's white space
  Given 3000 seeded C# codes of brackets, lists, spaces, tabs, newlines, no-break and line-separator spaces, lone surrogates and an astral character
  When  attributeLineFlags runs in Node
  Then  it gives the flags attributeLinesRule gives, and isWhite is JavaScript's \s on every UTF-16 code unit
```

</details>

<details>
<summary>Scenario: each C# source reads the same attribute-only lines as before the masking had a core of its own</summary>

```gherkin
@integration @passed
Scenario: each C# source reads the same attribute-only lines as before the masking had a core of its own
  Given seeded C# sources with attribute lists, nested brackets, comments and literals
  When  attributeOnlyLines and the reader it replaced read each
  Then  both find the same attribute-only lines
```

</details>

</details>

<details>
<summary>Each line comment that masking records runs from two slashes to the end of its line, and both masked texts blank it</summary>

```mermaid
flowchart LR
  A["a // b"] -->|slashes at 2| C["comment 2 to 6"]
  C -->|newline at 6 ends it| N["next line: c"]
```

**Caption:** A recorded line comment runs from its two slashes to the newline that ends its line, or the text's end.

**Formal spec**

[`trust-mask-rules.ts:451-462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L451-L462)

```typescript
export function maskText(text: string, cLike: boolean, csharp: boolean): Masked {
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
  //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
  //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
  //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
  // Each line comment that masking records runs from two slashes to the end of its line, and both masked texts blank it
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
```

[`trust-mask-rules.ts:59-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L59-L66)

```typescript
/** A rule: where the line that holds `k` ends: the first line break (isLineBreak) from `k` on, or the end of the text. */
export function lineEndRule(text: string, cLike: boolean, k: number): number {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length) return text.length;
  if (isLineBreak(text.slice(k, k + 1), cLike)) return k;
  return lineEndRule(text, cLike, k + 1);
}
```

[`trust-mask-rules.ts:115-121`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L115-L121)

```typescript
/** A rule: how many line breaks (isLineBreak) the first `n` characters of `text` hold. */
export function newlinesBefore(text: string, cLike: boolean, n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return newlinesBefore(text, cLike, n - 1) + (isLineBreak(text.slice(n - 1, n), cLike) ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: spotCommentEndsAtLine</summary>

```gherkin
@test @proved @spotCommentEndsAtLine
Scenario: spotCommentEndsAtLine
  Given the TypeScript text a // b, a newline and c
  When  maskText masks it
  Then  it records one line comment, from 2 to the newline at 6
```

</details>

<details>
<summary>Scenario: refuteCommentCrossesLine</summary>

```gherkin
@test @refuted @refuteCommentCrossesLine
Scenario: refuteCommentCrossesLine
  Given the TypeScript text a // b, a newline and c
  When  maskText masks it
  Then  the comment is not the one from 2 to the newline at 6, which it can't: spotCommentEndsAtLine proves it is
```

</details>

</details>

<details>
<summary>The uncommented text is the text with each comment the masking rule reads blanked to spaces, newlines kept, and nothing else changed</summary>

```mermaid
flowchart LR
  A["a /* b */ c"] --> U["a, nine spaces, c"]
  S["a = #quot;x#quot;"] --> V["a = #quot;x#quot; kept"]
```

**Caption:** The uncommented text blanks each comment's characters but newlines, and keeps every literal as it is.

**Formal spec**

[`trust-mask-rules.ts:451-462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L451-L462)

```typescript
export function maskText(text: string, cLike: boolean, csharp: boolean): Masked {
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
  //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
  // The uncommented text is the text with each comment the masking rule reads blanked to spaces, newlines kept, and nothing else changed
  //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
  //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
```

[`trust-mask-rules.ts:246-258`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L246-L258)

```typescript
/**
 * A rule: the uncommented text from `k` on: each character of a comment token but a line break is a space, and every other
 * character is the text's own. `comment` says whether the token that ends at `tokenEnd` is a comment.
 */
export function uncommentedRule(text: string, cLike: boolean, csharp: boolean, k: number, tokenEnd: number, lineStart: boolean, comment: boolean): string {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length) return "";
  const c = text.slice(k, k + 1);
  if (k < tokenEnd) return (comment && !isLineBreak(c, cLike) ? " " : c) + uncommentedRule(text, cLike, csharp, k + 1, tokenEnd, lineStart, comment);
  const t = spanRule(text, k, cLike, csharp, lineStart);
  return (t.comment && !isLineBreak(c, cLike) ? " " : c) + uncommentedRule(text, cLike, csharp, k + 1, t.end, t.lineStart, t.comment);
}
```

**Tests**

<details>
<summary>Scenario: spotBlockBlankedInBoth</summary>

```gherkin
@test @proved @spotBlockBlankedInBoth
Scenario: spotBlockBlankedInBoth
  Given the TypeScript text a /* b */ c
  When  maskText masks it
  Then  the uncommented text is a, nine spaces and c, and the code blanks the b too
```

</details>

<details>
<summary>Scenario: spotNewlineKeptUncommented</summary>

```gherkin
@test @proved @spotNewlineKeptUncommented
Scenario: spotNewlineKeptUncommented
  Given the TypeScript text // a, a newline and b
  When  maskText masks it
  Then  the uncommented text keeps the newline at 4
```

</details>

<details>
<summary>Scenario: refuteBlockKept</summary>

```gherkin
@test @refuted @refuteBlockKept
Scenario: refuteBlockKept
  Given the TypeScript text a /* b */ c
  When  maskText masks it
  Then  the block comment is not blanked in both texts, which it can't: spotBlockBlankedInBoth proves it is
```

</details>

</details>

<details>
<summary>Masking keeps the text's length and every newline, changes a character only to a space, and blanks in the uncommented text only what it blanks in the code</summary>

```mermaid
flowchart LR
  T["text"] --> C["code: same length, newlines kept"]
  T --> U["uncommented: same length, newlines kept"]
  U -.->|blanks only what the code blanks| C
```

**Caption:** Both masked texts keep the length and newlines, and change characters only to spaces.

**Formal spec**

[`trust-mask-rules.ts:451-462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L451-L462)

```typescript
export function maskText(text: string, cLike: boolean, csharp: boolean): Masked {
  // Masking keeps the text's length and every newline, changes a character only to a space, and blanks in the uncommented text only what it blanks in the code
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
  //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
  //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
  //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
```

**Tests**

<details>
<summary>Scenario: spotMaskKeepsLength</summary>

```gherkin
@test @proved @spotMaskKeepsLength
Scenario: spotMaskKeepsLength
  Given the C text // a, a newline and int b;
  When  maskText masks it
  Then  the code is 11 characters long, as the text is
```

</details>

<details>
<summary>Scenario: spotUncommentedKeepsLength</summary>

```gherkin
@test @proved @spotUncommentedKeepsLength
Scenario: spotUncommentedKeepsLength
  Given the TypeScript text /* a */ b
  When  maskText masks it
  Then  the uncommented text is 9 characters long, as the text is
```

</details>

<details>
<summary>Scenario: spotNewlineKept</summary>

```gherkin
@test @proved @spotNewlineKept
Scenario: spotNewlineKept
  Given the TypeScript text /* a, a newline and b */
  When  maskText masks it
  Then  the code keeps the newline at 4
```

</details>

<details>
<summary>Scenario: refuteLengthChanges</summary>

```gherkin
@test @refuted @refuteLengthChanges
Scenario: refuteLengthChanges
  Given the C text // a, a newline and int b;
  When  maskText masks it
  Then  the code is 10 characters long, which it can't: spotMaskKeepsLength proves 11
```

</details>

<details>
<summary>Scenario: refuteNewlineBlanked</summary>

```gherkin
@test @refuted @refuteNewlineBlanked
Scenario: refuteNewlineBlanked
  Given the TypeScript text /* a, a newline and b */
  When  maskText masks it
  Then  the code blanks the newline, which it can't: spotNewlineKept proves it kept
```

</details>

<details>
<summary>Scenario: spotLineSeparatorKept</summary>

```gherkin
@test @proved @spotLineSeparatorKept
Scenario: spotLineSeparatorKept
  Given the TypeScript text /* a, a line separator and b */
  When  maskText masks it
  Then  both masked texts keep the line separator at 4, as they keep a newline
```

</details>

<details>
<summary>Scenario: refuteLineSeparatorKept</summary>

```gherkin
@test @refuted @refuteLineSeparatorKept
Scenario: refuteLineSeparatorKept
  Given the TypeScript text /* a, a line separator and b */
  When  maskText masks it
  Then  the separator is blanked, which it can't: spotLineSeparatorKept proves it kept
```

</details>

<details>
<summary>Scenario: each source masks as it did before the masking had a core of its own: code, uncommented text and line comments, in TypeScript, C and C#</summary>

```gherkin
@integration @passed
Scenario: each source masks as it did before the masking had a core of its own: code, uncommented text and line comments, in TypeScript, C and C#
  Given the same sources
  When  maskSource and the masking it replaced read each
  Then  the code blanks the same literal contents and preprocessor lines (tested, not proved)
```

</details>

Still open: Which characters of a literal the code blanks (its contents) is tested against the earlier code, not proved: the contract says only that the code blanks a character to a space, never a newline, and blanks every character the uncommented text blanks.

</details>

<details>
<summary>A path as a repository shows it is . for the folder itself, nothing for a path that is absolute or whose first name up to the system's separator is .., and otherwise its names with / for the separator</summary>

```mermaid
flowchart LR
    empty["&quot;&quot;"] --> dot["."]
    win["src\a.ts with separator \"] --> slash["src/a.ts"]
    cache["..cache/a with /"] --> kept["..cache/a, inside"]
    posix["..\a.c with / on POSIX"] --> name["..\a.c, inside: \ is part of the name"]
    parent["../a.ts with /, or ..\a.c with \"] --> none["nothing: outside"]
    drive["D:\a, absolute"] --> none
```

**Caption:** A path from the folder itself shows as ".", a path that is absolute or whose first name up to the system's separator is .. shows as nothing, and any other path keeps its names with / between them. So src\a.ts on Windows shows as src/a.ts, while on POSIX ..\a.c is a name inside the repository. Value domain: fromRelative takes no number; its contract requires the separator / or \, the values path.sep can have; on well-formed strings the proof's Unicode characters and Node's UTF-16 agree, since it compares only with "", the separator and the folder rule's .., / and \; lone surrogates, which have no Lean reading, are sampled in the Node test, which claims nothing about which names a file system accepts. The committed test: [`path-rules.test.ts:1-95`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/path-rules.test.ts#L1-L95).

**Formal specs**

[`path-rules.ts:21-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/path-rules.ts#L21-L27)

```typescript
export function fromRelative(relativePath: string, isAbsolute: boolean, separator: string): string | undefined {
  //@ type at nat
  //@ requires separator === "/" || separator === "\\"
  // A path as a repository shows it is . for the folder itself, nothing for a path that is absolute or whose first name up to the system's separator is .., and otherwise its names with / for the separator
  //@ ensures relativePath === "" ==> \result === "."
  //@ ensures relativePath !== "" && (isAbsolute || relativePath === ".." || relativePath.slice(0, 3) === ".." + separator) ==> \result === undefined
  //@ ensures relativePath !== "" && !isAbsolute && relativePath !== ".." && relativePath.slice(0, 3) !== ".." + separator ==> \result === slashedPrefix(relativePath, separator, relativePath.length)
```

[`path-rules.ts:1-9`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/path-rules.ts#L1-L9)

```typescript
/** The first `n` characters of `text`, each `separator` among them written as `/`. */
//@ pure
export function slashedPrefix(text: string, separator: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const char = text.slice(n - 1, n);
  return slashedPrefix(text, separator, n - 1) + (char === separator ? "/" : char);
}
```

[`path-rules.spec.lean:45-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/path-rules.spec.lean#L45-L47)

```lean
theorem slashedPrefix_eq (t : String) (s : Char) (n : Nat) (hn : n ≤ t.length) :
    (Pure.slashedPrefix t (String.ofList [s]) n).toList = (t.toList.take n).flatMap (piece s) := by
  ...
```

**Tests**

<details>
<summary>Scenario: spotFolderItself</summary>

```gherkin
@test @proved @spotFolderItself
Scenario: spotFolderItself
  Given the relative path "" with /
  When  fromRelative reads it
  Then  it shows "."
```

</details>

<details>
<summary>Scenario: spotPosixPath</summary>

```gherkin
@test @proved @spotPosixPath
Scenario: spotPosixPath
  Given the relative path src/a.ts with /
  When  fromRelative reads it
  Then  it shows "src/a.ts"
```

</details>

<details>
<summary>Scenario: spotWindowsSeparator</summary>

```gherkin
@test @proved @spotWindowsSeparator
Scenario: spotWindowsSeparator
  Given the relative path src\a.ts with \
  When  fromRelative reads it
  Then  it shows "src/a.ts"
```

</details>

<details>
<summary>Scenario: spotDotDotNameInside</summary>

```gherkin
@test @proved @spotDotDotNameInside
Scenario: spotDotDotNameInside
  Given the relative path ..cache/a with /
  When  fromRelative reads it
  Then  it shows "..cache/a", inside
```

</details>

<details>
<summary>Scenario: spotParentOutside</summary>

```gherkin
@test @proved @spotParentOutside
Scenario: spotParentOutside
  Given the relative path ../a.ts with /
  When  fromRelative reads it
  Then  it shows nothing, outside
```

</details>

<details>
<summary>Scenario: spotParentItselfOutside</summary>

```gherkin
@test @proved @spotParentItselfOutside
Scenario: spotParentItselfOutside
  Given the relative path .. with /
  When  fromRelative reads it
  Then  it shows nothing, outside
```

</details>

<details>
<summary>Scenario: spotAbsoluteOutside</summary>

```gherkin
@test @proved @spotAbsoluteOutside
Scenario: spotAbsoluteOutside
  Given the relative path the absolute D:\a with \
  When  fromRelative reads it
  Then  it shows nothing, outside
```

</details>

<details>
<summary>Scenario: spotBackslashNameOnPosix</summary>

```gherkin
@test @proved @spotBackslashNameOnPosix
Scenario: spotBackslashNameOnPosix
  Given the relative path ..\a.c with / (POSIX, where \ is part of a name)
  When  fromRelative reads it
  Then  it shows "..\a.c", inside
```

</details>

<details>
<summary>Scenario: spotBackslashParentOnWindows</summary>

```gherkin
@test @proved @spotBackslashParentOnWindows
Scenario: spotBackslashParentOnWindows
  Given the relative path ..\a.c with \ (Windows)
  When  fromRelative reads it
  Then  it shows nothing, outside
```

</details>

<details>
<summary>Scenario: refuteFolderItselfEmpty</summary>

```gherkin
@test @refuted @refuteFolderItselfEmpty
Scenario: refuteFolderItselfEmpty
  Given spotFolderItself's proved answer
  When  a contract claims it is ""
  Then  the claim does not prove
```

</details>

<details>
<summary>Scenario: refuteWindowsSeparatorKept</summary>

```gherkin
@test @refuted @refuteWindowsSeparatorKept
Scenario: refuteWindowsSeparatorKept
  Given spotWindowsSeparator's proved answer
  When  a contract claims it is "src\\a.ts"
  Then  the claim does not prove
```

</details>

<details>
<summary>Scenario: refuteParentShownInside</summary>

```gherkin
@test @refuted @refuteParentShownInside
Scenario: refuteParentShownInside
  Given spotParentOutside's proved answer
  When  a contract claims it is "../a.ts"
  Then  the claim does not prove
```

</details>

<details>
<summary>Scenario: refuteDotDotNameOutside</summary>

```gherkin
@test @refuted @refuteDotDotNameOutside
Scenario: refuteDotDotNameOutside
  Given spotDotDotNameInside's proved answer
  When  a contract claims it is nothing
  Then  the claim does not prove
```

</details>

<details>
<summary>Scenario: refuteBackslashNameOutsideOnPosix</summary>

```gherkin
@test @refuted @refuteBackslashNameOutsideOnPosix
Scenario: refuteBackslashNameOutsideOnPosix
  Given spotBackslashNameOnPosix's proved answer
  When  a contract claims it is nothing
  Then  the claim does not prove
```

</details>

<details>
<summary>Scenario: refuteBackslashParentInsideOnWindows</summary>

```gherkin
@test @refuted @refuteBackslashParentInsideOnWindows
Scenario: refuteBackslashParentInsideOnWindows
  Given spotBackslashParentOnWindows's proved answer
  When  a contract claims it is "../a.c"
  Then  the claim does not prove
```

</details>

<details>
<summary>Scenario: fromRelative answers as its contract reads in Node, on paths with characters outside the BMP and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: fromRelative answers as its contract reads in Node, on paths with characters outside the BMP and lone surrogates
  Given more than 300 paths built from ., .., ..cache, an astral character, both lone surrogates, a combining mark and C:, joined by /, \ or nothing
  When  fromRelative reads each with the separator / and \, relative and absolute
  Then  it answers . for "", nothing for an absolute path or one whose first name up to the separator is .., and otherwise the path with each separator written as /
```

</details>

<details>
<summary>Scenario: a path from a folder is shown with / between names, and is outside only when absolute or its first name up to the system's separator is ..</summary>

```gherkin
@integration @passed
Scenario: a path from a folder is shown with / between names, and is outside only when absolute or its first name up to the system's separator is ..
  Given paths such as src/spec/Increment.lean, src\spec\Increment.lean with \, ..cache/a.c, .., ../a.c, ..\a.c with \ and D:\other\a.c
  When  fromRelative reads each
  Then  inside paths show with /, and the parent and other-drive paths show nothing
```

</details>

<details>
<summary>Scenario: on POSIX, a file whose name starts with two dots and a backslash is in the repository, by one path however it is reached</summary>

```gherkin
@integration @passed
Scenario: on POSIX, a file whose name starts with two dots and a backslash is in the repository, by one path however it is reached
  Given a repository on POSIX holding a file named ..\a.c
  When  its repository path is read from the folder and through the file itself
  Then  both name it ..\a.c, inside the repository
```

</details>

</details>

<details>
<summary>The tree text is the line of each entry in the order given, and it is refused when a path holds a line feed or a file's SHA-256 isn't 64 lowercase hex digits</summary>

```mermaid
flowchart LR
  B["./b, not a file"] --> LB["not a file  ./b"]
  A["./a, a file with SHA-256 0123…cdef"] --> LA["0123…cdef  ./a"]
  LB --> T["text: the line of ./b, then the line of ./a"]
  LA --> T
  N["./a with a line feed in its path"] --> R["refused, no text"]
  U["./a with SHA-256 A123…, uppercase"] --> R
```

**Caption:** treeText writes each entry's line in the order given, ./b's then ./a's, and refuses a path with a line feed or an uppercase SHA-256. Value domain: paths and digests of well-formed Unicode, which is all the walk hands the rule (names are decoded by a fatal UTF-8 decoder); on such strings Lean's characters and Node's UTF-16 agree on every clause, since a line break and a hex digit are one code unit each and string equality is the same. packages/core/test/tree-digest.test.ts checks the contracts in Node on lone surrogates, astral characters, U+FEFF and line breaks, on 4000 drawn entries and lists, and pairwise on 400 accepted lists built to collide. The committed test: [`tree-digest.test.ts:1-156`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tree-digest.test.ts#L1-L156).

**Formal spec**

[`tree-digest-rules.ts:116-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.ts#L116-L123)

```typescript
export function treeText(entries: TreeEntry[]): TreeText {
  //@ type i nat
  // The tree text is the line of each entry in the order given, and it is refused when a path holds a line feed or a file's SHA-256 isn't 64 lowercase hex digits
  //@ ensures \result.ok <==> forall(i: nat, i < entries.length ==> isWritable(entries[i]))
  //@ ensures \result.ok ==> \result.text === linesFrom(entries, 0)
  //@ ensures !\result.ok ==> \result.text === ""
  //@ ensures \result.ok ==> forall(other: EntryList, (forall(i: nat, i < other.entries.length ==> isWritable(other.entries[i])) && linesFrom(other.entries, 0) === \result.text) ==> (other.entries.length === entries.length && forall(i: nat, i < entries.length ==> other.entries[i].path === entries[i].path && other.entries[i].isFile === entries[i].isFile && other.entries[i].digest === entries[i].digest)))
```

[`tree-digest-rules.ts:59-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.ts#L59-L62)

```typescript
//@ pure
export function isWritable(entry: TreeEntry): boolean {
  return hasNoLineBreakFrom(entry.path, 0) && (entry.isFile ? entry.digest.length === 64 && isHexFrom(entry.digest, 0) : entry.digest === "");
}
```

[`tree-digest-rules.ts:96-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.ts#L96-L100)

```typescript
export function entryLine(entry: TreeEntry): string {
  // Note: a call is the line itself, which treeText and the spot functions below rely on.
  //@ ensures \result === entryLine(entry)
  return (entry.isFile ? entry.digest : "not a file") + "  " + entry.path + "\n";
}
```

[`tree-digest-rules.ts:104-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.ts#L104-L109)

```typescript
export function linesFrom(entries: TreeEntry[], k: number): string {
  //@ type k nat
  //@ decreases entries.length - k
  if (k >= entries.length) return "";
  return entryLine(entries[k]!) + linesFrom(entries, k + 1);
}
```

**Tests**

<details>
<summary>Scenario: a file's line is its SHA-256, two spaces, its path and a line break</summary>

```gherkin
@test @proved @spotFileLine
Scenario: a file's line is its SHA-256, two spaces, its path and a line break
  Given a file ./a whose SHA-256 is 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  When  its line is written
  Then  it is "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\n"
```

</details>

<details>
<summary>Scenario: an entry that isn't a regular file says so in place of a SHA-256</summary>

```gherkin
@test @proved @spotOtherLine
Scenario: an entry that isn't a regular file says so in place of a SHA-256
  Given a link ./l, which isn't a regular file
  When  its line is written
  Then  it is "not a file  ./l\n"
```

</details>

<details>
<summary>Scenario: the text is each entry's line in the order given, not sorted again</summary>

```gherkin
@test @proved @spotInOrder
Scenario: the text is each entry's line in the order given, not sorted again
  Given the entries ./b and then ./a, neither a file
  When  the tree text is taken
  Then  it is accepted, and reads "not a file  ./b\nnot a file  ./a\n"
```

</details>

<details>
<summary>Scenario: a file whose SHA-256 is 64 lowercase hex digits is written as its line</summary>

```gherkin
@test @proved @spotFileAccepted
Scenario: a file whose SHA-256 is 64 lowercase hex digits is written as its line
  Given a file ./a whose SHA-256 is 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  When  the tree text is taken
  Then  it is accepted, and reads "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\n"
```

</details>

<details>
<summary>Scenario: a path that holds an LF is refused, since its line would read as two</summary>

```gherkin
@test @proved @spotLineBreak
Scenario: a path that holds an LF is refused, since its line would read as two
  Given a link whose path is "./a\nnot a file  ./b"
  When  the tree text is taken
  Then  it is refused, with no text
```

</details>

<details>
<summary>Scenario: a file's SHA-256 must be lowercase hex</summary>

```gherkin
@test @proved @spotUpperHex
Scenario: a file's SHA-256 must be lowercase hex
  Given a file ./a whose SHA-256 starts with an uppercase A
  When  the tree text is taken
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a file's SHA-256 must be 64 hex digits, not fewer</summary>

```gherkin
@test @proved @spotShortDigest
Scenario: a file's SHA-256 must be 64 hex digits, not fewer
  Given a file ./a whose SHA-256 is 0123
  When  the tree text is taken
  Then  it is refused
```

</details>

<details>
<summary>Scenario: an entry that isn't a regular file has no SHA-256</summary>

```gherkin
@test @proved @spotOtherWithDigest
Scenario: an entry that isn't a regular file has no SHA-256
  Given a link ./l with the well-formed SHA-256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  When  the tree text is taken
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a file's line with one space</summary>

```gherkin
@test @refuted @refuteFileLineOneSpace
Scenario: a file's line with one space
  Given a file ./a whose SHA-256 is 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  When  its line is written
  Then  Lean can't prove it is "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef ./a\n"
```

</details>

<details>
<summary>Scenario: the entries sorted again</summary>

```gherkin
@test @refuted @refuteOrderSortedAgain
Scenario: the entries sorted again
  Given the entries ./b and then ./a, neither a file
  When  the tree text is taken
  Then  Lean can't prove it reads "not a file  ./a\nnot a file  ./b\n"
```

</details>

<details>
<summary>Scenario: a path with an LF accepted</summary>

```gherkin
@test @refuted @refuteLineBreakAccepted
Scenario: a path with an LF accepted
  Given a link whose path is "./a\nnot a file  ./b"
  When  the tree text is taken
  Then  Lean can't prove it is accepted
```

</details>

<details>
<summary>Scenario: an uppercase SHA-256 accepted</summary>

```gherkin
@test @refuted @refuteUpperHexAccepted
Scenario: an uppercase SHA-256 accepted
  Given a file ./a whose SHA-256 starts with an uppercase A
  When  the tree text is taken
  Then  Lean can't prove it is accepted
```

</details>

<details>
<summary>Scenario: a short SHA-256 accepted</summary>

```gherkin
@test @refuted @refuteShortDigestAccepted
Scenario: a short SHA-256 accepted
  Given a file ./a whose SHA-256 is 0123
  When  the tree text is taken
  Then  Lean can't prove it is accepted
```

</details>

<details>
<summary>Scenario: a well-formed file refused</summary>

```gherkin
@test @refuted @refuteFileRefused
Scenario: a well-formed file refused
  Given a file ./a whose SHA-256 is 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  When  the tree text is taken
  Then  Lean can't prove it is refused
```

</details>

<details>
<summary>Scenario: a link with a SHA-256 accepted</summary>

```gherkin
@test @refuted @refuteOtherWithDigestAccepted
Scenario: a link with a SHA-256 accepted
  Given a link ./l with the well-formed SHA-256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  When  the tree text is taken
  Then  Lean can't prove it is accepted
```

</details>

<details>
<summary>Scenario: a link's line without "not a file"</summary>

```gherkin
@test @refuted @refuteOtherLineHasDigest
Scenario: a link's line without "not a file"
  Given a link ./l, which isn't a regular file
  When  its line is written
  Then  Lean can't prove it is "  ./l\n"
```

</details>

</details>

<details>
<summary>Two lists of entries that the tree text accepts give the same text only when they are the same list</summary>

```mermaid
flowchart LR
  T["text: 0123…cdef  ./a, then not a file  ./b"] --> L["one accepted list: file ./a with SHA-256 0123…cdef, then ./b, not a file"]
  X["a path ./a with a line feed and a second line in it"] --> R["refused, so it can write no text at all"]
```

**Caption:** Only the list of file ./a then ./b writes that text; a path with a line feed, which could spell two lines, is refused. Value domain: paths and digests of well-formed Unicode, which is all the walk hands the rule (names are decoded by a fatal UTF-8 decoder); on such strings Lean's characters and Node's UTF-16 agree on every clause, since a line break and a hex digit are one code unit each and string equality is the same. packages/core/test/tree-digest.test.ts checks the contracts in Node on lone surrogates, astral characters, U+FEFF and line breaks, on 4000 drawn entries and lists, and pairwise on 400 accepted lists built to collide. The committed test: [`tree-digest.test.ts:1-156`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tree-digest.test.ts#L1-L156).

**Formal spec**

[`tree-digest-rules.ts:116-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.ts#L116-L123)

```typescript
export function treeText(entries: TreeEntry[]): TreeText {
  //@ type i nat
  //@ ensures \result.ok <==> forall(i: nat, i < entries.length ==> isWritable(entries[i]))
  //@ ensures \result.ok ==> \result.text === linesFrom(entries, 0)
  //@ ensures !\result.ok ==> \result.text === ""
  // Two lists of entries that the tree text accepts give the same text only when they are the same list
  //@ ensures \result.ok ==> forall(other: EntryList, (forall(i: nat, i < other.entries.length ==> isWritable(other.entries[i])) && linesFrom(other.entries, 0) === \result.text) ==> (other.entries.length === entries.length && forall(i: nat, i < entries.length ==> other.entries[i].path === entries[i].path && other.entries[i].isFile === entries[i].isFile && other.entries[i].digest === entries[i].digest)))
```

[`tree-digest-rules.spec.lean:218-231`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.spec.lean#L218-L231)

```lean
theorem split_newline : ∀ (x y r s : List Char), '\n' ∉ x → '\n' ∉ y →
    x ++ '\n' :: r = y ++ '\n' :: s → x = y ∧ r = s
  | [], [], r, s, _, _, h => by simpa using h
  | [], b :: y, r, s, _, hy, h => by
    simp only [List.nil_append, List.cons_append, List.cons.injEq] at h
    exact absurd (h.1 ▸ List.mem_cons_self) hy
  | a :: x, [], r, s, hx, _, h => by
    simp only [List.nil_append, List.cons_append, List.cons.injEq] at h
    exact absurd (h.1 ▸ List.mem_cons_self) hx
  | a :: x, b :: y, r, s, hx, hy, h => by
    simp only [List.cons_append, List.cons.injEq] at h
    obtain ⟨rfl, h⟩ := h
    have := split_newline x y r s (fun hm => hx (List.mem_cons_of_mem _ hm)) (fun hm => hy (List.mem_cons_of_mem _ hm)) h
    exact ⟨by rw [this.1], this.2⟩
```

[`tree-digest-rules.spec.lean:234-270`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.spec.lean#L234-L270)

```lean
theorem body_inj (a b : TreeEntry) (ha : Pure.isWritable a = true) (hb : Pure.isWritable b = true)
    (h : body a = body b) : a.path = b.path ∧ a.isFile = b.isFile ∧ a.digest = b.digest := by
  obtain ⟨_, haf, han⟩ := writable_parts a ha
  obtain ⟨_, hbf, hbn⟩ := writable_parts b hb
  unfold body at h
  cases hfa : a.isFile <;> cases hfb : b.isFile <;> simp only [hfa, hfb, Bool.false_eq_true, ↓reduceIte] at h
  · -- Neither is a file: both start `not a file`, and have no SHA-256.
    have hp := List.append_cancel_left h
    simp only [List.cons.injEq, true_and] at hp
    exact ⟨String.ext hp, rfl, by rw [han hfa, hbn hfb]⟩
  · -- `a` isn't a file and `b` is: b's line starts with a hex digit, never the `n` of `not a file`.
    obtain ⟨hlen, hhex⟩ := hbf hfb
    obtain ⟨c, rest, hc⟩ : ∃ c rest, b.digest.toList = c :: rest := by
      cases hd : b.digest.toList with
      | nil => rw [hd] at hlen; simp at hlen
      | cons c rest => exact ⟨c, rest, rfl⟩
    rw [hc] at h
    have hcn : c = 'n' := by
      have := congrArg List.head? h
      simpa using this.symm
    exact absurd hcn (hex_ne c (hhex c (by rw [hc]; exact List.mem_cons_self))).2.2
  · -- `a` is a file and `b` isn't: the same, the other way round.
    obtain ⟨hlen, hhex⟩ := haf hfa
    obtain ⟨c, rest, hc⟩ : ∃ c rest, a.digest.toList = c :: rest := by
      cases hd : a.digest.toList with
      | nil => rw [hd] at hlen; simp at hlen
      | cons c rest => exact ⟨c, rest, rfl⟩
    rw [hc] at h
    have hcn : c = 'n' := by
      have := congrArg List.head? h
      simpa using this
    exact absurd hcn (hex_ne c (hhex c (by rw [hc]; exact List.mem_cons_self))).2.2
  · -- Both are files: their SHA-256s have the same length, 64, so the parts line up.
    have hl : a.digest.toList.length = b.digest.toList.length := by rw [(haf hfa).1, (hbf hfb).1]
    obtain ⟨hd, hp⟩ := List.append_inj h hl
    simp only [List.cons.injEq, true_and] at hp
    exact ⟨String.ext hp, rfl, String.ext hd⟩
```

[`tree-digest-rules.spec.lean:290-318`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tree-digest-rules.spec.lean#L290-L318)

```lean
theorem lines_inj (a b : Array TreeEntry) (ha : ∀ i < a.size, Pure.isWritable a[i]! = true)
    (hb : ∀ i < b.size, Pure.isWritable b[i]! = true) :
    ∀ n i, a.size - i = n → Pure.linesFrom a i = Pure.linesFrom b i →
      a.size - i = b.size - i ∧ ∀ t, i ≤ t → t < a.size →
        a[t]!.path = b[t]!.path ∧ a[t]!.isFile = b[t]!.isFile ∧ a[t]!.digest = b[t]!.digest := by
  intro n
  induction n with
  | zero =>
    intro i hn heq
    have hai : a.size ≤ i := by omega
    have hbi : b.size ≤ i := by
      by_contra hlt
      exact lines_ne_empty b i (by omega) (by rw [← heq, lines_end a i hai])
    exact ⟨by omega, fun t ht ht' => absurd ht' (by omega)⟩
  | succ n ih =>
    intro i hn heq
    have hai : i < a.size := by omega
    have hbi : i < b.size := by
      by_contra hge
      exact lines_ne_empty a i hai (by rw [heq, lines_end b i (by omega)])
    have hl := congrArg String.toList heq
    rw [lines_cons a i hai, lines_cons b i hbi] at hl
    obtain ⟨hbody, hrest⟩ := split_newline _ _ _ _ (body_no_newline _ (ha i hai)) (body_no_newline _ (hb i hbi)) hl
    have here := body_inj _ _ (ha i hai) (hb i hbi) hbody
    obtain ⟨hsize, hfields⟩ := ih (i + 1) (by omega) (String.ext hrest)
    refine ⟨by omega, fun t ht ht' => ?_⟩
    rcases Nat.eq_or_lt_of_le ht with rfl | hlt
    · exact here
    · exact hfields t hlt ht'
```

**Tests**

<details>
<summary>Scenario: a list the tree text accepts, whose text is a file ./a's line and then ./b's, not a file, is that list</summary>

```gherkin
@test @proved @spotSameTextSameList
Scenario: a list the tree text accepts, whose text is a file ./a's line and then ./b's, not a file, is that list
  Given any list of entries the tree text accepts
  And   its text is "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\nnot a file  ./b\n"
  When  its entries are read back
  Then  there are two: a file ./a with the SHA-256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef, then ./b, not a file, with no SHA-256
```

</details>

</details>

<details>
<summary>The folder digest refuses a folder holding a name that isn't UTF-8 or holds a line feed, and is otherwise the hash of the tree text of the entries it records</summary>

```mermaid
flowchart LR
  F["folder: lib/a.h and lib/nested/b.krml"] --> D["SHA-256 of their two lines, as find, sort and sha256sum give"]
  N["folder holding the name a, line feed, b"] --> R["refused"]
  U["folder holding a name of the byte 0xff"] --> R
```

**Caption:** sha256Tree hashes the tree text of a folder's entries, and refuses a folder holding a name with a line feed or one that isn't UTF-8.

**Tests**

<details>
<summary>Scenario: the folder digest is the one find, sort and sha256sum give on Linux</summary>

```gherkin
@integration @passed
Scenario: the folder digest is the one find, sort and sha256sum give on Linux
  Given a folder with lib/a.h, lib/nested/b.krml and a file named "Z top"
  When  sha256Tree hashes it
  Then  the digest is the one find, LC_ALL=C sort, xargs -0r and sha256sum give
```

</details>

<details>
<summary>Scenario: an empty folder's digest is the one find, sort and sha256sum give on Linux, the SHA-256 of no lines</summary>

```gherkin
@integration @passed
Scenario: an empty folder's digest is the one find, sort and sha256sum give on Linux, the SHA-256 of no lines
  Given an empty folder
  When  sha256Tree hashes it
  Then  the digest is e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855, the one find, LC_ALL=C sort, xargs -0r and sha256sum give
```

</details>

<details>
<summary>Scenario: the folder digest keeps a name's leading U+FEFF, so it hashes apart from the name without one</summary>

```gherkin
@integration @passed
Scenario: the folder digest keeps a name's leading U+FEFF, so it hashes apart from the name without one
  Given a folder with a file named U+FEFF then a, and a file named a
  When  sha256Tree hashes it
  Then  the digest is the one find, LC_ALL=C sort and sha256sum give
```

</details>

<details>
<summary>Scenario: the folder digest refuses a name with an LF, which would read as two entries</summary>

```gherkin
@integration @passed
Scenario: the folder digest refuses a name with an LF, which would read as two entries
  Given a folder holding a folder named "a\n0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ." with a file b in it
  When  sha256Tree hashes it
  Then  it fails, saying the name holds an LF
```

</details>

<details>
<summary>Scenario: the folder digest refuses an LF in any name it walks, an empty folder's included</summary>

```gherkin
@integration @passed
Scenario: the folder digest refuses an LF in any name it walks, an empty folder's included
  Given a folder holding an empty folder named "a\nb"
  When  sha256Tree hashes it
  Then  it fails, saying the name holds an LF
```

</details>

<details>
<summary>Scenario: the folder digest refuses a name that isn't UTF-8, which would read as U+FFFD</summary>

```gherkin
@integration @passed
Scenario: the folder digest refuses a name that isn't UTF-8, which would read as U+FFFD
  Given a folder with a file named by the byte 0xff and a file named U+FFFD
  When  sha256Tree hashes it
  Then  it fails, saying a name isn't UTF-8
```

</details>

</details>

<details>
<summary>The platform rule names a machine by its os and arch, with -musl after them exactly when its C library is musl</summary>

```mermaid
flowchart LR
  A["linux, x64, musl"] --> N["platform rule"] --> B["linux-x64-musl"]
  C["linux, arm64, glibc"] --> N2["platform rule"] --> D["linux-arm64"]
```

**Caption:** A musl Linux is named with -musl after its os and arch, and a glibc Linux without it. Value domain: strings and booleans; no number but literal slice bounds.

**Formal spec**

[`platform-rules.ts:10-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L10-L13)

```typescript
export function platformName(platform: string, arch: string, musl: boolean): string {
  // The platform rule names a machine by its os and arch, with -musl after them exactly when its C library is musl
  //@ ensures musl ==> \result === platform + "-" + arch + "-musl"
  //@ ensures !musl ==> \result === platform + "-" + arch
```

**Tests**

<details>
<summary>Scenario: an x64 Linux whose C library is musl</summary>

```gherkin
@test @proved @spotMuslName
Scenario: an x64 Linux whose C library is musl
  Given an x64 Linux whose C library is musl
  When  the platform rule names the machine
  Then  it is linux-x64-musl
```

</details>

<details>
<summary>Scenario: an ARM64 Linux whose C library is glibc</summary>

```gherkin
@test @proved @spotGlibcName
Scenario: an ARM64 Linux whose C library is glibc
  Given an ARM64 Linux whose C library is glibc
  When  the platform rule names the machine
  Then  it is linux-arm64, with nothing after it
```

</details>

<details>
<summary>Scenario: a musl Linux named as a glibc one</summary>

```gherkin
@test @refuted @refuteMuslName
Scenario: a musl Linux named as a glibc one
  Given an x64 Linux whose C library is musl
  When  the platform rule names the machine
  Then  Lean can't prove it is linux-x64
```

</details>

<details>
<summary>Scenario: a glibc Linux named as a musl one</summary>

```gherkin
@test @refuted @refuteGlibcName
Scenario: a glibc Linux named as a musl one
  Given an ARM64 Linux whose C library is glibc
  When  the platform rule names the machine
  Then  Lean can't prove it is linux-arm64-musl
```

</details>

<details>
<summary>Scenario: a Linux whose C library is musl is told apart by asking it, never by uname, alike in Node and in the sh lines an install runs</summary>

```gherkin
@integration @passed
Scenario: a Linux whose C library is musl is told apart by asking it, never by uname, alike in Node and in the sh lines an install runs
  Given this test machine, a Linux
  When  hostPlatform names it and the sh line reads $system
  Then  both end in -musl, or neither does
```

</details>

</details>

<details>
<summary>The build rule takes a pin's build only when it is named exactly for this machine, or win32-x64 for an ARM64 Windows, which runs it emulated, so a musl machine never gets a glibc build</summary>

```mermaid
flowchart LR
  M["linux-x64-musl"] --> R["build rule"]
  P1["pin: linux-x64, linux-x64-musl"] --> R --> B1["linux-x64-musl"]
  W["win32-arm64"] --> R2["build rule"]
  P2["pin: linux-x64, win32-x64"] --> R2 --> B2["win32-x64, emulated"]
```

**Caption:** A machine takes the build named exactly for it; only an ARM64 Windows falls back to win32-x64, so a musl machine never takes a glibc build. Value domain: strings and booleans; no number but literal slice bounds.

**Formal spec**

[`platform-rules.ts:25-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L25-L31)

```typescript
export function buildFor(platforms: string[], here: string): Pick {
  // The build rule takes a pin's build only when it is named exactly for this machine, or win32-x64 for an ARM64 Windows, which runs it emulated, so a musl machine never gets a glibc build
  //@ ensures \result.found <==> ((here in platforms) || (here === "win32-arm64" && ("win32-x64" in platforms)))
  //@ ensures (here in platforms) ==> \result.build === here
  //@ ensures \result.found ==> (\result.build === here || (here === "win32-arm64" && \result.build === "win32-x64"))
  //@ ensures \result.found ==> (\result.build in platforms)
  //@ ensures !\result.found ==> \result.build === ""
```

**Tests**

<details>
<summary>Scenario: a musl machine takes the musl build</summary>

```gherkin
@test @proved @spotMuslTakesMuslBuild
Scenario: a musl machine takes the musl build
  Given a pin with builds for linux-x64 and linux-x64-musl, on linux-x64-musl
  When  the build rule picks this machine's build
  Then  it is linux-x64-musl
```

</details>

<details>
<summary>Scenario: a musl machine takes no glibc build</summary>

```gherkin
@test @proved @spotMuslRefusesGlibcBuild
Scenario: a musl machine takes no glibc build
  Given a pin with a build for linux-x64 alone, on linux-x64-musl
  When  the build rule picks this machine's build
  Then  it finds none
```

</details>

<details>
<summary>Scenario: an ARM64 Windows takes the x64 build where the pin has no ARM64 one</summary>

```gherkin
@test @proved @spotArmWindowsEmulates
Scenario: an ARM64 Windows takes the x64 build where the pin has no ARM64 one
  Given a pin with builds for linux-x64 and win32-x64, on win32-arm64
  When  the build rule picks this machine's build
  Then  it is win32-x64
```

</details>

<details>
<summary>Scenario: an ARM64 Windows takes its own build</summary>

```gherkin
@test @proved @spotArmWindowsOwnBuild
Scenario: an ARM64 Windows takes its own build
  Given a pin with builds for win32-arm64 and win32-x64, on win32-arm64
  When  the build rule picks this machine's build
  Then  it is win32-arm64
```

</details>

<details>
<summary>Scenario: an ARM64 Mac takes no x64 build</summary>

```gherkin
@test @proved @spotArmMacRefusesX64
Scenario: an ARM64 Mac takes no x64 build
  Given a pin with a build for darwin-x64 alone, on darwin-arm64
  When  the build rule picks this machine's build
  Then  it finds none
```

</details>

<details>
<summary>Scenario: a musl machine given the glibc build</summary>

```gherkin
@test @refuted @refuteMuslTakesMuslBuild
Scenario: a musl machine given the glibc build
  Given a pin with builds for linux-x64 and linux-x64-musl, on linux-x64-musl
  When  the build rule picks this machine's build
  Then  Lean can't prove it is linux-x64
```

</details>

<details>
<summary>Scenario: a musl machine accepting a glibc build</summary>

```gherkin
@test @refuted @refuteMuslRefusesGlibcBuild
Scenario: a musl machine accepting a glibc build
  Given a pin with a build for linux-x64 alone, on linux-x64-musl
  When  the build rule picks this machine's build
  Then  Lean can't prove it finds one
```

</details>

<details>
<summary>Scenario: an ARM64 Windows given nothing</summary>

```gherkin
@test @refuted @refuteArmWindowsEmulates
Scenario: an ARM64 Windows given nothing
  Given a pin with builds for linux-x64 and win32-x64, on win32-arm64
  When  the build rule picks this machine's build
  Then  Lean can't prove its build is empty
```

</details>

<details>
<summary>Scenario: an ARM64 Windows given the x64 build beside its own</summary>

```gherkin
@test @refuted @refuteArmWindowsOwnBuild
Scenario: an ARM64 Windows given the x64 build beside its own
  Given a pin with builds for win32-arm64 and win32-x64, on win32-arm64
  When  the build rule picks this machine's build
  Then  Lean can't prove it is win32-x64
```

</details>

<details>
<summary>Scenario: an ARM64 Mac given an x64 build</summary>

```gherkin
@test @refuted @refuteArmMacRefusesX64
Scenario: an ARM64 Mac given an x64 build
  Given a pin with a build for darwin-x64 alone, on darwin-arm64
  When  the build rule picks this machine's build
  Then  Lean can't prove it finds one
```

</details>

<details>
<summary>Scenario: Windows on ARM64 takes an x64 build where a pin has no ARM64 one, alike in Node and in the sh lines, whichever way its shell reads the machine</summary>

```gherkin
@integration @passed
Scenario: Windows on ARM64 takes an x64 build where a pin has no ARM64 one, alike in Node and in the sh lines, whichever way its shell reads the machine
  Given F*'s pin, which has a win32-x64 build and no win32-arm64 one
  When  requireBuild checks it on win32-arm64, and F*'s install step reads an ARM64 Windows's $system either way
  Then  Node finds the build, and the step takes the x64 archive
```

</details>

<details>
<summary>Scenario: pdd-kit's own install of a tool that needs another stops before anything runs where that one has no build</summary>

```gherkin
@integration @passed
Scenario: pdd-kit's own install of a tool that needs another stops before anything runs where that one has no build
  Given a tool that needs F* 1, whose pin has a build for plan9-mips alone
  When  requireBuild checks it here
  Then  it stops naming plan9-mips, and nothing was installed
```

</details>

</details>

<details>
<summary>The install's machine check has a platform's row only when the pin has that platform's build, and an ARM64 Windows joins the win32-x64 row only when the pin has no win32-arm64 build</summary>

```mermaid
flowchart LR
  P1["pin: win32-x64"] --> R["machine check"] --> W1["win32-x64 row: ARM64 and x86_64 patterns"]
  P2["pin: win32-arm64, win32-x64"] --> R2["machine check"] --> W2["win32-x64 row: x86_64 patterns only"]
  P3["pin: linux-x64"] --> R3["machine check"] --> W3["no darwin-arm64 row"]
```

**Caption:** The install's sh check has a row for each platform the pin builds; the win32-x64 row takes an ARM64 Windows only when the pin has no ARM64 Windows build. Value domain: strings and booleans; no number but literal slice bounds.

**Formal spec**

[`platform-rules.ts:45-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L45-L50)

```typescript
export function rowFor(platform: string, patterns: string, arm64Patterns: string, platforms: string[]): Row {
  // The install's machine check has a platform's row only when the pin has that platform's build, and an ARM64 Windows joins the win32-x64 row only when the pin has no win32-arm64 build
  //@ ensures \result.listed <==> (platform in platforms)
  //@ ensures !\result.listed ==> \result.patterns === ""
  //@ ensures (platform in platforms) && platform === "win32-x64" && !("win32-arm64" in platforms) ==> \result.patterns === arm64Patterns + " | " + patterns
  //@ ensures (platform in platforms) && (platform !== "win32-x64" || ("win32-arm64" in platforms)) ==> \result.patterns === patterns
```

**Tests**

<details>
<summary>Scenario: with no ARM64 Windows build, the win32-x64 row takes an ARM64 Windows</summary>

```gherkin
@test @proved @spotRowTakesArmWindows
Scenario: with no ARM64 Windows build, the win32-x64 row takes an ARM64 Windows
  Given a pin with a build for win32-x64 alone
  When  the machine check builds the win32-x64 row from the patterns MINGW*-x86_64, and MINGW*-ARM64-* for an ARM64 Windows
  Then  its patterns are MINGW*-ARM64-* | MINGW*-x86_64
```

</details>

<details>
<summary>Scenario: with an ARM64 Windows build, the win32-x64 row keeps to x64 machines</summary>

```gherkin
@test @proved @spotRowKeepsArmApart
Scenario: with an ARM64 Windows build, the win32-x64 row keeps to x64 machines
  Given a pin with builds for win32-arm64 and win32-x64
  When  the machine check builds the win32-x64 row from the patterns MINGW*-x86_64, and MINGW*-ARM64-* for an ARM64 Windows
  Then  its patterns are MINGW*-x86_64
```

</details>

<details>
<summary>Scenario: a platform with no build has no row</summary>

```gherkin
@test @proved @spotRowAbsent
Scenario: a platform with no build has no row
  Given a pin with a build for linux-x64 alone
  When  the machine check builds the darwin-arm64 row
  Then  there is no such row
```

</details>

<details>
<summary>Scenario: the ARM64 Windows left out of the win32-x64 row</summary>

```gherkin
@test @refuted @refuteRowTakesArmWindows
Scenario: the ARM64 Windows left out of the win32-x64 row
  Given a pin with a build for win32-x64 alone
  When  the machine check builds the win32-x64 row from the patterns MINGW*-x86_64, and MINGW*-ARM64-* for an ARM64 Windows
  Then  Lean can't prove its patterns are MINGW*-x86_64
```

</details>

<details>
<summary>Scenario: the ARM64 Windows taken beside its own build</summary>

```gherkin
@test @refuted @refuteRowKeepsArmApart
Scenario: the ARM64 Windows taken beside its own build
  Given a pin with builds for win32-arm64 and win32-x64
  When  the machine check builds the win32-x64 row from the patterns MINGW*-x86_64, and MINGW*-ARM64-* for an ARM64 Windows
  Then  Lean can't prove its patterns are MINGW*-ARM64-* | MINGW*-x86_64
```

</details>

<details>
<summary>Scenario: a row for a platform with no build</summary>

```gherkin
@test @refuted @refuteRowAbsent
Scenario: a row for a platform with no build
  Given a pin with a build for linux-x64 alone
  When  the machine check builds the darwin-arm64 row
  Then  Lean can't prove the row is there
```

</details>

<details>
<summary>Scenario: a pin that gains a musl build installs it with no other change where the pin names its file: F*'s archive and rustup-init; a Verus digest alone names no bundle, so none is guessed</summary>

```gherkin
@integration @passed
Scenario: a pin that gains a musl build installs it with no other change where the pin names its file: F*'s archive and rustup-init; a Verus digest alone names no bundle, so none is guessed
  Given F*'s, rustup-init's and Verus's pins with a linux-x64-musl build added
  When  their install steps run on Linux-x86_64-musl
  Then  each takes the musl file
  And   Verus, whose pin names no musl bundle, stops before anything is fetched
```

</details>

</details>

<details>
<summary>A Linux platform named with no C library reads as a glibc one, and every other platform reads as its own name</summary>

```mermaid
flowchart LR
  A["linux-x64"] --> L["label rule"] --> B["linux-x64 with glibc"]
  C["linux-x64-musl"] --> L2["label rule"] --> D["linux-x64-musl"]
  E["darwin-arm64"] --> L3["label rule"] --> F["darwin-arm64"]
```

**Caption:** A Linux platform with no C library in its name reads as glibc; every other platform reads as its own name. Value domain: strings and booleans; no number but literal slice bounds.

**Formal spec**

[`platform-rules.ts:57-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/platform-rules.ts#L57-L60)

```typescript
export function platformLabel(platform: string): string {
  // A Linux platform named with no C library reads as a glibc one, and every other platform reads as its own name
  //@ ensures platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0 ==> \result === platform + " with glibc"
  //@ ensures !(platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0) ==> \result === platform
```

**Tests**

<details>
<summary>Scenario: linux-x64 reads as glibc</summary>

```gherkin
@test @proved @spotLabelGlibc
Scenario: linux-x64 reads as glibc
  Given the platform linux-x64
  When  a person reads the platform
  Then  it is linux-x64 with glibc
```

</details>

<details>
<summary>Scenario: linux-x64-musl reads as its own name</summary>

```gherkin
@test @proved @spotLabelMusl
Scenario: linux-x64-musl reads as its own name
  Given the platform linux-x64-musl
  When  a person reads the platform
  Then  it is linux-x64-musl
```

</details>

<details>
<summary>Scenario: linux- with no arch reads as its own name</summary>

```gherkin
@test @proved @spotLabelNoArch
Scenario: linux- with no arch reads as its own name
  Given the text linux-
  When  a person reads the platform
  Then  it is linux-
```

</details>

<details>
<summary>Scenario: a macOS platform reads as its own name</summary>

```gherkin
@test @proved @spotLabelDarwin
Scenario: a macOS platform reads as its own name
  Given the platform darwin-arm64
  When  a person reads the platform
  Then  it is darwin-arm64
```

</details>

<details>
<summary>Scenario: a glibc platform left bare</summary>

```gherkin
@test @refuted @refuteLabelGlibc
Scenario: a glibc platform left bare
  Given the platform linux-x64
  When  a person reads the platform
  Then  Lean can't prove it is linux-x64
```

</details>

<details>
<summary>Scenario: a musl platform read as glibc</summary>

```gherkin
@test @refuted @refuteLabelMusl
Scenario: a musl platform read as glibc
  Given the platform linux-x64-musl
  When  a person reads the platform
  Then  Lean can't prove it is linux-x64-musl with glibc
```

</details>

<details>
<summary>Scenario: an empty arch read as glibc</summary>

```gherkin
@test @refuted @refuteLabelNoArch
Scenario: an empty arch read as glibc
  Given the text linux-
  When  a person reads the platform
  Then  Lean can't prove it is linux- with glibc
```

</details>

</details>

<details>
<summary>The empty file pdd-kit names is NUL on Windows and /dev/null on every other platform</summary>

```mermaid
flowchart LR
  A["win32"] --> N["null file rule"] --> B["NUL"]
  C["linux, darwin, any other"] --> N2["null file rule"] --> D["/dev/null"]
```

**Caption:** pdd-kit hands git and other tools NUL on Windows and /dev/null everywhere else. Value domain: strings and booleans; no number but literal slice bounds.

**Formal spec**

[`null-file.ts:8-11`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/null-file.ts#L8-L11)

```typescript
export function nullFile(platform: string): string {
  // The empty file pdd-kit names is NUL on Windows and /dev/null on every other platform
  //@ ensures platform === "win32" ==> \result === "NUL"
  //@ ensures platform !== "win32" ==> \result === "/dev/null"
```

**Tests**

<details>
<summary>Scenario: on Windows the empty file is NUL</summary>

```gherkin
@test @proved @spotWindowsNul
Scenario: on Windows the empty file is NUL
  Given the platform win32
  When  pdd-kit names the empty file
  Then  it is NUL
```

</details>

<details>
<summary>Scenario: on Linux the empty file is /dev/null</summary>

```gherkin
@test @proved @spotLinuxDevNull
Scenario: on Linux the empty file is /dev/null
  Given the platform linux
  When  pdd-kit names the empty file
  Then  it is /dev/null
```

</details>

<details>
<summary>Scenario: Windows given /dev/null</summary>

```gherkin
@test @refuted @refuteWindowsNul
Scenario: Windows given /dev/null
  Given the platform win32
  When  pdd-kit names the empty file
  Then  Lean can't prove it is /dev/null
```

</details>

<details>
<summary>Scenario: Linux given NUL</summary>

```gherkin
@test @refuted @refuteLinuxDevNull
Scenario: Linux given NUL
  Given the platform linux
  When  pdd-kit names the empty file
  Then  Lean can't prove it is NUL
```

</details>

<details>
<summary>Scenario: pdd-kit hands git and other tools the null file only through nullFile, never Node's os.devNull or a raw /dev/null setting</summary>

```gherkin
@integration @passed
Scenario: pdd-kit hands git and other tools the null file only through nullFile, never Node's os.devNull or a raw /dev/null setting
  Given every TypeScript and script file pdd-kit ships
  When  the scan looks for a null file handed to git or a tool
  Then  it finds none but nullFile's
```

</details>

</details>

<details>
<summary>The stat reader takes the third field after the last closing parenthesis and returns 0 unless it is ASCII digits that spell a number from 1 to 2147483647</summary>

```mermaid
flowchart LR
  A["7 (sh) S 1 5 5 0"] -->|third field after the last paren| A1["group 5"]
  B["42 (a) b) S 10 99 99 0"] -->|"the name a) b skipped whole"| B1["group 99"]
  C["4 (x) S 1 2147483648 0"] -->|past 2147483647| C1["0, no group"]
  D["4 (x) S 1 5x 0"] -->|not all digits| D1["0, no group"]
```

**Caption:** statGroupId reads the third field after the last closing parenthesis, so a program named a) b doesn't shift it: 7 (sh) S 1 5 5 0 gives 5 and 42 (a) b) S 10 99 99 0 gives 99, while 2147483648 and 5x give 0. Value domain: no number comes in. The running value stops growing once it passes 2147483647 and stays at most 21474836479, a safe integer, as the loop's invariant states, so Node's arithmetic is exact where the proof's Int is.

**Formal spec**

[`process-stat-rules.ts:209-211`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L209-L211)

```typescript
export function statGroupId(stat: string): number {
  // The stat reader takes the third field after the last closing parenthesis and returns 0 unless it is ASCII digits that spell a number from 1 to 2147483647
  //@ ensures \result === statGroupOf(stat)
```

[`process-stat-rules.ts:109-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L109-L123)

```typescript
//@ pure
export function statGroupOf(stat: string): number {
  const close = parenEnd(stat, stat.length);
  if (close === 0) return 0;
  const stateEnd = wordEnd(stat, spaceEnd(stat, close));
  if (stateEnd >= stat.length) return 0;
  const parentEnd = wordEnd(stat, spaceEnd(stat, stateEnd));
  if (parentEnd >= stat.length) return 0;
  const groupStart = spaceEnd(stat, parentEnd);
  const groupEnd = wordEnd(stat, groupStart);
  if (groupStart >= groupEnd || !allDigits(stat, groupStart, groupEnd)) return 0;
  const value = digitsValue(stat, groupStart, groupEnd);
  if (value < 1 || value > 2147483647) return 0;
  return value;
}
```

[`process-stat-rules.ts:51-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L51-L59)

```typescript
//@ pure
export function parenEnd(stat: string, n: number): number {
  //@ type \result nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (stat.slice(n - 1, n) === ")") return n;
  return parenEnd(stat, n - 1);
}
```

[`process-stat-rules.ts:62-70`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L62-L70)

```typescript
//@ pure
export function spaceEnd(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isStatSpace(text.slice(i, i + 1))) return spaceEnd(text, i + 1);
  return i;
}
```

[`process-stat-rules.ts:73-81`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L73-L81)

```typescript
//@ pure
export function wordEnd(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isStatSpace(text.slice(i, i + 1))) return i;
  return wordEnd(text, i + 1);
}
```

[`process-stat-rules.ts:84-92`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L84-L92)

```typescript
//@ pure
export function allDigits(text: string, i: number, j: number): boolean {
  //@ type i nat
  //@ type j nat
  //@ decreases j
  if (j <= i) return true;
  if ("0123456789".indexOf(text.slice(j - 1, j)) < 0) return false;
  return allDigits(text, i, j - 1);
}
```

[`process-stat-rules.ts:95-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L95-L102)

```typescript
//@ pure
export function digitsValue(text: string, i: number, j: number): number {
  //@ type i nat
  //@ type j nat
  //@ decreases j
  if (j <= i) return 0;
  return digitsValue(text, i, j - 1) * 10 + "0123456789".indexOf(text.slice(j - 1, j));
}
```

[`process-stat-rules.ts:17-48`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-stat-rules.ts#L17-L48)

```typescript
//@ pure
export function isStatSpace(c: string): boolean {
  // Note: a call is the function itself, which the scans' proofs rely on.
  //@ ensures \result === isStatSpace(c)
  return (
    c === " " ||
    c === "\t" ||
    c === "\n" ||
    c === "\u000b" ||
    c === "\u000c" ||
    c === "\r" ||
    c === "\u00a0" ||
    c === "\u1680" ||
    c === "\u2000" ||
    c === "\u2001" ||
    c === "\u2002" ||
    c === "\u2003" ||
    c === "\u2004" ||
    c === "\u2005" ||
    c === "\u2006" ||
    c === "\u2007" ||
    c === "\u2008" ||
    c === "\u2009" ||
    c === "\u200a" ||
    c === "\u2028" ||
    c === "\u2029" ||
    c === "\u202f" ||
    c === "\u205f" ||
    c === "\u3000" ||
    c === "\ufeff"
  );
}
```

**Tests**

<details>
<summary>Scenario: an ordinary stat line</summary>

```gherkin
@test @proved @spotPlainLine
Scenario: an ordinary stat line
  Given the stat line "7 (sh) S 1 5 5 0"
  When  the stat reader reads its process group
  Then  it is 5
```

</details>

<details>
<summary>Scenario: a program name holding a space and a closing parenthesis</summary>

```gherkin
@test @proved @spotNameWithParenthesis
Scenario: a program name holding a space and a closing parenthesis
  Given the stat line "42 (a) b) S 10 99 99 0", whose program name is "a) b"
  When  the stat reader reads its process group
  Then  it is 99
```

</details>

<details>
<summary>Scenario: fields separated by tabs</summary>

```gherkin
@test @proved @spotTabSeparator
Scenario: fields separated by tabs
  Given the stat line "4 (x)\tS\t1\t6\t0", its fields separated by tabs
  When  the stat reader reads its process group
  Then  it is 6
```

</details>

<details>
<summary>Scenario: a group written with leading zeros</summary>

```gherkin
@test @proved @spotLeadingZeros
Scenario: a group written with leading zeros
  Given the stat line "4 (x) S 1 007 0"
  When  the stat reader reads its process group
  Then  it is 7
```

</details>

<details>
<summary>Scenario: a group field that starts with digits but holds a letter</summary>

```gherkin
@test @proved @spotDigitsThenLetter
Scenario: a group field that starts with digits but holds a letter
  Given the stat line "4 (x) S 1 5x 0"
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: the largest signed 32-bit PID</summary>

```gherkin
@test @proved @spotLargestGroup
Scenario: the largest signed 32-bit PID
  Given the stat line "4 (x) S 1 2147483647 0"
  When  the stat reader reads its process group
  Then  it is 2147483647
```

</details>

<details>
<summary>Scenario: a group that wraps to a negative pid_t</summary>

```gherkin
@test @proved @spotWrappingGroup
Scenario: a group that wraps to a negative pid_t
  Given the stat line "4 (x) S 1 2147483648 0"
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: group 0</summary>

```gherkin
@test @proved @spotZeroGroup
Scenario: group 0
  Given the stat line "4 (x) S 1 0 0"
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: a signed group</summary>

```gherkin
@test @proved @spotSignedGroup
Scenario: a signed group
  Given the stat line "4 (x) S 1 -5 0"
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: a line that ends before the group</summary>

```gherkin
@test @proved @spotShortLine
Scenario: a line that ends before the group
  Given the stat line "4 (x) S 1"
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: a line that ends in white space after the parent</summary>

```gherkin
@test @proved @spotEmptyGroup
Scenario: a line that ends in white space after the parent
  Given the stat line "4 (x) S 1 "
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: a line with no closing parenthesis</summary>

```gherkin
@test @proved @spotNoParenthesis
Scenario: a line with no closing parenthesis
  Given the stat line "4 x S 1 5 5"
  When  the stat reader reads its process group
  Then  it finds none
```

</details>

<details>
<summary>Scenario: the fields counted from the first closing parenthesis</summary>

```gherkin
@test @refuted @refuteNameWithParenthesis
Scenario: the fields counted from the first closing parenthesis
  Given the stat line "42 (a) b) S 10 99 99 0"
  When  the stat reader reads its process group
  Then  Lean can't prove it is 10
```

</details>

<details>
<summary>Scenario: a tab not read as a separator</summary>

```gherkin
@test @refuted @refuteTabSeparator
Scenario: a tab not read as a separator
  Given the stat line "4 (x)\tS\t1\t6\t0"
  When  the stat reader reads its process group
  Then  Lean can't prove it finds none
```

</details>

<details>
<summary>Scenario: a group that wraps accepted</summary>

```gherkin
@test @refuted @refuteWrappingGroup
Scenario: a group that wraps accepted
  Given the stat line "4 (x) S 1 2147483648 0"
  When  the stat reader reads its process group
  Then  Lean can't prove it is 2147483648
```

</details>

<details>
<summary>Scenario: the parent taken as the group</summary>

```gherkin
@test @refuted @refuteShortLine
Scenario: the parent taken as the group
  Given the stat line "4 (x) S 1"
  When  the stat reader reads its process group
  Then  Lean can't prove it is 1
```

</details>

<details>
<summary>Scenario: a signed group read as its digits</summary>

```gherkin
@test @refuted @refuteSignedGroup
Scenario: a signed group read as its digits
  Given the stat line "4 (x) S 1 -5 0"
  When  the stat reader reads its process group
  Then  Lean can't prove it is 5
```

</details>

<details>
<summary>Scenario: a group field's leading digits read as the group</summary>

```gherkin
@test @refuted @refuteDigitsThenLetter
Scenario: a group field's leading digits read as the group
  Given the stat line "4 (x) S 1 5x 0"
  When  the stat reader reads its process group
  Then  Lean can't prove it is 5
```

</details>

<details>
<summary>Scenario: the largest signed 32-bit PID refused</summary>

```gherkin
@test @refuted @refuteLargestGroup
Scenario: the largest signed 32-bit PID refused
  Given the stat line "4 (x) S 1 2147483647 0"
  When  the stat reader reads its process group
  Then  Lean can't prove it finds none
```

</details>

<details>
<summary>Scenario: parseLinuxStatPgrp gives the stat reader's group, and undefined for a line that names none</summary>

```gherkin
@integration @passed
Scenario: parseLinuxStatPgrp gives the stat reader's group, and undefined for a line that names none
  Given the stat lines "2187003 (node) R 2186988 2186988 2186988 0" and "42 (node) S 10 0 10 0"
  When  parseLinuxStatPgrp reads them
  Then  it gives 2186988 for the first and undefined for the second
```

</details>

<details>
<summary>Scenario: isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids</summary>

```gherkin
@integration @passed
Scenario: isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids
  Given this test process on Linux
  When  currentProcessGroupId reads /proc/self/stat
  Then  it gives a whole number from 1 up
  And   isSafeProcessGroupId refuses that group
```

</details>

</details>

<details>
<summary>The block above a line is the run of comment-only and attribute lines directly above it, ending at the first line that is neither or at the file's start</summary>

```mermaid
flowchart BT
  L4["line 4: int f(int x);"] --> L3["line 3: // TRUSTED: why"] --> L2["line 2: [Attr]"] --> L1["line 1: int g;"]
  L2 -.->|block starts here| S((top = 2))
  L1 -.->|code ends the block| X[not in block]
```

**Caption:** The block above line 4 runs up through its comment and attribute lines and stops at the code on line 1.

**Formal spec**

[`site-rules.ts:62-74`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L62-L74)

```typescript
/**
 * The first line of the block of comments directly above `line`: the run of lines just above it that are
 * comment-only or attribute lines (`inBlock[k]` says so of line k + 1), or `line` itself when the line above isn't one.
 */
export function blockStart(inBlock: boolean[], line: number): number {
  //@ type line nat
  //@ type top nat
  //@ requires line >= 1
  //@ requires line <= inBlock.length + 1
  // The block above a line is the run of comment-only and attribute lines directly above it, ending at the first line that is neither or at the file's start
  //@ ensures \result >= 1 && \result <= line
  //@ ensures forall(k: number, k >= \result && k < line ==> inBlock[k - 1])
  //@ ensures \result === 1 || !inBlock[\result - 2]
```

**Tests**

<details>
<summary>Scenario: spotBlockOverComments</summary>

```gherkin
@test @proved @spotBlockOverComments
Scenario: spotBlockOverComments
  Given line 1 code and lines 2 and 3 comment-only
  When  the rule finds the block above line 4
  Then  the block starts at line 2
```

</details>

<details>
<summary>Scenario: spotBlockFromFileStart</summary>

```gherkin
@test @proved @spotBlockFromFileStart
Scenario: spotBlockFromFileStart
  Given lines 1 and 2 comment-only
  When  the rule finds the block above line 3
  Then  the block starts at line 1
```

</details>

<details>
<summary>Scenario: spotNoBlock</summary>

```gherkin
@test @proved @spotNoBlock
Scenario: spotNoBlock
  Given line 1 comment-only and line 2 blank or code
  When  the rule finds the block above line 3
  Then  line 3 is its own top
```

</details>

<details>
<summary>Scenario: spotFirstLine</summary>

```gherkin
@test @proved @spotFirstLine
Scenario: spotFirstLine
  Given a site on the file's first line
  When  the rule finds the block above line 1
  Then  line 1 is its own top
```

</details>

<details>
<summary>Scenario: refuteBlockCrossesBlank</summary>

```gherkin
@test @refuted @refuteBlockCrossesBlank
Scenario: refuteBlockCrossesBlank
  Given line 1 comment-only, line 2 blank and line 3 comment-only
  When  the rule finds the block above line 4
  Then  the block starts at line 1, which it can't: the blank line ends it
```

</details>

<details>
<summary>Scenario: a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray</summary>

```gherkin
@integration @passed
Scenario: a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray
  Given a C source whose TRUSTED comments sit above sites, above a blank line, in a block comment, in a string and on nothing
  When  matchTrusted matches six sites to them
  Then  two are justified, four are MISSING and the two comments on nothing are STRAY
```

</details>

<details>
<summary>Scenario: in C# the attribute lines between a TRUSTED comment and its member are part of the block, and two trusted attributes there need two comments</summary>

```gherkin
@integration @passed
Scenario: in C# the attribute lines between a TRUSTED comment and its member are part of the block, and two trusted attributes there need two comments
  Given a C# class whose TRUSTED comments sit above attribute lines and their members
  When  matchTrusted matches three sites to them
  Then  the attribute lines join the block, two sites are justified and the third is MISSING
```

</details>

</details>

<details>
<summary>A site sits at the first of its anchors whose block holds a TRUSTED comment, and at its first anchor when none does</summary>

```mermaid
flowchart LR
  A0["anchor 0: block holds 0"] -->|skip| A1["anchor 1: block holds 2"] -->|first with a TRUSTED comment| S((site sits here))
  N["anchors 0, 0"] -->|none holds one| F((first anchor))
```

**Caption:** A site sits at its first anchor whose block holds a TRUSTED comment, or at its first anchor when none does.

**Formal spec**

[`site-rules.ts:85-95`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L85-L95)

```typescript
/**
 * Which of a site's anchors, in order of preference, it sits at: the first whose block holds a TRUSTED comment
 * (`trusted[k]` is how many the block of anchor k holds), else the first.
 */
export function anchorIndex(trusted: number[]): number {
  //@ requires trusted.length >= 1
  //@ type k nat
  // A site sits at the first of its anchors whose block holds a TRUSTED comment, and at its first anchor when none does
  //@ ensures \result >= 0 && \result < trusted.length
  //@ ensures forall(j: nat, j < \result ==> trusted[j] <= 0)
  //@ ensures trusted[\result] > 0 || (\result === 0 && forall(j: nat, j < trusted.length ==> trusted[j] <= 0))
```

**Tests**

<details>
<summary>Scenario: spotFirstTrustedAnchor</summary>

```gherkin
@test @proved @spotFirstTrustedAnchor
Scenario: spotFirstTrustedAnchor
  Given three anchors whose blocks hold 0, 2 and 1 TRUSTED comments
  When  the rule picks the anchor
  Then  it picks the second, index 1
```

</details>

<details>
<summary>Scenario: spotNoTrustedAnchor</summary>

```gherkin
@test @proved @spotNoTrustedAnchor
Scenario: spotNoTrustedAnchor
  Given two anchors whose blocks hold no TRUSTED comment
  When  the rule picks the anchor
  Then  it picks the first, index 0
```

</details>

<details>
<summary>Scenario: spotOneAnchor</summary>

```gherkin
@test @proved @spotOneAnchor
Scenario: spotOneAnchor
  Given one anchor whose block holds no TRUSTED comment
  When  the rule picks the anchor
  Then  it picks it, index 0
```

</details>

<details>
<summary>Scenario: spotFirstOfTwoTrusted</summary>

```gherkin
@test @proved @spotFirstOfTwoTrusted
Scenario: spotFirstOfTwoTrusted
  Given two anchors whose blocks each hold one TRUSTED comment
  When  the rule picks the anchor
  Then  it picks the first, index 0
```

</details>

<details>
<summary>Scenario: spotSecondAnchorOneComment</summary>

```gherkin
@test @proved @spotSecondAnchorOneComment
Scenario: spotSecondAnchorOneComment
  Given two anchors whose blocks hold 0 and 1 TRUSTED comments
  When  the rule picks the anchor
  Then  it picks the second, index 1
```

</details>

<details>
<summary>Scenario: refuteLaterAnchor</summary>

```gherkin
@test @refuted @refuteLaterAnchor
Scenario: refuteLaterAnchor
  Given two anchors whose blocks each hold one TRUSTED comment
  When  the rule picks the anchor
  Then  it picks the second, which it can't
```

</details>

</details>

<details>
<summary>The gate takes a group's required sites before its optional ones, and sites of one kind by their line</summary>

```mermaid
flowchart LR
  R9["required, line 9"] -->|-1: first| O2["optional, line 2"]
  O3["optional, line 3"] -->|3 - 5 = -2: first| O5["optional, line 5"]
```

**Caption:** Required sites come before optional ones, and sites of the same kind come in line order.

**Formal spec**

[`site-rules.ts:106-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L106-L111)

```typescript
/** How two sites that share one block order: required before optional, then by line. Negative puts `a` first. */
export function siteOrder(aOptional: boolean, aLine: number, bOptional: boolean, bLine: number): number {
  // The gate takes a group's required sites before its optional ones, and sites of one kind by their line
  //@ ensures (!aOptional && bOptional) ==> \result === 0 - 1
  //@ ensures (aOptional && !bOptional) ==> \result === 1
  //@ ensures aOptional === bOptional ==> \result === aLine - bLine
```

**Tests**

<details>
<summary>Scenario: spotRequiredFirst</summary>

```gherkin
@test @proved @spotRequiredFirst
Scenario: spotRequiredFirst
  Given a required site on line 9 and an optional one on line 2
  When  the rule orders them
  Then  it answers -1: the required site comes first
```

</details>

<details>
<summary>Scenario: spotOptionalAfterRequired</summary>

```gherkin
@test @proved @spotOptionalAfterRequired
Scenario: spotOptionalAfterRequired
  Given an optional site on line 2 and a required one on line 9
  When  the rule orders them
  Then  it answers 1: the optional site comes second
```

</details>

<details>
<summary>Scenario: spotSameKindByLine</summary>

```gherkin
@test @proved @spotSameKindByLine
Scenario: spotSameKindByLine
  Given two optional sites on lines 3 and 5
  When  the rule orders them
  Then  it answers -2: line 3 comes first
```

</details>

<details>
<summary>Scenario: refuteOptionalFirst</summary>

```gherkin
@test @refuted @refuteOptionalFirst
Scenario: refuteOptionalFirst
  Given an optional site on line 1 and a required one on line 9
  When  the rule orders them
  Then  the optional site comes first, which it can't
```

</details>

<details>
<summary>Scenario: the group rules answer by their contracts on numbers the proof's integers don't include, wherever their requires hold</summary>

```gherkin
@integration @passed
Scenario: the group rules answer by their contracts on numbers the proof's integers don't include, wherever their requires hold
  Given NaN, -0, 0.5, 1.5, -1, Infinity, -Infinity and 2^53 + 2
  When  siteOrder, siteStanding and strayComments run in Node
  Then  each answers as its contract reads in JavaScript
```

</details>

</details>

<details>
<summary>The site in place k of a group is justified exactly when the group's block holds more than k TRUSTED comments, and a required site that isn't is MISSING</summary>

```mermaid
flowchart LR
  B["block with 1 TRUSTED comment"] --> S0["place 0, required: justified"]
  B --> S1["place 1, required: MISSING"]
  B --> S2["place 1, optional: unclaimed"]
```

**Caption:** With one TRUSTED comment in the block, the first site is justified and a second required site is MISSING.

**Formal spec**

[`site-rules.ts:116-125`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L116-L125)

```typescript
/**
 * The standing of the site in place `index` (from 0, in the group's order) of a group whose block holds `comments`
 * TRUSTED comments: "justified" by the comment in the same place, else "MISSING" for a required site, else "unclaimed".
 */
export function siteStanding(index: number, optional: boolean, comments: number): string {
  //@ requires index >= 0
  // The site in place k of a group is justified exactly when the group's block holds more than k TRUSTED comments, and a required site that isn't is MISSING
  //@ ensures \result === "justified" <==> index < comments
  //@ ensures \result === "MISSING" <==> (index >= comments && !optional)
  //@ ensures \result === "justified" || \result === "MISSING" || \result === "unclaimed"
```

**Tests**

<details>
<summary>Scenario: spotOneCommentTwoSites</summary>

```gherkin
@test @proved @spotOneCommentTwoSites
Scenario: spotOneCommentTwoSites
  Given two required sites sharing a block that holds one TRUSTED comment
  When  the rule gives each its standing
  Then  the first is justified and the second is MISSING
```

</details>

<details>
<summary>Scenario: spotOptionalNeedsNone</summary>

```gherkin
@test @proved @spotOptionalNeedsNone
Scenario: spotOptionalNeedsNone
  Given an optional site in place 1 of a block that holds one TRUSTED comment
  When  the rule gives it its standing
  Then  it is unclaimed, not MISSING
```

</details>

<details>
<summary>Scenario: refuteOneCommentTwoSites</summary>

```gherkin
@test @refuted @refuteOneCommentTwoSites
Scenario: refuteOneCommentTwoSites
  Given a required site in place 1 of a block that holds one TRUSTED comment
  When  the rule gives it its standing
  Then  it is justified, which it can't: one comment never covers two sites
```

</details>

<details>
<summary>Scenario: a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray</summary>

```gherkin
@integration @passed
Scenario: a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray
  Given two sites on one line under one TRUSTED comment
  When  matchTrusted matches them
  Then  the first is justified and the second is MISSING
```

</details>

</details>

<details>
<summary>Every TRUSTED comment in a group's block past one for each of its sites is a STRAY problem, so within a group one comment never covers two of its sites</summary>

```mermaid
flowchart LR
  A["1 site, 2 comments"] -->|2 - 1| S1["1 STRAY"]
  B["2 sites, 1 comment"] -->|none past one each| S0["0 STRAY"]
  C["1 site, 1 comment"] --> T0["0 STRAY"]
```

**Caption:** Each TRUSTED comment past one per site in a block counts as one STRAY problem.

**Formal spec**

[`site-rules.ts:130-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L130-L134)

```typescript
/** How many of the `comments` TRUSTED comments in the block of a group of `sites` sites sit past one for each site. */
export function strayComments(sites: number, comments: number): number {
  // Every TRUSTED comment in a group's block past one for each of its sites is a STRAY problem, so within a group one comment never covers two of its sites
  //@ ensures comments <= sites ==> \result === 0
  //@ ensures comments > sites ==> \result === comments - sites
```

**Tests**

<details>
<summary>Scenario: spotStrays</summary>

```gherkin
@test @proved @spotStrays
Scenario: spotStrays
  Given one site under two TRUSTED comments, two sites under one, and one site under one
  When  the rule counts the strays
  Then  the first has one and the others none
```

</details>

<details>
<summary>Scenario: refuteExtraCommentNotStray</summary>

```gherkin
@test @refuted @refuteExtraCommentNotStray
Scenario: refuteExtraCommentNotStray
  Given one site under two TRUSTED comments
  When  the rule counts the strays
  Then  it counts none, which it can't
```

</details>

</details>

<details>
<summary>A TRUSTED comment in a source the run owns is a STRAY problem exactly when no site claimed it</summary>

```mermaid
flowchart LR
  C["unclaimed TRUSTED comment"] -->|owned source| Y[STRAY]
  C -->|source the run does not own| N[not reported]
  K["claimed TRUSTED comment"] --> N2[not a stray]
```

**Caption:** An unclaimed TRUSTED comment is a STRAY only in a source the run owns.

**Formal spec**

[`site-rules.ts:138-141`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L138-L141)

```typescript
/** Whether a comment in a source is a STRAY: a TRUSTED comment in a source the run owns that no site claimed. */
export function strayInSource(owned: boolean, trusted: boolean, claimed: boolean): boolean {
  // A TRUSTED comment in a source the run owns is a STRAY problem exactly when no site claimed it
  //@ ensures \result <==> (owned && trusted && !claimed)
```

**Tests**

<details>
<summary>Scenario: spotStrayOnlyWhereOwned</summary>

```gherkin
@test @proved @spotStrayOnlyWhereOwned
Scenario: spotStrayOnlyWhereOwned
  Given an unclaimed TRUSTED comment
  When  the rule reads it in a source the run owns, and in one it does not
  Then  it is a stray in the first and not in the second
```

</details>

<details>
<summary>Scenario: spotUntrustedNotStray</summary>

```gherkin
@test @proved @spotUntrustedNotStray
Scenario: spotUntrustedNotStray
  Given a comment that isn't TRUSTED in a source the run owns
  When  the rule reads it
  Then  it is no stray
```

</details>

<details>
<summary>Scenario: spotClaimedNotStray</summary>

```gherkin
@test @proved @spotClaimedNotStray
Scenario: spotClaimedNotStray
  Given a TRUSTED comment a site claimed, in a source the run owns
  When  the rule reads it
  Then  it is no stray
```

</details>

<details>
<summary>Scenario: refuteStrayUnowned</summary>

```gherkin
@test @refuted @refuteStrayUnowned
Scenario: refuteStrayUnowned
  Given an unclaimed TRUSTED comment in a source the run does not own
  When  the rule reads it
  Then  it is a stray, which it can't
```

</details>

<details>
<summary>Scenario: a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray</summary>

```gherkin
@integration @passed
Scenario: a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray
  Given TRUSTED comments above a blank line and on nothing, in a source the run owns and in one it does not
  When  matchTrusted reads them
  Then  each is a STRAY in the owned source and none in the other
```

</details>

</details>

<details>
<summary>A comment counts as TRUSTED exactly when, past any white space, it reads two slashes, optional white space, TRUSTED and a colon, optional white space and then a reason</summary>

```mermaid
flowchart LR
  A["  // TRUSTED: the binding is F*'s own"] -->|slashes, word, reason| Y[TRUSTED]
  B["// TRUSTED:   "] -->|no reason| N1[not TRUSTED]
  C["// see TRUSTED: a reason"] -->|word not first| N2[not TRUSTED]
  D["/* TRUSTED: a reason */"] -->|not a line comment| N3[not TRUSTED]
```

**Caption:** A comment counts only when two slashes and TRUSTED: open it, with a reason after the colon.

**Formal spec**

[`site-rules.ts:48-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L48-L54)

```typescript
/**
 * Whether the text of a line comment is a TRUSTED one, as the gates read it once its ends are trimmed: `//`, optional
 * white space, `TRUSTED:`, optional white space, then a reason, at least one character that isn't white space.
 */
export function isTrustedText(text: string): boolean {
  // A comment counts as TRUSTED exactly when, past any white space, it reads two slashes, optional white space, TRUSTED and a colon, optional white space and then a reason
  //@ ensures \result <==> exists(s: nat, exists(w: nat, w >= s + 2 && forall(k: nat, k < s ==> isSpace(text.slice(k, k + 1))) && text.slice(s, s + 2) === "//" && forall(k: nat, k >= s + 2 && k < w ==> isSpace(text.slice(k, k + 1))) && text.slice(w, w + 8) === "TRUSTED:" && exists(r: nat, r >= w + 8 && r < text.length && !isSpace(text.slice(r, r + 1)))))
```

[`site-rules.ts:13-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L13-L16)

```typescript
/** Whether `c` is one character JavaScript's `\s` and `trim` count as white space. */
export function isSpace(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaceChars().indexOf(c) >= 0)
```

**Tests**

<details>
<summary>Scenario: spotTrustedReason</summary>

```gherkin
@test @proved @spotTrustedReason
Scenario: spotTrustedReason
  Given the comment // TRUSTED: the binding is F*'s own
  When  the rule reads it
  Then  it counts as TRUSTED
```

</details>

<details>
<summary>Scenario: spotTrustedSpacing</summary>

```gherkin
@test @proved @spotTrustedSpacing
Scenario: spotTrustedSpacing
  Given the comment "  //TRUSTED:x  "
  When  the rule reads it
  Then  it counts as TRUSTED
```

</details>

<details>
<summary>Scenario: spotTrustedTabs</summary>

```gherkin
@test @proved @spotTrustedTabs
Scenario: spotTrustedTabs
  Given the comment "//", a tab, a space, "TRUSTED:", a tab, " the reason"
  When  the rule reads it
  Then  it counts as TRUSTED
```

</details>

<details>
<summary>Scenario: spotTrustedNoReason</summary>

```gherkin
@test @proved @spotTrustedNoReason
Scenario: spotTrustedNoReason
  Given the comment "// TRUSTED:   ", with only white space after the colon
  When  the rule reads it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotTrustedLowercase</summary>

```gherkin
@test @proved @spotTrustedLowercase
Scenario: spotTrustedLowercase
  Given the comment // trusted: a reason
  When  the rule reads it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotTrustedBlockComment</summary>

```gherkin
@test @proved @spotTrustedBlockComment
Scenario: spotTrustedBlockComment
  Given the comment /* TRUSTED: a reason */
  When  the rule reads it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotTrustedNoColon</summary>

```gherkin
@test @proved @spotTrustedNoColon
Scenario: spotTrustedNoColon
  Given the comment // TRUSTED reason, with no colon
  When  the rule reads it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotTrustedNotFirst</summary>

```gherkin
@test @proved @spotTrustedNotFirst
Scenario: spotTrustedNotFirst
  Given the comment // see TRUSTED: a reason
  When  the rule reads it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: refuteTrustedWithoutReason</summary>

```gherkin
@test @refuted @refuteTrustedWithoutReason
Scenario: refuteTrustedWithoutReason
  Given the comment "// TRUSTED:   "
  When  the rule reads it
  Then  it counts as TRUSTED, which it can't: it has no reason
```

</details>

<details>
<summary>Scenario: refuteTrustedNotFirst</summary>

```gherkin
@test @refuted @refuteTrustedNotFirst
Scenario: refuteTrustedNotFirst
  Given the comment // see TRUSTED: a reason
  When  the rule reads it
  Then  it counts as TRUSTED, which it can't: TRUSTED is not its first word
```

</details>

<details>
<summary>Scenario: isSpace is JavaScript's own white space, as \s and trim read it, on every UTF-16 code unit and outside the Basic Multilingual Plane</summary>

```gherkin
@integration @passed
Scenario: isSpace is JavaScript's own white space, as \s and trim read it, on every UTF-16 code unit and outside the Basic Multilingual Plane
  Given every UTF-16 code unit from 0 to 0xffff, an astral character and the empty text
  When  isSpace reads each
  Then  it answers as /^\s$/ and as trim, and spaceChars holds the same 25 code points site-rules.spec.lean proves the Lean translation holds
```

</details>

<details>
<summary>Scenario: node agrees with the text rules' contracts on lone surrogates and characters outside the Basic Multilingual Plane</summary>

```gherkin
@integration @passed
Scenario: node agrees with the text rules' contracts on lone surrogates and characters outside the Basic Multilingual Plane
  Given every text of up to three pieces from white space, slashes, TRUSTED:, quotes, backslashes, newlines, lone surrogates and an astral character
  When  skipSpaces, commentOnlyLine, isTrustedText and quotedEnd run in Node on UTF-16 code units
  Then  each answers as its contract reads the same text one code unit at a time
```

</details>

</details>

<details>
<summary>A line is comment-only exactly when its code is all white space and the line itself is not</summary>

```mermaid
flowchart LR
  A["code: (blank), line: // TRUSTED: a reason"] --> Y[comment-only]
  B["code: (blank), line: (blank)"] --> N1[not comment-only]
  C["code: int x;, line: int x; // a comment"] --> N2[not comment-only]
```

**Caption:** A line is comment-only when its code is blank and the line itself is not.

**Formal spec**

[`site-rules.ts:41-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L41-L44)

```typescript
/** Whether a line holds a comment and no code: its code, with comments and literal contents blanked, is all white space, and the line itself isn't. */
export function commentOnlyLine(code: string, line: string): boolean {
  // A line is comment-only exactly when its code is all white space and the line itself is not
  //@ ensures \result <==> (forall(k: nat, k < code.length ==> isSpace(code.slice(k, k + 1))) && exists(k: nat, k < line.length && !isSpace(line.slice(k, k + 1))))
```

[`site-rules.ts:13-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L13-L16)

```typescript
/** Whether `c` is one character JavaScript's `\s` and `trim` count as white space. */
export function isSpace(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && spaceChars().indexOf(c) >= 0)
```

**Tests**

<details>
<summary>Scenario: spotCommentOnlyLine</summary>

```gherkin
@test @proved @spotCommentOnlyLine
Scenario: spotCommentOnlyLine
  Given a line "   // TRUSTED: a reason" whose code is "   "
  When  the rule reads it
  Then  it is comment-only
```

</details>

<details>
<summary>Scenario: spotBlankLine</summary>

```gherkin
@test @proved @spotBlankLine
Scenario: spotBlankLine
  Given a blank line "  "
  When  the rule reads it
  Then  it isn't comment-only
```

</details>

<details>
<summary>Scenario: spotCodeLine</summary>

```gherkin
@test @proved @spotCodeLine
Scenario: spotCodeLine
  Given the line "int x; // a comment" whose code is "int x;"
  When  the rule reads it
  Then  it isn't comment-only
```

</details>

<details>
<summary>Scenario: refuteBlankCommentOnly</summary>

```gherkin
@test @refuted @refuteBlankCommentOnly
Scenario: refuteBlankCommentOnly
  Given a blank line "  "
  When  the rule reads it
  Then  it is comment-only, which it can't
```

</details>

</details>

<details>
<summary>A quoted literal ends just past the first quote, or newline unless it opened on a backtick, that no odd run of backslashes escapes, or else at the end of the text</summary>

```mermaid
flowchart LR
  A["#quot;ab#quot; + x"] -->|closing quote at 3| E4((ends at 4))
  B["#quot;\#quot;#quot;"] -->|quote at 2 escaped| E4b((ends at 4))
  C["#quot;a newline b#quot;"] -->|newline at 2| E3((ends at 3))
  D["backtick, newline, backtick, x"] -->|newline kept| E3b((ends at 3))
```

**Caption:** A literal ends past its first unescaped closing quote, or at a newline unless it opened on a backtick.

**Formal spec**

[`site-rules.ts:145-160`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L145-L160)

```typescript
/**
 * Where a quoted literal that opens at `at` on `quote` ends: past its closing quote, a backslash escaping the next
 * character; a literal on a quote other than a backtick also ends at the end of its line, and any literal at the end
 * of the text. A quote or newline is escaped exactly when an odd number of backslashes run directly before it, after
 * the opening quote. `quote` is one of the three quotes the masking opens a literal on: `"`, `'` or a backtick, each one
 * UTF-16 code unit, so JavaScript and the proof read it alike. Positions count the host string's units: UTF-16 code
 * units in JavaScript and characters in the proof, which number alike only on text with no astral character.
 */
export function quotedEnd(text: string, at: number, quote: string): number {
  //@ type at nat
  //@ requires quote === "\"" || quote === "'" || quote === "`"
  //@ type end nat
  //@ ensures \result <= text.length
  // A quoted literal ends just past the first quote, or newline unless it opened on a backtick, that no odd run of backslashes escapes, or else at the end of the text
  //@ ensures \result === text.length || ((text.slice(\result - 1, \result) === quote || (quote !== "`" && text.slice(\result - 1, \result) === "\n")) && exists(j: nat, j > at && j <= \result - 1 && forall(m: nat, m >= j && m + 1 < \result ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") && (\result - 1 - j) % 2 === 0))
  //@ ensures forall(k: nat, k > at && k + 1 < \result && (text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n")) ==> forall(j: nat, j > at && j <= k && forall(m: nat, m >= j && m < k ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") ==> (k - j) % 2 === 1))
```

**Tests**

<details>
<summary>Scenario: spotLiteralEnds</summary>

```gherkin
@test @proved @spotLiteralEnds
Scenario: spotLiteralEnds
  Given the text "ab" + x with a literal opening at 0 on a double quote
  When  the rule finds where it ends
  Then  it ends at 4, just past its closing quote
```

</details>

<details>
<summary>Scenario: spotUnclosedLiteral</summary>

```gherkin
@test @proved @spotUnclosedLiteral
Scenario: spotUnclosedLiteral
  Given the text "abc with a literal opening at 0 on a double quote and no closing one
  When  the rule finds where it ends
  Then  it ends at 4, the end of the text
```

</details>

<details>
<summary>Scenario: spotEscapedQuote</summary>

```gherkin
@test @proved @spotEscapedQuote
Scenario: spotEscapedQuote
  Given the text of a quote, a backslash, a quote and a quote, with a literal opening at 0 on the double quote
  When  the rule finds where it ends
  Then  it ends at 4: the backslash escapes the quote at 2
```

</details>

<details>
<summary>Scenario: spotEvenBackslashes</summary>

```gherkin
@test @proved @spotEvenBackslashes
Scenario: spotEvenBackslashes
  Given the text of a quote, two backslashes, a quote and x, with a literal opening at 0 on the double quote
  When  the rule finds where it ends
  Then  it ends at 4: the two backslashes escape each other
```

</details>

<details>
<summary>Scenario: spotAdjacentQuotes</summary>

```gherkin
@test @proved @spotAdjacentQuotes
Scenario: spotAdjacentQuotes
  Given the text of three double quotes, with a literal opening at 0
  When  the rule finds where it ends
  Then  it ends at 2, before the third quote
```

</details>

<details>
<summary>Scenario: spotLineEnds</summary>

```gherkin
@test @proved @spotLineEnds
Scenario: spotLineEnds
  Given the text of a quote, a, a newline, b and a quote, with a literal opening at 0 on the double quote
  When  the rule finds where it ends
  Then  it ends at 3, just past the newline
```

</details>

<details>
<summary>Scenario: spotBacktickSpansLines</summary>

```gherkin
@test @proved @spotBacktickSpansLines
Scenario: spotBacktickSpansLines
  Given the text of a backtick, a newline, a backtick and x, with a literal opening at 0 on the backtick
  When  the rule finds where it ends
  Then  it ends at 3: the newline does not end it
```

</details>

<details>
<summary>Scenario: spotLiteralAtEnd</summary>

```gherkin
@test @proved @spotLiteralAtEnd
Scenario: spotLiteralAtEnd
  Given the text of one double quote, with a literal opening at 0 on it
  When  the rule finds where it ends
  Then  it ends at 1, the end of the text
```

</details>

<details>
<summary>Scenario: spotLiteralPastEnd</summary>

```gherkin
@test @proved @spotLiteralPastEnd
Scenario: spotLiteralPastEnd
  Given the empty text, with a literal opening at 0 on a double quote
  When  the rule finds where it ends
  Then  it ends at 0, the end of the text
```

</details>

<details>
<summary>Scenario: spotSingleQuoteLiteral</summary>

```gherkin
@test @proved @spotSingleQuoteLiteral
Scenario: spotSingleQuoteLiteral
  Given the text 'a' x with a literal opening at 0 on the single quote
  When  the rule finds where it ends
  Then  it ends at 3, just past its closing single quote
```

</details>

<details>
<summary>Scenario: spotLiteralAfterStart</summary>

```gherkin
@test @proved @spotLiteralAfterStart
Scenario: spotLiteralAfterStart
  Given the text x, a backslash, a quote, a, a quote and y, with a literal opening at 2 on the double quote
  When  the rule finds where it ends
  Then  it ends at 5, just past its own closing quote
```

</details>

<details>
<summary>Scenario: refuteEscapedQuoteCloses</summary>

```gherkin
@test @refuted @refuteEscapedQuoteCloses
Scenario: refuteEscapedQuoteCloses
  Given the text of a quote, a backslash, a quote and a quote, with a literal opening at 0 on the double quote
  When  the rule finds where it ends
  Then  it ends at 3, which it can't: the backslash escapes that quote
```

</details>

<details>
<summary>Scenario: refuteLiteralPastClose</summary>

```gherkin
@test @refuted @refuteLiteralPastClose
Scenario: refuteLiteralPastClose
  Given the text "ab" + x with a literal opening at 0 on a double quote
  When  the rule finds where it ends
  Then  it ends at 8, which it can't: the quote at 3 closes it
```

</details>

</details>

<details>
<summary>The channel rule names the Rust channel by the toolchain's text before its first dash, 1.100.0 from 1.100.0-x86_64-unknown-linux-gnu, and by the whole name when it has no dash</summary>

```mermaid
flowchart LR
  A["1.100.0-x86_64-unknown-linux-gnu"] -->|"text before the first dash"| A1["channel 1.100.0"]
  B["nightly"] -->|"no dash: the whole name"| B1["channel nightly"]
```

**Caption:** channelOf cuts the pinned toolchain 1.100.0-x86_64-unknown-linux-gnu at its first dash, so the channel is 1.100.0 and keeps no part of the target. A name with no dash, such as nightly, is its own channel. Value domain: the proof counts Unicode characters where Node counts UTF-16 code units; they agree on every answer, since each test compares with ASCII text (a whole name, the suffix .rs, the delimiter -). Lone surrogates are checked in Node only (test/verus-backend-rules-domain.test.ts). The committed test: [`verus-backend-rules-domain.test.ts:1-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-backend-rules-domain.test.ts#L1-L67).

**Formal spec**

[`backend-rules.ts:61-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L61-L64)

```typescript
export function channelOf(toolchain: string): string {
  // The channel rule names the Rust channel by the toolchain's text before its first dash, 1.100.0 from 1.100.0-x86_64-unknown-linux-gnu, and by the whole name when it has no dash
  //@ ensures toolchain.indexOf("-") < 0 ==> \result === toolchain
  //@ ensures toolchain.indexOf("-") >= 0 ==> \result === toolchain.slice(0, toolchain.indexOf("-"))
```

**Tests**

<details>
<summary>Scenario: the pinned toolchain's channel is its version</summary>

```gherkin
@test @proved @spotPinnedChannel
Scenario: the pinned toolchain's channel is its version
  Given the toolchain 1.100.0-x86_64-unknown-linux-gnu
  When  its channel is taken
  Then  it is 1.100.0
```

</details>

<details>
<summary>Scenario: a toolchain name with no dash is its own channel</summary>

```gherkin
@test @proved @spotChannelWithoutDash
Scenario: a toolchain name with no dash is its own channel
  Given the toolchain nightly
  When  its channel is taken
  Then  it is nightly
```

</details>

<details>
<summary>Scenario: a channel that keeps part of the target doesn't prove</summary>

```gherkin
@test @refuted @refuteChannelKeepsTheTarget
Scenario: a channel that keeps part of the target doesn't prove
  Given the toolchain 1.100.0-x86_64-unknown-linux-gnu
  When  its channel is taken
  Then  the claim of 1.100.0-x86_64 fails to prove
```

</details>

</details>

<details>
<summary>The unit rule selects each of the unit's files that ends in .rs, in the unit's order with its repeats, and no other</summary>

```mermaid
flowchart LR
  U["unit: src/lib.rs, Cargo.toml, .rs, src/a.rsx, rs, src/b.rs"] -->|"ends in .rs"| G["to the gate: src/lib.rs, .rs, src/b.rs"]
  U -->|"doesn't"| X["left out: Cargo.toml, src/a.rsx, rs"]
```

**Caption:** rustFiles passes the gate src/lib.rs, .rs and src/b.rs, in the unit's order, since each ends in .rs. Cargo.toml, src/a.rsx and rs don't, so they are left out. Value domain: the proof counts Unicode characters where Node counts UTF-16 code units; they agree on every answer, since each test compares with ASCII text (a whole name, the suffix .rs, the delimiter -). Lone surrogates are checked in Node only (test/verus-backend-rules-domain.test.ts). The committed test: [`verus-backend-rules-domain.test.ts:1-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-backend-rules-domain.test.ts#L1-L67).

**Formal spec**

[`backend-rules.ts:73-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L73-L75)

```typescript
export function rustFiles(files: string[]): string[] {
  // The unit rule selects each of the unit's files that ends in .rs, in the unit's order with its repeats, and no other
  //@ ensures \result === rustFrom(files, 0)
```

[`backend-rules.ts:52-58`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L52-L58)

```typescript
export function rustFrom(files: string[], i: number): string[] {
  //@ type i nat
  //@ decreases files.length - i
  if (i >= files.length) return [];
  if (isRustName(files[i]!)) return [files[i]!].concat(rustFrom(files, i + 1));
  return rustFrom(files, i + 1);
}
```

[`backend-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L36-L40)

```typescript
export function isRustName(name: string): boolean {
  // Note: a call is the function itself, which the walk's and the filter's contracts rely on.
  //@ ensures \result === isRustName(name)
  return name.length >= 3 && name.slice(name.length - 3) === ".rs";
}
```

**Tests**

<details>
<summary>Scenario: only the Rust files reach the gate, in the unit's order, a file named .rs included</summary>

```gherkin
@test @proved @spotRustFilesInOrder
Scenario: only the Rust files reach the gate, in the unit's order, a file named .rs included
  Given src/lib.rs, Cargo.toml, .rs, src/a.rsx, rs, src/b.rs
  When  the Rust files are selected
  Then  they are src/lib.rs, .rs and src/b.rs
```

</details>

<details>
<summary>Scenario: a unit with no Rust file hands the gate none</summary>

```gherkin
@test @proved @spotNoRustFiles
Scenario: a unit with no Rust file hands the gate none
  Given README.md and build.rsx
  When  the Rust files are selected
  Then  there are none
```

</details>

<details>
<summary>Scenario: a non-Rust file reaching the gate doesn't prove</summary>

```gherkin
@test @refuted @refuteNonRustFileReachesTheGate
Scenario: a non-Rust file reaching the gate doesn't prove
  Given src/lib.rs, Cargo.toml, .rs, src/a.rsx, rs, src/b.rs
  When  the Rust files are selected
  Then  the claim that src/a.rsx is second fails to prove
```

</details>

</details>

<details>
<summary>The crate walk skips build output and version control by name, walks each folder, reads each regular .rs file, stats each other link, refuses any other .rs entry, and passes the rest by</summary>

```mermaid
flowchart LR
  A["target, .lake, .git, node_modules"] -->|skip| A1["never opened, whatever kind"]
  B["folder src"] -->|walk| B1["its entries next"]
  C["file lib.rs"] -->|read| C1["checked for TRUSTED"]
  D["file Cargo.toml"] -->|pass| D1["not Rust"]
  E["link notes.txt"] -->|statLink| E1["its target looked at"]
  F["pipe pipe.rs"] -->|refuseOther| F1["a .rs that isn't a file"]
```

**Caption:** entryStep skips target, .lake, .git and node_modules by name, walks the folder src, reads lib.rs and passes Cargo.toml by. It stats a link such as notes.txt, and refuses pipe.rs, a .rs entry that is neither a file, a folder nor a link. Value domain: the proof counts Unicode characters where Node counts UTF-16 code units; they agree on every answer, since each test compares with ASCII text (a whole name, the suffix .rs, the delimiter -). Lone surrogates are checked in Node only (test/verus-backend-rules-domain.test.ts). The committed test: [`verus-backend-rules-domain.test.ts:1-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-backend-rules-domain.test.ts#L1-L67).

**Formal spec**

[`backend-rules.ts:93-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L93-L101)

```typescript
export function entryStep(name: string, kind: EntryKind): EntryStep {
  // The crate walk skips build output and version control by name, walks each folder, reads each regular .rs file, stats each other link, refuses any other .rs entry, and passes the rest by
  //@ ensures isSkippedName(name) ==> \result === "skip"
  //@ ensures !isSkippedName(name) && kind === "folder" ==> \result === "walk"
  //@ ensures !isSkippedName(name) && kind === "file" && isRustName(name) ==> \result === "read"
  //@ ensures !isSkippedName(name) && kind === "file" && !isRustName(name) ==> \result === "pass"
  //@ ensures !isSkippedName(name) && kind === "link" ==> \result === "statLink"
  //@ ensures !isSkippedName(name) && kind === "other" && isRustName(name) ==> \result === "refuseOther"
  //@ ensures !isSkippedName(name) && kind === "other" && !isRustName(name) ==> \result === "pass"
```

[`backend-rules.ts:44-48`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L44-L48)

```typescript
export function isSkippedName(name: string): boolean {
  // Note: a call is the function itself, which the walk's contracts rely on.
  //@ ensures \result === isSkippedName(name)
  return name === ".git" || name === "target" || name === "node_modules" || name === ".lake";
}
```

[`backend-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L36-L40)

```typescript
export function isRustName(name: string): boolean {
  // Note: a call is the function itself, which the walk's and the filter's contracts rely on.
  //@ ensures \result === isRustName(name)
  return name.length >= 3 && name.slice(name.length - 3) === ".rs";
}
```

**Tests**

<details>
<summary>Scenario: build output and version control are skipped, whatever kind of entry each is, a link included</summary>

```gherkin
@test @proved @spotSkipped
Scenario: build output and version control are skipped, whatever kind of entry each is, a link included
  Given target and .lake as folders, .git as a file, node_modules as a link
  When  each entry's step is taken
  Then  each is skip
```

</details>

<details>
<summary>Scenario: a folder is walked, a regular .rs file read, and any other regular file passed by</summary>

```gherkin
@test @proved @spotWalkedAndRead
Scenario: a folder is walked, a regular .rs file read, and any other regular file passed by
  Given the folder src, the files lib.rs and Cargo.toml
  When  each entry's step is taken
  Then  walk, read and pass
```

</details>

<details>
<summary>Scenario: a .rs entry that is no regular file is refused; any other such entry is passed by</summary>

```gherkin
@test @proved @spotOtherEntries
Scenario: a .rs entry that is no regular file is refused; any other such entry is passed by
  Given pipe.rs and socket, neither a file, folder nor link
  When  each entry's step is taken
  Then  refuseOther and pass
```

</details>

<details>
<summary>Scenario: each link not skipped is statted, whatever its name</summary>

```gherkin
@test @proved @spotLinksStatted
Scenario: each link not skipped is statted, whatever its name
  Given the links lib.rs and notes.txt
  When  each entry's step is taken
  Then  both are statLink
```

</details>

<details>
<summary>Scenario: a skipped folder being walked doesn't prove</summary>

```gherkin
@test @refuted @refuteTargetWalked
Scenario: a skipped folder being walked doesn't prove
  Given target, .git, node_modules and .lake
  When  each entry's step is taken
  Then  the claim that target is walked fails to prove
```

</details>

<details>
<summary>Scenario: a skipped link being statted doesn't prove</summary>

```gherkin
@test @refuted @refuteSkippedLinkStatted
Scenario: a skipped link being statted doesn't prove
  Given node_modules as a link
  When  its step is taken
  Then  the claim of statLink fails to prove
```

</details>

</details>

<details>
<summary>The crate walk refuses a link named .rs or to a folder, which it doesn't follow, and passes any other link by</summary>

```mermaid
flowchart LR
  A["link lib.rs to a file"] -->|refuseLink| A1["a .rs it won't follow"]
  B["link shared to a folder"] -->|refuseLink| B1["a folder it won't follow"]
  C["link notes.txt to a file"] -->|pass| C1["not Rust, not a folder"]
```

**Caption:** After a link is statted, linkStep refuses lib.rs, a link named .rs, and shared, a link to a folder, since the walk follows neither. It passes notes.txt, a link to a file that isn't Rust. Value domain: the proof counts Unicode characters where Node counts UTF-16 code units; they agree on every answer, since each test compares with ASCII text (a whole name, the suffix .rs, the delimiter -). Lone surrogates are checked in Node only (test/verus-backend-rules-domain.test.ts). The committed test: [`verus-backend-rules-domain.test.ts:1-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-backend-rules-domain.test.ts#L1-L67).

**Formal spec**

[`backend-rules.ts:110-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L110-L113)

```typescript
export function linkStep(name: string, toFolder: boolean): LinkStep {
  // The crate walk refuses a link named .rs or to a folder, which it doesn't follow, and passes any other link by
  //@ ensures (isRustName(name) || toFolder) ==> \result === "refuseLink"
  //@ ensures !(isRustName(name) || toFolder) ==> \result === "pass"
```

[`backend-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L36-L40)

```typescript
export function isRustName(name: string): boolean {
  // Note: a call is the function itself, which the walk's and the filter's contracts rely on.
  //@ ensures \result === isRustName(name)
  return name.length >= 3 && name.slice(name.length - 3) === ".rs";
}
```

**Tests**

<details>
<summary>Scenario: a statted link named .rs, or one to a folder, is refused, and one to anything else passed by</summary>

```gherkin
@test @proved @spotLinkSteps
Scenario: a statted link named .rs, or one to a folder, is refused, and one to anything else passed by
  Given lib.rs to a file, shared to a folder, notes.txt to a file
  When  each link's step is taken
  Then  refuseLink, refuseLink and pass
```

</details>

<details>
<summary>Scenario: a link to a folder being passed by doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkToAFolderPassed
Scenario: a link to a folder being passed by doesn't prove
  Given shared to a folder
  When  its step is taken
  Then  the claim of pass fails to prove
```

</details>

</details>

<details>
<summary>The refuted-test step fails on a test or source it can't read and on a refuted test Verus verifies, passes with none or when Verus rejects each, and can't judge a crate cargo names no package at</summary>

```mermaid
flowchart TD
  S["refuted-test step"] --> U{"a test or source unreadable?"}
  U -->|"yes, 1"| F1["fail"]
  U -->|no| R{"any refuted test?"}
  R -->|"no, 0"| P1["pass"]
  R -->|"yes, 1"| K{"cargo names a package at the crate?"}
  K -->|no| J1["unjudged"]
  K -->|yes| O["refuted: pass, verified: fail, unattributed: unjudged, interrupted: interrupted"]
```

**Caption:** stepVerdict checks in this order: one unreadable test fails the step, a crate with no refuted test passes, and a crate cargo names no package at stays unjudged. Otherwise Verus decides: rejecting each refuted test passes, and verifying one fails. Value domain: the proof counts Unicode characters where Node counts UTF-16 code units; they agree on every answer, since each test compares with ASCII text (a whole name, the suffix .rs, the delimiter -). Lone surrogates are checked in Node only (test/verus-backend-rules-domain.test.ts). The committed test: [`verus-backend-rules-domain.test.ts:1-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-backend-rules-domain.test.ts#L1-L67).

**Formal spec**

[`backend-rules.ts:122-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L122-L130)

```typescript
export function stepVerdict(unusable: number, refuted: number, packagesListed: boolean, packageFound: boolean, outcome: RefuteOutcome): StepVerdict {
  // The refuted-test step fails on a test or source it can't read and on a refuted test Verus verifies, passes with none or when Verus rejects each, and can't judge a crate cargo names no package at
  //@ ensures unusable > 0 ==> \result === "fail"
  //@ ensures unusable <= 0 && refuted <= 0 ==> \result === "pass"
  //@ ensures unusable <= 0 && refuted > 0 && !(packagesListed && packageFound) ==> \result === "unjudged"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "refuted" ==> \result === "pass"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "verified" ==> \result === "fail"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "unattributed" ==> \result === "unjudged"
  //@ ensures unusable <= 0 && refuted > 0 && packagesListed && packageFound && outcome === "interrupted" ==> \result === "interrupted"
```

**Tests**

<details>
<summary>Scenario: a test the checks can't read fails the step, whatever else it found</summary>

```gherkin
@test @proved @spotUnreadableFails
Scenario: a test the checks can't read fails the step, whatever else it found
  Given 1 unusable, 3 refuted, packages listed and found, all refuted
  When  the verdict is taken
  Then  it is fail
```

</details>

<details>
<summary>Scenario: a crate with no refuted test passes at once</summary>

```gherkin
@test @proved @spotNoRefutedTestPasses
Scenario: a crate with no refuted test passes at once
  Given 0 unusable, 0 refuted
  When  the verdict is taken
  Then  it is pass
```

</details>

<details>
<summary>Scenario: cargo naming no package at the crate leaves the step unjudged</summary>

```gherkin
@test @proved @spotNoPackageUnjudged
Scenario: cargo naming no package at the crate leaves the step unjudged
  Given 0 unusable, 1 refuted, packages listed, none at the crate
  When  the verdict is taken
  Then  it is unjudged
```

</details>

<details>
<summary>Scenario: each outcome of the runs gives its verdict</summary>

```gherkin
@test @proved @spotOutcomes
Scenario: each outcome of the runs gives its verdict
  Given 0 unusable, 1 refuted, the package found
  When  the verdict is taken for each outcome
  Then  refuted passes, verified fails, unattributed is unjudged, interrupted is interrupted
```

</details>

<details>
<summary>Scenario: an unreadable test passing doesn't prove</summary>

```gherkin
@test @refuted @refuteUnreadableTestPasses
Scenario: an unreadable test passing doesn't prove
  Given 1 unusable
  When  the verdict is taken
  Then  the claim of pass fails to prove
```

</details>

<details>
<summary>Scenario: no package at the crate passing doesn't prove</summary>

```gherkin
@test @refuted @refuteNoPackagePasses
Scenario: no package at the crate passing doesn't prove
  Given 1 refuted, no package at the crate
  When  the verdict is taken
  Then  the claim of pass fails to prove
```

</details>

<details>
<summary>Scenario: a verified refuted test passing doesn't prove</summary>

```gherkin
@test @refuted @refuteVerifiedRefutePasses
Scenario: a verified refuted test passing doesn't prove
  Given the four outcomes
  When  the verdicts are taken
  Then  the claim that verified passes fails to prove
```

</details>

</details>

<details>
<summary>The prove rule checks a crate against its trusted.txt when [ -s trusted.txt ] succeeds, and otherwise against its TRUSTED comments, over the unit's files when the unit names any</summary>

```mermaid
flowchart LR
  A["unit with files"] --> A1["if [ -s trusted.txt ]; then ... --expect trusted.txt; else pdd-kit tool verus trust --crate . --files #quot;$files#quot;; fi"]
  B["unit without files"] --> B1["if [ -s trusted.txt ]; then ... --expect trusted.txt; else pdd-kit tool verus trust --crate .; fi"]
```

**Caption:** trustLine's two prove lines check the crate against trusted.txt when [ -s trusted.txt ] succeeds, and otherwise against its TRUSTED comments. Only the line for a unit with files adds --files "$files". Value domain: the proof counts Unicode characters where Node counts UTF-16 code units; they agree on every answer, since each test compares with ASCII text (a whole name, the suffix .rs, the delimiter -). Lone surrogates are checked in Node only (test/verus-backend-rules-domain.test.ts). The committed test: [`verus-backend-rules-domain.test.ts:1-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-backend-rules-domain.test.ts#L1-L67).

**Formal spec**

[`backend-rules.ts:145-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/backend-rules.ts#L145-L148)

```typescript
export function trustLine(hasFiles: boolean): string {
  // The prove rule checks a crate against its trusted.txt when [ -s trusted.txt ] succeeds, and otherwise against its TRUSTED comments, over the unit's files when the unit names any
  //@ ensures hasFiles ==> \result === "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate . --files \"$files\"; fi"
  //@ ensures !hasFiles ==> \result === "if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate .; fi"
```

**Tests**

<details>
<summary>Scenario: the prove line names the unit's files only when it has some</summary>

```gherkin
@test @proved @spotTrustLines
Scenario: the prove line names the unit's files only when it has some
  Given a unit with files, and one without
  When  the trust line is made
  Then  they are `if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate . --files "$files"; fi` and `if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate .; fi`
```

</details>

<details>
<summary>Scenario: the line naming files for a unit with none doesn't prove</summary>

```gherkin
@test @refuted @refuteFilesNamedWithoutFiles
Scenario: the line naming files for a unit with none doesn't prove
  Given a unit without files
  When  its trust line is made
  Then  the claim that it names --files fails to prove
```

</details>

</details>

<details>
<summary>the Verus backend runs each refuted test alone, and its commands run in the unit's own crate</summary>

```mermaid
flowchart LR
  C["stand-in crate in a temporary folder"] --> W["the crate walk over its entries"]
  W --> T["each refuted test run alone, by a stand-in cargo"]
  T --> V["stepVerdict: pass when each is rejected"]
  C --> P["prove line, run in the crate"]
```

**Caption:** The backend tests build crates in temporary folders and run the check step with a stand-in cargo. Each refuted test runs alone, and every command runs in the unit's own crate.

**Tests**

<details>
<summary>Scenario: verus-backend.test.ts (46 pass, 6 skipped without Verus): the check step over stand-in crates, the runner commands, setup and the prove line</summary>

```gherkin
@integration @passed
Scenario: verus-backend.test.ts (46 pass, 6 skipped without Verus): the check step over stand-in crates, the runner commands, setup and the prove line
  Given crates in the test's temporary folders and a stand-in cargo
  When  the backend's commands and check step run
  Then  the tests' assertions hold
```

</details>

<details>
<summary>Scenario: verus-backend-rules-domain.test.ts: each rule against the expression index.ts used before, on names with astral characters, lone surrogates and dashes</summary>

```gherkin
@integration @passed
Scenario: verus-backend-rules-domain.test.ts: each rule against the expression index.ts used before, on names with astral characters, lone surrogates and dashes
  Given 32 names and every kind and link target
  When  the rules and the old expressions decide
  Then  they agree, and the same entries are statted
```

</details>

</details>

<details>
<summary>The legacy TLC rule selects each named unit folder once in file order, or both supplied fallback folders when no file names a unit</summary>

```mermaid
flowchart LR
  p["verified/tla/Old/Old.tla, models/tla/B/B.tla, verified/tla/Old/MC.cfg, models/tla/A/A.tla"] --> r["configuration rule"]
  r --> o["verified/tla/Old, models/tla/B, models/tla/A"]
  n["unit Unit, files models/tla/Spec.tla and specs/Unit/Unit.tla"] --> r2["configuration rule"]
  r2 --> o2["models/tla/Unit, verified/tla/Unit"]
```

**Caption:** Each folder a path names is checked once, in the order the paths first name it. With none, TLC checks the unit's own two folders.

**Formal spec**

[`tla-backend-rules.ts:96-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L96-L102)

```typescript
export function configFolders(paths: string[], root: string, legacyRoot: string, unitFolder: string, legacyFolder: string): string[] {
  //@ type k nat
  // The legacy TLC rule selects each named unit folder once in file order, or both supplied fallback folders when no file names a unit
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> \result === foldersFrom(paths, root, legacyRoot, 0, [])
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> forall(f: string, (f in \result) <==> exists(k: nat, k < paths.length && f !== "" && (f === configFolder(paths[k], root) || f === configFolder(paths[k], legacyRoot))))
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> forall(i: nat, forall(j: nat, i < j && j < \result.length ==> \result[i] !== \result[j]))
  //@ ensures !exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> \result.length === 2 && \result[0] === unitFolder && \result[1] === legacyFolder
```

[`tla-backend-rules.ts:79-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L79-L88)

```typescript
export function foldersFrom(paths: string[], root: string, legacyRoot: string, k: number, acc: string[]): string[] {
  //@ type k nat
  //@ decreases paths.length - k
  if (k >= paths.length) return acc;
  const inRoot = configFolder(paths[k]!, root);
  const withRoot = inRoot !== "" && !acc.includes(inRoot) ? acc.concat([inRoot]) : acc;
  const inLegacy = configFolder(paths[k]!, legacyRoot);
  const withLegacy = inLegacy !== "" && !withRoot.includes(inLegacy) ? withRoot.concat([inLegacy]) : withRoot;
  return foldersFrom(paths, root, legacyRoot, k + 1, withLegacy);
}
```

[`tla-backend-rules.ts:60-65`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L60-L65)

```typescript
export function configFolder(path: string, root: string): string {
  // Note: a call is the function itself, which the configuration rule's loop relies on.
  //@ ensures \result === configFolder(path, root)
  // Note: the rule itself, which the configuration rule's contract names.
  //@ ensures path.slice(0, root.length + 1) === root + "/" && path.slice(root.length + 1, path.length).indexOf("/") >= 0 ==> \result === root + "/" + path.slice(root.length + 1, path.length).slice(0, path.slice(root.length + 1, path.length).indexOf("/"))
  //@ ensures !(path.slice(0, root.length + 1) === root + "/" && path.slice(root.length + 1, path.length).indexOf("/") >= 0) ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: folders come once each, in the order the paths first name them, a path's models/tla folder before its verified/tla one</summary>

```gherkin
@test @proved @spotFoldersInOrder
Scenario: folders come once each, in the order the paths first name them, a path's models/tla folder before its verified/tla one
  Given the unit's files verified/tla/Old/Old.tla, models/tla/B/B.tla, verified/tla/Old/MC.cfg, models/tla/A/A.tla and models/tla/B/MC.cfg
  When  the configuration rule picks the folders
  Then  they are verified/tla/Old, models/tla/B and models/tla/A, in that order
```

</details>

<details>
<summary>Scenario: the folders reordered</summary>

```gherkin
@test @refuted @refuteFoldersReordered
Scenario: the folders reordered
  Given the same files as spotFoldersInOrder
  When  the configuration rule picks the folders
  Then  Lean can't prove the first is models/tla/B
```

</details>

<details>
<summary>Scenario: a repeated folder kept twice</summary>

```gherkin
@test @refuted @refuteRepeatedFolderKeptTwice
Scenario: a repeated folder kept twice
  Given the same files as spotFoldersInOrder
  When  the configuration rule picks the folders
  Then  Lean can't prove there are 4
```

</details>

<details>
<summary>Scenario: a unit's files name the folders whose configurations TLC checks, one in each place</summary>

```gherkin
@test @proved @spotFoldersOfUnitFiles
Scenario: a unit's files name the folders whose configurations TLC checks, one in each place
  Given the unit's files models/tla/Handshake/Handshake.tla, models/tla/Handshake/MCHandshake.cfg, verified/tla/Old/Old.tla and README.md
  When  the configuration rule picks the folders
  Then  models/tla/Handshake and verified/tla/Old are among them
  And   models/tla and models/tla/Handshake/MCHandshake.cfg are not
```

</details>

<details>
<summary>Scenario: a unit with no file in a folder under either place checks its own two folders</summary>

```gherkin
@test @proved @spotOwnFolders
Scenario: a unit with no file in a folder under either place checks its own two folders
  Given the unit's files models/tla/Spec.tla, specs/Unit/Unit.tla and models/tlax/Unit/Unit.tla
  When  the configuration rule picks the folders
  Then  they are models/tla/Unit and verified/tla/Unit
```

</details>

<details>
<summary>Scenario: a file taken for a folder</summary>

```gherkin
@test @refuted @refuteFileTakenForAFolder
Scenario: a file taken for a folder
  Given the same files as spotFoldersOfUnitFiles
  When  the configuration rule picks the folders
  Then  Lean can't prove models/tla/Handshake/MCHandshake.cfg is among them
```

</details>

<details>
<summary>Scenario: the verified/tla folder left out</summary>

```gherkin
@test @refuted @refuteLegacyFolderLeftOut
Scenario: the verified/tla folder left out
  Given the same files as spotFoldersOfUnitFiles
  When  the configuration rule picks the folders
  Then  Lean can't prove verified/tla/Old is left out
```

</details>

<details>
<summary>Scenario: the unit's own folders dropped</summary>

```gherkin
@test @refuted @refuteOwnFoldersDropped
Scenario: the unit's own folders dropped
  Given the same files as spotOwnFolders
  When  the configuration rule picks the folders
  Then  Lean can't prove it picks none
```

</details>

</details>

<details>
<summary>The tlc and cfg tools and the TLC check act on the rules' answers as the code they replaced did</summary>

```mermaid
flowchart LR
  g["8,421 argument lists and 432 paths, astral and lone surrogate names among them"] --> old["the code the rules replaced"]
  g --> new["the proved rules"]
  old --> same["the same answer every time"]
  new --> same
```

**Caption:** On every generated argument list and path, the rules give the answer the code they replaced gave.

**Tests**

<details>
<summary>Scenario: the option rule gives each option the value the code it replaced gave, on every argument list</summary>

```gherkin
@integration @passed
Scenario: the option rule gives each option the value the code it replaced gave, on every argument list
  Given every argument list of up to three words from --config, --out, Spec.tla, an astral and a lone surrogate .tla name and others
  When  the option rule reads --config and --out
  Then  each value is the one indexOf and the next argument gave
```

</details>

<details>
<summary>Scenario: the spec rule and the options rule pick the spec and TLC's arguments the code they replaced picked</summary>

```gherkin
@integration @passed
Scenario: the spec rule and the options rule pick the spec and TLC's arguments the code they replaced picked
  Given the same argument lists
  When  the spec rule and the options rule pick the spec and TLC's arguments
  Then  they are the ones filter, find and endsWith gave
```

</details>

<details>
<summary>Scenario: the configuration file rule names the file the code it replaced named</summary>

```gherkin
@integration @passed
Scenario: the configuration file rule names the file the code it replaced named
  Given each word, alone, after /w/, and doubled
  When  the configuration file rule names the configuration
  Then  it is the one replace(/\.tla$/, ".cfg") gave
```

</details>

<details>
<summary>Scenario: the model rule picks the argument the code it replaced picked</summary>

```gherkin
@integration @passed
Scenario: the model rule picks the argument the code it replaced picked
  Given the same argument lists
  When  the model rule looks for the model
  Then  it is the one find with startsWith("--") gave
```

</details>

<details>
<summary>Scenario: the configuration rule picks the folders the code it replaced picked, on paths written with slashes or backslashes</summary>

```gherkin
@integration @passed
Scenario: the configuration rule picks the folders the code it replaced picked, on paths written with slashes or backslashes
  Given paths of two segments from models, tla, models/tla, verified/tla, an astral and a lone surrogate name, written with / or \
  When  the configuration rule picks the folders
  Then  they are the ones split("/") and a Set gave, in that order
```

</details>

<details>
<summary>Scenario: the check and prove commands run TLC from the pinned jar on every configuration of the unit's folder, and prove also fails on an unchecked result</summary>

```gherkin
@integration @passed
Scenario: the check and prove commands run TLC from the pinned jar on every configuration of the unit's folder, and prove also fails on an unchecked result
  Given a TLA+ unit
  When  the backend's check and prove commands are read
  Then  each runs TLC on the unit folder's configurations
```

</details>

</details>

<details>
<summary>The F* output rule splits F*'s output at each line feed, and drops one carriage return before each line feed and no other character.</summary>

```mermaid
flowchart LR
  O["F*'s output"] --> P["pieces between line feeds"]
  P --> L{"last piece"}
  L -->|"no"| D["one CR at its end dropped"]
  L -->|"yes"| K["kept as it is"]
```

**Caption:** The output rule splits at each line feed and drops one carriage return before each, as JavaScript's split at \r?\n does. Value domain: any text with no lone surrogate; issue numbers and lines are safe integers. The proof counts code points and Node UTF-16 units; the results agree since every character the rules look for is in the Basic Multilingual Plane and the split cuts only at a line feed.

**Formal spec**

[`fstar-rules.ts:71-74`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L71-L74)

```typescript
export function splitOutput(output: string): string[] {
  //@ type i nat
  // The F* output rule splits F*'s output at each line feed, and drops one carriage return before each line feed and no other character.
  //@ ensures \result === linesFrom(piecesFrom(output, 0, "", []), 0, [])
```

[`fstar-rules.ts:20-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L20-L27)

```typescript
export function piecesFrom(text: string, i: number, line: string, lines: string[]): string[] {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return [...lines, line];
  const c = text.slice(i, i + 1);
  if (c === "\n") return piecesFrom(text, i + 1, "", [...lines, line]);
  return piecesFrom(text, i + 1, line + c, lines);
}
```

[`fstar-rules.ts:62-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L62-L68)

```typescript
export function linesFrom(pieces: string[], i: number, lines: string[]): string[] {
  //@ type i nat
  //@ decreases pieces.length - i
  if (i >= pieces.length) return lines;
  if (i + 1 >= pieces.length) return [...lines, pieces[i]!];
  return linesFrom(pieces, i + 1, [...lines, withoutReturn(pieces[i]!)]);
}
```

[`fstar-rules.ts:52-58`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L52-L58)

```typescript
export function withoutReturn(piece: string): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given piece.
  //@ ensures piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r" ==> \result === piece.slice(0, piece.length - 1)
  //@ ensures !(piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r") ==> \result === piece
  if (piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r") return piece.slice(0, piece.length - 1);
  return piece;
}
```

**Tests**

<details>
<summary>Scenario: a Windows line end splits like a line feed, and a carriage return with no line feed after it stays</summary>

```gherkin
@test @proved @spotSplitWindows
Scenario: a Windows line end splits like a line feed, and a carriage return with no line feed after it stays
  Given the output a, CR LF, b, LF, LF, c, CR
  When  the output rule splits it
  Then  the lines are a, b, an empty line and c with its CR
```

</details>

<details>
<summary>Scenario: the last carriage return is dropped</summary>

```gherkin
@test @refuted @refuteLastReturnDropped
Scenario: the last carriage return is dropped
  Given the output a, CR LF, b, LF, LF, c, CR
  When  the output rule splits it
  Then  Lean can't prove the last line is c
```

</details>

<details>
<summary>Scenario: only one carriage return before a line feed is dropped</summary>

```gherkin
@test @proved @spotSplitTwoReturns
Scenario: only one carriage return before a line feed is dropped
  Given the output x, CR, CR LF, y
  When  the output rule splits it
  Then  the lines are x with one CR, and y
```

</details>

<details>
<summary>Scenario: every carriage return before a line feed is dropped</summary>

```gherkin
@test @refuted @refuteEveryReturnDropped
Scenario: every carriage return before a line feed is dropped
  Given the output x, CR, CR LF, y
  When  the output rule splits it
  Then  Lean can't prove the lines are x and y
```

</details>

<details>
<summary>Scenario: an empty output is one empty line</summary>

```gherkin
@test @proved @spotSplitEmpty
Scenario: an empty output is one empty line
  Given the empty output
  When  the output rule splits it
  Then  it is one empty line
```

</details>

</details>

<details>
<summary>The F* line rule reads a line as an issue to check only when it starts with {, and as a module verified, an error count or every condition discharged only when the whole line is in F*'s own form.</summary>

```mermaid
flowchart LR
  A["a line"] --> B{"empty"}
  B -->|"yes"| BL["blank"]
  B -->|"no"| C{"starts with {"}
  C -->|"yes"| I["issue: to the JSON check"]
  C -->|"no"| V{"Verified module: or i'face prefix, then a word"}
  V -->|"yes"| VE["verified"]
  V -->|"no"| E{"1 error was / N errors were / all discharged"}
  E -->|"yes"| ER["errors, the count"]
  E -->|"no"| U["unread"]
```

**Caption:** The line rule reads each line's form whole, before any JSON: an issue to check, a module verified, an error count, blank or unread. Value domain: any text with no lone surrogate; issue numbers and lines are safe integers. The proof counts code points and Node UTF-16 units; the results agree since every character the rules look for is in the Basic Multilingual Plane and the split cuts only at a line feed.

**Formal spec**

[`fstar-rules.ts:208-216`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L208-L216)

```typescript
export function readLine(line: string): OutputLine {
  // The F* line rule reads a line as an issue to check only when it starts with {, and as a module verified, an error count or every condition discharged only when the whole line is in F*'s own form.
  //@ ensures \result.kind === "blank" <==> line === ""
  //@ ensures \result.kind === "issue" <==> line.slice(0, 1) === "{"
  //@ ensures \result.kind === "verified" <==> (nameRule(line, "Verified module: ") !== "" || nameRule(line, "Verified i'face (or impl+i'face): ") !== "")
  //@ ensures \result.kind === "verified" ==> \result.iface === (nameRule(line, "Verified module: ") === "") && \result.name === (\result.iface ? nameRule(line, "Verified i'face (or impl+i'face): ") : nameRule(line, "Verified module: "))
  //@ ensures \result.kind === "errors" <==> errorCount(line) >= 0
  //@ ensures \result.kind === "errors" ==> \result.count === errorCount(line)
  //@ ensures \result.kind === "unread" <==> (line !== "" && line.slice(0, 1) !== "{" && nameRule(line, "Verified module: ") === "" && nameRule(line, "Verified i'face (or impl+i'face): ") === "" && errorCount(line) < 0)
```

[`fstar-rules.ts:126-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L126-L130)

```typescript
export function nameRule(line: string, head: string): string {
  const rest = line.slice(head.length, line.length);
  if (line.slice(0, head.length) === head && rest.length > 0 && spaceFreeFrom(rest, 0)) return rest;
  return "";
}
```

[`fstar-rules.ts:100-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L100-L106)

```typescript
export function spaceFreeFrom(word: string, i: number): boolean {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return true;
  if (isJsSpace(word.slice(i, i + 1))) return false;
  return spaceFreeFrom(word, i + 1);
}
```

[`fstar-rules.ts:90-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L90-L96)

```typescript
export function isJsSpace(c: string): boolean {
  // Note: the rule itself, so a loop that calls this function reads its answer as the rule.
  //@ ensures \result === isJsSpace(c)
  return c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" ||
    c.length === 1 && c >= "\u2000" && c <= "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" ||
    c === "\u3000" || c === "\ufeff";
}
```

[`fstar-rules.ts:185-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L185-L193)

```typescript
export function errorCount(line: string): number {
  // Note: the rule itself, so a function that calls this one reads its answer as the rule.
  //@ ensures \result === errorCount(line)
  if (line === "1 error was reported (see above)") return 1;
  if (line === "All verification conditions discharged successfully") return 0;
  const space = line.indexOf(" ");
  if (space > 0 && isManyErrorsLine(line)) return valueFrom(line.slice(0, space), 0, 0);
  return 0 - 1;
}
```

[`fstar-rules.ts:174-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L174-L178)

```typescript
export function isManyErrorsLine(line: string): boolean {
  const space = line.indexOf(" ");
  if (space <= 0) return false;
  return line.slice(space, line.length) === " errors were reported (see above)" && isManyCount(line.slice(0, space));
}
```

[`fstar-rules.ts:159-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L159-L162)

```typescript
export function isManyCount(digits: string): boolean {
  return digits.length === 1 && digits >= "2" && digits <= "9" ||
    digits.length >= 2 && digits.length <= 15 && digits.slice(0, 1) !== "0" && digitsFrom(digits, 0);
}
```

[`fstar-rules.ts:147-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L147-L153)

```typescript
export function digitsFrom(digits: string, i: number): boolean {
  //@ type i nat
  //@ decreases digits.length - i
  if (i >= digits.length) return true;
  if (!isDigit(digits.slice(i, i + 1))) return false;
  return digitsFrom(digits, i + 1);
}
```

[`fstar-rules.ts:166-171`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L166-L171)

```typescript
export function valueFrom(digits: string, i: number, value: number): number {
  //@ type i nat
  //@ decreases digits.length - i
  if (i >= digits.length) return value;
  return valueFrom(digits, i + 1, value * 10 + "0123456789".indexOf(digits.slice(i, i + 1)));
}
```

**Tests**

<details>
<summary>Scenario: F*'s line for a module it verified reads as that module</summary>

```gherkin
@test @proved @spotVerifiedModule
Scenario: F*'s line for a module it verified reads as that module
  Given the line Verified module: Func_pay
  When  the line rule reads it
  Then  it is verified, Func_pay, no interface
```

</details>

<details>
<summary>Scenario: F*'s line for an interface it verified reads as that interface</summary>

```gherkin
@test @proved @spotVerifiedInterface
Scenario: F*'s line for an interface it verified reads as that interface
  Given the line Verified i'face (or impl+i'face): Func_pay
  When  the line rule reads it
  Then  it is verified, Func_pay, an interface
```

</details>

<details>
<summary>Scenario: a verified line with no name is unread</summary>

```gherkin
@test @proved @spotVerifiedWithoutName
Scenario: a verified line with no name is unread
  Given the line Verified module: and a space
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: a verified line with more after the name is unread</summary>

```gherkin
@test @proved @spotVerifiedWithTiming
Scenario: a verified line with more after the name is unread
  Given the line Verified module: M (12 milliseconds)
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: a verified line with more after the name reads as the shorter name</summary>

```gherkin
@test @refuted @refuteNameCutAtSpace
Scenario: a verified line with more after the name reads as the shorter name
  Given the line Verified module: M (12 milliseconds)
  When  the line rule reads it
  Then  Lean can't prove it is verified
```

</details>

<details>
<summary>Scenario: F*'s line for one error reads as a count of 1</summary>

```gherkin
@test @proved @spotOneError
Scenario: F*'s line for one error reads as a count of 1
  Given the line 1 error was reported (see above)
  When  the line rule reads it
  Then  it is errors, 1
```

</details>

<details>
<summary>Scenario: F*'s line for more errors reads as their count</summary>

```gherkin
@test @proved @spotThreeErrors
Scenario: F*'s line for more errors reads as their count
  Given the line 3 errors were reported (see above)
  When  the line rule reads it
  Then  it is errors, 3
```

</details>

<details>
<summary>Scenario: a count of 15 digits reads whole</summary>

```gherkin
@test @proved @spotFifteenDigits
Scenario: a count of 15 digits reads whole
  Given the line 123456789012345 errors were reported (see above)
  When  the line rule reads it
  Then  it is errors, 123456789012345
```

</details>

<details>
<summary>Scenario: a count of 16 digits is unread</summary>

```gherkin
@test @proved @spotSixteenDigits
Scenario: a count of 16 digits is unread
  Given the line 1234567890123456 errors were reported (see above)
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: a count of 16 digits reads</summary>

```gherkin
@test @refuted @refuteSixteenDigits
Scenario: a count of 16 digits reads
  Given the line 1234567890123456 errors were reported (see above)
  When  the line rule reads it
  Then  Lean can't prove it is errors
```

</details>

<details>
<summary>Scenario: a count with a leading zero is unread</summary>

```gherkin
@test @proved @spotLeadingZero
Scenario: a count with a leading zero is unread
  Given the line 02 errors were reported (see above)
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: one error in the form F* uses for more is unread</summary>

```gherkin
@test @proved @spotOneInPluralForm
Scenario: one error in the form F* uses for more is unread
  Given the line 1 errors were reported (see above)
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: one error in the plural form reads</summary>

```gherkin
@test @refuted @refuteOneInPluralForm
Scenario: one error in the plural form reads
  Given the line 1 errors were reported (see above)
  When  the line rule reads it
  Then  Lean can't prove it is errors
```

</details>

<details>
<summary>Scenario: no errors in the form F* uses for more is unread</summary>

```gherkin
@test @proved @spotZeroInPluralForm
Scenario: no errors in the form F* uses for more is unread
  Given the line 0 errors were reported (see above)
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: a line with no space is no count of errors</summary>

```gherkin
@test @proved @spotNoSpaceNoCount
Scenario: a line with no space is no count of errors
  Given the line 3
  When  the error-count rule reads it
  Then  it isn't F*'s line for errors
```

</details>

<details>
<summary>Scenario: F*'s line that every condition was discharged reads as a count of 0</summary>

```gherkin
@test @proved @spotDischarged
Scenario: F*'s line that every condition was discharged reads as a count of 0
  Given the line All verification conditions discharged successfully
  When  the line rule reads it
  Then  it is errors, 0
```

</details>

<details>
<summary>Scenario: a line that starts with a brace goes to the JSON check</summary>

```gherkin
@test @proved @spotBraceIsIssue
Scenario: a line that starts with a brace goes to the JSON check
  Given the line {not json
  When  the line rule reads it
  Then  it is an issue to check
```

</details>

<details>
<summary>Scenario: a brace after spaces is unread</summary>

```gherkin
@test @proved @spotIndentedBrace
Scenario: a brace after spaces is unread
  Given the line two spaces and {"msg":[]}
  When  the line rule reads it
  Then  it is unread
```

</details>

<details>
<summary>Scenario: a brace after spaces goes to the JSON check</summary>

```gherkin
@test @refuted @refuteIndentedBrace
Scenario: a brace after spaces goes to the JSON check
  Given the line two spaces and {"msg":[]}
  When  the line rule reads it
  Then  Lean can't prove it is an issue
```

</details>

<details>
<summary>Scenario: an empty line is blank</summary>

```gherkin
@test @proved @spotBlank
Scenario: an empty line is blank
  Given the empty line
  When  the line rule reads it
  Then  it is blank
```

</details>

<details>
<summary>Scenario: readers: every line the pinned F* printed for each fixture reads, as the issue, module or count F* meant</summary>

```gherkin
@integration @passed
Scenario: readers: every line the pinned F* printed for each fixture reads, as the issue, module or count F* meant
  Given the corpus of what the pinned F* printed for Good, Bad, Escape and Iface
  When  readFStarOutput reads each output
  Then  no line is unread, and the records are the modules, issues and counts F* meant
```

</details>

<details>
<summary>Scenario: readers: an F* issue reads only in F*'s own shape, so a JSON line shaped any other way is unread, never taken as no issue</summary>

```gherkin
@integration @passed
Scenario: readers: an F* issue reads only in F*'s own shape, so a JSON line shaped any other way is unread, never taken as no issue
  Given lines that start with { and aren't an issue in F*'s shape
  When  readFStarOutput reads each before a verified line
  Then  each is unread, and the verified line still reads
```

</details>

</details>

<details>
<summary>The F* report writes a line for an issue exactly when it is an error, a reported assumption (335) or an admitted goal (296), with its number (-1 for none), file (? for none), line and text.</summary>

```mermaid
flowchart LR
  I["an issue"] --> E{"level Error"}
  E -->|"yes"| ER["ERROR, its number or -1, file or ?, line, text"]
  E -->|"no"| N{"numbered 335 or 296"}
  N -->|"335"| A["ASSUMPTION reported (335)"]
  N -->|"296"| G["ADMITTED GOAL reported (296)"]
  N -->|"neither"| X["no line"]
```

**Caption:** The report writes an error with its number, -1 for none, and a numbered reported assumption or admitted goal; any other issue writes no line. Value domain: any text with no lone surrogate; issue numbers and lines are safe integers. The proof counts code points and Node UTF-16 units; the results agree since every character the rules look for is in the Basic Multilingual Plane and the split cuts only at a line feed.

**Formal spec**

[`fstar-rules.ts:253-258`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L253-L258)

```typescript
export function issueLine(issue: IssueFacts): string {
  // The F* report writes a line for an issue exactly when it is an error, a reported assumption (335) or an admitted goal (296), with its number (-1 for none), file (? for none), line and text.
  //@ ensures issue.level === "Error" ==> \result === "ERROR " + (issue.numbered ? issue.number : -1) + " " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 335 ==> \result === "ASSUMPTION reported (335) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 296 ==> \result === "ADMITTED GOAL reported (296) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
  //@ ensures issue.level !== "Error" && !(issue.numbered && (issue.number === 335 || issue.number === 296)) ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: an error with no number and no file is written with -1 and ?</summary>

```gherkin
@test @proved @spotErrorWithoutNumber
Scenario: an error with no number and no file is written with -1 and ?
  Given an Error with no number, no file, line 0 and text Assertion failed
  When  the report writes its line
  Then  it is ERROR -1 ?:0: Assertion failed
```

</details>

<details>
<summary>Scenario: a warning with no number writes no line, whatever its number field holds</summary>

```gherkin
@test @proved @spotUnnumberedWarning
Scenario: a warning with no number writes no line, whatever its number field holds
  Given a Warning with no number and 335 in its number field
  When  the report writes its line
  Then  it is empty
```

</details>

<details>
<summary>Scenario: a warning with no number is written as a reported assumption</summary>

```gherkin
@test @refuted @refuteUnnumberedWarning
Scenario: a warning with no number is written as a reported assumption
  Given a Warning with no number and 335 in its number field
  When  the report writes its line
  Then  Lean can't prove it is an ASSUMPTION line
```

</details>

</details>

<details>
<summary>The F* report lists each module or interface F* verified, then every error, reported assumption (335) and admitted goal (296) in F*'s order, then how many lines it couldn't read.</summary>

```mermaid
flowchart LR
  V["each verified module or interface"] --> R["report lines"]
  I["each error, 335 or 296, in F*'s order"] --> R
  U["the unread count, when above 0"] --> R
```

**Caption:** The report lists what F* verified, then the issues that matter in order, then how many lines it couldn't read. Value domain: any text with no lone surrogate; issue numbers and lines are safe integers. The proof counts code points and Node UTF-16 units; the results agree since every character the rules look for is in the Basic Multilingual Plane and the split cuts only at a line feed.

**Formal spec**

[`fstar-rules.ts:294-299`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L294-L299)

```typescript
export function describeReport(verified: VerifiedFacts[], issues: IssueFacts[], unread: number): string[] {
  //@ type i nat
  //@ type k nat
  // The F* report lists each module or interface F* verified, then every error, reported assumption (335) and admitted goal (296) in F*'s order, then how many lines it couldn't read.
  //@ ensures unread > 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, [])).concat([unreadNote(unread)])
  //@ ensures unread <= 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, []))
```

[`fstar-rules.ts:269-274`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L269-L274)

```typescript
export function verifiedFrom(verified: VerifiedFacts[], i: number, found: string[]): string[] {
  //@ type i nat
  //@ decreases verified.length - i
  if (i >= verified.length) return found;
  return verifiedFrom(verified, i + 1, [...found, verifiedLine(verified[i]!)]);
}
```

[`fstar-rules.ts:278-284`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L278-L284)

```typescript
export function notesFrom(issues: IssueFacts[], i: number, notes: string[]): string[] {
  //@ type i nat
  //@ decreases issues.length - i
  if (i >= issues.length) return notes;
  if (issueLine(issues[i]!) === "") return notesFrom(issues, i + 1, notes);
  return notesFrom(issues, i + 1, [...notes, issueLine(issues[i]!)]);
}
```

[`fstar-rules.ts:246-250`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L246-L250)

```typescript
export function verifiedLine(verified: VerifiedFacts): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given module.
  //@ ensures \result === "F* says: Verified " + (verified.iface ? "i'face (or impl+i'face)" : "module") + ": " + verified.name
  return `F* says: Verified ${verified.iface ? "i'face (or impl+i'face)" : "module"}: ${verified.name}`;
}
```

[`fstar-rules.ts:287-291`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar-rules.ts#L287-L291)

```typescript
export function unreadNote(count: number): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given count.
  //@ ensures \result === count + " line(s) F* printed that pdd-kit can't read; read the raw output"
  return `${count} line(s) F* printed that pdd-kit can't read; read the raw output`;
}
```

**Tests**

<details>
<summary>Scenario: the report lists the module, then the error, the assumption and the admitted goal in order, then the unread count</summary>

```gherkin
@test @proved @spotReport
Scenario: the report lists the module, then the error, the assumption and the admitted goal in order, then the unread count
  Given module M verified, an Error 19, a Warning 335, a Warning 247 and a Warning 296, and 2 unread lines
  When  the report describes them
  Then  it is the verified line, the ERROR, ASSUMPTION and ADMITTED GOAL lines, and 2 line(s) F* printed that pdd-kit can't read
```

</details>

<details>
<summary>Scenario: with every line read, the report writes no unread count</summary>

```gherkin
@test @proved @spotReportAllRead
Scenario: with every line read, the report writes no unread count
  Given interface M verified, no issues and 0 unread lines
  When  the report describes them
  Then  it is the one verified line
```

</details>

</details>

<details>
<summary>The tool command runs a backend's tool only when it knows the backend and the tool by name and no word after them asks for help</summary>

```mermaid
flowchart LR
  A["pdd-kit tool verus report --crate kernel"] --> S1["step: tool, runs verus report"]
  B["pdd-kit tool verus knowledge"] --> S2["step: knowledge"]
  C["pdd-kit tool verus report --help"] --> S3["step: tool-help, runs nothing"]
  style S3 fill:#eee
```

**Caption:** verus and report are known, so the call runs verus's report tool, and knowledge runs the knowledge tool. The same call with --help after the tool prints help instead and runs nothing (grey). Value domain: the rules compare whole words and test a word's first unit against -, so Lean's characters and Node's UTF-16 code units agree; dispatch-rules-domain.test.ts checks a lone surrogate, an astral character and the empty word. The committed test: [`dispatch-rules-domain.test.ts:1-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/dispatch-rules-domain.test.ts#L1-L71).

**Formal spec**

[`dispatch-rules.ts:36-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L36-L64)

```typescript
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  // The tool command runs a backend's tool only when it knows the backend and the tool by name and no word after them asks for help
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
```

**Tests**

<details>
<summary>Scenario: a known backend's known tool runs, with the words after it.</summary>

```gherkin
@test @proved @spotKnownToolRuns
Scenario: a known backend's known tool runs, with the words after it.
  Given the call `pdd-kit tool verus report --crate kernel`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  its step is tool
```

</details>

<details>
<summary>Scenario: every known backend has the knowledge tool, whatever tools it lists.</summary>

```gherkin
@test @proved @spotKnowledgeRuns
Scenario: every known backend has the knowledge tool, whatever tools it lists.
  Given the call `pdd-kit tool lean knowledge src/unit.lean`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  its step is knowledge
```

</details>

<details>
<summary>Scenario: knowledge is unknown tool</summary>

```gherkin
@test @refuted @refuteKnowledgeIsUnknownTool
Scenario: knowledge is unknown tool
  Given the call `pdd-kit tool lean knowledge src/unit.lean`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  the claim that its step is unknown-tool doesn't prove
```

</details>

<details>
<summary>Scenario: toolStep answers the one step its contract's clauses name, for every pair of words, a lone surrogate, an astral character and Object's property names among them</summary>

```gherkin
@integration @passed
Scenario: toolStep answers the one step its contract's clauses name, for every pair of words, a lone surrogate, an astral character and Object's property names among them
  Given every call of up to two words and an argument list from 18 words, a lone surrogate, an astral character and Object's property names among them
  When  toolStep reads each call
  Then  exactly one clause of its contract holds, and toolStep answers that step
```

</details>

</details>

<details>
<summary>The tool command hands every word after env to env, which reads its own options and help</summary>

```mermaid
flowchart LR
  A["pdd-kit tool env --help -- node x.mjs"] --> S["step: env"]
  S --> E["env reads --help -- node x.mjs itself"]
```

**Caption:** Every word after env goes to env, --help among them, so env reads its own options and help. Value domain: the rules compare whole words and test a word's first unit against -, so Lean's characters and Node's UTF-16 code units agree; dispatch-rules-domain.test.ts checks a lone surrogate, an astral character and the empty word. The committed test: [`dispatch-rules-domain.test.ts:1-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/dispatch-rules-domain.test.ts#L1-L71).

**Formal spec**

[`dispatch-rules.ts:36-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L36-L64)

```typescript
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  // The tool command hands every word after env to env, which reads its own options and help
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
```

**Tests**

<details>
<summary>Scenario: env named alone goes to env, which prints the session's lines.</summary>

```gherkin
@test @proved @spotEnvAlone
Scenario: env named alone goes to env, which prints the session's lines.
  Given the call `pdd-kit tool env`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is env
```

</details>

<details>
<summary>Scenario: the words after env go to env, which reads its own options.</summary>

```gherkin
@test @proved @spotEnvReadsItsWords
Scenario: the words after env go to env, which reads its own options.
  Given the call `pdd-kit tool env --shell powershell`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is env
```

</details>

<details>
<summary>Scenario: --help after env goes to env, which prints its own help.</summary>

```gherkin
@test @proved @spotEnvHelp
Scenario: --help after env goes to env, which prints its own help.
  Given the call `pdd-kit tool env --unexpected --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is env
```

</details>

<details>
<summary>Scenario: words after env go to env even when none stands in the tool's place.</summary>

```gherkin
@test @proved @spotEnvWordsWithoutName
Scenario: words after env go to env even when none stands in the tool's place.
  Given the call `pdd-kit tool env extra`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is env
```

</details>

<details>
<summary>Scenario: -h right after env goes to env, never to the overview.</summary>

```gherkin
@test @proved @spotEnvNamedHelp
Scenario: -h right after env goes to env, never to the overview.
  Given the call `pdd-kit tool env -h`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is env
```

</details>

<details>
<summary>Scenario: env is an unknown backend</summary>

```gherkin
@test @refuted @refuteEnvIsUnknownBackend
Scenario: env is an unknown backend
  Given the call `pdd-kit tool env --shell powershell`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  the claim that its step is unknown-backend doesn't prove
```

</details>

</details>

<details>
<summary>The tool command refuses a backend or a tool it doesn't know, whatever words follow it, and runs nothing</summary>

```mermaid
flowchart LR
  A["pdd-kit tool veruss --help"] --> R1["unknown-backend"]
  B["pdd-kit tool verus reprot -h"] --> R2["unknown-tool"]
  C["pdd-kit tool --json"] --> R3["no-option"]
  style R1 fill:#fdd
  style R2 fill:#fdd
  style R3 fill:#fdd
```

**Caption:** A misspelled backend or tool is refused even with help after it, and a dash word in the backend's place is refused as an option; each refusal (red) runs nothing. Value domain: the rules compare whole words and test a word's first unit against -, so Lean's characters and Node's UTF-16 code units agree; dispatch-rules-domain.test.ts checks a lone surrogate, an astral character and the empty word. The committed test: [`dispatch-rules-domain.test.ts:1-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/dispatch-rules-domain.test.ts#L1-L71).

**Formal spec**

[`dispatch-rules.ts:36-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L36-L64)

```typescript
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  // The tool command refuses a backend or a tool it doesn't know, whatever words follow it, and runs nothing
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
```

**Tests**

<details>
<summary>Scenario: a tool named like an Object property is a tool the backend doesn't have.</summary>

```gherkin
@test @proved @spotObjectPropertyToolRefused
Scenario: a tool named like an Object property is a tool the backend doesn't have.
  Given the call `pdd-kit tool verus constructor`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  its step is unknown-tool
```

</details>

<details>
<summary>Scenario: -h after a tool the backend doesn't have is refused with the tool, not answered with help.</summary>

```gherkin
@test @proved @spotUnknownToolBeforeHelp
Scenario: -h after a tool the backend doesn't have is refused with the tool, not answered with help.
  Given the call `pdd-kit tool verus reprot -h`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  its step is unknown-tool
```

</details>

<details>
<summary>Scenario: a backend it doesn't know is refused, though --help follows it.</summary>

```gherkin
@test @proved @spotUnknownBackendBeforeHelp
Scenario: a backend it doesn't know is refused, though --help follows it.
  Given the call `pdd-kit tool veruss --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is unknown-backend
```

</details>

<details>
<summary>Scenario: an unknown word with a dash in place of the backend is refused as an option.</summary>

```gherkin
@test @proved @spotDashWordIsOption
Scenario: an unknown word with a dash in place of the backend is refused as an option.
  Given the call `pdd-kit tool --json`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is no-option
```

</details>

<details>
<summary>Scenario: unknown tool runs</summary>

```gherkin
@test @refuted @refuteUnknownToolRuns
Scenario: unknown tool runs
  Given the call `pdd-kit tool verus reprot --crate kernel`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  the claim that its step is tool doesn't prove
```

</details>

<details>
<summary>Scenario: help after unknown tool prints help</summary>

```gherkin
@test @refuted @refuteHelpAfterUnknownToolPrintsHelp
Scenario: help after unknown tool prints help
  Given the call `pdd-kit tool verus reprot -h`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  the claim that its step is tool-help doesn't prove
```

</details>

<details>
<summary>Scenario: unknown backend lists tools</summary>

```gherkin
@test @refuted @refuteUnknownBackendListsTools
Scenario: unknown backend lists tools
  Given the call `pdd-kit tool veruss --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  the claim that its step is backend-tools doesn't prove
```

</details>

<details>
<summary>Scenario: dash word is a backend name</summary>

```gherkin
@test @refuted @refuteDashWordIsBackendName
Scenario: dash word is a backend name
  Given the call `pdd-kit tool --json`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  the claim that its step is unknown-backend doesn't prove
```

</details>

</details>

<details>
<summary>The tool command prints help and runs nothing when a call names nothing, only plan or a known backend, -h or --help as its backend or a known backend's tool, or either after a command or a known tool</summary>

```mermaid
flowchart LR
  A["pdd-kit tool"] --> H1["overview"]
  B["pdd-kit tool verus"] --> H2["backend-tools"]
  C["pdd-kit tool verus report --help"] --> H3["tool-help"]
  D["pdd-kit tool plan"] --> H4["plan-help"]
```

**Caption:** A call that names nothing, only a known backend, help after a known tool, or only plan prints that level's help and runs nothing. Value domain: the rules compare whole words and test a word's first unit against -, so Lean's characters and Node's UTF-16 code units agree; dispatch-rules-domain.test.ts checks a lone surrogate, an astral character and the empty word. The committed test: [`dispatch-rules-domain.test.ts:1-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/dispatch-rules-domain.test.ts#L1-L71).

**Formal spec**

[`dispatch-rules.ts:36-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L36-L64)

```typescript
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  // The tool command prints help and runs nothing when a call names nothing, only plan or a known backend, -h or --help as its backend or a known backend's tool, or either after a command or a known tool
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
```

**Tests**

<details>
<summary>Scenario: --help anywhere after a known tool prints its help, even as an option's would-be value.</summary>

```gherkin
@test @proved @spotHelpAfterKnownTool
Scenario: --help anywhere after a known tool prints its help, even as an option's would-be value.
  Given the call `pdd-kit tool verus report --crate --help`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  its step is tool-help
```

</details>

<details>
<summary>Scenario: a call with no backend prints the overview.</summary>

```gherkin
@test @proved @spotNoBackendOverview
Scenario: a call with no backend prints the overview.
  Given the call `pdd-kit tool`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is overview
```

</details>

<details>
<summary>Scenario: -h in place of the backend prints the overview.</summary>

```gherkin
@test @proved @spotHelpForBackendOverview
Scenario: -h in place of the backend prints the overview.
  Given the call `pdd-kit tool -h`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is overview
```

</details>

<details>
<summary>Scenario: a known backend named alone lists its tools.</summary>

```gherkin
@test @proved @spotBackendAloneListsTools
Scenario: a known backend named alone lists its tools.
  Given the call `pdd-kit tool lean`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  its step is backend-tools
```

</details>

<details>
<summary>Scenario: --help in place of a known backend's tool lists its tools.</summary>

```gherkin
@test @proved @spotHelpForToolListsTools
Scenario: --help in place of a known backend's tool lists its tools.
  Given the call `pdd-kit tool lean --help axioms`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  its step is backend-tools
```

</details>

<details>
<summary>Scenario: --help after knowledge prints its help.</summary>

```gherkin
@test @proved @spotKnowledgeHelp
Scenario: --help after knowledge prints its help.
  Given the call `pdd-kit tool lean knowledge --help`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  its step is knowledge-help
```

</details>

<details>
<summary>Scenario: plan named alone prints the plan check's help.</summary>

```gherkin
@test @proved @spotPlanAloneHelp
Scenario: plan named alone prints the plan check's help.
  Given the call `pdd-kit tool plan`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is plan-help
```

</details>

<details>
<summary>Scenario: --help after plan's command prints the plan check's help, whatever the command.</summary>

```gherkin
@test @proved @spotPlanHelpFirst
Scenario: --help after plan's command prints the plan check's help, whatever the command.
  Given the call `pdd-kit tool plan nope --help --unknown`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is plan-help
```

</details>

<details>
<summary>Scenario: -h after backend prints the backend rule's help.</summary>

```gherkin
@test @proved @spotBackendCommandHelp
Scenario: -h after backend prints the backend rule's help.
  Given the call `pdd-kit tool backend src/parser.rs::parse -h`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is which-help
```

</details>

<details>
<summary>Scenario: --help in place of the backend prints the overview too.</summary>

```gherkin
@test @proved @spotLongHelpForBackendOverview
Scenario: --help in place of the backend prints the overview too.
  Given the call `pdd-kit tool --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is overview
```

</details>

<details>
<summary>Scenario: --help right after plan prints the plan check's help.</summary>

```gherkin
@test @proved @spotPlanNamedLongHelp
Scenario: --help right after plan prints the plan check's help.
  Given the call `pdd-kit tool plan --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is plan-help
```

</details>

<details>
<summary>Scenario: --help right after backend prints the backend rule's help.</summary>

```gherkin
@test @proved @spotBackendCommandNamedLongHelp
Scenario: --help right after backend prints the backend rule's help.
  Given the call `pdd-kit tool backend --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is which-help
```

</details>

<details>
<summary>Scenario: -h after knowledge prints its help.</summary>

```gherkin
@test @proved @spotKnowledgeShortHelp
Scenario: -h after knowledge prints its help.
  Given the call `pdd-kit tool lean knowledge -h`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  its step is knowledge-help
```

</details>

<details>
<summary>Scenario: -h in place of a known backend's tool lists its tools.</summary>

```gherkin
@test @proved @spotShortHelpForToolListsTools
Scenario: -h in place of a known backend's tool lists its tools.
  Given the call `pdd-kit tool lean -h`
  And   the backends lean, verus, the named backend's tools axioms
  When  the dispatch rule reads it
  Then  its step is backend-tools
```

</details>

<details>
<summary>Scenario: help after known tool runs it</summary>

```gherkin
@test @refuted @refuteHelpAfterKnownToolRunsIt
Scenario: help after known tool runs it
  Given the call `pdd-kit tool verus report --crate --help`
  And   the backends lean, verus, the named backend's tools report, trust
  When  the dispatch rule reads it
  Then  the claim that its step is tool doesn't prove
```

</details>

<details>
<summary>Scenario: long help for backend is an option</summary>

```gherkin
@test @refuted @refuteLongHelpIsOption
Scenario: long help for backend is an option
  Given the call `pdd-kit tool --help`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  the claim that its step is no-option doesn't prove
```

</details>

</details>

<details>
<summary>The tool command hands a plan check's words to the plan check and the backend command's to the backend rule, and refuses any other plan command</summary>

```mermaid
flowchart LR
  A["pdd-kit tool plan check a.md --repo dir"] --> P["plan-check gets a.md --repo dir"]
  B["pdd-kit tool backend --plan p.md"] --> W["which: the backend rule"]
  C["pdd-kit tool plan show"] --> U["plan-unknown"]
  style U fill:#fdd
```

**Caption:** A plan check's words go to the plan check and the backend command's to the backend rule, and any other plan command, such as show, is refused (red). Value domain: the rules compare whole words and test a word's first unit against -, so Lean's characters and Node's UTF-16 code units agree; dispatch-rules-domain.test.ts checks a lone surrogate, an astral character and the empty word. The committed test: [`dispatch-rules-domain.test.ts:1-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/dispatch-rules-domain.test.ts#L1-L71).

**Formal spec**

[`dispatch-rules.ts:36-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L36-L64)

```typescript
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  // The tool command hands a plan check's words to the plan check and the backend command's to the backend rule, and refuses any other plan command
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
```

**Tests**

<details>
<summary>Scenario: plan check with a plan goes on to read the plan check's words.</summary>

```gherkin
@test @proved @spotPlanCheck
Scenario: plan check with a plan goes on to read the plan check's words.
  Given the call `pdd-kit tool plan check plan.md`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is plan-check
```

</details>

<details>
<summary>Scenario: plan answers only check.</summary>

```gherkin
@test @proved @spotPlanOtherCommand
Scenario: plan answers only check.
  Given the call `pdd-kit tool plan lint plan.md`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is plan-unknown
```

</details>

<details>
<summary>Scenario: a backend named plan doesn't take the plan command.</summary>

```gherkin
@test @proved @spotCommandBeforeBackend
Scenario: a backend named plan doesn't take the plan command.
  Given the call `pdd-kit tool plan check plan.md`
  And   the backends plan, the named backend's tools check
  When  the dispatch rule reads it
  Then  its step is plan-check
```

</details>

<details>
<summary>Scenario: backend's call goes to the backend rule, its file included.</summary>

```gherkin
@test @proved @spotBackendCommand
Scenario: backend's call goes to the backend rule, its file included.
  Given the call `pdd-kit tool backend src/parser.rs::parse`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is which
```

</details>

<details>
<summary>Scenario: backend named alone goes to the backend rule, which names what it needs.</summary>

```gherkin
@test @proved @spotBackendCommandAlone
Scenario: backend named alone goes to the backend rule, which names what it needs.
  Given the call `pdd-kit tool backend`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  its step is which
```

</details>

<details>
<summary>Scenario: plan other command checks</summary>

```gherkin
@test @refuted @refutePlanOtherCommandChecks
Scenario: plan other command checks
  Given the call `pdd-kit tool plan lint plan.md`
  And   the backends lean, verus, the named backend's tools none
  When  the dispatch rule reads it
  Then  the claim that its step is plan-check doesn't prove
```

</details>

<details>
<summary>Scenario: backend named plan runs its tool</summary>

```gherkin
@test @refuted @refuteBackendNamedPlanRunsItsTool
Scenario: backend named plan runs its tool
  Given the call `pdd-kit tool plan check plan.md`
  And   the backends plan, the named backend's tools check
  When  the dispatch rule reads it
  Then  the claim that its step is tool doesn't prove
```

</details>

</details>

<details>
<summary>The plan check checks only the plans a call names, in the folder --repo names when it names one, and refuses a call that names no plan or whose plan or folder starts with --</summary>

```mermaid
flowchart LR
  W["a.md --repo dir b.md"] --> F["files: a.md, b.md"]
  W --> R["repo: dir"]
  F --> OK["ok"]
  R --> OK
  X["a.md --repo --x"] --> NO["refused: folder starts with --"]
  style NO fill:#fdd
```

**Caption:** The word after the first --repo is the folder and every other word a plan, so a.md --repo dir b.md checks a.md and b.md in dir; a folder that starts with -- is refused (red). Value domain: the rules compare whole words and test a word's first unit against -, so Lean's characters and Node's UTF-16 code units agree; dispatch-rules-domain.test.ts checks a lone surrogate, an astral character and the empty word. The committed test: [`dispatch-rules-domain.test.ts:1-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/dispatch-rules-domain.test.ts#L1-L71).

**Formal spec**

[`dispatch-rules.ts:106-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/dispatch-rules.ts#L106-L111)

```typescript
export function planCall(words: string[]): PlanCall {
  // The plan check checks only the plans a call names, in the folder --repo names when it names one, and refuses a call that names no plan or whose plan or folder starts with --
  //@ ensures !("--repo" in words) ==> \result.files === words && !\result.hasRepo
  //@ ensures forall(p: nat, p < words.length && words[p] === "--repo" && forall(k: nat, k < p ==> words[k] !== "--repo") ==> \result.files === words.slice(0, p).concat(words.slice(p + 2)) && (\result.hasRepo <==> p + 1 < words.length) && (\result.hasRepo ==> \result.repo === words[p + 1]))
  //@ ensures !\result.hasRepo ==> \result.repo === ""
  //@ ensures \result.ok <==> (\result.files.length > 0 && forall(k: nat, k < \result.files.length ==> \result.files[k].slice(0, 2) !== "--") && (("--repo" in words) ==> (\result.hasRepo && \result.repo.slice(0, 2) !== "--")))
```

**Tests**

<details>
<summary>Scenario: the folder after --repo is the plan check's folder, and it isn't a plan.</summary>

```gherkin
@test @proved @spotRepoFolder
Scenario: the folder after --repo is the plan check's folder, and it isn't a plan.
  Given the plan check's words a.md --repo repo b.md
  When  the plan rule reads them
  Then  repo === "repo"
```

</details>

<details>
<summary>Scenario: the words around --repo and its folder are the plans, in order.</summary>

```gherkin
@test @proved @spotPlansAroundRepo
Scenario: the words around --repo and its folder are the plans, in order.
  Given the plan check's words a.md --repo repo b.md
  When  the plan rule reads them
  Then  files.length === 2 && files[0] === "a.md" && files[1] === "b.md"
```

</details>

<details>
<summary>Scenario: repo folder is a plan</summary>

```gherkin
@test @refuted @refuteRepoFolderIsAPlan
Scenario: repo folder is a plan
  Given the plan check's words a.md --repo repo b.md
  When  the plan rule reads them
  Then  the claim that files.length === 3 doesn't prove
```

</details>

<details>
<summary>Scenario: a call with plans and its folder is checked.</summary>

```gherkin
@test @proved @spotPlansChecked
Scenario: a call with plans and its folder is checked.
  Given the plan check's words --repo repo a.md
  When  the plan rule reads them
  Then  ok === true
```

</details>

<details>
<summary>Scenario: without --repo, the call names no folder, and every word is a plan.</summary>

```gherkin
@test @proved @spotNoRepoNoFolder
Scenario: without --repo, the call names no folder, and every word is a plan.
  Given the plan check's words a.md -
  When  the plan rule reads them
  Then  hasRepo === false
```

</details>

<details>
<summary>Scenario: a lone - is a plan, not an option.</summary>

```gherkin
@test @proved @spotLoneDashIsPlan
Scenario: a lone - is a plan, not an option.
  Given the plan check's words -
  When  the plan rule reads them
  Then  ok === true
```

</details>

<details>
<summary>Scenario: a call that names a folder and no plan is refused.</summary>

```gherkin
@test @proved @spotNoPlanRefused
Scenario: a call that names a folder and no plan is refused.
  Given the plan check's words --repo repo
  When  the plan rule reads them
  Then  ok === false
```

</details>

<details>
<summary>Scenario: no plan checked</summary>

```gherkin
@test @refuted @refuteNoPlanChecked
Scenario: no plan checked
  Given the plan check's words --repo repo
  When  the plan rule reads them
  Then  the claim that ok === true doesn't prove
```

</details>

<details>
<summary>Scenario: --repo with no word after it is refused.</summary>

```gherkin
@test @proved @spotRepoWithoutFolderRefused
Scenario: --repo with no word after it is refused.
  Given the plan check's words a.md --repo
  When  the plan rule reads them
  Then  ok === false
```

</details>

<details>
<summary>Scenario: a second --repo is left among the plans, so the call is refused.</summary>

```gherkin
@test @proved @spotSecondRepoRefused
Scenario: a second --repo is left among the plans, so the call is refused.
  Given the plan check's words --repo one --repo two a.md
  When  the plan rule reads them
  Then  ok === false
```

</details>

<details>
<summary>Scenario: second repo checked</summary>

```gherkin
@test @refuted @refuteSecondRepoChecked
Scenario: second repo checked
  Given the plan check's words --repo one --repo two a.md
  When  the plan rule reads them
  Then  the claim that ok === true doesn't prove
```

</details>

<details>
<summary>Scenario: a folder that starts with -- is refused.</summary>

```gherkin
@test @proved @spotDashedFolderRefused
Scenario: a folder that starts with -- is refused.
  Given the plan check's words --repo --5 a.md
  When  the plan rule reads them
  Then  ok === false
```

</details>

<details>
<summary>Scenario: a plan that starts with -- is refused.</summary>

```gherkin
@test @proved @spotDashedPlanRefused
Scenario: a plan that starts with -- is refused.
  Given the plan check's words a.md ---x
  When  the plan rule reads them
  Then  ok === false
```

</details>

<details>
<summary>Scenario: without --repo, every word is a plan, in order.</summary>

```gherkin
@test @proved @spotPlansWithoutRepo
Scenario: without --repo, every word is a plan, in order.
  Given the plan check's words a.md b.md
  When  the plan rule reads them
  Then  files.length === 2 && files[0] === "a.md" && files[1] === "b.md"
```

</details>

<details>
<summary>Scenario: without --repo, the folder is empty.</summary>

```gherkin
@test @proved @spotNoRepoEmptyFolder
Scenario: without --repo, the folder is empty.
  Given the plan check's words a.md b.md
  When  the plan rule reads them
  Then  repo === ""
```

</details>

<details>
<summary>Scenario: a call that names nothing is refused.</summary>

```gherkin
@test @proved @spotNoWordsRefused
Scenario: a call that names nothing is refused.
  Given the plan check's words (none)
  When  the plan rule reads them
  Then  ok === false
```

</details>

<details>
<summary>Scenario: no words checked</summary>

```gherkin
@test @refuted @refuteNoWordsChecked
Scenario: no words checked
  Given the plan check's words (none)
  When  the plan rule reads them
  Then  the claim that ok === true doesn't prove
```

</details>

<details>
<summary>Scenario: planCall answers what its contract says, for words that are plans, --repo, its folder, -- words and the empty word</summary>

```gherkin
@integration @passed
Scenario: planCall answers what its contract says, for words that are plans, --repo, its folder, -- words and the empty word
  Given every list of up to four words from a.md, --repo, dir, --x, the empty word and a lone surrogate
  When  planCall reads each list
  Then  its files, folder and verdict are the contract's
```

</details>

</details>

<details>
<summary>A pinned download goes to a file of its own and becomes the destination only by its last line, after one that exits 1 unless its SHA-256 is the pinned one</summary>

```mermaid
flowchart LR
  C["curl -o tla2tools.jar.part"] --> H["sum: its SHA-256"] --> Q{"sum is 936a...0e88?"}
  Q -- no --> R["rm -f tla2tools.jar.part; exit 1"]
  Q -- yes --> M["mv tla2tools.jar.part tla2tools.jar"]
```

**Caption:** The jar's download is written to tla2tools.jar.part, removed with exit 1 unless its SHA-256 is the pin, and only then moved to tla2tools.jar by the last line.

**Formal spec**

[`pinned-download-rules.ts:83-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L83-L89)

```typescript
export function verifiedDownloadLines(part: string, file: string, url: string, sha256: string): string[] {
  // A pinned download goes to a file of its own and becomes the destination only by its last line, after one that exits 1 unless its SHA-256 is the pinned one
  //@ ensures \result.length === 4
  //@ ensures \result[0] === "curl -sSfL --retry 3 -o " + part + " " + url
  //@ ensures \result[1] === "sum=$( (sha256sum " + part + " 2>/dev/null || shasum -a 256 " + part + ") | cut -d' ' -f1)"
  //@ ensures \result[2] === "if [ \"$sum\" != " + sha256 + " ]; then echo " + file + "\" from \"" + url + "\" has sha256 $sum, not the pinned " + sha256 + "\" >&2; rm -f " + part + "; exit 1; fi"
  //@ ensures \result[3] === "mv " + part + " " + file
```

**Tests**

<details>
<summary>Scenario: the TLA+ tools jar's download, word for word</summary>

```gherkin
@test @proved @spotJarDownload
Scenario: the TLA+ tools jar's download, word for word
  Given the jar's name, address and pinned SHA-256, its .part beside it
  When  the download lines are written
  Then  curl writes the .part, its SHA-256 is read, a different one removes it and exits 1, and only the last line moves it to tla2tools.jar
```

</details>

<details>
<summary>Scenario: refuted: curl writes the jar itself</summary>

```gherkin
@test @refuted @refuteStraightToFile
Scenario: refuted: curl writes the jar itself
  Given the same jar
  When  the download lines are written
  Then  curl would write tla2tools.jar directly, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the move comes before the check</summary>

```gherkin
@test @refuted @refuteMoveBeforeCheck
Scenario: refuted: the move comes before the check
  Given the same jar
  When  the download lines are written
  Then  the third line would move it into place, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the check has no line of its own</summary>

```gherkin
@test @refuted @refuteThreeLines
Scenario: refuted: the check has no line of its own
  Given the same jar
  When  the download lines are written
  Then  there would be three lines, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the caller's quoted words stay as they are spelled</summary>

```gherkin
@test @proved @spotQuotedWords
Scenario: the caller's quoted words stay as they are spelled
  Given the words 'a b.part', 'a b' and 'file:///x y'
  When  the download lines are written
  Then  the download, the message, the removal and the move hold them as spelled
```

</details>

</details>

<details>
<summary>A command's note on its cut output names its stdout and then its stderr, each only when it was cut, and is empty only when neither was</summary>

```mermaid
flowchart LR
  B["stdout and stderr cut"] --> NB["its stdout was cut short and only the last 8000 characters of its stderr were kept"]
  O["stdout cut"] --> NO["its stdout was cut short"]
  R["stderr cut"] --> NR["only the last 8000 characters of its stderr were kept"]
  K["all kept"] --> NK["no note"]
```

**Caption:** Each cut part is named, the stdout first, and a command whose output was all kept gets no note.

**Formal spec**

[`process-result-rules.ts:10-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L10-L12)

```typescript
export function truncationNote(stdoutCut: boolean, stderrCut: boolean, stderrKept: number): string {
  // A command's note on its cut output names its stdout and then its stderr, each only when it was cut, and is empty only when neither was
  //@ ensures \result === (stdoutCut && stderrCut ? "its stdout was cut short and only the last " + stderrKept + " characters of its stderr were kept" : stdoutCut ? "its stdout was cut short" : stderrCut ? "only the last " + stderrKept + " characters of its stderr were kept" : "")
```

**Tests**

<details>
<summary>Scenario: nothing cut, no note.</summary>

```gherkin
@test @proved @spotNothingCut
Scenario: nothing cut, no note.
  Given a command whose output was all kept
  When  the cut-output rule says what was cut
  Then  the note is empty
```

</details>

<details>
<summary>Scenario: both cut, stdout first.</summary>

```gherkin
@test @proved @spotBothCut
Scenario: both cut, stdout first.
  Given a command whose stdout and stderr were both cut, keeping 8000 characters of stderr
  When  the cut-output rule says what was cut
  Then  it says its stdout was cut short and only the last 8000 characters of its stderr were kept
```

</details>

<details>
<summary>Scenario: only the stderr cut.</summary>

```gherkin
@test @proved @spotStderrCut
Scenario: only the stderr cut.
  Given a command whose stderr alone was cut, keeping 8000 characters
  When  the cut-output rule says what was cut
  Then  it says only the last 8000 characters of its stderr were kept
```

</details>

<details>
<summary>Scenario: stderr_before_stdout</summary>

```gherkin
@test @refuted @refuteStderrFirst
Scenario: stderr_before_stdout
  Given a command whose stdout and stderr were both cut
  When  the cut-output rule says what was cut
  Then  it names the stderr first, which it can't
```

</details>

<details>
<summary>Scenario: the cut-output rule spells the kept count as Node does, whole or not</summary>

```gherkin
@integration @passed
Scenario: the cut-output rule spells the kept count as Node does, whole or not
  Given kept counts 0, 8000, -1, 1.5, NaN and Infinity
  When  the cut-output rule names the cut stderr
  Then  it spells each as Node's template does
```

</details>

</details>

<details>
<summary>A failed command shows the last 500 characters of its stderr, and says it cut them when the stderr was longer or already cut</summary>

```mermaid
flowchart TD
  S["trimmed stderr"] --> Z{empty?}
  Z -- yes --> X["nothing"]
  Z -- no --> L{"longer than 500?"}
  L -- "yes: 501" --> C["(stderr cut to its last 500 characters): the last 500"]
  L -- no --> K{"already cut?"}
  K -- yes --> CC["(stderr cut to its last n characters): all of it"]
  K -- "no: 500" --> W[": all of it"]
```

**Caption:** A failed command shows at most the last 500 characters of its stderr, and says so whenever any of it is missing.

**Formal spec**

[`process-result-rules.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L23-L25)

```typescript
export function stderrExcerpt(stderr: string, stderrCut: boolean): string {
  // A failed command shows the last 500 characters of its stderr, and says it cut them when the stderr was longer or already cut
  //@ ensures \result === (stderr === "" ? "" : stderr.length > 500 ? " (stderr cut to its last 500 characters): " + stderr.slice(stderr.length - 500, stderr.length) : stderrCut ? " (stderr cut to its last " + stderr.length + " characters): " + stderr : ": " + stderr)
```

**Tests**

<details>
<summary>Scenario: an empty stderr shows nothing.</summary>

```gherkin
@test @proved @spotEmptyStderr
Scenario: an empty stderr shows nothing.
  Given an empty stderr that was cut
  When  the stderr rule shows it
  Then  it shows nothing
```

</details>

<details>
<summary>Scenario: a short stderr shows whole, with no note.</summary>

```gherkin
@test @proved @spotShortStderr
Scenario: a short stderr shows whole, with no note.
  Given the stderr "no such file", not cut
  When  the stderr rule shows it
  Then  it shows ": no such file"
```

</details>

<details>
<summary>Scenario: a short stderr that was already cut says how much it shows.</summary>

```gherkin
@test @proved @spotShortCutStderr
Scenario: a short stderr that was already cut says how much it shows.
  Given the stderr "tail of it", already cut
  When  the stderr rule shows it
  Then  it says it shows its last 10 characters, then "tail of it"
```

</details>

<details>
<summary>Scenario: a stderr of exactly 500 characters shows whole, with no note.</summary>

```gherkin
@test @proved @spotStderr500
Scenario: a stderr of exactly 500 characters shows whole, with no note.
  Given a stderr of exactly 500 characters, not cut
  When  the stderr rule shows it
  Then  it shows all of it, with no note
```

</details>

<details>
<summary>Scenario: a stderr of 501 characters shows its last 500, and says so.</summary>

```gherkin
@test @proved @spotStderr501
Scenario: a stderr of 501 characters shows its last 500, and says so.
  Given a stderr of 501 characters, not cut
  When  the stderr rule shows it
  Then  it says it shows its last 500 characters, then those 500
```

</details>

<details>
<summary>Scenario: long_stderr_whole</summary>

```gherkin
@test @refuted @refuteCutStderrUnmarked
Scenario: long_stderr_whole
  Given the stderr "tail of it", already cut
  When  the stderr rule shows it
  Then  it shows it with no note, which it can't
```

</details>

<details>
<summary>Scenario: the stderr rule reads Node's strings as the inline code did: 499 to 502 units, astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the stderr rule reads Node's strings as the inline code did: 499 to 502 units, astral characters and lone surrogates
  Given stderrs of 0 to 1000 units of ASCII, accented letters, astral characters, lone surrogates and whitespace, cut or not
  When  the stderr rule shows each in Node
  Then  it shows what the inline code showed, and a cut through an astral character keeps its low half
```

</details>

<details>
<summary>Scenario: each rule's contract, read by Node, gives what the rule gives on 120,000 generated values</summary>

```gherkin
@integration @passed
Scenario: each rule's contract, read by Node, gives what the rule gives on 120,000 generated values
  Given 120,000 generated arguments, astral characters and lone surrogates among them
  When  Node reads each rule's contract expression and runs the rule
  Then  the two are equal every time
```

</details>

</details>

<details>
<summary>A command's failure is the first that holds of a start error, a timeout, an exit other than 0 and cut stdout, and there is none only when none holds</summary>

```mermaid
flowchart TD
  R[result] --> E{"start error?"}
  E -- yes --> S["could not start: spawn ENOENT"]
  E -- no --> T{"timed out?"}
  T -- yes --> TO["timed out after 1000 ms, and what it left running"]
  T -- no --> F{"exit other than 0?"}
  F -- yes --> X["exited 2: no such file"]
  F -- no --> C{"stdout cut?"}
  C -- yes --> CU["printed more output than is kept"]
  C -- no --> N["no failure"]
```

**Caption:** The first failure that holds is the one said, and a command has none only when it started, finished, exited 0 and kept all its stdout.

**Formal spec**

[`process-result-rules.ts:38-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L38-L40)

```typescript
export function processFailure(error: string, timedOut: boolean, timeoutText: string, leftRunning: string, failed: boolean, exitText: string, excerpt: string, stdoutCut: boolean): string {
  // A command's failure is the first that holds of a start error, a timeout, an exit other than 0 and cut stdout, and there is none only when none holds
  //@ ensures \result === (error !== "" ? "could not start: " + error : timedOut ? (leftRunning === "" ? "timed out after " + timeoutText + " ms" : "timed out after " + timeoutText + " ms, and " + leftRunning) : failed ? "exited " + exitText + excerpt : stdoutCut ? "printed more output than is kept, so its output was cut short" : "")
```

**Tests**

<details>
<summary>Scenario: a start error wins over everything else.</summary>

```gherkin
@test @proved @spotStartError
Scenario: a start error wins over everything else.
  Given a command that couldn't start (spawn ENOENT), though it also timed out, exited 1 and had its stdout cut
  When  the failure rule says why it failed
  Then  it couldn't start: spawn ENOENT
```

</details>

<details>
<summary>Scenario: a timeout says what it left running.</summary>

```gherkin
@test @proved @spotTimeoutLeftRunning
Scenario: a timeout says what it left running.
  Given a command that timed out after 1000 ms with a process it started still running
  When  the failure rule says why it failed
  Then  it timed out after 1000 ms, and says what still runs
```

</details>

<details>
<summary>Scenario: a nonzero exit shows its code and the stderr's excerpt.</summary>

```gherkin
@test @proved @spotNonzeroExit
Scenario: a nonzero exit shows its code and the stderr's excerpt.
  Given a command that exited 2 with the stderr "no such file"
  When  the failure rule says why it failed
  Then  it exited 2: no such file
```

</details>

<details>
<summary>Scenario: a kill by signal says so.</summary>

```gherkin
@test @proved @spotSignalled
Scenario: a kill by signal says so.
  Given a command a signal ended, with no stderr
  When  the failure rule says why it failed
  Then  it exited by signal
```

</details>

<details>
<summary>Scenario: a clean exit with its stdout cut is a failure.</summary>

```gherkin
@test @proved @spotStdoutCut
Scenario: a clean exit with its stdout cut is a failure.
  Given a command that exited 0 with its stdout cut
  When  the failure rule says why it failed
  Then  it printed more output than is kept
```

</details>

<details>
<summary>Scenario: a clean exit with all output kept is none.</summary>

```gherkin
@test @proved @spotNoFailure
Scenario: a clean exit with all output kept is none.
  Given a command that exited 0 with all its output kept
  When  the failure rule says why it failed
  Then  there is none
```

</details>

<details>
<summary>Scenario: timeout_over_start_error</summary>

```gherkin
@test @refuted @refuteTimeoutFirst
Scenario: timeout_over_start_error
  Given a command that couldn't start and also timed out
  When  the failure rule says why it failed
  Then  it timed out, which it can't be
```

</details>

<details>
<summary>Scenario: clean_exit_with_cut_stdout_passes</summary>

```gherkin
@test @refuted @refuteCutStdoutPasses
Scenario: clean_exit_with_cut_stdout_passes
  Given a command that exited 0 with its stdout cut
  When  the failure rule says why it failed
  Then  there is none, which it can't be
```

</details>

<details>
<summary>Scenario: exit_over_timeout</summary>

```gherkin
@test @refuted @refuteExitOverTimeout
Scenario: exit_over_timeout
  Given a command that timed out and also exited 1
  When  the failure rule says why it failed
  Then  it exited 1, which it can't be
```

</details>

<details>
<summary>Scenario: processFailure and truncationNote give the inline words on 120,000 generated results</summary>

```gherkin
@integration @passed
Scenario: processFailure and truncationNote give the inline words on 120,000 generated results
  Given the earlier inline truncationNote and processFailure, transcribed
  When  they and processes.ts's new ones read the same 120,000 generated results and timeouts
  Then  they give the same words for every result
```

</details>

<details>
<summary>Scenario: a command run with no timeout runs until it ends, and an abort still stops it</summary>

```gherkin
@integration @passed
Scenario: a command run with no timeout runs until it ends, and an abort still stops it
  Given a command run with no timeout
  When  it ends
  Then  processFailure finds no failure
```

</details>

</details>

<details>
<summary>The F* escape scan counts a name as an escape hatch exactly when it is one of the escape names</summary>

```mermaid
flowchart LR
  A["line 1: let f () = admit ()"] -->|admit is an escape name| A1["mark admit, line 1, column 11"]
  B["line 2: let admits = 1"] -->|admits isn't one| B1["no mark"]
  C["line 3: let g = Admit"] -->|Admit isn't one| C1["no mark"]
```

**Caption:** In let f () = admit (), the scan marks admit on line 1 at column 11, while admits and Admit, which only look like it, get no mark. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:11-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L11-L13)

```typescript
export function isEscapeName(name: string): boolean {
  // The F* escape scan counts a name as an escape hatch exactly when it is one of the escape names.
  //@ ensures \result <==> (name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic")
```

**Tests**

<details>
<summary>Scenario: admit is an escape name</summary>

```gherkin
@test @proved @spotAdmitIsEscape
Scenario: admit is an escape name
  Given the call isEscapeName("admit")
  When  the rules run it
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a name that only starts like an escape name, or differs in case, isn't one</summary>

```gherkin
@test @proved @spotNearNameIsNoEscape
Scenario: a name that only starts like an escape name, or differs in case, isn't one
  Given the call isEscapeName("admits") || isEscapeName("Admit") || isEscapeName("_admit")
  When  the rules run it
  Then  the result === false
```

</details>

<details>
<summary>Scenario: refuted: near_name_is_escape</summary>

```gherkin
@test @refuted @refuteNearNameIsNoEscape
Scenario: refuted: near_name_is_escape
  Given the call spotNearNameIsNoEscape()
  When  Lean tries to prove the result === true
  Then  the proof fails, so that reading is refuted
```

</details>

<details>
<summary>Scenario: the scan marks what the pinned F* reads as code, and what the earlier regular-expression scan marked on plain text</summary>

```gherkin
@integration @passed
Scenario: the scan marks what the pinned F* reads as code, and what the earlier regular-expression scan marked on plain text
  Given packages/core/src/backends/fstar-kit/fstar-lexer.test.ts
  When  it runs at this commit
  Then  it passes (the real-F* case runs with PDD_KIT_REAL_PAL=1 and the pinned F* on PATH)
```

</details>

</details>

<details>
<summary>The F* escape scan counts a name as setting solver options from inside a module exactly when it is one of the solver override names</summary>

```mermaid
flowchart LR
  A["let _ = z3smtopt #quot;(set-option :x 1)#quot;"] -->|z3smtopt sets solver options| A1["mark z3smtopt: solver options set from inside the module, line 1"]
  B["let _ = set_option"] -->|not an override name| B1["no mark"]
```

**Caption:** z3smtopt is marked as setting solver options from inside the module; set_option, a name close to set_options, is not. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:18-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L18-L20)

```typescript
export function isSolverOverride(name: string): boolean {
  // The F* escape scan counts a name as setting solver options from inside a module exactly when it is one of the solver override names.
  //@ ensures \result <==> (name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options")
```

**Tests**

<details>
<summary>Scenario: z3smtopt sets solver options from inside a module, and set_option doesn't</summary>

```gherkin
@test @proved @spotSolverOverride
Scenario: z3smtopt sets solver options from inside a module, and set_option doesn't
  Given the call [isSolverOverride("z3smtopt"), isSolverOverride("set_option")]
  When  the rules run it
  Then  the result === [true, false]
```

</details>

</details>

<details>
<summary>The F* escape scan marks every option name a pragma's option string holds but the solver tuning options</summary>

```mermaid
flowchart LR
  A["#set-options #quot;--z3rlimit 10 --admit_smt_queries true#quot;"] --> B["--z3rlimit: tunes the solver"]
  A --> C["--admit_smt_queries: admits"]
  B --> B1["no mark"]
  C --> C1["mark option --admit_smt_queries, line 1"]
```

**Caption:** Of the two options this pragma sets, z3rlimit only tunes the solver and is left unmarked, while admit_smt_queries is marked. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:25-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L25-L27)

```typescript
export function isHarmlessOption(option: string): boolean {
  // The F* escape scan marks every option name a pragma's option string holds but the solver tuning options.
  //@ ensures \result <==> (option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries")
```

**Tests**

<details>
<summary>Scenario: z3rlimit only tunes the solver, and admit_smt_queries admits</summary>

```gherkin
@test @proved @spotHarmlessOption
Scenario: z3rlimit only tunes the solver, and admit_smt_queries admits
  Given the call [isHarmlessOption("z3rlimit"), isHarmlessOption("admit_smt_queries")]
  When  the rules run it
  Then  the result === [true, false]
```

</details>

</details>

<details>
<summary>The F* pragma reader reads as an option name the word characters after each -- in a pragma's option string that a word character follows, in order</summary>

```mermaid
flowchart LR
  A["#push-options #quot;---x --a--b#quot;"] -->|each -- followed by a word character| B["x, a, b"]
  B --> C["marks option --x, option --a, option --b, line 1"]
```

**Caption:** The pragma reader reads x, a and b from ---x --a--b, each the word characters after a -- that one follows, and the scan marks each option. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:72-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L72-L76)

```typescript
export function optionNames(text: string): string[] {
  //@ type k nat
  //@ type start nat
  // The F* pragma reader reads as an option name the word characters after each -- in a pragma's option string that a word character follows, in order.
  //@ ensures \result === optionsFrom(text, 0, [], 0, false)
```

[`fstar-scan-rules.ts:60-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L60-L69)

```typescript
export function optionsFrom(text: string, k: number, names: string[], start: number, inWord: boolean): string[] {
  //@ type k nat
  //@ type start nat
  //@ decreases text.length - k
  if (k >= text.length) return inWord ? [...names, text.slice(start, text.length)] : names;
  if (inWord && isWordChar(text.slice(k, k + 1))) return optionsFrom(text, k + 1, names, start, true);
  const read = inWord ? [...names, text.slice(start, k)] : names;
  if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3))) return optionsFrom(text, k + 3, read, k + 2, true);
  return optionsFrom(text, k + 1, read, start, false);
}
```

[`fstar-scan-rules.ts:33-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L33-L37)

```typescript
export function isWordChar(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_");
}
```

**Tests**

<details>
<summary>Scenario: each -- that a word character follows names an option, and a dash or space ends it</summary>

```gherkin
@test @proved @spotOptionNames
Scenario: each -- that a word character follows names an option, and a dash or space ends it
  Given the call optionNames("---x --a--b -- --")
  When  the rules run it
  Then  the result === ["x", "a", "b"]
```

</details>

<details>
<summary>Scenario: an option at the end of the text is read to its end</summary>

```gherkin
@test @proved @spotOptionAtEnd
Scenario: an option at the end of the text is read to its end
  Given the call optionNames(" --lax")
  When  the rules run it
  Then  the result === ["lax"]
```

</details>

<details>
<summary>Scenario: a single dash names no option</summary>

```gherkin
@test @proved @spotSingleDash
Scenario: a single dash names no option
  Given the call optionNames("-x - -y")
  When  the rules run it
  Then  the result.length === 0
```

</details>

<details>
<summary>Scenario: refuted: option_at_end_dropped</summary>

```gherkin
@test @refuted @refuteOptionAtEnd
Scenario: refuted: option_at_end_dropped
  Given the call spotOptionAtEnd()
  When  Lean tries to prove the result.length === 0
  Then  the proof fails, so that reading is refuted
```

</details>

<details>
<summary>Scenario: refuted: single_dash_names_option</summary>

```gherkin
@test @refuted @refuteSingleDash
Scenario: refuted: single_dash_names_option
  Given the call spotSingleDash()
  When  Lean tries to prove the result === ["x"]
  Then  the proof fails, so that reading is refuted
```

</details>

</details>

<details>
<summary>The F* escape scan marks a blanked line that starts with white space and then #lang-, a candidate for a directive a grammar reads as opaque</summary>

```mermaid
flowchart LR
  A["line 1: space, tab, #lang-pulse"] -->|white space before #lang-| A1["mark #lang line with leading spaces, line 1"]
  B["line 2: #lang-pulse"] -->|#lang- at the line start| B1["no mark"]
```

**Caption:** A #lang-pulse line with a space and a tab before it is marked as a line a grammar may read as opaque; the same line at its start is not. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:129-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L129-L131)

```typescript
export function isIndentedLang(line: string): boolean {
  // The F* escape scan marks a blanked line that starts with white space and then #lang-, a candidate for a directive a grammar reads as opaque.
  //@ ensures \result <==> (spacesEnd(line, 0) > 0 && line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 6) === "#lang-")
```

[`fstar-scan-rules.ts:112-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L112-L126)

```typescript
export function leadingSpaces(line: string): number {
  //@ type k nat
  //@ ensures \result === spacesEnd(line, 0)
  //@ ensures \result >= 0
  let k = 0;
  let more = k < line.length && isSpace(line.slice(k, k + 1));
  while (more) {
    //@ invariant spacesEnd(line, k) === spacesEnd(line, 0)
    //@ invariant more <==> k < line.length && isSpace(line.slice(k, k + 1))
    //@ decreases line.length - k
    k = k + 1;
    more = k < line.length && isSpace(line.slice(k, k + 1));
  }
  return k;
}
```

[`fstar-scan-rules.ts:104-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L104-L109)

```typescript
export function spacesEnd(line: string, k: number): number {
  //@ type k nat
  //@ decreases line.length - k
  if (k < line.length && isSpace(line.slice(k, k + 1))) return spacesEnd(line, k + 1);
  return k;
}
```

[`fstar-scan-rules.ts:41-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L41-L45)

```typescript
export function isSpace(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isSpace(c)
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
```

**Tests**

<details>
<summary>Scenario: #lang- after white space is marked, and at the start of the line it isn't</summary>

```gherkin
@test @proved @spotIndentedLang
Scenario: #lang- after white space is marked, and at the start of the line it isn't
  Given the call [isIndentedLang(" \t#lang-pulse"), isIndentedLang("#lang-pulse")]
  When  the rules run it
  Then  the result === [true, false]
```

</details>

<details>
<summary>Scenario: refuted: lang_at_line_start_marked</summary>

```gherkin
@test @refuted @refuteIndentedLang
Scenario: refuted: lang_at_line_start_marked
  Given the call spotIndentedLang()
  When  Lean tries to prove the result === [true, true]
  Then  the proof fails, so that reading is refuted
```

</details>

</details>

<details>
<summary>The F* escape scan marks a blanked line that starts, after any white space, with three backticks, a candidate for a fenced block</summary>

```mermaid
flowchart LR
  A["line 1: #96;#96;#96;pulse"] -->|three backticks first| A1["mark fenced block F* checks as Pulse, line 1"]
  B["line 2: x #96;#96;#96;"] -->|backticks after code| B1["no mark"]
```

**Caption:** A line that opens with three backticks is marked as a fenced block F* checks as Pulse; backticks after other code on a line are not. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:137-139`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L137-L139)

```typescript
export function isFenceLine(line: string): boolean {
  // The F* escape scan marks a blanked line that starts, after any white space, with three backticks, a candidate for a fenced block.
  //@ ensures \result <==> line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 3) === "```"
```

[`fstar-scan-rules.ts:112-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L112-L126)

```typescript
export function leadingSpaces(line: string): number {
  //@ type k nat
  //@ ensures \result === spacesEnd(line, 0)
  //@ ensures \result >= 0
  let k = 0;
  let more = k < line.length && isSpace(line.slice(k, k + 1));
  while (more) {
    //@ invariant spacesEnd(line, k) === spacesEnd(line, 0)
    //@ invariant more <==> k < line.length && isSpace(line.slice(k, k + 1))
    //@ decreases line.length - k
    k = k + 1;
    more = k < line.length && isSpace(line.slice(k, k + 1));
  }
  return k;
}
```

[`fstar-scan-rules.ts:104-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L104-L109)

```typescript
export function spacesEnd(line: string, k: number): number {
  //@ type k nat
  //@ decreases line.length - k
  if (k < line.length && isSpace(line.slice(k, k + 1))) return spacesEnd(line, k + 1);
  return k;
}
```

**Tests**

<details>
<summary>Scenario: three backticks at a line's start or after white space start a fence, and after other text they don't</summary>

```gherkin
@test @proved @spotFenceLine
Scenario: three backticks at a line's start or after white space start a fence, and after other text they don't
  Given the call [isFenceLine("```pulse"), isFenceLine("  ```"), isFenceLine("x ```")]
  When  the rules run it
  Then  the result === [true, true, false]
```

</details>

</details>

<details>
<summary>The F* escape scan marks each line that holds a bidirectional control or a white space character outside ASCII</summary>

```mermaid
flowchart LR
  A["line 1: let a, no-break space, = 1"] -->|U+00A0 is white space outside ASCII| A1["mark hidden or non-ASCII whitespace character, line 1"]
  B["line 2: let b, vertical tab, = 2"] -->|a vertical tab is ASCII| B1["no mark"]
```

**Caption:** A no-break space, white space outside ASCII, marks line 1 as holding a hidden character; the vertical tab on line 2 is ASCII white space and isn't marked. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:145-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L145-L148)

```typescript
export function hasHiddenChar(line: string): boolean {
  //@ type k nat
  // The F* escape scan marks each line that holds a bidirectional control or a white space character outside ASCII.
  //@ ensures \result <==> exists(k: nat, k < line.length && isHiddenChar(line.slice(k, k + 1)))
```

[`fstar-scan-rules.ts:49-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L49-L53)

```typescript
export function isHiddenChar(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isHiddenChar(c)
  return c === "\u061c" || c === "\u200e" || c === "\u200f" || (c.length === 1 && c >= "\u202a" && c <= "\u202e") || (c.length === 1 && c >= "\u2066" && c <= "\u2069") || c === "\u0085" || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
```

**Tests**

<details>
<summary>Scenario: a right-to-left override is a hidden character, and a tab isn't</summary>

```gherkin
@test @proved @spotHiddenChar
Scenario: a right-to-left override is a hidden character, and a tab isn't
  Given the call hasHiddenChar("a\u202eb") && !hasHiddenChar("a\tb")
  When  the rules run it
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a no-break space is white space outside ASCII, so it is a hidden character</summary>

```gherkin
@test @proved @spotNoBreakSpaceHidden
Scenario: a no-break space is white space outside ASCII, so it is a hidden character
  Given the call hasHiddenChar("a\u00a0b")
  When  the rules run it
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a vertical tab is white space inside ASCII, so it isn't a hidden character</summary>

```gherkin
@test @proved @spotVerticalTabNotHidden
Scenario: a vertical tab is white space inside ASCII, so it isn't a hidden character
  Given the call hasHiddenChar("a\u000bb")
  When  the rules run it
  Then  the result === false
```

</details>

<details>
<summary>Scenario: refuted: tab_is_hidden</summary>

```gherkin
@test @refuted @refuteHiddenChar
Scenario: refuted: tab_is_hidden
  Given the call spotHiddenChar()
  When  Lean tries to prove the result === false
  Then  the proof fails, so that reading is refuted
```

</details>

<details>
<summary>Scenario: refuted: vertical_tab_hidden</summary>

```gherkin
@test @refuted @refuteVerticalTabNotHidden
Scenario: refuted: vertical_tab_hidden
  Given the call spotVerticalTabNotHidden()
  When  Lean tries to prove the result === true
  Then  the proof fails, so that reading is refuted
```

</details>

</details>

<details>
<summary>The F* escape scan puts a mark on the line one more than the number of the source's line feeds before where the mark starts</summary>

```mermaid
flowchart LR
  A["let a = 1, line feed at 9, let b = admit ()"] -->|admit starts at 18, one line feed before it| B["line 1 + 1 = 2"]
  B --> C["mark admit, line 2, column 8"]
```

**Caption:** admit starts after one line feed, so lineOf puts its mark on line 2, at column 8 of that line. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:167-172`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L167-L172)

```typescript
export function lineOf(feeds: number[], at: number): number {
  //@ requires forall(a: nat, forall(b: nat, a < b && b < feeds.length ==> feeds[a] <= feeds[b]))
  // The F* escape scan puts a mark on the line one more than the number of the source's line feeds before where the mark starts.
  //@ ensures 1 <= \result && \result <= feeds.length + 1
  //@ ensures forall(j: nat, j + 1 < \result ==> feeds[j] < at)
  //@ ensures forall(j: nat, j + 1 >= \result && j < feeds.length ==> feeds[j] >= at)
```

**Tests**

<details>
<summary>Scenario: a position on a line feed is on the line that feed ends, one after it on the next line, and one after the last on the last line</summary>

```gherkin
@test @proved @spotLineOf
Scenario: a position on a line feed is on the line that feed ends, one after it on the next line, and one after the last on the last line
  Given the call [lineOf([3, 7], 3), lineOf([3, 7], 4), lineOf([3, 7], 9)]
  When  the rules run it
  Then  the result === [1, 2, 3]
```

</details>

<details>
<summary>Scenario: with no line feeds, every position is on line 1</summary>

```gherkin
@test @proved @spotLineOfNoFeeds
Scenario: with no line feeds, every position is on line 1
  Given the call lineOf([], 5)
  When  the rules run it
  Then  the result === 1
```

</details>

<details>
<summary>Scenario: refuted: line_feed_on_next_line</summary>

```gherkin
@test @refuted @refuteLineOf
Scenario: refuted: line_feed_on_next_line
  Given the call spotLineOf()
  When  Lean tries to prove the result === [2, 2, 3]
  Then  the proof fails, so that reading is refuted
```

</details>

</details>

<details>
<summary>The F* escape scan leaves out a name right after a dot that comes right after a token other than a capitalized name, a record's field</summary>

```mermaid
flowchart LR
  A["line 1: let f x = x.admit"] -->|a dot right after the name x| A1["a record field, no mark"]
  B["line 2: let g = Prims.admit"] -->|a dot after the capitalized Prims| B1["mark admit, line 2, column 14"]
```

**Caption:** x.admit is a record's field and gets no mark, while Prims.admit names admit in module Prims and is marked on line 2 at column 14. Value domain: numbers are whole numbers within plus or minus 2^53 (positions in a string); strings are proved as code points, and every character the rules compare is in the BMP, so UTF-16 code units give the same answers; fstar-scan-rules.test.ts holds optionNames, isIndentedLang, isFenceLine and hasHiddenChar to the code before on lone surrogates and split astral characters, isSpace to JavaScript's \s on every UTF-16 unit, and lineOf to a count of line feeds. The committed test: [`fstar-scan-rules.test.ts:1-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.test.ts#L1-L162).

**Formal spec**

[`fstar-scan-rules.ts:196-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-scan-rules.ts#L196-L198)

```typescript
export function isFieldName(dot: string, touchesName: boolean, touchesBefore: boolean, beforeCapitalized: boolean): boolean {
  // The F* escape scan leaves out a name right after a dot that comes right after a token other than a capitalized name, a record's field.
  //@ ensures \result <==> (dot === "." && touchesName && touchesBefore && !beforeCapitalized)
```

**Tests**

<details>
<summary>Scenario: a name after a dot after a lowercase name or a bracket is a field, and after a capitalized name or a space it isn't</summary>

```gherkin
@test @proved @spotFieldName
Scenario: a name after a dot after a lowercase name or a bracket is a field, and after a capitalized name or a space it isn't
  Given the call [isFieldName(".", true, true, false), isFieldName(".", true, true, true), isFieldName(".", true, false, false), isFieldName(".(", true, true, false), isFieldName(".", false, true, false)]
  When  the rules run it
  Then  the result === [true, false, false, false, false]
```

</details>

<details>
<summary>Scenario: refuted: capitalized_name_is_field</summary>

```gherkin
@test @refuted @refuteFieldName
Scenario: refuted: capitalized_name_is_field
  Given the call spotFieldName()
  When  Lean tries to prove the result === [true, true, false, false, false]
  Then  the proof fails, so that reading is refuted
```

</details>

</details>

<details>
<summary>The F* lexer rule marks the text a token at a time from its start, taking F*'s longest match each time, as the recursive reader does</summary>

```mermaid
flowchart LR
  T["x.(*y"] --> A["at 0: x, a name"]
  A --> B["at 1: .( beats (*, the longest match"]
  B --> C["at 3: *, an operator"]
  C --> D["at 4: y, a name"]
  D --> M["marks i c - o i"]
```

**Caption:** fstarMarks takes F*'s longest token at each offset: in x.(*y it reads x, then the operator .( rather than a comment opener, then * and y, so the marks are ic-oi and no comment starts. Value domain: the core reads ASCII units, one per UTF-16 unit, so the proof's offsets are the text's; what Unicode puts in the tables is the shell's, trusted. test/fstar-lexer-rules-domain.test.ts holds the lexer to the lexer before the rules on 7,500 generated texts, and checks that blanking keeps every unit's place on 1,000 more. The committed test: [`fstar-lexer-rules-domain.test.ts:1-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/fstar-lexer-rules-domain.test.ts#L1-L53).

**Formal spec**

[`fstar-lexer-rules.ts:1057-1059`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L1057-L1059)

```typescript
export function fstarMarks(units: string, t: Tables): string {
  // The F* lexer rule marks the text a token at a time from its start, taking F*'s longest match each time, as the recursive reader does
  //@ ensures \result === marksFrom(units, t, 0, units.length, false)
```

[`fstar-lexer-rules.ts:1040-1049`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L1040-L1049)

```typescript
export function marksFrom(units: string, t: Tables, at: number, limit: number, pending: boolean): string {
  //@ type at nat
  //@ type limit nat
  //@ ensures \result === marksFrom(units, t, at, limit, pending)
  //@ decreases units.length - at
  if (at >= units.length) return "";
  if (at >= stepRule(units, t, at, limit, pending).next) return "";
  return stepRule(units, t, at, limit, pending).part
    + marksFrom(units, t, stepRule(units, t, at, limit, pending).next, stepRule(units, t, at, limit, pending).limit, stepRule(units, t, at, limit, pending).pending);
}
```

**Tests**

<details>
<summary>Scenario: a comment nested in another closes only where the outer one closes, and the name after it is code</summary>

```gherkin
@test @proved @spotNestedCommentMarks
Scenario: a comment nested in another closes only where the outer one closes, and the name after it is code
  Given the text "(*(**)*)x" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "########i"
```

</details>

<details>
<summary>Scenario: a `(*` inside a string opens no comment: the string's quotes are a token, its body is blanked, and the name after it is code</summary>

```gherkin
@test @proved @spotStringHidesComment
Scenario: a `(*` inside a string opens no comment: the string's quotes are a token, its body is blanked, and the name after it is code
  Given the text "\"a(*\"x" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "s***-i"
```

</details>

<details>
<summary>Scenario: a line comment is blanked up to its line feed, which stays as white space, and the next line is code again</summary>

```gherkin
@test @proved @spotLineCommentKeepsLineFeed
Scenario: a line comment is blanked up to its line feed, which stays as white space, and the next line is code again
  Given the text "x//a\ny" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "i### i"
```

</details>

<details>
<summary>Scenario: `.(*` is the operator `.(` and then `*`, as F* takes the longest token first, so no comment starts there</summary>

```gherkin
@test @proved @spotDotParenIsNoComment
Scenario: `.(*` is the operator `.(` and then `*`, as F* takes the longest token first, so no comment starts there
  Given the text "x.(*y" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "ic-oi"
```

</details>

<details>
<summary>Scenario: a comment F* never closes runs to the end of the text</summary>

```gherkin
@test @proved @spotUnclosedCommentToEnd
Scenario: a comment F* never closes runs to the end of the text
  Given the text "x (* unclosed" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "i ###########"
```

</details>

<details>
<summary>Scenario: a binary number's digits are 0 and 1 alone, so an & after 0b is a token of its own</summary>

```gherkin
@test @proved @spotBinaryDigitsOnly
Scenario: a binary number's digits are 0 and 1 alone, so an & after 0b is a token of its own
  Given the text "0b&" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "c-c"
```

</details>

<details>
<summary>Scenario: a character literal holds a \u escape of four hex digits, and a B after it is part of it</summary>

```gherkin
@test @proved @spotUnicodeEscapeChar
Scenario: a character literal holds a \u escape of four hex digits, and a B after it is part of it
  Given the text "'\\u00e9'B" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "c--------"
```

</details>

<details>
<summary>Scenario: a \u with a character other than a hex digit among its four is no escape, so no character literal starts at its quote</summary>

```gherkin
@test @proved @spotBrokenUnicodeEscapeNoChar
Scenario: a \u with a character other than a hex digit among its four is no escape, so no character literal starts at its quote
  Given the text "'\\u12z4'" and the tables fstar-lexer.ts reads for it
  When  fstarMarks marks it
  Then  the marks are "iai-----"
```

</details>

<details>
<summary>Scenario: refuted: inner close ends comment</summary>

```gherkin
@test @refuted @refuteInnerCloseEndsComment
Scenario: refuted: inner close ends comment
  Given the text "(*(**)*)x"
  When  a proof claims its marks are "######ci"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: string opens comment</summary>

```gherkin
@test @refuted @refuteStringOpensComment
Scenario: refuted: string opens comment
  Given the text "\"a(*\"x"
  When  a proof claims its marks are "s#####"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: line comment eats line feed</summary>

```gherkin
@test @refuted @refuteLineCommentEatsLineFeed
Scenario: refuted: line comment eats line feed
  Given the text "x//a\ny"
  When  a proof claims its marks are "i####i"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: dot paren star is comment</summary>

```gherkin
@test @refuted @refuteDotParenStarIsComment
Scenario: refuted: dot paren star is comment
  Given the text "x.(*y"
  When  a proof claims its marks are "ic###"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: unclosed comment ends at line</summary>

```gherkin
@test @refuted @refuteUnclosedCommentEndsEarly
Scenario: refuted: unclosed comment ends at line
  Given the text "x (* unclosed"
  When  a proof claims its marks are "i ####iiiiiii"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: ampersand is binary digit</summary>

```gherkin
@test @refuted @refuteAmpersandIsBinaryDigit
Scenario: refuted: ampersand is binary digit
  Given the text "0b&"
  When  a proof claims its marks are "c--"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: unicode escape is no char</summary>

```gherkin
@test @refuted @refuteUnicodeEscapeIsNoChar
Scenario: refuted: unicode escape is no char
  Given the text "'\\u00e9'B"
  When  a proof claims its marks are "iai------"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: broken unicode escape is char</summary>

```gherkin
@test @refuted @refuteBrokenUnicodeEscapeIsChar
Scenario: refuted: broken unicode escape is char
  Given the text "'\\u12z4'"
  When  a proof claims its marks are "c-------"
  Then  the claim doesn't prove
```

</details>

</details>

<details>
<summary>The step rule blanks a comment to its close, nested ones included, and a string's body to its closing quote, and marks any other token F* reads as code</summary>

```mermaid
flowchart LR
  A["(*(**)*)x"] -->|"opens at 0, nests at 2, closes at 4 and 6"| A1["######## then x: ########i"]
  B["#quot;a(*#quot;x"] -->|"a string: its body blanked to the closing quote"| B1["s***-i"]
  C["x (* unclosed"] -->|"a comment never closed runs to the end"| C1["i ###########"]
```

**Caption:** The step rule blanks a comment, nested ones included, up to where the outer one closes, and a string's body up to its closing quote, so the (* inside the string opens nothing; # and * mark blanked units, letters mark tokens F* reads as code. Value domain: the core reads ASCII units, one per UTF-16 unit, so the proof's offsets are the text's; what Unicode puts in the tables is the shell's, trusted. test/fstar-lexer-rules-domain.test.ts holds the lexer to the lexer before the rules on 7,500 generated texts, and checks that blanking keeps every unit's place on 1,000 more. The committed test: [`fstar-lexer-rules-domain.test.ts:1-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/fstar-lexer-rules-domain.test.ts#L1-L53).

**Formal spec**

[`fstar-lexer-rules.ts:1011-1036`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L1011-L1036)

```typescript
function step(units: string, t: Tables, at: number, limit: number, pending: boolean): Step {
  //@ type at nat
  //@ type limit nat
  // The step rule blanks a comment to its close, nested ones included, and a string's body to its closing quote, and marks any other token F* reads as code
  //@ ensures \result === stepRule(units, t, at, limit, pending)
  if (at >= limit) return { next: at + 3, limit: units.length, pending: false, part: "k--" };
  const pick = choose(units, t, limit, at, scans(units, t, limit, at));
  const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
  if (pick.rule === R_COMMENT) {
    const close = commentEnd(units, t, limit, tokenEnd);
    return { next: close, limit: limit, pending: pending, part: fill("#", at, close) };
  }
  let stop: Offset = tokenEnd;
  if (pick.rule === R_OPERATOR || pick.rule === R_KEYWORD) {
    stop = cut(units, at, tokenEnd);
  } else if (pick.rule === R_GREATER) {
    stop = cut(units, at + 1, tokenEnd);
  }
  if (pick.rule === R_LINE_COMMENT || at === stop) {
    const lineEnd = run(units, t, limit, at, K_LINE);
    const line = at < lineEnd ? lineEnd : at + 1;
    return { next: line, limit: limit, pending: pending, part: fill("#", at, line) };
  }
  if (pick.rule === R_BLOCK) return { next: tokenEnd, limit: closeFrom(units, tokenEnd), pending: false, part: "k" + fill("-", at + 1, tokenEnd) };
  return tokenSteps(units, t, limit, at, stop, pick.rule, pending, tokenEnd);
}
```

[`fstar-lexer-rules.ts:973-991`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L973-L991)

```typescript
function stepRule(units: string, t: Tables, at: number, limit: number, pending: boolean): Step {
  //@ type at nat
  //@ type limit nat
  //@ ensures \result === stepRule(units, t, at, limit, pending)
  if (at >= limit) return { next: at + 3, limit: units.length, pending: false, part: "k--" };
  const pick = choose(units, t, limit, at, scansRule(units, t, limit, at));
  const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
  if (pick.rule === R_COMMENT) {
    const close = commentRule(units, t, limit, tokenEnd, 1);
    return { next: close, limit: limit, pending: pending, part: fillRule("#", at, close) };
  }
  const stop = pick.rule === R_OPERATOR || pick.rule === R_KEYWORD ? cutRule(units, at, tokenEnd) : pick.rule === R_GREATER ? cutRule(units, at + 1, tokenEnd) : tokenEnd;
  if (pick.rule === R_LINE_COMMENT || at === stop) {
    const line = at < runRule(units, t, limit, at, K_LINE) ? runRule(units, t, limit, at, K_LINE) : at + 1;
    return { next: line, limit: limit, pending: pending, part: fillRule("#", at, line) };
  }
  if (pick.rule === R_BLOCK) return { next: tokenEnd, limit: closeRule(units, tokenEnd), pending: false, part: "k" + fillRule("-", at + 1, tokenEnd) };
  return tokenStep(units, limit, at, stop, pick.rule, pending, pick.rule === R_STRING ? bodyRule(units, t, limit, tokenEnd) : tokenEnd);
}
```

[`fstar-lexer-rules.ts:317-329`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L317-L329)

```typescript
function commentRule(units: string, t: Tables, limit: number, at: number, depth: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ type depth nat
  //@ ensures \result === commentRule(units, t, limit, at, depth)
  //@ decreases limit - at
  if (at >= limit || depth === 0) return at;
  if (unitIn(units, limit, at) === "(" && unitIn(units, limit, at + 1) === "*") return commentRule(units, t, limit, at + 2, depth + 1);
  if (at < newlineEnd(units, t, limit, at)) return commentRule(units, t, limit, newlineEnd(units, t, limit, at), depth);
  if (unitIn(units, limit, at) === "*" && unitIn(units, limit, at + 1) === ")") return commentRule(units, t, limit, at + 2, depth - 1);
  if (wideIn(t, limit, at)) return commentRule(units, t, limit, at + 2, depth);
  return commentRule(units, t, limit, at + 1, depth);
}
```

[`fstar-lexer-rules.ts:360-371`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer-rules.ts#L360-L371)

```typescript
function bodyRule(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === bodyRule(units, t, limit, at)
  //@ decreases limit - at
  if (at >= limit || unitIn(units, limit, at) === "\"") return at;
  if (unitIn(units, limit, at) === "\\" && at + 1 < newlineEnd(units, t, limit, at + 1)) return bodyRule(units, t, limit, newlineEnd(units, t, limit, at + 1));
  if (at < escapeEnd(units, limit, at)) return bodyRule(units, t, limit, escapeEnd(units, limit, at));
  if (at < newlineEnd(units, t, limit, at)) return bodyRule(units, t, limit, newlineEnd(units, t, limit, at));
  if (wideIn(t, limit, at)) return bodyRule(units, t, limit, at + 2);
  return bodyRule(units, t, limit, at + 1);
}
```

**Tests**

<details>
<summary>Scenario: the lexer reads every text as the lexer before fstar-lexer-rules.ts did: the same blanked text, tokens and pragmas</summary>

```gherkin
@integration @passed
Scenario: the lexer reads every text as the lexer before fstar-lexer-rules.ts did: the same blanked text, tokens and pragmas
  Given 7,500 texts generated from pieces of F* and Pulse text, from two fixed seeds
  When  lex reads each, through fstar-lexer-rules.ts, and the lexer before it reads each too
  Then  both give the same blanked text, tokens and pragmas
```

</details>

</details>

<details>
<summary>The link rule reads EEXIST as a taken name, six codes as a volume without hard links, and any other code, unknown ones and none included, as an error to rethrow</summary>

```mermaid
flowchart LR
    l["link(staged, path) fails"] --> r{"linkFailure(code)"}
    r -- "EEXIST" --> t["fails: something already has its name"]
    r -- "EPERM, ENOTSUP, EOPNOTSUPP, ENOSYS, EXDEV, EISDIR" --> u["fails: its volume must support hard links (code)"]
    r -- "EACCES, ENOSPC, EROFS, unknown, none" --> o["fails: the error rethrown"]
```

**Caption:** Every answer fails the call, so no code, a permission or space error included, ever leads to writing the file in place.

**Formal spec**

[`new-file-rules.ts:8-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/new-file-rules.ts#L8-L24)

```typescript
/**
 * What a failed hard link's error code says: "taken", "unsupported" or "other". EEXIST is a taken name. Six codes are a
 * volume without hard links ("unsupported"): EPERM (Linux's FAT, vfat and exFAT), ENOTSUP and EOPNOTSUPP (macOS's FAT
 * and exFAT, and a Linux filesystem without links), ENOSYS (no link call at all), EXDEV (`path` on another volume than
 * the folder written in first), and EISDIR, which Node reports for Windows' ERROR_INVALID_FUNCTION on FAT and exFAT.
 * Every other code is "other": a permission error (EACCES), a full volume (ENOSPC), a read-only one (EROFS), a code no
 * one knows yet, or none. The caller rethrows those as they were.
 */
export function linkFailure(code: string): string {
  // The link rule reads EEXIST as a taken name, six codes as a volume without hard links, and any other code, unknown ones and none included, as an error to rethrow
  //@ ensures \result === "taken" <==> code === "EEXIST"
  //@ ensures \result === "unsupported" <==> (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR")
  //@ ensures \result === "taken" || \result === "unsupported" || \result === "other"
  if (code === "EEXIST") return "taken";
  if (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR") return "unsupported";
  return "other";
}
```

**Tests**

<details>
<summary>Scenario: a taken name reads as taken</summary>

```gherkin
@test @proved @spotTakenName
Scenario: a taken name reads as taken
  Given a hard link that failed with "EEXIST"
  When  the link rule reads its code
  Then  it reads it as a taken name ("taken")
```

</details>

<details>
<summary>Scenario: refuted: "EEXIST" read as a volume without hard links</summary>

```gherkin
@test @refuted @refuteTakenName
Scenario: refuted: "EEXIST" read as a volume without hard links
  Given a hard link that failed with "EEXIST"
  When  the link rule reads its code
  Then  it doesn't read it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: Linux's FAT refuses a hard link with EPERM, a volume without them</summary>

```gherkin
@test @proved @spotLinuxFat
Scenario: Linux's FAT refuses a hard link with EPERM, a volume without them
  Given a hard link that failed with "EPERM"
  When  the link rule reads its code
  Then  it reads it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: refuted: "EPERM" read as an error to rethrow</summary>

```gherkin
@test @refuted @refuteLinuxFat
Scenario: refuted: "EPERM" read as an error to rethrow
  Given a hard link that failed with "EPERM"
  When  the link rule reads its code
  Then  it doesn't read it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: macOS's exFAT refuses one with ENOTSUP, a volume without them</summary>

```gherkin
@test @proved @spotMacExfat
Scenario: macOS's exFAT refuses one with ENOTSUP, a volume without them
  Given a hard link that failed with "ENOTSUP"
  When  the link rule reads its code
  Then  it reads it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: refuted: "ENOTSUP" read as an error to rethrow</summary>

```gherkin
@test @refuted @refuteMacExfat
Scenario: refuted: "ENOTSUP" read as an error to rethrow
  Given a hard link that failed with "ENOTSUP"
  When  the link rule reads its code
  Then  it doesn't read it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: EOPNOTSUPP is a volume without them too</summary>

```gherkin
@test @proved @spotOperationNotSupported
Scenario: EOPNOTSUPP is a volume without them too
  Given a hard link that failed with "EOPNOTSUPP"
  When  the link rule reads its code
  Then  it reads it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: ENOSYS, no link call at all, is a volume without them</summary>

```gherkin
@test @proved @spotNoLinkCall
Scenario: ENOSYS, no link call at all, is a volume without them
  Given a hard link that failed with "ENOSYS"
  When  the link rule reads its code
  Then  it reads it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: EXDEV, the name on another volume, is a volume without them</summary>

```gherkin
@test @proved @spotAnotherVolume
Scenario: EXDEV, the name on another volume, is a volume without them
  Given a hard link that failed with "EXDEV"
  When  the link rule reads its code
  Then  it reads it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: Windows' FAT and exFAT refuse one with what Node reports as EISDIR, a volume without them</summary>

```gherkin
@test @proved @spotWindowsFat
Scenario: Windows' FAT and exFAT refuse one with what Node reports as EISDIR, a volume without them
  Given a hard link that failed with "EISDIR"
  When  the link rule reads its code
  Then  it reads it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: refuted: "EISDIR" read as an error to rethrow</summary>

```gherkin
@test @refuted @refuteWindowsFat
Scenario: refuted: "EISDIR" read as an error to rethrow
  Given a hard link that failed with "EISDIR"
  When  the link rule reads its code
  Then  it doesn't read it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: a permission error is rethrown, never read as a volume without hard links</summary>

```gherkin
@test @proved @spotPermissionRethrown
Scenario: a permission error is rethrown, never read as a volume without hard links
  Given a hard link that failed with "EACCES"
  When  the link rule reads its code
  Then  it reads it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: refuted: "EACCES" read as a volume without hard links</summary>

```gherkin
@test @refuted @refutePermissionRethrown
Scenario: refuted: "EACCES" read as a volume without hard links
  Given a hard link that failed with "EACCES"
  When  the link rule reads its code
  Then  it doesn't read it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: a full volume is rethrown, never read as one without hard links</summary>

```gherkin
@test @proved @spotFullVolumeRethrown
Scenario: a full volume is rethrown, never read as one without hard links
  Given a hard link that failed with "ENOSPC"
  When  the link rule reads its code
  Then  it reads it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: refuted: "ENOSPC" read as a volume without hard links</summary>

```gherkin
@test @refuted @refuteFullVolumeRethrown
Scenario: refuted: "ENOSPC" read as a volume without hard links
  Given a hard link that failed with "ENOSPC"
  When  the link rule reads its code
  Then  it doesn't read it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: a read-only volume is rethrown too</summary>

```gherkin
@test @proved @spotReadOnlyRethrown
Scenario: a read-only volume is rethrown too
  Given a hard link that failed with "EROFS"
  When  the link rule reads its code
  Then  it reads it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: a code no one knows is rethrown</summary>

```gherkin
@test @proved @spotUnknownRethrown
Scenario: a code no one knows is rethrown
  Given a hard link that failed with "EWHATEVER"
  When  the link rule reads its code
  Then  it reads it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: refuted: "EWHATEVER" read as a volume without hard links</summary>

```gherkin
@test @refuted @refuteUnknownRethrown
Scenario: refuted: "EWHATEVER" read as a volume without hard links
  Given a hard link that failed with "EWHATEVER"
  When  the link rule reads its code
  Then  it doesn't read it as a volume without hard links ("unsupported")
```

</details>

<details>
<summary>Scenario: an error with no code is rethrown</summary>

```gherkin
@test @proved @spotNoCodeRethrown
Scenario: an error with no code is rethrown
  Given a hard link that failed with no code ("")
  When  the link rule reads its code
  Then  it reads it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: codes are compared exactly: a lowercase eperm is no known code</summary>

```gherkin
@test @proved @spotLowercaseRethrown
Scenario: codes are compared exactly: a lowercase eperm is no known code
  Given a hard link that failed with "eperm"
  When  the link rule reads its code
  Then  it reads it as an error to rethrow ("other")
```

</details>

<details>
<summary>Scenario: each code a volume without hard links gives fails the call naming that volume's need, and writes nothing in place</summary>

```gherkin
@integration @passed
Scenario: each code a volume without hard links gives fails the call naming that volume's need, and writes nothing in place
  Given link failing with each of EPERM, ENOTSUP, EOPNOTSUPP, ENOSYS, EXDEV and EISDIR
  When  writeNewFile writes copy.ts
  Then  it fails with "its volume must support hard links, which pdd-kit makes the file with (<code>)" and the folder is empty
```

</details>

<details>
<summary>Scenario: a permission error, a full or read-only volume, an unknown code, a code in another case and no code are rethrown as they were, and write nothing in place</summary>

```gherkin
@integration @passed
Scenario: a permission error, a full or read-only volume, an unknown code, a code in another case and no code are rethrown as they were, and write nothing in place
  Given link failing with EACCES, ENOSPC, EROFS, EIO, EWHATEVER, eperm, "" or no code
  When  writeNewFile writes copy.ts
  Then  it fails with that same error and the folder is empty
```

</details>

</details>

<details>
<summary>Any listing reads, in order, as each entry the separator ends, every non-empty one a record and every empty one unread, with an entry no separator ends left over.</summary>

```mermaid
flowchart LR
  A["a.c NUL b c.c NUL"] --> RA["records a.c and b c.c; rest empty"]
  B["a.c NUL b"] --> RB["record a.c; rest b, so the listing was cut short: unread"]
  C["a NUL NUL b NUL"] --> RC["records a and b; entry 2 is empty: unread"]
```

**Caption:** Each entry a NUL ends is read as git names it, a space or a line feed in it included. What no NUL ends is left over, so readNulList refuses it as cut short, and an empty entry is unread by its number. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the readers give the same results either way, since every character they look at is one code unit and nothing is compared by case. The callers set LC_ALL=C.

**Formal spec**

[`git-list-entries.ts:38-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/git-list-entries.ts#L38-L43)

```typescript
export function readEntries(text: string, separator: string): Entries {
  //@ type i nat
  // Any listing reads, in order, as each entry the separator ends, every non-empty one a record and every empty one unread, with an entry no separator ends left over.
  //@ ensures \result === entriesFrom(text, separator, 0, "", 0, [], [])
  //@ ensures \result.rest === "" <==> (text === "" || text.slice(text.length - 1, text.length) === separator)
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
```

[`git-list-entries.ts:26-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/git-list-entries.ts#L26-L35)

```typescript
//@ pure
export function entriesFrom(text: string, separator: string, i: number, entry: string, count: number, records: string[], empties: number[]): Entries {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return { records, empties, rest: entry };
  const c = text.slice(i, i + 1);
  if (c !== separator) return entriesFrom(text, separator, i + 1, entry + c, count, records, empties);
  if (entry === "") return entriesFrom(text, separator, i + 1, "", count + 1, records, [...empties, count + 1]);
  return entriesFrom(text, separator, i + 1, "", count + 1, [...records, entry], empties);
}
```

**Tests**

<details>
<summary>Scenario: a listing whose entries each end with the separator reads as those entries, in order, with nothing left over</summary>

```gherkin
@test @proved @spotTwoEntries
Scenario: a listing whose entries each end with the separator reads as those entries, in order, with nothing left over
  When  it runs readEntries("a.c|b c.c|", "|")
  Then  it gives { records: ["a.c", "b c.c"], empties: [], rest: "" }
```

</details>

<details>
<summary>Scenario: an entry no separator ends is left over, never a record</summary>

```gherkin
@test @proved @spotCutShort
Scenario: an entry no separator ends is left over, never a record
  When  it runs readEntries("a.c|b", "|")
  Then  it gives { records: ["a.c"], empties: [], rest: "b" }
```

</details>

<details>
<summary>Scenario: an empty entry is unread by its number, and the records around it keep their order</summary>

```gherkin
@test @proved @spotEmptyEntry
Scenario: an empty entry is unread by its number, and the records around it keep their order
  When  it runs readEntries("a||b|", "|")
  Then  it gives { records: ["a", "b"], empties: [2], rest: "" }
```

</details>

<details>
<summary>Scenario: a name git prints with a line feed in it is one entry, read as git names it</summary>

```gherkin
@test @proved @spotLineFeedName
Scenario: a name git prints with a line feed in it is one entry, read as git names it
  When  it runs readEntries("a\nb.c|", "|")
  Then  it gives { records: ["a\nb.c"], empties: [], rest: "" }
```

</details>

<details>
<summary>Scenario: an empty listing has no entry and nothing left over</summary>

```gherkin
@test @proved @spotEmptyListing
Scenario: an empty listing has no entry and nothing left over
  When  it runs readEntries("", "|")
  Then  it gives { records: [], empties: [], rest: "" }
```

</details>

<details>
<summary>Scenario: a claim that cut short entry read is refused</summary>

```gherkin
@test @refuted @refuteCutShortRead
Scenario: a claim that cut short entry read is refused
  Given the SPOT spotCutShort, proved as written above
  When  a proof claims its records.length is 2
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that cut short listing complete is refused</summary>

```gherkin
@test @refuted @refuteCutShortComplete
Scenario: a claim that cut short listing complete is refused
  Given the SPOT spotCutShort, proved as written above
  When  a proof claims its rest is ""
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that empty entry read is refused</summary>

```gherkin
@test @refuted @refuteEmptyEntryRead
Scenario: a claim that empty entry read is refused
  Given the SPOT spotEmptyEntry, proved as written above
  When  a proof claims its records.length is 3
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that empty entry numbered from zero is refused</summary>

```gherkin
@test @refuted @refuteEmptyEntryFromZero
Scenario: a claim that empty entry numbered from zero is refused
  Given the SPOT spotEmptyEntry, proved as written above
  When  a proof claims its empties[0] is 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that line feed splits name is refused</summary>

```gherkin
@test @refuted @refuteLineFeedSplits
Scenario: a claim that line feed splits name is refused
  Given the SPOT spotLineFeedName, proved as written above
  When  a proof claims its records.length is 2
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: git-list-entries-domain.test.ts: the proved reader, with the NUL as its separator, reads 50,000 generated listings as the split it replaced did</summary>

```gherkin
@integration @passed
Scenario: git-list-entries-domain.test.ts: the proved reader, with the NUL as its separator, reads 50,000 generated listings as the split it replaced did
  Given 50,000 generated listings with NULs, empty entries, line feeds and a missing last NUL
  When  readEntries and the split it replaced read each
  Then  they give the same records, empty entries and rest, and readNulList the same words in the same order
```

</details>

<details>
<summary>Scenario: readers-git-list.test.ts: what git ls-files -z prints for a repository reads whole, a name with a space, a newline and a non-ASCII character included</summary>

```gherkin
@integration @passed
Scenario: readers-git-list.test.ts: what git ls-files -z prints for a repository reads whole, a name with a space, a newline and a non-ASCII character included
  Given a repository with files named with a space, a newline and a non-ASCII character
  When  readNulList reads what git ls-files -z prints
  Then  it reads every name as git wrote it, with nothing unread
```

</details>

</details>

<details>
<summary>Any listing reads, line by line in order, as the version of each line that is a version and a bracketed folder, and every other line that isn't blank, unread.</summary>

```mermaid
flowchart LR
  A["8.0.100 [/usr/share/dotnet/sdk]"] --> RA["record 8.0.100"]
  B["two spaces, then 10.0.100 [/a b/sdk], then CR"] --> RB["record 10.0.100"]
  C["Welcome to .NET!"] --> RC["unread: Welcome to .NET!"]
  D["a blank line"] --> RD["neither"]
```

**Caption:** Each line of dotnet --list-sdks is trimmed: a version and a bracketed folder is a record, a blank line is nothing, and any other line is unread, so a listing that can't be read is told from one that lists no SDK. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the readers give the same results either way, since every character they look at is one code unit and nothing is compared by case. The callers set LC_ALL=C.

**Formal spec**

[`dotnet-sdk-lines.ts:181-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L181-L185)

```typescript
export function readSdkLines(text: string): SdkListing {
  //@ type i nat
  // Any listing reads, line by line in order, as the version of each line that is a version and a bracketed folder, and every other line that isn't blank, unread.
  //@ ensures \result === sdkListingFrom(text, 0, "", { records: [], unread: [] })
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
```

[`dotnet-sdk-lines.ts:167-175`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L167-L175)

```typescript
//@ pure
export function sdkListingFrom(text: string, i: number, line: string, listing: SdkListing): SdkListing {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return withLine(listing, line);
  const c = text.slice(i, i + 1);
  if (c === "\n") return sdkListingFrom(text, i + 1, "", withLine(listing, line));
  return sdkListingFrom(text, i + 1, line + c, listing);
}
```

[`dotnet-sdk-lines.ts:156-161`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L156-L161)

```typescript
//@ pure
export function withLine(listing: SdkListing, line: string): SdkListing {
  if (trimSpec(line) === "") return listing;
  if (sdkVersionSpec(trimSpec(line)) !== "") return { records: [...listing.records, sdkVersionSpec(trimSpec(line))], unread: listing.unread };
  return { records: listing.records, unread: [...listing.unread, trimSpec(line)] };
}
```

**Tests**

<details>
<summary>Scenario: a line `<version> [<folder>]` names its SDK by version</summary>

```gherkin
@test @proved @spotOneSdk
Scenario: a line `<version> [<folder>]` names its SDK by version
  When  it runs readSdkLines("8.0.100 [/usr/share/dotnet/sdk]\n")
  Then  it gives { records: ["8.0.100"], unread: [] }
```

</details>

<details>
<summary>Scenario: Windows line ends and the spaces around a line are no part of it</summary>

```gherkin
@test @proved @spotWindowsLines
Scenario: Windows line ends and the spaces around a line are no part of it
  When  it runs readSdkLines("  8.0.100 [C:\\Program Files\\dotnet\\sdk]\r\n10.0.100 [C:\\x]  \r\n")
  Then  it gives { records: ["8.0.100", "10.0.100"], unread: [] }
```

</details>

<details>
<summary>Scenario: a line that isn't a version and a folder is unread, as trimmed, never read as an SDK</summary>

```gherkin
@test @proved @spotNotAnSdk
Scenario: a line that isn't a version and a folder is unread, as trimmed, never read as an SDK
  When  it runs readSdkLines(" Welcome to .NET! \n")
  Then  it gives { records: [], unread: ["Welcome to .NET!"] }
```

</details>

<details>
<summary>Scenario: blank lines are neither SDKs nor unread</summary>

```gherkin
@test @proved @spotBlankLines
Scenario: blank lines are neither SDKs nor unread
  When  it runs readSdkLines("\n \t\n\n")
  Then  it gives { records: [], unread: [] }
```

</details>

<details>
<summary>Scenario: a claim that banner read as sdk is refused</summary>

```gherkin
@test @refuted @refuteBannerReadAsSdk
Scenario: a claim that banner read as sdk is refused
  Given the SPOT spotNotAnSdk, proved as written above
  When  a proof claims its records.length is 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that blank line unread is refused</summary>

```gherkin
@test @refuted @refuteBlankLineUnread
Scenario: a claim that blank line unread is refused
  Given the SPOT spotBlankLines, proved as written above
  When  a proof claims its unread.length is 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that windows line end kept is refused</summary>

```gherkin
@test @refuted @refuteWindowsLineEndKept
Scenario: a claim that windows line end kept is refused
  Given the SPOT spotWindowsLines, proved as written above
  When  a proof claims its records.length is 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: dotnet-sdk-lines-domain.test.ts: the proved reader reads 60,000 generated listings as the split, trim and regular expression it replaced did</summary>

```gherkin
@integration @passed
Scenario: dotnet-sdk-lines-domain.test.ts: the proved reader reads 60,000 generated listings as the split, trim and regular expression it replaced did
  Given 60,000 generated listings of SDK lines, blank lines, Windows line ends and other text
  When  readSdkLines and the code it replaced read each
  Then  they give the same versions and unread lines, and readDotnetSdks the same words
```

</details>

</details>

<details>
<summary>Any line names a version exactly when it is a run of non-white-space characters, a space, [, at least one character that ends no line, and ], and the version is that run.</summary>

```mermaid
flowchart LR
  A["8.0.100 [/a b/[c]]"] --> RA["8.0.100"]
  B["8.0.100, a tab, [x]"] --> RB["none: the white space must be a space"]
  C["8.0.100 []"] --> RC["none: the folder is empty"]
```

**Caption:** A line names a version only when a run of non-white-space characters is followed by one space, [, at least one character that ends no line, and ] at the line's end. The folder may hold spaces and brackets. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the readers give the same results either way, since every character they look at is one code unit and nothing is compared by case. The callers set LC_ALL=C.

**Formal spec**

[`dotnet-sdk-lines.ts:119-124`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L119-L124)

```typescript
export function sdkVersion(line: string): string {
  //@ type w nat
  //@ type p nat
  //@ type last nat
  // Any line names a version exactly when it is a run of non-white-space characters, a space, [, at least one character that ends no line, and ], and the version is that run.
  //@ ensures \result === sdkVersionSpec(line)
```

[`dotnet-sdk-lines.ts:111-116`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L111-L116)

```typescript
//@ pure
export function sdkVersionSpec(line: string): string {
  const w = firstSpace(line, 0);
  if (w > 0 && w + 3 < line.length && line.slice(w, w + 2) === " [" && line.slice(line.length - 1, line.length) === "]" && noLineEnd(line, w + 2, line.length - 1)) return line.slice(0, w);
  return "";
}
```

[`dotnet-sdk-lines.ts:86-93`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L86-L93)

```typescript
//@ pure
export function firstSpace(line: string, start: number): number {
  //@ type start nat
  //@ type \result nat
  //@ decreases line.length - start
  if (start < line.length && !isTrimSpace(line.slice(start, start + 1))) return firstSpace(line, start + 1);
  return start;
}
```

[`dotnet-sdk-lines.ts:96-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L96-L104)

```typescript
//@ pure
export function noLineEnd(line: string, start: number, end: number): boolean {
  //@ type start nat
  //@ type end nat
  //@ decreases end - start
  if (start >= end) return true;
  if (isLineEnd(line.slice(start, start + 1))) return false;
  return noLineEnd(line, start + 1, end);
}
```

[`dotnet-sdk-lines.ts:21-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L21-L25)

```typescript
export function isLineEnd(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with what `.` matches on every code unit.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}
```

**Tests**

<details>
<summary>Scenario: the white space after the version must be a space</summary>

```gherkin
@test @proved @spotTabBeforeFolder
Scenario: the white space after the version must be a space
  When  it runs sdkVersion("8.0.100\t[x]")
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: the folder holds at least one character</summary>

```gherkin
@test @proved @spotEmptyFolder
Scenario: the folder holds at least one character
  When  it runs sdkVersion("8.0.100 []")
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: the folder may hold spaces and brackets, as long as the line ends with `]`</summary>

```gherkin
@test @proved @spotSpacedFolder
Scenario: the folder may hold spaces and brackets, as long as the line ends with `]`
  When  it runs sdkVersion("8.0.100 [/a b/[c]]")
  Then  it gives "8.0.100"
```

</details>

<details>
<summary>Scenario: a claim that tab before folder read is refused</summary>

```gherkin
@test @refuted @refuteTabBeforeFolderRead
Scenario: a claim that tab before folder read is refused
  Given the SPOT spotTabBeforeFolder, proved as written above
  When  a proof claims it gives "8.0.100"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that empty folder read is refused</summary>

```gherkin
@test @refuted @refuteEmptyFolderRead
Scenario: a claim that empty folder read is refused
  Given the SPOT spotEmptyFolder, proved as written above
  When  a proof claims it gives "8.0.100"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that spaced folder unread is refused</summary>

```gherkin
@test @refuted @refuteSpacedFolderUnread
Scenario: a claim that spaced folder unread is refused
  Given the SPOT spotSpacedFolder, proved as written above
  When  a proof claims it gives ""
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: dotnet-sdk-lines-domain.test.ts: sdkVersion is /^(\S+) \[.+\]$/'s version, and trimmed is trim, on 60,000 generated lines</summary>

```gherkin
@integration @passed
Scenario: dotnet-sdk-lines-domain.test.ts: sdkVersion is /^(\S+) \[.+\]$/'s version, and trimmed is trim, on 60,000 generated lines
  Given 60,000 generated lines
  When  sdkVersion and the regular expression read each
  Then  they give the same version, or none
```

</details>

</details>

<details>
<summary>Any text loses exactly the white space and line ends JavaScript's trim takes off its two ends, and keeps everything between.</summary>

```mermaid
flowchart LR
  A["two spaces, then 8.0.100 [x], then CR"] --> RA["8.0.100 [x]"]
  B["U+00A0, then a b, then U+3000"] --> RB["a b"]
  C["a tab and two spaces"] --> RC["empty"]
```

**Caption:** Exactly the characters JavaScript's trim takes off a text's ends are removed, tabs, line ends, no-break and ideographic spaces among them, and everything between them is kept. Value domain: any text. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the readers give the same results either way, since every character they look at is one code unit and nothing is compared by case. The callers set LC_ALL=C.

**Formal spec**

[`dotnet-sdk-lines.ts:59-63`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L59-L63)

```typescript
export function trimmed(text: string): string {
  //@ type start nat
  //@ type end nat
  // Any text loses exactly the white space and line ends JavaScript's trim takes off its two ends, and keeps everything between.
  //@ ensures \result === trimSpec(text)
```

[`dotnet-sdk-lines.ts:51-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L51-L56)

```typescript
//@ pure
export function trimSpec(text: string): string {
  const start = firstKept(text, 0);
  const stop = lastKept(text, start, text.length);
  return text.slice(start, stop);
}
```

[`dotnet-sdk-lines.ts:28-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L28-L36)

```typescript
//@ pure
export function firstKept(text: string, start: number): number {
  //@ type start nat
  //@ type \result nat
  //@ ensures \result >= 0
  //@ decreases text.length - start
  if (start < text.length && isTrimSpace(text.slice(start, start + 1))) return firstKept(text, start + 1);
  return start;
}
```

[`dotnet-sdk-lines.ts:39-48`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L39-L48)

```typescript
//@ pure
export function lastKept(text: string, start: number, end: number): number {
  //@ type start nat
  //@ type end nat
  //@ type \result nat
  //@ ensures \result >= 0
  //@ decreases end
  if (end > 0 && end > start && isTrimSpace(text.slice(end - 1, end))) return lastKept(text, start, end - 1);
  return end;
}
```

[`dotnet-sdk-lines.ts:14-18`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdk-lines.ts#L14-L18)

```typescript
export function isTrimSpace(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with JavaScript's trim and \s on every code unit.
  //@ ensures \result === isTrimSpace(c)
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
```

**Tests**

<details>
<summary>Scenario: dotnet-sdk-lines-domain.test.ts: trimmed is trim on 60,000 generated lines, and isTrimSpace is what trim takes off and \s matches on every code unit</summary>

```gherkin
@integration @passed
Scenario: dotnet-sdk-lines-domain.test.ts: trimmed is trim on 60,000 generated lines, and isTrimSpace is what trim takes off and \s matches on every code unit
  Given 60,000 generated lines and every UTF-16 code unit
  When  trimmed and isTrimSpace are compared with JavaScript's trim and \s
  Then  they agree on every one
```

</details>

</details>

<details>
<summary>Recording a source adds it at the end only when the ledger doesn't hold it, so each source is recorded once</summary>

```mermaid
flowchart LR
  A["sources: a.ts"] -->|record b.ts| B["sources: a.ts, b.ts"]
  A -->|record a.ts again| C["sources: a.ts"]
  style C fill:#d4edda
```

**Caption:** Recording b.ts adds it at the end; recording a.ts again leaves the ledger as it was (green), so a file named twice is never counted twice. Value domain: names, kinds, keys and lines are strings, read by the proofs as Unicode characters and by Node code unit by code unit; packages/core/test/ledger-record-rules-domain.test.ts reads each contract as JavaScript on lone surrogates, astral characters, the empty string and composed and decomposed accents. The committed test: [`ledger-record-rules-domain.test.ts:1-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/ledger-record-rules-domain.test.ts#L1-L57).

**Formal spec**

[`ledger-record-rules.ts:32-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L32-L39)

```typescript
export function withSource(name: string, ledger: Ledger): Ledger {
  // Recording a source adds it at the end only when the ledger doesn't hold it, so each source is recorded once
  //@ ensures \result.sources.includes(name)
  //@ ensures ledger.sources.includes(name) ==> \result === ledger
  //@ ensures !ledger.sources.includes(name) ==> \result.sources === ledger.sources.concat([name])
  //@ ensures \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  // Note: a ledger whose sources are each recorded once keeps them so.
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < ledger.sources.length ==> ledger.sources[i] !== ledger.sources[j])) ==> forall(i: nat, forall(j: nat, i < j && j < \result.sources.length ==> \result.sources[i] !== \result.sources[j]))
```

**Tests**

<details>
<summary>Scenario: spotNewSourceAdded</summary>

```gherkin
@test @proved @spotNewSourceAdded
Scenario: spotNewSourceAdded
  Given a ledger with sources [a.ts]
  When  the account records the source b.ts
  Then  the ledger holds 2 sources
```

</details>

<details>
<summary>Scenario: spotRepeatedSourceOnce</summary>

```gherkin
@test @proved @spotRepeatedSourceOnce
Scenario: spotRepeatedSourceOnce
  Given a ledger with sources [a.ts]
  When  the account records the source a.ts again
  Then  the ledger holds 1 source
```

</details>

<details>
<summary>Scenario: refuteRepeatedSourceTwice</summary>

```gherkin
@test @refuted @refuteRepeatedSourceTwice
Scenario: refuteRepeatedSourceTwice
  Given a ledger with sources [a.ts]
  When  the account records the source a.ts again
  Then  the ledger holds 2 sources
```

</details>

<details>
<summary>Scenario: withSource keeps each source once, on every string the contracts read, lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: withSource keeps each source once, on every string the contracts read, lone surrogates included
  Given the names '', a.ts, a.ts with a space, an emoji, lone surrogates and both forms of é
  When  each is recorded into ledgers that hold none, some or all of them
  Then  each is recorded once, the rest of the ledger is unchanged, and a duplicate-free list stays so
```

</details>

</details>

<details>
<summary>Recording an obligation adds it with the kind, key and source given, so only evidence of that kind and key covers it, and a refusal exactly when its source wasn't given</summary>

```mermaid
flowchart LR
  A["obligation proof f from a.ts"] -->|a.ts was given| K["obligations + proof f, refusals unchanged"]
  B["obligation proof f from b.ts"] -->|b.ts wasn't given| R["obligations + proof f, refusals + UNKNOWN    b.ts: not a source the account was given"]
  style K fill:#d4edda
  style R fill:#f8d7da
```

**Caption:** An obligation from a.ts, a given source, is added as it is (green); one from b.ts, a source the account wasn't given, is added and refused too (red). Value domain: names, kinds, keys and lines are strings, read by the proofs as Unicode characters and by Node code unit by code unit; packages/core/test/ledger-record-rules-domain.test.ts reads each contract as JavaScript on lone surrogates, astral characters, the empty string and composed and decomposed accents. The committed test: [`ledger-record-rules-domain.test.ts:1-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/ledger-record-rules-domain.test.ts#L1-L57).

**Formal spec**

[`ledger-record-rules.ts:12-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L12-L17)

```typescript
export function withObligation(fact: TrustFact, ledger: Ledger, unknown: string): Ledger {
  // Recording an obligation adds it with the kind, key and source given, so only evidence of that kind and key covers it, and a refusal exactly when its source wasn't given
  //@ ensures \result.obligations === ledger.obligations.concat([fact])
  //@ ensures ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals
  //@ ensures !ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals.concat([unknown])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:50-58`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L50-L58)

```typescript
export function withNothingToCheck(name: string, ledger: Ledger, unknown: string): Ledger {
  // Note: the declaration accounts for the source as ledger-rules' accountedFor reads it, and refuses a source the account wasn't given, as an obligation does.
  //@ ensures \result.empty === ledger.empty.concat([name])
  //@ ensures ledger.sources.includes(name) ==> \result.refusals === ledger.refusals
  //@ ensures !ledger.sources.includes(name) ==> \result.refusals === ledger.refusals.concat([unknown])
  //@ ensures \result.sources === ledger.sources && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
  const refusals = !ledger.sources.includes(name) ? ledger.refusals.concat([unknown]) : ledger.refusals;
  return { sources: ledger.sources, empty: ledger.empty.concat([name]), obligations: ledger.obligations, evidence: ledger.evidence, refusals: refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}
```

**Tests**

<details>
<summary>Scenario: spotObligationAsGiven</summary>

```gherkin
@test @proved @spotObligationAsGiven
Scenario: spotObligationAsGiven
  Given a ledger with sources [a.ts]
  When  the account records the obligation proof f from a.ts
  Then  the ledger holds that one obligation, of kind proof, key f and source a.ts, and no refusal
```

</details>

<details>
<summary>Scenario: spotUnknownSourceRefused</summary>

```gherkin
@test @proved @spotUnknownSourceRefused
Scenario: spotUnknownSourceRefused
  Given a ledger with sources [a.ts]
  When  the account records an obligation from b.ts
  Then  the ledger holds 1 refusal
```

</details>

<details>
<summary>Scenario: refuteUnknownSourceAccepted</summary>

```gherkin
@test @refuted @refuteUnknownSourceAccepted
Scenario: refuteUnknownSourceAccepted
  Given a ledger with sources [a.ts]
  When  the account records an obligation from b.ts
  Then  the ledger holds no refusal
```

</details>

<details>
<summary>Scenario: spotRecordedJustified</summary>

```gherkin
@test @proved @spotRecordedJustified
Scenario: spotRecordedJustified
  Given an empty ledger
  When  the account records the source a.ts, the obligation proof f from it, and evidence proof f
  Then  the ledger is justified
```

</details>

<details>
<summary>Scenario: spotNothingToCheckJustified</summary>

```gherkin
@test @proved @spotNothingToCheckJustified
Scenario: spotNothingToCheckJustified
  Given an empty ledger
  When  the account records the source a.ts and declares it holds nothing to check
  Then  the ledger is justified
```

</details>

<details>
<summary>Scenario: spotNothingToCheckUnknownRefused</summary>

```gherkin
@test @proved @spotNothingToCheckUnknownRefused
Scenario: spotNothingToCheckUnknownRefused
  Given a ledger with sources [a.ts]
  When  the account declares b.ts holds nothing to check
  Then  the ledger holds 1 refusal
```

</details>

</details>

<details>
<summary>Recording evidence adds it with the kind and key given and no source, so it covers only an obligation of that kind and key, whatever source the obligation came from</summary>

```mermaid
flowchart LR
  E["evidence: kind proof, key f, source a.ts, at audit"] -->|recorded| R["evidence: kind proof, key f, no source, at audit"]
  R -->|same kind and key| O["covers the obligation proof f, from any source"]
```

**Caption:** Evidence keeps its kind and key and drops any source, so it covers the obligation proof f whichever source that obligation came from. Value domain: names, kinds, keys and lines are strings, read by the proofs as Unicode characters and by Node code unit by code unit; packages/core/test/ledger-record-rules-domain.test.ts reads each contract as JavaScript on lone surrogates, astral characters, the empty string and composed and decomposed accents. The committed test: [`ledger-record-rules-domain.test.ts:1-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/ledger-record-rules-domain.test.ts#L1-L57).

**Formal spec**

[`ledger-record-rules.ts:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L23-L26)

```typescript
export function withEvidence(fact: TrustFact, ledger: Ledger): Ledger {
  // Recording evidence adds it with the kind and key given and no source, so it covers only an obligation of that kind and key, whatever source the obligation came from
  //@ ensures \result.evidence === ledger.evidence.concat([{ kind: fact.kind, key: fact.key, source: "", where: fact.where }])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
```

**Tests**

<details>
<summary>Scenario: spotEvidenceNamesNoSource</summary>

```gherkin
@test @proved @spotEvidenceNamesNoSource
Scenario: spotEvidenceNamesNoSource
  Given a ledger with sources [a.ts]
  When  the account records evidence proof f, given with the source a.ts
  Then  the ledger holds that evidence, of kind proof and key f, with no source
```

</details>

<details>
<summary>Scenario: refuteEvidenceKeepsSource</summary>

```gherkin
@test @refuted @refuteEvidenceKeepsSource
Scenario: refuteEvidenceKeepsSource
  Given a ledger with sources [a.ts]
  When  the account records evidence proof f, given with the source a.ts
  Then  the evidence keeps the source a.ts
```

</details>

</details>

<details>
<summary>Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one</summary>

```mermaid
flowchart LR
  J["justified: source a.ts, declared empty"] -->|record refusal ESCAPE admit at a.ts:3| N["not justified: 1 refusal"]
  N -->|record refusal ESCAPE sorry at a.ts:4| M["not justified: 2 refusals"]
  style J fill:#d4edda
  style N fill:#f8d7da
  style M fill:#f8d7da
```

**Caption:** A refusal, an unread record or an incomplete read only adds its line: a justified ledger (green) stops being justified, and a later refusal never removes an earlier one (red). Value domain: names, kinds, keys and lines are strings, read by the proofs as Unicode characters and by Node code unit by code unit; packages/core/test/ledger-record-rules-domain.test.ts reads each contract as JavaScript on lone surrogates, astral characters, the empty string and composed and decomposed accents. The committed test: [`ledger-record-rules-domain.test.ts:1-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/ledger-record-rules-domain.test.ts#L1-L57).

**Formal specs**

[`ledger-record-rules.ts:61-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L61-L64)

```typescript
export function withRefusal(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.refusals === ledger.refusals.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:69-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L69-L72)

```typescript
export function withUnread(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.unread === ledger.unread.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.incomplete === ledger.incomplete
```

[`ledger-record-rules.ts:77-80`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-record-rules.ts#L77-L80)

```typescript
export function withIncomplete(line: string, ledger: Ledger): Ledger {
  // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
  //@ ensures \result.incomplete === ledger.incomplete.concat([line])
  //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread
```

**Tests**

<details>
<summary>Scenario: spotRefusalUnjustifies</summary>

```gherkin
@test @proved @spotRefusalUnjustifies
Scenario: spotRefusalUnjustifies
  Given a justified ledger: source a.ts, declared to hold nothing to check
  When  the account records the refusal ESCAPE admit at a.ts:3
  Then  the ledger isn't justified
```

</details>

<details>
<summary>Scenario: spotUnreadUnjustifies</summary>

```gherkin
@test @proved @spotUnreadUnjustifies
Scenario: spotUnreadUnjustifies
  Given a justified ledger: source a.ts, declared to hold nothing to check
  When  the account records an unread tool record
  Then  the ledger isn't justified
```

</details>

<details>
<summary>Scenario: spotIncompleteUnjustifies</summary>

```gherkin
@test @proved @spotIncompleteUnjustifies
Scenario: spotIncompleteUnjustifies
  Given a justified ledger: source a.ts, declared to hold nothing to check
  When  the account records that b.o can't be read
  Then  the ledger isn't justified
```

</details>

<details>
<summary>Scenario: spotRefusalAddsOne</summary>

```gherkin
@test @proved @spotRefusalAddsOne
Scenario: spotRefusalAddsOne
  Given a ledger with the refusal ESCAPE admit at a.ts:3
  When  the account records the refusal ESCAPE sorry at a.ts:4
  Then  the ledger holds 2 refusals
```

</details>

<details>
<summary>Scenario: refuteRefusalKeepsJustified</summary>

```gherkin
@test @refuted @refuteRefusalKeepsJustified
Scenario: refuteRefusalKeepsJustified
  Given a justified ledger: source a.ts, declared to hold nothing to check
  When  the account records a refusal
  Then  the ledger is still justified
```

</details>

<details>
<summary>Scenario: refuteRefusalReplacesEarlier</summary>

```gherkin
@test @refuted @refuteRefusalReplacesEarlier
Scenario: refuteRefusalReplacesEarlier
  Given a ledger with the refusal ESCAPE admit at a.ts:3
  When  the account records the refusal ESCAPE sorry at a.ts:4
  Then  the ledger holds 1 refusal
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
