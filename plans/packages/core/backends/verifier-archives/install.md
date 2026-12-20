Status: draft

# `pdd-kit tool <backend> install` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Installs the backend's pinned tools and reuses usable copies from the tools folder.
- **Entrypoints:**
  - `pdd-kit tool <backend> install` → `verifierInstall`, `isMarkFor`, `writtenMarkPasses`, `entryPath`, `zip64Sizes`, `directoryFits`, `readsWhole`, `linkFits`, `findUnzipLines`, `unzipLine`, `isOneFolder`, `isPortableName`, `glibcAtLeast`, `glibcAllows`, `installRemedy`, `takesArguments`, `unpacks`, `wayStep`, `moveStep`, `matchesPin`: Installs the backend's pinned tools and reuses usable copies from the tools folder.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/verifier-archives/install.md) · [Proof strategy](../../../../../research/packages/core/backends/verifier-archives/install.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/verifier-archives.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md) · [VerifierInstall correspondence](../../../../../research/packages/core/backends/verifier-archives/tool-publication-model.md)

**Conditions and security:** New verifier archives use the pinned public release and verified digests. They require no GitHub sign-in. Offline misses, failed transfers and digest mismatches stop installation. Installation alone does not establish that the backend's ready check passes.

**Boundary case:** Given ATOMIC_OFFLINE=1 on a supported Linux host and PDD_KIT_TOOLS_HOME points to an empty folder, I run pdd-kit tool tla install. The required outcome: the command reports an offline session, exits 1 and downloads no Java or TLC archive.

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool <backend> install` → [`verifierInstall`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verifier-archives.ts#L132), [`isMarkFor`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L67-L69), `writtenMarkPasses`, `entryPath`, `zip64Sizes`, `directoryFits`, `readsWhole`, `linkFits`, `findUnzipLines`, `unzipLine`, `isOneFolder`, `isPortableName`, `glibcAtLeast`, `glibcAllows`, `installRemedy`, `takesArguments`, `unpacks`, `wayStep`, `moveStep`, `matchesPin`

- **Description:** Installs the backend's pinned tools and reuses usable copies from the tools folder.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`tool-mark.ts:67-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L67-L69)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`tool-mark.test.ts:174-179`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.test.ts#L174-L179)

```typescript
//@ requires forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1)))
//@ requires forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1)))
//@ requires id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1)))
// The mark an install writes passes the mark check for the same tool and version
//@ ensures \result === true
export function writtenMarkPasses(tool: string, version: string, id: string): boolean {
```

[`unpack-rules.ts:65-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L65-L71)

```typescript
export function entryPath(name: string): EntryPath {
  //@ type i nat
  // An archive entry's name is accepted only when it is relative and has no backslash and no .. part, and then its path is the name's parts that name something, each a plain name
  //@ ensures \result.ok <==> (name.slice(0, 1) !== "/" && forall(k: nat, k < name.length ==> name.slice(k, k + 1) !== "\\") && forall(k: nat, !isDotDotAt(name, k)))
  //@ ensures \result.ok ==> forall(j: nat, j < \result.parts.length ==> isPlainPart(\result.parts[j]))
  //@ ensures !\result.ok ==> \result.parts.length === 0
  //@ ensures \result.ok ==> \result.parts.length === keptFrom(name, 0, "").length && forall(j: nat, j < \result.parts.length ==> \result.parts[j] === keptFrom(name, 0, "")[j])
```

[`unpack-rules.ts:104-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L104-L111)

```typescript
export function zip64Sizes(fileSize: number, compressedSize: number, offset: number, values: number[]): EntrySizes {
  //@ type next nat
  // Each of an entry's sizes and offset that its directory record leaves to ZIP64 is read from the ZIP64 field in the format's order, and an entry whose field is too short is refused
  //@ ensures \result.ok <==> values.length >= (fileSize === 4294967295 ? 1 : 0) + (compressedSize === 4294967295 ? 1 : 0) + (offset === 4294967295 ? 1 : 0)
  //@ ensures \result.ok ==> (fileSize === 4294967295 ? values.length >= 1 && \result.fileSize === values[0] : \result.fileSize === fileSize)
  //@ ensures \result.ok ==> (compressedSize === 4294967295 ? (fileSize === 4294967295 ? values.length >= 2 && \result.compressedSize === values[1] : values.length >= 1 && \result.compressedSize === values[0]) : \result.compressedSize === compressedSize)
  //@ ensures \result.ok ==> (offset === 4294967295 ? (fileSize === 4294967295 && compressedSize === 4294967295 ? values.length >= 3 && \result.offset === values[2] : (fileSize === 4294967295 || compressedSize === 4294967295 ? values.length >= 2 && \result.offset === values[1] : values.length >= 1 && \result.offset === values[0])) : \result.offset === offset)
  //@ ensures !\result.ok ==> \result.fileSize === 0 && \result.compressedSize === 0 && \result.offset === 0
```

[`unpack-rules.ts:138-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L138-L140)

```typescript
export function directoryFits(directorySize: number, count: number): boolean {
  // A central directory is read only when it is at most 64 MiB and at most what its entries' headers can be, and an entry is read whole only up to 16 MiB, a link's target only up to 65,535 bytes
  //@ ensures \result <==> (directorySize <= 67108864 && directorySize <= count * 196651)
```

[`unpack-rules.ts:145-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L145-L146)

```typescript
export function readsWhole(isLink: boolean, fileSize: number, compressedSize: number): boolean {
  //@ ensures \result <==> (isLink || (fileSize <= 16777216 && compressedSize <= 16777216))
```

[`unpack-rules.ts:151-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L151-L152)

```typescript
export function linkFits(fileSize: number, compressedSize: number): boolean {
  //@ ensures \result <==> (fileSize <= 65535 && compressedSize <= 16777216)
```

[`unzip-rules.ts:10-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unzip-rules.ts#L10-L14)

```typescript
export function findUnzipLines(): string[] {
  // The unzip finder is two sh lines that take the system's unzip from system_program, and look for Windows' tar.exe in System32 only under Git for Windows or MSYS2 when there is none
  //@ ensures \result.length === 2
  //@ ensures \result[0] === "unzip_program=\"$(system_program unzip)\" || unzip_program="
  //@ ensures \result[1] === "unzip_tar=; if [ -z \"$unzip_program\" ]; then case \"$system\" in MINGW* | MSYS*) unzip_tar=\"$(system_run cygpath -u -S)/tar.exe\"; [ -x \"$unzip_tar\" ] || unzip_tar= ;; esac; fi"
```

[`unzip-rules.ts:30-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unzip-rules.ts#L30-L32)

```typescript
export function unzipLine(zip: string, into: string): string {
  // The unzip line is the sh text that runs the unzip the finder found by its path, else Windows' tar.exe by its full path, else exits 1 saying why, with the caller's quoted words as spelled
  //@ ensures \result === "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq " + zip + " -d " + into + "; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p " + into + "; \"$unzip_tar\" -xf \"$(system_run cygpath -w " + zip + ")\" -C \"$(system_run cygpath -w " + into + ")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"
```

[`install-rules.ts:25-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L25-L27)

```typescript
export function isOneFolder(name: string): boolean {
  // The folder rule takes a tool's name or version only when it is lexically one path component: not empty, . or .., and without / or \, so each names one folder under the tools home
  //@ ensures \result <==> (name !== "" && name !== "." && name !== ".." && name.indexOf("/") < 0 && name.indexOf("\\") < 0)
```

[`install-rules.ts:85-87`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L85-L87)

```typescript
export function isPortableName(name: string): boolean {
  // The portable-name rule takes a tool's name or version only when it is lowercase letters, digits, . _ - and +, not empty, doesn't end in ., and isn't a Windows device name with or without an extension
  //@ ensures \result <==> (name.length >= 1 && forall(k: nat, k < name.length ==> isPortableChar(name.slice(k, k + 1))) && name.slice(name.length - 1) !== "." && !isDeviceStem(stemOf(name)))
```

[`install-rules.ts:225-227`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L225-L227)

```typescript
export function glibcAtLeast(version: string, floor: string): boolean {
  // The glibc rule takes a version as at least a floor when the first dot-separated number that differs, a missing one 0, is larger, or none differs, and fails at an unreadable field it reaches first
  //@ ensures \result === atLeastFrom(version, floor, 0)
```

[`install-rules.ts:263-265`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L263-L265)

```typescript
export function glibcAllows(hasHost: boolean, host: string, floors: string[]): boolean {
  // The floor rule installs a Linux build only on a machine with a glibc at least each floor its parts name, and on any Linux when they name none
  //@ ensures \result <==> ((floors.length === 0 || hasHost) && forall(j: nat, j < floors.length ==> atLeastFrom(host, floors[j], 0)))
```

[`install-rules.ts:286-289`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L286-L289)

```typescript
export function installRemedy(tool: string, version: string, hosts: string[], hasRemedy: boolean, remedy: string, windows: boolean): string {
  // The remedy rule names every host the install downloads from and says to allow them, then the tool's own remedy or pdd-setup, and on Windows first says to check the unit on Linux
  //@ ensures !windows ==> \result === "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again."
  //@ ensures windows ==> \result === "This is Windows, and its install ran here as it is: when what it said is " + tool + " " + version + " itself not installing on Windows, check this unit on Linux, such as in WSL. " + "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again."
```

[`artifact-rules.ts:90-92`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L90-L92)

```typescript
export function takesArguments(url: string, sha256: string, into: string, folder: string): boolean {
  // The archive installer takes only an https or file URL, a SHA-256 of 64 lowercase hex digits, a folder, and a path inside it with no drive, backslash, empty part or .. part
  //@ ensures \result <==> (isArchiveUrl(url) && sha256.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(sha256.slice(k, k + 1))) && into.length > 0 && !(isAsciiLetter(into.slice(0, 1)) && into.slice(1, 2) === ":") && forall(k: nat, k < into.length ==> !breaksAt(into, k)) && folder !== "")
```

[`artifact-rules.ts:97-99`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L97-L99)

```typescript
export function unpacks(found: string, pinned: string): boolean {
  // A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link
  //@ ensures \result <==> (pinned.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(pinned.slice(k, k + 1))) && found === pinned)
```

[`artifact-rules.ts:107-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L107-L114)

```typescript
export function wayStep(found: boolean, isLink: boolean, isFolder: boolean, make: boolean): string {
  // A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link
  //@ ensures \result === "a link" <==> (found && isLink)
  // Note: anything else there that isn't a folder stops it too, and is named so.
  //@ ensures \result === "not a folder" <==> (found && !isLink && !isFolder)
  // Note: a missing folder is made only when the caller makes them, and the way goes on only past a folder or a missing one.
  //@ ensures \result === "make" <==> (!found && make)
  //@ ensures \result === "" <==> ((found && !isLink && isFolder) || (!found && !make))
```

[`artifact-rules.ts:126-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L126-L130)

```typescript
export function moveStep(thereFound: boolean, thereIsFolder: boolean, fromIsFolder: boolean): string {
  // Moving an unpacked archive into place moves an entry only to a name nothing holds, merges a folder only into a folder, and stops at anything else there
  //@ ensures \result === "move" <==> !thereFound
  //@ ensures \result === "merge" <==> (thereFound && thereIsFolder && fromIsFolder)
  //@ ensures \result === "clash" <==> (thereFound && !(thereIsFolder && fromIsFolder))
```

[`pinned-download-rules.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L23-L25)

```typescript
export function matchesPin(read: boolean, found: string, pinned: string): boolean {
  // A pinned file counts as installed only when its SHA-256 could be read and equals the pinned one exactly
  //@ ensures \result <==> (read && found === pinned)
```

</details>

### Invariants

<details>
<summary>An offline install that needs an uncached verifier archive exits 1 without downloading it.</summary>

```mermaid
flowchart LR
    before["ATOMIC_OFFLINE=1 on a supported Linux host and PDD_KIT_TOOLS_HOME points to an empty folder"] --> call["I run pdd-kit tool tla install"] --> result["the command reports an offline session, exits 1 and downloads no Java or TLC archive"]
```

**Caption:** An offline install that needs an uncached verifier archive exits 1 without downloading it.

**Tests**

<details>
<summary>Scenario: the command reports an offline session, exits 1 and downloads no Java or TLC archive</summary>

```gherkin
@integration @planned
Scenario: the command reports an offline session, exits 1 and downloads no Java or TLC archive
  Given ATOMIC_OFFLINE=1 on a supported Linux host and PDD_KIT_TOOLS_HOME points to an empty folder
  When I run pdd-kit tool tla install
  Then the command reports an offline session, exits 1 and downloads no Java or TLC archive
```

</details>

</details>

<details>
<summary>The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes</summary>

```mermaid
flowchart LR
    m[".pdd-kit-tool.json"] --> exact{"exactly the line for lemmascript 0.6.6?"}
    exact -- yes --> ours["PDD Kit's install"]
    exact -- "extra key, indented, or id ABC" --> not["not PDD Kit's"]
```

**Caption:** Only the exact line an install writes marks a folder as PDD Kit's; an uppercase id or extra key doesn't. Value domain: No numbers; strings are proved as Unicode characters and tested in Node on UTF-16: the mark text is a file's bytes read as latin1, one code unit below 256 per byte, so no astral character or lone surrogate reaches the rule from a file, and the tool and version are printable ASCII without a quote or backslash, which pinnedToolHome enforces since #74. The committed test: [`tool-mark.test.ts:1-199`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-mark.test.ts#L1-L199).

**Formal spec**

[`tool-mark.ts:67-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L67-L69)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`tool-mark.ts:57-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L57-L59)

```typescript
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
```

[`tool-mark.ts:11-13`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L11-L13)

```typescript
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c >= " " && c <= "~" && c !== "\"" && c !== "\\")
```

[`tool-mark.ts:18-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L18-L20)

```typescript
export function isIdChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c === "-"))
```

**Tests**

<details>
<summary>Scenario: the line an install of tla 1.8 writes under id 4e5f-6a is tla 1.8's mark</summary>

```gherkin
@test @proved @spotAcceptsInstalledLine
Scenario: the line an install of tla 1.8 writes under id 4e5f-6a is tla 1.8's mark
  Given the text {"tool":"tla","version":"1.8","id":"4e5f-6a"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: the installed line is rejected</summary>

```gherkin
@test @refuted @refuteAcceptsInstalledLine
Scenario: refuted: the installed line is rejected
  Given the text {"tool":"tla","version":"1.8","id":"4e5f-6a"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: an id of dashes alone is lowercase hex and dashes, so the line is a mark</summary>

```gherkin
@test @proved @spotAcceptsDashId
Scenario: an id of dashes alone is lowercase hex and dashes, so the line is a mark
  Given the text {"tool":"tla","version":"1.8","id":"-"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: an id of dashes alone is rejected</summary>

```gherkin
@test @refuted @refuteAcceptsDashId
Scenario: refuted: an id of dashes alone is rejected
  Given the text {"tool":"tla","version":"1.8","id":"-"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: an empty id is no install id, so the line is no mark</summary>

```gherkin
@test @proved @spotRejectsEmptyId
Scenario: an empty id is no install id, so the line is no mark
  Given the text {"tool":"tla","version":"1.8","id":""} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an empty id is accepted</summary>

```gherkin
@test @refuted @refuteRejectsEmptyId
Scenario: refuted: an empty id is accepted
  Given the text {"tool":"tla","version":"1.8","id":""} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: uppercase hex is no install id, so the line is no mark</summary>

```gherkin
@test @proved @spotRejectsUppercaseId
Scenario: uppercase hex is no install id, so the line is no mark
  Given the text {"tool":"tla","version":"1.8","id":"4E5F"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an uppercase id is accepted</summary>

```gherkin
@test @refuted @refuteRejectsUppercaseId
Scenario: refuted: an uppercase id is accepted
  Given the text {"tool":"tla","version":"1.8","id":"4E5F"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the same record laid out with a space is no mark</summary>

```gherkin
@test @proved @spotRejectsOtherLayout
Scenario: the same record laid out with a space is no mark
  Given the text {"tool":"tla", "version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: another layout is accepted</summary>

```gherkin
@test @refuted @refuteRejectsOtherLayout
Scenario: refuted: another layout is accepted
  Given the text {"tool":"tla", "version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the line without its newline is no mark</summary>

```gherkin
@test @proved @spotRejectsMissingNewline
Scenario: the line without its newline is no mark
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} with no newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: the line without its newline is accepted</summary>

```gherkin
@test @refuted @refuteRejectsMissingNewline
Scenario: refuted: the line without its newline is accepted
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} with no newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the line with a second newline is no mark</summary>

```gherkin
@test @proved @spotRejectsSecondNewline
Scenario: the line with a second newline is no mark
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and two newlines
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: the line with a second newline is accepted</summary>

```gherkin
@test @refuted @refuteRejectsSecondNewline
Scenario: refuted: the line with a second newline is accepted
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and two newlines
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: tla 1.8's mark is not tla 1.9's</summary>

```gherkin
@test @proved @spotRejectsOtherVersion
Scenario: tla 1.8's mark is not tla 1.9's
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.9
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: tla 1.8's mark is tla 1.9's</summary>

```gherkin
@test @refuted @refuteRejectsOtherVersion
Scenario: refuted: tla 1.8's mark is tla 1.9's
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.9
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: a tool named with a backslash has no mark the check accepts, even its own line</summary>

```gherkin
@test @proved @spotRejectsBackslashName
Scenario: a tool named with a backslash has no mark the check accepts, even its own line
  Given the text {"tool":"a\b","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for the tool a\b at 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: a backslash name's own line is accepted</summary>

```gherkin
@test @refuted @refuteRejectsBackslashName
Scenario: refuted: a backslash name's own line is accepted
  Given the text {"tool":"a\b","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for the tool a\b at 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: a tilde may stand in a tool's name or version</summary>

```gherkin
@test @proved @spotNameCharTilde
Scenario: a tilde may stand in a tool's name or version
  Given the character ~
  When  the name rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a tilde is no name character</summary>

```gherkin
@test @refuted @refuteNameCharTilde
Scenario: refuted: a tilde is no name character
  Given the character ~
  When  the name rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: a double quote may not, since the line writes names as they are</summary>

```gherkin
@test @proved @spotNameCharQuote
Scenario: a double quote may not, since the line writes names as they are
  Given the character "
  When  the name rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: a double quote is a name character</summary>

```gherkin
@test @refuted @refuteNameCharQuote
Scenario: refuted: a double quote is a name character
  Given the character "
  When  the name rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: a dash is an install id's character</summary>

```gherkin
@test @proved @spotIdCharDash
Scenario: a dash is an install id's character
  Given the character -
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a dash is no id character</summary>

```gherkin
@test @refuted @refuteIdCharDash
Scenario: refuted: a dash is no id character
  Given the character -
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: an uppercase A is not</summary>

```gherkin
@test @proved @spotIdCharUppercase
Scenario: an uppercase A is not
  Given the character A
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an uppercase A is an id character</summary>

```gherkin
@test @refuted @refuteIdCharUppercase
Scenario: refuted: an uppercase A is an id character
  Given the character A
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: for a plain tool and version, isMarkFor on the latin1 text decides every mark as the old regex check did</summary>

```gherkin
@integration @passed
Scenario: for a plain tool and version, isMarkFor on the latin1 text decides every mark as the old regex check did
  Given more than 500 texts: the tla 1.8 line with each character dropped, replaced or doubled, and other ids
  When  each is read as UTF-8 and as latin1 bytes
  Then  isMarkFor on the latin1 text agrees with the old regex check every time
```

</details>

<details>
<summary>Scenario: text outside printable ASCII is never a mark, in node as in the proof</summary>

```gherkin
@integration @passed
Scenario: text outside printable ASCII is never a mark, in node as in the proof
  Given names and texts with a non-BMP character, a lone surrogate, é, DEL, a tab or a quote
  When  node runs the rule on them
  Then  none of them is a mark, as the proof says
```

</details>

<details>
<summary>Scenario: a mark holding an astral character or a lone surrogate, as UTF-8, WTF-8 or UTF-16 bytes, is never PDD Kit's: read as latin1, each byte is one code unit below 256</summary>

```gherkin
@integration @passed
Scenario: a mark holding an astral character or a lone surrogate, as UTF-8, WTF-8 or UTF-16 bytes, is never PDD Kit's: read as latin1, each byte is one code unit below 256
  Given the widget 1.2.3 mark line with an astral character, either half of a surrogate pair, or a lone surrogate in its id, its tool name or around it
  When  node runs the rule on each text, and on its UTF-8, UTF-16 and WTF-8 bytes read as latin1, and an install reads each as a folder's mark
  Then  every latin1 reading is one code unit below 256 per byte, the rule refuses every one, and each folder's mark stays as it was
```

</details>

<details>
<summary>Scenario: latin1 reads each byte as the one character of the same code</summary>

```gherkin
@integration @passed
Scenario: latin1 reads each byte as the one character of the same code
  Given the 256 bytes 0 to 255
  When  they are read as latin1
  Then  each is the one character of the same code, and back
```

</details>

<details>
<summary>Scenario: a space may stand in a tool's name or version</summary>

```gherkin
@test @proved @spotNameCharSpace
Scenario: a space may stand in a tool's name or version
  Given the character space
  When  the name rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a space is no name character</summary>

```gherkin
@test @refuted @refuteNameCharSpace
Scenario: refuted: a space is no name character
  Given the character space
  When  the name rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: 0 is an install id's character</summary>

```gherkin
@test @proved @spotIdCharZero
Scenario: 0 is an install id's character
  Given the character 0
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: 0 is no id character</summary>

```gherkin
@test @refuted @refuteIdCharZero
Scenario: refuted: 0 is no id character
  Given the character 0
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: 9 is one too</summary>

```gherkin
@test @proved @spotIdCharNine
Scenario: 9 is one too
  Given the character 9
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: 9 is no id character</summary>

```gherkin
@test @refuted @refuteIdCharNine
Scenario: refuted: 9 is no id character
  Given the character 9
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: verus is a plain name</summary>

```gherkin
@test @proved @spotPlainName
Scenario: verus is a plain name
  Given the name verus
  When  the plain-name check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: verus is not plain</summary>

```gherkin
@test @refuted @refutePlainName
Scenario: refuted: verus is not plain
  Given the name verus
  When  the plain-name check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: a name that starts with a double quote is not</summary>

```gherkin
@test @proved @spotPlainNameQuoteFirst
Scenario: a name that starts with a double quote is not
  Given the name "verus
  When  the plain-name check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: a leading quote is plain</summary>

```gherkin
@test @refuted @refutePlainNameQuoteFirst
Scenario: refuted: a leading quote is plain
  Given the name "verus
  When  the plain-name check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: an empty id is no install id</summary>

```gherkin
@test @proved @spotMarkIdEmpty
Scenario: an empty id is no install id
  Given the id ""
  When  the id check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an empty id is an install id</summary>

```gherkin
@test @refuted @refuteMarkIdEmpty
Scenario: refuted: an empty id is an install id
  Given the id ""
  When  the id check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: one lowercase hex digit is an install id</summary>

```gherkin
@test @proved @spotMarkIdOneChar
Scenario: one lowercase hex digit is an install id
  Given the id a
  When  the id check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a one-character id is no install id</summary>

```gherkin
@test @refuted @refuteMarkIdOneChar
Scenario: refuted: a one-character id is no install id
  Given the id a
  When  the id check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: lowercase hex and dashes make an install id</summary>

```gherkin
@test @proved @spotMarkIdHexAndDashes
Scenario: lowercase hex and dashes make an install id
  Given the id 4e5f-6a
  When  the id check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: hex and dashes make no install id</summary>

```gherkin
@test @refuted @refuteMarkIdHexAndDashes
Scenario: refuted: hex and dashes make no install id
  Given the id 4e5f-6a
  When  the id check reads it
  Then  it rejects it
```

</details>

</details>

<details>
<summary>The mark an install writes passes the mark check for the same tool and version</summary>

```mermaid
flowchart LR
    w["install writes the mark for verus 0.2026.11.29, id 9c-11"] --> c["mark check for verus 0.2026.11.29"] --> yes["accepted"]
```

**Caption:** What an install writes is exactly what the check accepts for the same tool and version. The proof covers a tool and version of printable ASCII without a quote or backslash, and an install id, which every tool PDD Kit installs meets: PDD Kit installs and marks no tool outside that domain, and both readers use the proved check alone. Value domain: No numbers; strings are proved as Unicode characters and tested in Node on UTF-16: the mark text is a file's bytes read as latin1, one code unit below 256 per byte, so no astral character or lone surrogate reaches the rule from a file, and the tool and version are printable ASCII without a quote or backslash, which pinnedToolHome enforces since #74. The committed test: [`tool-mark.test.ts:1-199`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-mark.test.ts#L1-L199).

**Formal specs**

[`tool-mark.test.ts:174-179`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.test.ts#L174-L179)

```typescript
//@ requires forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1)))
//@ requires forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1)))
//@ requires id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1)))
// The mark an install writes passes the mark check for the same tool and version
//@ ensures \result === true
export function writtenMarkPasses(tool: string, version: string, id: string): boolean {
```

[`tool-mark.ts:57-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L57-L59)

```typescript
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
```

[`tool-mark.ts:67-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-mark.ts#L67-L69)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

**Tests**

<details>
<summary>Scenario: a plain tool and version with an install id: the line written passes the check</summary>

```gherkin
@test @proved @writtenMarkPasses
Scenario: a plain tool and version with an install id: the line written passes the check
  Given a tool and version of printable ASCII without a quote or backslash, and an id of lowercase hex and dashes
  When  the mark check reads the line markLine writes for them
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the line an install of tla 1.8 writes under id 4e5f</summary>

```gherkin
@test @proved @spotMarkLine
Scenario: the line an install of tla 1.8 writes under id 4e5f
  Given the tool tla, the version 1.8 and the id 4e5f
  When  markLine writes the line
  Then  it is {"tool":"tla","version":"1.8","id":"4e5f"} and a newline
```

</details>

<details>
<summary>Scenario: refuted: the line has no newline</summary>

```gherkin
@test @refuted @refuteMarkLine
Scenario: refuted: the line has no newline
  Given the tool tla, the version 1.8 and the id 4e5f
  When  markLine writes the line
  Then  it is {"tool":"tla","version":"1.8","id":"4e5f"} with no newline
```

</details>

<details>
<summary>Scenario: every tool pdd-kit marks has a name and version of printable ASCII without a quote or backslash</summary>

```gherkin
@integration @passed
Scenario: every tool pdd-kit marks has a name and version of printable ASCII without a quote or backslash
  Given every pinned tool and every backend source checkout pdd-kit installs
  When  the test reads each one's name and version
  Then  each is printable ASCII without a quote or backslash
```

</details>

<details>
<summary>Scenario: for every tool pdd-kit marks, the mark line is the JSON record of the tool, its version and the id, and a newline</summary>

```gherkin
@integration @passed
Scenario: for every tool pdd-kit marks, the mark line is the JSON record of the tool, its version and the id, and a newline
  Given every tool pdd-kit installs and a random UUID
  When  markLine writes its line
  Then  it equals JSON.stringify's record and a newline, and the check accepts it
```

</details>

<details>
<summary>Scenario: randomUUID gives an install id: lowercase hex and dashes</summary>

```gherkin
@integration @passed
Scenario: randomUUID gives an install id: lowercase hex and dashes
  Given 1000 calls to randomUUID
  When  the id rule reads each
  Then  each is an install id
```

</details>

</details>

<details>
<summary>An install marks a folder it makes, repairs a folder as PDD Kit's only under its mark, and installs and marks nothing for a tool whose name or version is outside the proved names</summary>

```mermaid
flowchart LR
    dir["~/.pdd-kit/tools/verus/1.0"] --> made{"made now, or already marked?"}
    made -- "neither: someone made it" --> keep["left unmarked, contents kept"]
    made -- yes --> mark["marked anew when done"]
```

**Caption:** A tool folder someone made before the install is never marked; an already marked one is repaired and marked anew.

**Tests**

<details>
<summary>Scenario: a tool that isn't in pdd-kit's tools folder is installed into <tools>/<tool>/<version> with a mark naming it, and a later run reuses that copy without installing again</summary>

```gherkin
@integration @passed
Scenario: a tool that isn't in pdd-kit's tools folder is installed into <tools>/<tool>/<version> with a mark naming it, and a later run reuses that copy without installing again
  Given an empty tools folder
  When  pdd-kit installs widget 1.2.3 twice
  Then  its folder holds a mark naming widget, 1.2.3 and a 36-character id, and the second run installs nothing
```

</details>

<details>
<summary>Scenario: an install into a tool's folder that was there already leaves it unmarked, and keeps what was in it</summary>

```gherkin
@integration @passed
Scenario: an install into a tool's folder that was there already leaves it unmarked, and keeps what was in it
  Given widget 1.2.3's folder already holding notes.md and no mark
  When  pdd-kit installs widget 1.2.3 into it
  Then  notes.md is kept and the folder has no mark
```

</details>

<details>
<summary>Scenario: an install marks its folder with the JSON line for a plain version, and repairs a folder under that mark</summary>

```gherkin
@integration @passed
Scenario: an install marks its folder with the JSON line for a plain version, and repairs a folder under that mark
  Given widget at 1.2.3
  When  pdd-kit installs it, then installs it again after its tool file is gone
  Then  the folder holds the JSON line with an install id, and a new id after the repair
```

</details>

<details>
<summary>Scenario: a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there</summary>

```gherkin
@integration @passed
Scenario: a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there
  Given widget at a version holding é and a non-BMP character, a tab, a quote or a backslash
  When  pdd-kit installs it, with no folder and then with a folder holding that version's JSON line as its mark
  Then  the install is refused with nothing installed, no folder is made, and the folder and its mark stay as they were
```

</details>

<details>
<summary>Scenario: a folder that was there before, with a mark laid out otherwise, stays unmarked after an install into it</summary>

```gherkin
@integration @passed
Scenario: a folder that was there before, with a mark laid out otherwise, stays unmarked after an install into it
  Given widget's folder holding the record laid out with a space
  When  pdd-kit installs widget into it
  Then  that file is kept as it was
```

</details>

<details>
<summary>Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks it outside the checkout, and only then moves it into pdd-kit's tools folder, marked as PDD Kit's</summary>

```gherkin
@integration @passed
Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks it outside the checkout, and only then moves it into pdd-kit's tools folder, marked as PDD Kit's
  Given the Verus install script and a local release zip
  When  it installs, repairs, and finds marks pdd-kit's own install wrote and foreign ones
  Then  it marks only folders that are PDD Kit's, under a new id on repair
```

</details>

<details>
<summary>Scenario: the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes</summary>

```gherkin
@integration @passed
Scenario: the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes
  Given marks laid out canonically, indented, nested, inside other text, and with more in them
  When  the Verus install script, the core's install in place and uninstall --purge each read every one
  Then  all three take the same marks as PDD Kit's: only the record an install writes
```

</details>

<details>
<summary>Scenario: a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal</summary>

```gherkin
@integration @passed
Scenario: a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal
  Given folders of verus named with a tab or a quote, and of verus at a version with a tab, each holding JSON.stringify's line as its mark
  When  the core's install in place and uninstall --purge read each
  Then  the install refuses the tool, and uninstall --purge lists none of them for removal
```

</details>

<details>
<summary>Scenario: a repair of PDD Kit's folder while uninstall --purge asks keeps the repaired tool</summary>

```gherkin
@integration @passed
Scenario: a repair of PDD Kit's folder while uninstall --purge asks keeps the repaired tool
  Given a marked tool folder that uninstall --purge has listed
  When  an install repairs it before uninstall goes on
  Then  the repaired tool is kept
```

</details>

</details>

<details>
<summary>A failed install command stops with the tool, its version, the command, its error and the hosts to allow, and a relocatable tool's half-made copy never takes the tool's place</summary>

```mermaid
flowchart LR
    i["install lemmascript 0.6.6 in a staging folder"] --> fail["npm fails: ECONNREFUSED"] --> stop["stop: tool, version, command, error, hosts"]
    fail --> none["staging folder removed; nothing at the tool's place"]
```

**Caption:** A failed command names everything needed to fix it, and a relocatable tool's staging folder never moves into place.

**Tests**

<details>
<summary>Scenario: an install that fails stops with the tool, its version, the command and its error, and the hosts to allow; it leaves no half-made copy to be taken for the tool</summary>

```gherkin
@integration @passed
Scenario: an install that fails stops with the tool, its version, the command and its error, and the hosts to allow; it leaves no half-made copy to be taken for the tool
  Given an install whose command fails
  When  a tool needs that tool
  Then  it stops with the tool, version, command, error and hosts
  And   no folder is left at the tool's place
```

</details>

</details>

<details>
<summary>An archive entry's name is accepted only when it is relative and has no backslash and no .. part, and then its path is the name's parts that name something, each a plain name</summary>

```mermaid
flowchart LR
  A["lib/krml.h"] -->|kept| A1["lib, krml.h"]
  B["./a//b/."] -->|kept| B1["a, b"]
  C["bin/../../outside"] -->|refused| C1[".. part"]
  D["/etc/passwd"] -->|refused| D1["absolute"]
  E["bin\\..\\x"] -->|refused| E1["backslash"]
```

**Caption:** entryPath keeps lib/krml.h and ./a//b/. as plain parts, and refuses a .. part, an absolute name and a backslash. Value domain: names from Buffer.toString("utf8") are well-formed Unicode, on which Lean's characters and Node's UTF-16 agree on every clause (/, \ and . are one code unit each); numbers are the integers of 16-, 32- and 64-bit fields, as Number reads them. packages/core/test/unpack-rules.test.ts checks the contract on lone surrogates and astral characters, the replaced rule against the proved one on 5,000 drawn names, and the size rules against BigInt at 2^53 ± 1 and 2^64 - 1. The committed test: [`unpack-rules.test.ts:1-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/unpack-rules.test.ts#L1-L86).

**Formal spec**

[`unpack-rules.ts:65-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L65-L71)

```typescript
export function entryPath(name: string): EntryPath {
  //@ type i nat
  // An archive entry's name is accepted only when it is relative and has no backslash and no .. part, and then its path is the name's parts that name something, each a plain name
  //@ ensures \result.ok <==> (name.slice(0, 1) !== "/" && forall(k: nat, k < name.length ==> name.slice(k, k + 1) !== "\\") && forall(k: nat, !isDotDotAt(name, k)))
  //@ ensures \result.ok ==> forall(j: nat, j < \result.parts.length ==> isPlainPart(\result.parts[j]))
  //@ ensures !\result.ok ==> \result.parts.length === 0
  //@ ensures \result.ok ==> \result.parts.length === keptFrom(name, 0, "").length && forall(j: nat, j < \result.parts.length ==> \result.parts[j] === keptFrom(name, 0, "")[j])
```

[`unpack-rules.ts:21-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L21-L27)

```typescript
//@ pure
export function isDotDotAt(name: string, k: number): boolean {
  //@ type k nat
  // Note: a call is the rule itself, which entryPath relies on.
  //@ ensures \result === isDotDotAt(name, k)
  return name.slice(k, k + 2) === ".." && (k === 0 || name.slice(k - 1, k) === "/") && (k + 2 === name.length || name.slice(k + 2, k + 3) === "/");
}
```

[`unpack-rules.ts:40-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L40-L43)

```typescript
//@ pure
export function isPlainPart(part: string): boolean {
  return part !== "" && part !== "." && part !== ".." && lacksFrom(part, "/", 0) && lacksFrom(part, "\\", 0);
}
```

[`unpack-rules.ts:30-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L30-L37)

```typescript
//@ pure
export function lacksFrom(s: string, c: string, k: number): boolean {
  //@ type k nat
  //@ decreases s.length - k
  if (k >= s.length) return true;
  if (s.slice(k, k + 1) === c) return false;
  return lacksFrom(s, c, k + 1);
}
```

[`unpack-rules.ts:50-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L50-L57)

```typescript
//@ pure
export function keptFrom(name: string, k: number, part: string): string[] {
  //@ type k nat
  //@ decreases name.length - k
  if (k >= name.length) return part !== "" && part !== "." && part !== ".." ? [part] : [];
  if (name.slice(k, k + 1) === "/") return (part !== "" && part !== "." && part !== ".." ? [part] : []).concat(keptFrom(name, k + 1, ""));
  return keptFrom(name, k + 1, part + name.slice(k, k + 1));
}
```

[`unpack-rules.spec.lean:68-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.spec.lean#L68-L72)

```lean
theorem plain_of (part : String) (h : (decide ¬part = "" && decide ¬part = "." && decide ¬part = "..") = true)
    (hs : Pure.lacksFrom part "/" 0 = true) (hb : Pure.lacksFrom part "\\" 0 = true) : Pure.isPlainPart part = true := by
  unfold Pure.isPlainPart
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  simp [h.1.1, h.1.2, h.2, hs, hb]
```

[`unpack-rules.spec.lean:56-65`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.spec.lean#L56-L65)

```lean
theorem dotDot_past_end (name : String) (k : Nat) (h : name.length ≤ k) : Pure.isDotDotAt name k = false := by
  have hs : JSString.slice name (↑k) (↑k + 2) = "" := by
    unfold JSString.slice
    have hl : name.toList.length = name.length := String.length_toList
    simp only [show ¬ ((↑k : Int) < 0) by omega, show ¬ ((↑k : Int) + 2 < 0) by omega, ↓reduceIte]
    have e : (min (↑name.length : Int) ↑k).toNat = name.length := by omega
    rw [e, List.drop_eq_nil_of_le (by omega)]
    simp
  unfold Pure.isDotDotAt
  simp [hs]
```

**Tests**

<details>
<summary>Scenario: an entry's path is its parts, in order</summary>

```gherkin
@test @proved @spotPlainName
Scenario: an entry's path is its parts, in order
  Given the entry lib/krml.h
  When  its path is found
  Then  it may be unpacked, at lib then krml.h
```

</details>

<details>
<summary>Scenario: empty and . parts name nothing, so they are dropped</summary>

```gherkin
@test @proved @spotDroppedParts
Scenario: empty and . parts name nothing, so they are dropped
  Given the entry ./a//b/.
  When  its path is found
  Then  it may be unpacked, at a then b
```

</details>

<details>
<summary>Scenario: dots inside a name, or three of them, are no .. part</summary>

```gherkin
@test @proved @spotDotsInNames
Scenario: dots inside a name, or three of them, are no .. part
  Given the entry a..b/..c/...
  When  its path is found
  Then  it may be unpacked, at a..b, ..c then ...
```

</details>

<details>
<summary>Scenario: a .. part is refused, wherever it stands</summary>

```gherkin
@test @proved @spotDotDotRefused
Scenario: a .. part is refused, wherever it stands
  Given the entry bin/../../outside
  When  its path is found
  Then  it is refused, with no parts
```

</details>

<details>
<summary>Scenario: a name that ends with .. is refused</summary>

```gherkin
@test @proved @spotTrailingDotDotRefused
Scenario: a name that ends with .. is refused
  Given the entry bin/..
  When  its path is found
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a name that starts with a .. part is refused</summary>

```gherkin
@test @proved @spotLeadingDotDotRefused
Scenario: a name that starts with a .. part is refused
  Given the entry ../x
  When  its path is found
  Then  it is refused
```

</details>

<details>
<summary>Scenario: an absolute name is refused</summary>

```gherkin
@test @proved @spotAbsoluteRefused
Scenario: an absolute name is refused
  Given the entry /etc/passwd
  When  its path is found
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a backslash is refused, which Windows reads as a separator</summary>

```gherkin
@test @proved @spotBackslashRefused
Scenario: a backslash is refused, which Windows reads as a separator
  Given the entry bin\..\x
  When  its path is found
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a name kept as one part</summary>

```gherkin
@test @refuted @refutePlainNameOnePart
Scenario: a name kept as one part
  Given the entry lib/krml.h
  When  its path is found
  Then  Lean can't prove it has one part
```

</details>

<details>
<summary>Scenario: a . part kept</summary>

```gherkin
@test @refuted @refuteDroppedPartsKept
Scenario: a . part kept
  Given the entry ./a//b/.
  When  its path is found
  Then  Lean can't prove its first part is .
```

</details>

<details>
<summary>Scenario: dots inside names refused</summary>

```gherkin
@test @refuted @refuteDotsInNamesRefused
Scenario: dots inside names refused
  Given the entry a..b/..c/...
  When  its path is found
  Then  Lean can't prove it is refused
```

</details>

<details>
<summary>Scenario: a .. part accepted</summary>

```gherkin
@test @refuted @refuteDotDotAccepted
Scenario: a .. part accepted
  Given the entry bin/../../outside
  When  its path is found
  Then  Lean can't prove it may be unpacked
```

</details>

<details>
<summary>Scenario: a trailing .. accepted</summary>

```gherkin
@test @refuted @refuteTrailingDotDotAccepted
Scenario: a trailing .. accepted
  Given the entry bin/..
  When  its path is found
  Then  Lean can't prove it may be unpacked
```

</details>

<details>
<summary>Scenario: a leading .. accepted</summary>

```gherkin
@test @refuted @refuteLeadingDotDotAccepted
Scenario: a leading .. accepted
  Given the entry ../x
  When  its path is found
  Then  Lean can't prove it may be unpacked
```

</details>

<details>
<summary>Scenario: an absolute name accepted</summary>

```gherkin
@test @refuted @refuteAbsoluteAccepted
Scenario: an absolute name accepted
  Given the entry /etc/passwd
  When  its path is found
  Then  Lean can't prove it may be unpacked
```

</details>

<details>
<summary>Scenario: a backslash accepted</summary>

```gherkin
@test @refuted @refuteBackslashAccepted
Scenario: a backslash accepted
  Given the entry bin\..\x
  When  its path is found
  Then  Lean can't prove it may be unpacked
```

</details>

</details>

<details>
<summary>Each of an entry's sizes and offset that its directory record leaves to ZIP64 is read from the ZIP64 field in the format's order, and an entry whose field is too short is refused</summary>

```mermaid
flowchart LR
  R["size, compressed, offset: 0xffffffff, 10, 0xffffffff"] --> V["ZIP64 field: 7, 9"]
  V --> S["size 7, compressed 10, offset 9"]
```

**Caption:** zip64Sizes gives each field left to ZIP64 the field's next value, in the format's order. Value domain: names from Buffer.toString("utf8") are well-formed Unicode, on which Lean's characters and Node's UTF-16 agree on every clause (/, \ and . are one code unit each); numbers are the integers of 16-, 32- and 64-bit fields, as Number reads them. packages/core/test/unpack-rules.test.ts checks the contract on lone surrogates and astral characters, the replaced rule against the proved one on 5,000 drawn names, and the size rules against BigInt at 2^53 ± 1 and 2^64 - 1. The committed test: [`unpack-rules.test.ts:1-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/unpack-rules.test.ts#L1-L86).

**Formal spec**

[`unpack-rules.ts:104-111`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L104-L111)

```typescript
export function zip64Sizes(fileSize: number, compressedSize: number, offset: number, values: number[]): EntrySizes {
  //@ type next nat
  // Each of an entry's sizes and offset that its directory record leaves to ZIP64 is read from the ZIP64 field in the format's order, and an entry whose field is too short is refused
  //@ ensures \result.ok <==> values.length >= (fileSize === 4294967295 ? 1 : 0) + (compressedSize === 4294967295 ? 1 : 0) + (offset === 4294967295 ? 1 : 0)
  //@ ensures \result.ok ==> (fileSize === 4294967295 ? values.length >= 1 && \result.fileSize === values[0] : \result.fileSize === fileSize)
  //@ ensures \result.ok ==> (compressedSize === 4294967295 ? (fileSize === 4294967295 ? values.length >= 2 && \result.compressedSize === values[1] : values.length >= 1 && \result.compressedSize === values[0]) : \result.compressedSize === compressedSize)
  //@ ensures \result.ok ==> (offset === 4294967295 ? (fileSize === 4294967295 && compressedSize === 4294967295 ? values.length >= 3 && \result.offset === values[2] : (fileSize === 4294967295 || compressedSize === 4294967295 ? values.length >= 2 && \result.offset === values[1] : values.length >= 1 && \result.offset === values[0])) : \result.offset === offset)
  //@ ensures !\result.ok ==> \result.fileSize === 0 && \result.compressedSize === 0 && \result.offset === 0
```

**Tests**

<details>
<summary>Scenario: the size, then the offset, when the compressed size fits its field</summary>

```gherkin
@test @proved @spotZip64SizeThenOffset
Scenario: the size, then the offset, when the compressed size fits its field
  Given a record of size 0xffffffff, compressed size 10 and offset 0xffffffff
  And   a ZIP64 field of 7 then 9
  When  its sizes are read
  Then  the size is 7, the compressed size 10 and the offset 9
```

</details>

<details>
<summary>Scenario: all three left to ZIP64 take its values in the format's order</summary>

```gherkin
@test @proved @spotZip64AllThree
Scenario: all three left to ZIP64 take its values in the format's order
  Given a record of 0xffffffff in all three fields
  And   a ZIP64 field of 1, 2 then 3
  When  its sizes are read
  Then  the size is 1, the compressed size 2 and the offset 3
```

</details>

<details>
<summary>Scenario: when only the compressed size is left to ZIP64, it takes the field's first value</summary>

```gherkin
@test @proved @spotZip64CompressedOnly
Scenario: when only the compressed size is left to ZIP64, it takes the field's first value
  Given a record of size 10, compressed size 0xffffffff and offset 20
  And   a ZIP64 field of 7
  When  its sizes are read
  Then  the size is 10, the compressed size 7 and the offset 20
```

</details>

<details>
<summary>Scenario: a ZIP64 field with too few values is refused</summary>

```gherkin
@test @proved @spotZip64Short
Scenario: a ZIP64 field with too few values is refused
  Given a record of size and compressed size 0xffffffff
  And   a ZIP64 field of 7 alone
  When  its sizes are read
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a record that leaves nothing to ZIP64 keeps its own values</summary>

```gherkin
@test @proved @spotZip64None
Scenario: a record that leaves nothing to ZIP64 keeps its own values
  Given a record of size 4, compressed size 3 and offset 0
  And   no ZIP64 values
  When  its sizes are read
  Then  they are 4, 3 and 0
```

</details>

<details>
<summary>Scenario: the offset read first</summary>

```gherkin
@test @refuted @refuteZip64OffsetFirst
Scenario: the offset read first
  Given a record of size 0xffffffff, compressed size 10 and offset 0xffffffff
  And   a ZIP64 field of 7 then 9
  When  its sizes are read
  Then  Lean can't prove the offset is 7
```

</details>

<details>
<summary>Scenario: the compressed size read first</summary>

```gherkin
@test @refuted @refuteZip64OrderSwapped
Scenario: the compressed size read first
  Given a record of 0xffffffff in all three fields
  And   a ZIP64 field of 1, 2 then 3
  When  its sizes are read
  Then  Lean can't prove the compressed size is 1
```

</details>

<details>
<summary>Scenario: the compressed size kept as its field holds it</summary>

```gherkin
@test @refuted @refuteZip64CompressedKept
Scenario: the compressed size kept as its field holds it
  Given a record of size 10, compressed size 0xffffffff and offset 20
  And   a ZIP64 field of 7
  When  its sizes are read
  Then  Lean can't prove the compressed size is 0xffffffff
```

</details>

<details>
<summary>Scenario: a short field accepted</summary>

```gherkin
@test @refuted @refuteZip64ShortAccepted
Scenario: a short field accepted
  Given a record of size and compressed size 0xffffffff
  And   a ZIP64 field of 7 alone
  When  its sizes are read
  Then  Lean can't prove they are read
```

</details>

<details>
<summary>Scenario: a record without ZIP64 refused</summary>

```gherkin
@test @refuted @refuteZip64NoneRefused
Scenario: a record without ZIP64 refused
  Given a record of size 4, compressed size 3 and offset 0
  When  its sizes are read
  Then  Lean can't prove it is refused
```

</details>

</details>

<details>
<summary>A central directory is read only when it is at most 64 MiB and at most what its entries' headers can be, and an entry is read whole only up to 16 MiB, a link's target only up to 65,535 bytes</summary>

```mermaid
flowchart LR
  D["directory"] -->|"≤ 64 MiB and ≤ count × 196,651"| R["read whole"]
  E["file entry"] -->|"≤ 16 MiB"| W["read whole"]
  E -->|"bigger"| S["streamed"]
  L["link entry"] -->|"≤ 65,535 bytes"| W
```

**Caption:** The size rules read a directory or an entry whole only within the limits, and stream a bigger file. Value domain: names from Buffer.toString("utf8") are well-formed Unicode, on which Lean's characters and Node's UTF-16 agree on every clause (/, \ and . are one code unit each); numbers are the integers of 16-, 32- and 64-bit fields, as Number reads them. packages/core/test/unpack-rules.test.ts checks the contract on lone surrogates and astral characters, the replaced rule against the proved one on 5,000 drawn names, and the size rules against BigInt at 2^53 ± 1 and 2^64 - 1. The committed test: [`unpack-rules.test.ts:1-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/unpack-rules.test.ts#L1-L86).

**Formal specs**

[`unpack-rules.ts:138-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L138-L140)

```typescript
export function directoryFits(directorySize: number, count: number): boolean {
  // A central directory is read only when it is at most 64 MiB and at most what its entries' headers can be, and an entry is read whole only up to 16 MiB, a link's target only up to 65,535 bytes
  //@ ensures \result <==> (directorySize <= 67108864 && directorySize <= count * 196651)
```

[`unpack-rules.ts:145-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L145-L146)

```typescript
export function readsWhole(isLink: boolean, fileSize: number, compressedSize: number): boolean {
  //@ ensures \result <==> (isLink || (fileSize <= 16777216 && compressedSize <= 16777216))
```

[`unpack-rules.ts:151-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/unpack-rules.ts#L151-L152)

```typescript
export function linkFits(fileSize: number, compressedSize: number): boolean {
  //@ ensures \result <==> (fileSize <= 65535 && compressedSize <= 16777216)
```

**Tests**

<details>
<summary>Scenario: one entry's directory may be as long as its header can be</summary>

```gherkin
@test @proved @spotDirectoryOneHeader
Scenario: one entry's directory may be as long as its header can be
  Given a directory of 196,651 bytes for 1 entry
  When  whether it is read is decided
  Then  it is read
```

</details>

<details>
<summary>Scenario: a directory a byte longer than its headers can be is refused</summary>

```gherkin
@test @proved @spotDirectoryOverHeaders
Scenario: a directory a byte longer than its headers can be is refused
  Given a directory of 196,652 bytes for 1 entry
  When  whether it is read is decided
  Then  it is refused
```

</details>

<details>
<summary>Scenario: a directory over 64 MiB is refused</summary>

```gherkin
@test @proved @spotDirectoryOver64MiB
Scenario: a directory over 64 MiB is refused
  Given a directory of 67,108,865 bytes for 1,000 entries
  When  whether it is read is decided
  Then  it is refused
```

</details>

<details>
<summary>Scenario: an entry over 16 MiB streams to its file</summary>

```gherkin
@test @proved @spotBigEntryStreams
Scenario: an entry over 16 MiB streams to its file
  Given a file entry of 16,777,217 bytes
  When  whether it is read whole is decided
  Then  it streams
```

</details>

<details>
<summary>Scenario: an entry stored in over 16 MiB streams too</summary>

```gherkin
@test @proved @spotBigCompressedStreams
Scenario: an entry stored in over 16 MiB streams too
  Given a file entry of 1 byte stored in 16,777,217
  When  whether it is read whole is decided
  Then  it streams
```

</details>

<details>
<summary>Scenario: an entry of 16 MiB exactly is read whole</summary>

```gherkin
@test @proved @spotSixteenMiBReadWhole
Scenario: an entry of 16 MiB exactly is read whole
  Given a file entry of 16,777,216 bytes stored in 16,777,216
  When  whether it is read whole is decided
  Then  it is read whole
```

</details>

<details>
<summary>Scenario: a link is read whole, whatever its sizes say</summary>

```gherkin
@test @proved @spotLinkReadWhole
Scenario: a link is read whole, whatever its sizes say
  Given a link entry of 16,777,217 bytes
  When  whether it is read whole is decided
  Then  it is read whole
```

</details>

<details>
<summary>Scenario: a link's target may be 65,535 bytes, and no more</summary>

```gherkin
@test @proved @spotLinkTooLong
Scenario: a link's target may be 65,535 bytes, and no more
  Given a link entry of 65,536 bytes
  When  whether it fits is decided
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: a link's target of 65,535 bytes, stored in 16 MiB, fits</summary>

```gherkin
@test @proved @spotLinkLongestFits
Scenario: a link's target of 65,535 bytes, stored in 16 MiB, fits
  Given a link entry of 65,535 bytes stored in 16,777,216
  When  whether it fits is decided
  Then  it fits
```

</details>

<details>
<summary>Scenario: a link stored in over 16 MiB is refused, however short its target</summary>

```gherkin
@test @proved @spotLinkStoredTooBig
Scenario: a link stored in over 16 MiB is refused, however short its target
  Given a link entry of 10 bytes stored in 16,777,217
  When  whether it fits is decided
  Then  it doesn't
```

</details>

<details>
<summary>Scenario: a one-header directory refused</summary>

```gherkin
@test @refuted @refuteDirectoryOneHeaderRefused
Scenario: a one-header directory refused
  Given a directory of 196,651 bytes for 1 entry
  When  whether it is read is decided
  Then  Lean can't prove it is refused
```

</details>

<details>
<summary>Scenario: a directory over its headers read</summary>

```gherkin
@test @refuted @refuteDirectoryOverHeadersRead
Scenario: a directory over its headers read
  Given a directory of 196,652 bytes for 1 entry
  When  whether it is read is decided
  Then  Lean can't prove it is read
```

</details>

<details>
<summary>Scenario: a directory over 64 MiB read</summary>

```gherkin
@test @refuted @refuteDirectoryOver64mibRead
Scenario: a directory over 64 MiB read
  Given a directory of 67,108,865 bytes for 1,000 entries
  When  whether it is read is decided
  Then  Lean can't prove it is read
```

</details>

<details>
<summary>Scenario: a big entry read whole</summary>

```gherkin
@test @refuted @refuteBigEntryReadWhole
Scenario: a big entry read whole
  Given a file entry of 16,777,217 bytes
  When  whether it is read whole is decided
  Then  Lean can't prove it is read whole
```

</details>

<details>
<summary>Scenario: an entry stored in over 16 MiB read whole</summary>

```gherkin
@test @refuted @refuteBigCompressedReadWhole
Scenario: an entry stored in over 16 MiB read whole
  Given a file entry of 1 byte stored in 16,777,217
  When  whether it is read whole is decided
  Then  Lean can't prove it is read whole
```

</details>

<details>
<summary>Scenario: an entry of 16 MiB exactly streamed</summary>

```gherkin
@test @refuted @refuteSixteenMibStreamed
Scenario: an entry of 16 MiB exactly streamed
  Given a file entry of 16,777,216 bytes stored in 16,777,216
  When  whether it is read whole is decided
  Then  Lean can't prove it streams
```

</details>

<details>
<summary>Scenario: a link streamed</summary>

```gherkin
@test @refuted @refuteLinkStreamed
Scenario: a link streamed
  Given a link entry of 16,777,217 bytes
  When  whether it is read whole is decided
  Then  Lean can't prove it streams
```

</details>

<details>
<summary>Scenario: a too-long link accepted</summary>

```gherkin
@test @refuted @refuteLinkTooLongAccepted
Scenario: a too-long link accepted
  Given a link entry of 65,536 bytes
  When  whether it fits is decided
  Then  Lean can't prove it fits
```

</details>

<details>
<summary>Scenario: the longest link refused</summary>

```gherkin
@test @refuted @refuteLinkLongestRefused
Scenario: the longest link refused
  Given a link entry of 65,535 bytes stored in 16,777,216
  When  whether it fits is decided
  Then  Lean can't prove it doesn't fit
```

</details>

<details>
<summary>Scenario: a link stored in over 16 MiB accepted</summary>

```gherkin
@test @refuted @refuteLinkStoredTooBigAccepted
Scenario: a link stored in over 16 MiB accepted
  Given a link entry of 10 bytes stored in 16,777,217
  When  whether it fits is decided
  Then  Lean can't prove it fits
```

</details>

</details>

<details>
<summary>The zip unpacker unpacks each entry its rules accept where they put it, and refuses an archive they refuse</summary>

```mermaid
flowchart LR
  A["ZIP64 archive: stored, deflated and zstd entries"] --> U["each file holds its bytes"]
  B["directory said to be 100 MiB"] --> R["refused before it is read"]
  C["link entry stored in 17 MiB"] --> R
```

**Caption:** unzip unpacks a ZIP64 archive's entries byte for byte, and refuses a directory or a link over the rules' limits before reading it.

**Tests**

<details>
<summary>Scenario: an archive written the ZIP64 way unpacks, its counts, sizes and offsets read from its ZIP64 records, and each entry may be stored, deflated or zstd's</summary>

```gherkin
@integration @passed
Scenario: an archive written the ZIP64 way unpacks, its counts, sizes and offsets read from its ZIP64 records, and each entry may be stored, deflated or zstd's
  Given a ZIP64 archive of stored, deflated and zstd entries
  When  unzip unpacks it
  Then  each file holds its bytes
```

</details>

<details>
<summary>Scenario: a central directory over the size pdd-kit reads is refused before anything is allocated for it</summary>

```gherkin
@integration @passed
Scenario: a central directory over the size pdd-kit reads is refused before anything is allocated for it
  Given a ZIP64 archive whose end record says its directory is 100 MiB
  When  unzip unpacks it
  Then  it fails, naming the 196,651 bytes pdd-kit reads
```

</details>

<details>
<summary>Scenario: a link whose entry is bigger than a link's target can be is refused, and nothing is written for it</summary>

```gherkin
@integration @passed
Scenario: a link whose entry is bigger than a link's target can be is refused, and nothing is written for it
  Given a link entry stored in 17 MiB
  When  unzip unpacks it
  Then  it fails, and no link is made
```

</details>

<details>
<summary>Scenario: an entry bigger than is read whole streams to its file, its size and CRC-32 checked as it goes</summary>

```gherkin
@integration @passed
Scenario: an entry bigger than is read whole streams to its file, its size and CRC-32 checked as it goes
  Given a deflated file entry of 17 MiB
  When  unzip unpacks it
  Then  the file holds all of it
```

</details>

</details>

<details>
<summary>The unzip finder is two sh lines that take the system's unzip from system_program, and look for Windows' tar.exe in System32 only under Git for Windows or MSYS2 when there is none</summary>

```mermaid
flowchart LR
  S["the finder's two lines in sh"] --> U{"system_program unzip"}
  U -->|"finds /usr/bin/unzip"| A["unzip_program=/usr/bin/unzip, unzip_tar empty"]
  U -->|"none, $system MINGW64_NT-10.0-26100-x86_64"| T["unzip_tar=/c/Windows/System32/tar.exe, if it runs"]
  U -->|"none, $system Linux-x86_64"| N["both empty"]
```

**Caption:** The finder sets unzip_program to the system's own unzip, such as /usr/bin/unzip. Only when there is none, and only under Git for Windows or MSYS2, does it look for tar.exe in System32; on Linux both stay empty. Value domain: strings. Lean's strings hold every well-formed string; unzip-rules-domain.test.ts checks unzipLine's contract in Node on lone and reversed surrogates, astral characters, both spellings of é, quotes, $, a newline and the empty word. The callers pass only fixed ASCII shell words. The committed test: [`unzip-rules-domain.test.ts:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/unzip-rules-domain.test.ts#L1-L19).

**Formal spec**

[`unzip-rules.ts:10-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unzip-rules.ts#L10-L14)

```typescript
export function findUnzipLines(): string[] {
  // The unzip finder is two sh lines that take the system's unzip from system_program, and look for Windows' tar.exe in System32 only under Git for Windows or MSYS2 when there is none
  //@ ensures \result.length === 2
  //@ ensures \result[0] === "unzip_program=\"$(system_program unzip)\" || unzip_program="
  //@ ensures \result[1] === "unzip_tar=; if [ -z \"$unzip_program\" ]; then case \"$system\" in MINGW* | MSYS*) unzip_tar=\"$(system_run cygpath -u -S)/tar.exe\"; [ -x \"$unzip_tar\" ] || unzip_tar= ;; esac; fi"
```

**Tests**

<details>
<summary>Scenario: the finder is two lines</summary>

```gherkin
@test @proved @spotFinderHasTwoLines
Scenario: the finder is two lines
  Given the finder
  When  its lines are counted
  Then  there are 2
```

</details>

<details>
<summary>Scenario: the finder takes the system's unzip from system_program, and looks for Windows' tar.exe only under Git for Windows or MSYS2 when there is no unzip</summary>

```gherkin
@test @proved @spotFinderLines
Scenario: the finder takes the system's unzip from system_program, and looks for Windows' tar.exe only under Git for Windows or MSYS2 when there is no unzip
  Given the finder
  When  its two lines are read
  Then  the first is unzip_program="$(system_program unzip)" || unzip_program=
  And   the second looks for tar.exe in System32 only in case $system is MINGW* | MSYS* and unzip_program is empty
```

</details>

<details>
<summary>Scenario: the finder being three lines doesn't prove</summary>

```gherkin
@test @refuted @refuteFinderIsThreeLines
Scenario: the finder being three lines doesn't prove
  Given the finder
  When  its lines are counted
  Then  the claim of 3 fails to prove
```

</details>

<details>
<summary>Scenario: the finder taking unzip by command -p -v doesn't prove</summary>

```gherkin
@test @refuted @refuteUnzipFoundByCommandP
Scenario: the finder taking unzip by command -p -v doesn't prove
  Given the finder
  When  its first line is read
  Then  the claim that it is unzip_program="$(command -p -v unzip)" || unzip_program= fails to prove
```

</details>

<details>
<summary>Scenario: a tar.exe fallback on every system doesn't prove</summary>

```gherkin
@test @refuted @refuteTarFallbackOnEverySystem
Scenario: a tar.exe fallback on every system doesn't prove
  Given the finder
  When  its second line is read
  Then  the claim that it looks for tar.exe whatever $system is fails to prove
```

</details>

</details>

<details>
<summary>The unzip line is the sh text that runs the unzip the finder found by its path, else Windows' tar.exe by its full path, else exits 1 saying why, with the caller's quoted words as spelled</summary>

```mermaid
flowchart LR
  L["unzipLine with #quot;$zip#quot; and #quot;$work/.verus#quot;"] --> Q{"which is set?"}
  Q -->|unzip_program| A["$unzip_program -oq #quot;$zip#quot; -d #quot;$work/.verus#quot;"]
  Q -->|unzip_tar| B["mkdir -p #quot;$work/.verus#quot;, then $unzip_tar -xf on the cygpath -w paths"]
  Q -->|neither| C["says why on stderr, exit 1"]
```

**Caption:** With the Verus install's words "$zip" and "$work/.verus", the line runs the unzip the finder found, else tar.exe on the Windows paths cygpath gives, else says why there is no unzip and exits 1. Both words stay exactly as the caller quoted them. Value domain: strings. Lean's strings hold every well-formed string; unzip-rules-domain.test.ts checks unzipLine's contract in Node on lone and reversed surrogates, astral characters, both spellings of é, quotes, $, a newline and the empty word. The callers pass only fixed ASCII shell words. The committed test: [`unzip-rules-domain.test.ts:1-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/unzip-rules-domain.test.ts#L1-L19).

**Formal spec**

[`unzip-rules.ts:30-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unzip-rules.ts#L30-L32)

```typescript
export function unzipLine(zip: string, into: string): string {
  // The unzip line is the sh text that runs the unzip the finder found by its path, else Windows' tar.exe by its full path, else exits 1 saying why, with the caller's quoted words as spelled
  //@ ensures \result === "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq " + zip + " -d " + into + "; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p " + into + "; \"$unzip_tar\" -xf \"$(system_run cygpath -w " + zip + ")\" -C \"$(system_run cygpath -w " + into + ")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"
```

**Tests**

<details>
<summary>Scenario: the line the Verus install runs on its zip, word for word</summary>

```gherkin
@test @proved @spotVerusInstallLine
Scenario: the line the Verus install runs on its zip, word for word
  Given the words "$zip" and "$work/.verus"
  When  the unzip line is made
  Then  it is the exact sh text, with "$zip" and "$work/.verus" at each place
```

</details>

<details>
<summary>Scenario: the line Lean's install runs on its zip, word for word</summary>

```gherkin
@test @proved @spotLeanInstallLine
Scenario: the line Lean's install runs on its zip, word for word
  Given the words "$work/$archive" and "$work/lean"
  When  the unzip line is made
  Then  it is the exact sh text, with "$work/$archive" and "$work/lean" at each place
```

</details>

<details>
<summary>Scenario: swapping the zip and the folder giving the same line doesn't prove</summary>

```gherkin
@test @refuted @refuteZipAndFolderSwap
Scenario: swapping the zip and the folder giving the same line doesn't prove
  Given the words Z and I
  When  the line is made for Z into I, and for I into Z
  Then  the claim that the two lines are the same fails to prove
```

</details>

<details>
<summary>Scenario: an empty unzip line doesn't prove</summary>

```gherkin
@test @refuted @refuteLineIsEmpty
Scenario: an empty unzip line doesn't prove
  Given the words Z and I
  When  the unzip line is made
  Then  the claim of "" fails to prove
```

</details>

</details>

<details>
<summary>The installs unpack a zip with the system's unzip, else Windows' tar.exe, and never write an entry outside the folder</summary>

```mermaid
flowchart LR
  Z1["a good zip"] --> R["the finder and unzip lines, run in sh"]
  Z2["a zip whose entry is ../outside"] --> R
  R --> I["the good entry, inside the folder"]
  R --> O["nothing outside; tar refuses ../outside"]
```

**Caption:** The install tests run the real lines in sh on a good zip and on one whose entry climbs out. The good entry lands inside the folder, nothing lands outside, and tar refuses the climbing entry.

**Tests**

<details>
<summary>Scenario: verus-environment.test.ts: the Verus install unpacks with the system's unzip, else Windows' tar.exe under Git for Windows, else stops; no entry lands outside</summary>

```gherkin
@integration @passed
Scenario: verus-environment.test.ts: the Verus install unpacks with the system's unzip, else Windows' tar.exe under Git for Windows, else stops; no entry lands outside
  Given a good zip and one whose entry climbs out
  When  the Verus install's finder and unzip lines run in sh
  Then  the good entry lands inside, none lands outside, and tar refuses the one that climbs out
```

</details>

<details>
<summary>Scenario: lean-kit-elan.test.ts: setup and CI install the pinned Lean toolchain from its release zip, checked by SHA-256, unpacked by the finder and unzip lines</summary>

```gherkin
@integration @passed
Scenario: lean-kit-elan.test.ts: setup and CI install the pinned Lean toolchain from its release zip, checked by SHA-256, unpacked by the finder and unzip lines
  Given the Lean install script
  When  it is read
  Then  the finder and unzip lines come after the SHA-256 check
```

</details>

<details>
<summary>Scenario: unzip-rules-domain.test.ts: unzipLine keeps its contract in Node on every pair of edge words, lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: unzip-rules-domain.test.ts: unzipLine keeps its contract in Node on every pair of edge words, lone surrogates included
  Given lone and reversed surrogates, astral characters, both spellings of é, quotes, $, a newline and the empty word
  When  unzipLine makes a line of each pair
  Then  each word stands at each place the contract names
```

</details>

</details>

<details>
<summary>The folder rule takes a tool's name or version only when it is lexically one path component: not empty, . or .., and without / or \, so each names one folder under the tools home</summary>

```mermaid
flowchart LR
  A["verus"] -->|one folder| A1["tools home/verus"]
  B["0.2026.11.29.f823b28"] -->|one folder| B1["tools home/verus/0.2026.11.29.f823b28"]
  C["..."] -->|one folder| C1["a name of three dots"]
  D[".."] -->|refused| D1["the folder above"]
  E["a/b"] -->|refused| E1["two folders"]
  F["the empty name"] -->|refused| F1["the tools home itself"]
```

**Caption:** isOneFolder takes verus, its version 0.2026.11.29.f823b28 and even ... as one folder each. It refuses .., a/b and the empty name, since none of them names one folder of its own under the tools home. Value domain: glibc fields of ASCII digits, each under 2^53; there the rules read each field as Number did. A comparison that reaches an unreadable field fails there; outside the domain the rule is never at least where the old reading wasn't (test/install-rules-domain.test.ts). The committed test: [`install-rules-domain.test.ts:1-128`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-rules-domain.test.ts#L1-L128).

**Formal spec**

[`install-rules.ts:25-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L25-L27)

```typescript
export function isOneFolder(name: string): boolean {
  // The folder rule takes a tool's name or version only when it is lexically one path component: not empty, . or .., and without / or \, so each names one folder under the tools home
  //@ ensures \result <==> (name !== "" && name !== "." && name !== ".." && name.indexOf("/") < 0 && name.indexOf("\\") < 0)
```

**Tests**

<details>
<summary>Scenario: a pin's names are each one path component; an empty name, . and .., and a name with / or \ aren't</summary>

```gherkin
@test @proved @spotFolders
Scenario: a pin's names are each one path component; an empty name, . and .., and a name with / or \ aren't
  Given verus, "", 0.2026.11.29.f823b28, ., ..., .., .hidden, a/b, 1.100.0, a\b, lean4
  When  each is checked
  Then  true and false in turn, the pin names and ..., .hidden true
```

</details>

<details>
<summary>Scenario: an empty name being one component doesn't prove</summary>

```gherkin
@test @refuted @refuteEmptyNameOneFolder
Scenario: an empty name being one component doesn't prove
  Given ""
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: . being one component doesn't prove</summary>

```gherkin
@test @refuted @refuteDotOneFolder
Scenario: . being one component doesn't prove
  Given .
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: .. being one component doesn't prove</summary>

```gherkin
@test @refuted @refuteDotDotOneFolder
Scenario: .. being one component doesn't prove
  Given ..
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: a/b being one component doesn't prove</summary>

```gherkin
@test @refuted @refuteSlashOneFolder
Scenario: a/b being one component doesn't prove
  Given a/b
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

</details>

<details>
<summary>The portable-name rule takes a tool's name or version only when it is lowercase letters, digits, . _ - and +, not empty, doesn't end in ., and isn't a Windows device name with or without an extension</summary>

```mermaid
flowchart LR
  A["x+y_z"] -->|portable| A1["letters, digits, + and _"]
  B["com10"] -->|portable| B1["no device is COM10"]
  C["nul.txt"] -->|refused| C1["the device NUL, with an extension"]
  D["COM1"] -->|refused| D1["capitals, and a device"]
  E["1.2."] -->|refused| E1["ends in a dot"]
  F["a:b"] -->|refused| F1["a colon"]
```

**Caption:** isPortableName takes x+y_z and com10, and refuses nul.txt, COM1, 1.2. and a:b. Windows either can't create those names or reads them as a device. Value domain: glibc fields of ASCII digits, each under 2^53; there the rules read each field as Number did. A comparison that reaches an unreadable field fails there; outside the domain the rule is never at least where the old reading wasn't (test/install-rules-domain.test.ts). The committed test: [`install-rules-domain.test.ts:1-128`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-rules-domain.test.ts#L1-L128).

**Formal spec**

[`install-rules.ts:85-87`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L85-L87)

```typescript
export function isPortableName(name: string): boolean {
  // The portable-name rule takes a tool's name or version only when it is lowercase letters, digits, . _ - and +, not empty, doesn't end in ., and isn't a Windows device name with or without an extension
  //@ ensures \result <==> (name.length >= 1 && forall(k: nat, k < name.length ==> isPortableChar(name.slice(k, k + 1))) && name.slice(name.length - 1) !== "." && !isDeviceStem(stemOf(name)))
```

[`install-rules.ts:35-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L35-L40)

```typescript
//@ pure
export function isPortableChar(c: string): boolean {
  // Note: a call is the function itself, which isPortableName's loop relies on.
  //@ ensures \result === isPortableChar(c)
  return c.length === 1 && (c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "." || c === "_" || c === "-" || c === "+");
}
```

[`install-rules.ts:49-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L49-L67)

```typescript
//@ pure
export function isDeviceStem(stem: string): boolean {
  // Note: a call is the function itself, which isPortableName's contract relies on.
  //@ ensures \result === isDeviceStem(stem)
  const a = stem.slice(0, 1);
  const b = stem.slice(1, 2);
  const c = stem.slice(2, 3);
  const d = stem.slice(3, 4);
  if (stem.length === 3) {
    return isLetter(a, "C", "c") && isLetter(b, "O", "o") && isLetter(c, "N", "n")
      || isLetter(a, "P", "p") && isLetter(b, "R", "r") && isLetter(c, "N", "n")
      || isLetter(a, "A", "a") && isLetter(b, "U", "u") && isLetter(c, "X", "x")
      || isLetter(a, "N", "n") && isLetter(b, "U", "u") && isLetter(c, "L", "l");
  }
  if (stem.length === 4) {
    return (isLetter(a, "C", "c") && isLetter(b, "O", "o") && isLetter(c, "M", "m") || isLetter(a, "L", "l") && isLetter(b, "P", "p") && isLetter(c, "T", "t")) && d >= "0" && d <= "9";
  }
  return false;
}
```

[`install-rules.ts:43-46`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L43-L46)

```typescript
//@ pure
export function isLetter(c: string, upper: string, lower: string): boolean {
  return c === upper || c === lower;
}
```

[`install-rules.ts:70-77`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L70-L77)

```typescript
//@ pure
export function stemOf(name: string): string {
  // Note: a call is the function itself, which isPortableName's contract relies on.
  //@ ensures \result === stemOf(name)
  const dot = name.indexOf(".");
  if (dot < 0) return name;
  return name.slice(0, dot);
}
```

**Tests**

<details>
<summary>Scenario: a pin's names are portable, com10 included; a device name in either case, with or without an extension, a trailing dot, a colon, a trailing space and a capital aren't</summary>

```gherkin
@test @proved @spotPortableNames
Scenario: a pin's names are portable, com10 included; a device name in either case, with or without an extension, a trailing dot, a colon, a trailing space and a capital aren't
  Given verus, prn, 0.2026.11.29.f823b28, nul.txt, v4.34.0, COM1, pal-csharp, 1.2., x+y_z, a:b, com10, "x ", lean4, Widget, tla2tools, lpt9, apalache
  When  each is checked
  Then  true and false in turn
```

</details>

<details>
<summary>Scenario: prn being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteDeviceNamePortable
Scenario: prn being portable doesn't prove
  Given prn
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: nul.txt being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteDeviceNameWithExtensionPortable
Scenario: nul.txt being portable doesn't prove
  Given nul.txt
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: COM1 being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteNumberedDeviceNamePortable
Scenario: COM1 being portable doesn't prove
  Given COM1
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: 1.2. being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteTrailingDotPortable
Scenario: 1.2. being portable doesn't prove
  Given 1.2.
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: a:b being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteColonPortable
Scenario: a:b being portable doesn't prove
  Given a:b
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: a trailing space being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteTrailingSpacePortable
Scenario: a trailing space being portable doesn't prove
  Given "x "
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: Widget being portable doesn't prove</summary>

```gherkin
@test @refuted @refuteCapitalPortable
Scenario: Widget being portable doesn't prove
  Given Widget
  When  it is checked
  Then  the claim of true fails to prove
```

</details>

</details>

<details>
<summary>The glibc rule takes a version as at least a floor when the first dot-separated number that differs, a missing one 0, is larger, or none differs, and fails at an unreadable field it reaches first</summary>

```mermaid
flowchart LR
  A["2.39 against floor 2.38"] -->|"2 ties, 39 beats 38"| A1["at least"]
  B["2.4 against floor 2.38"] -->|"2 ties, 4 is below 38"| B1["not at least"]
  C["2 against floor 2.0"] -->|"2 ties, missing is 0"| C1["at least"]
  D["3.x against floor 2.38"] -->|"3 beats 2 first"| D1["at least"]
  E["2.38 against floor 2.y"] -->|"2 ties, y unreadable"| E1["not at least"]
```

**Caption:** glibcAtLeast compares numbers from the left until one differs: 2.39 is at least 2.38, and 2.4 isn't, since 4 is below 38. A missing number counts as 0, and an unreadable field fails only once the comparison reaches it. Value domain: glibc fields of ASCII digits, each under 2^53; there the rules read each field as Number did. A comparison that reaches an unreadable field fails there; outside the domain the rule is never at least where the old reading wasn't (test/install-rules-domain.test.ts). The committed test: [`install-rules-domain.test.ts:1-128`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-rules-domain.test.ts#L1-L128).

**Formal spec**

[`install-rules.ts:225-227`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L225-L227)

```typescript
export function glibcAtLeast(version: string, floor: string): boolean {
  // The glibc rule takes a version as at least a floor when the first dot-separated number that differs, a missing one 0, is larger, or none differs, and fails at an unreadable field it reaches first
  //@ ensures \result === atLeastFrom(version, floor, 0)
```

[`install-rules.ts:169-179`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L169-L179)

```typescript
//@ pure
export function atLeastFrom(have: string, need: string, k: number): boolean {
  //@ type k nat
  //@ decreases have.length + need.length + 1 - k
  if (k > have.length + need.length) return true;
  const a = fieldAt(have, k);
  const b = fieldAt(need, k);
  if (a < 0 || b < 0) return false;
  if (a !== b) return a > b;
  return atLeastFrom(have, need, k + 1);
}
```

[`install-rules.ts:156-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L156-L162)

```typescript
//@ pure
export function fieldAt(s: string, k: number): number {
  //@ type k nat
  const start = fieldStart(s, k);
  if (start > s.length) return 0;
  return fieldFrom(s, start, 0);
}
```

[`install-rules.ts:144-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L144-L153)

```typescript
//@ pure
export function fieldStart(s: string, k: number): number {
  //@ type k nat
  //@ type \result nat
  //@ decreases k
  if (k === 0) return 0;
  const previous = fieldStart(s, k - 1);
  if (previous > s.length) return previous;
  return fieldEnd(s, previous) + 1;
}
```

[`install-rules.ts:133-141`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L133-L141)

```typescript
//@ pure
export function fieldEnd(s: string, i: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases s.length - i
  if (i >= s.length) return s.length;
  if (s.slice(i, i + 1) === ".") return i;
  return fieldEnd(s, i + 1);
}
```

[`install-rules.ts:121-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L121-L130)

```typescript
//@ pure
export function fieldFrom(s: string, i: number, acc: number): number {
  //@ type i nat
  //@ decreases s.length - i
  if (i >= s.length) return acc;
  if (s.slice(i, i + 1) === ".") return acc;
  const d = digitValue(s.slice(i, i + 1));
  if (d < 0) return -1;
  return fieldFrom(s, i + 1, acc * 10 + d);
}
```

[`install-rules.ts:103-118`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L103-L118)

```typescript
//@ pure
export function digitValue(c: string): number {
  // Note: a call is the function itself, which readField's loop relies on.
  //@ ensures \result === digitValue(c)
  if (c === "0") return 0;
  if (c === "1") return 1;
  if (c === "2") return 2;
  if (c === "3") return 3;
  if (c === "4") return 4;
  if (c === "5") return 5;
  if (c === "6") return 6;
  if (c === "7") return 7;
  if (c === "8") return 8;
  if (c === "9") return 9;
  return -1;
}
```

[`install-rules.ts:182-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L182-L186)

```typescript
export function readField(s: string, start: number): number {
  // Note: the reader glibcAtLeast's loop reads each field with, field k when start is fieldStart(s, k).
  //@ type start nat
  //@ type i nat
  //@ ensures \result === (start > s.length ? 0 : fieldFrom(s, start, 0))
```

[`install-rules.ts:205-212`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L205-L212)

```typescript
export function nextStart(s: string, start: number): number {
  // Note: the step glibcAtLeast's loop takes from field k to field k + 1.
  //@ type start nat
  //@ type i nat
  //@ type \result nat
  //@ ensures \result === (start > s.length ? start : fieldEnd(s, start) + 1)
  // Note: implied by the clause above, and the bound the faithful-subset check reads to see that a field's start is a natural number.
  //@ ensures \result >= 1
```

**Tests**

<details>
<summary>Scenario: a newer glibc is at least an older floor, an older one isn't, the same one is</summary>

```gherkin
@test @proved @spotNewerAndOlder
Scenario: a newer glibc is at least an older floor, an older one isn't, the same one is
  Given 2.39/2.38, 2.35/2.38, 2.38/2.38
  When  each is compared
  Then  true, false, true
```

</details>

<details>
<summary>Scenario: fields compare as numbers</summary>

```gherkin
@test @proved @spotNumbersNotText
Scenario: fields compare as numbers
  Given 2.38/2.4, 2.4/2.38, 2.038/2.38, 2.19/2.20, 10/9
  When  each is compared
  Then  true, false, true, false, true
```

</details>

<details>
<summary>Scenario: a missing field is 0</summary>

```gherkin
@test @proved @spotMissingFieldIsZero
Scenario: a missing field is 0
  Given 2/2.0, 2/2.1, 2.0/2, ""/0.1, 2.38.1/2.38
  When  each is compared
  Then  true, false, true, false, true
```

</details>

<details>
<summary>Scenario: an unreadable field fails once reached, not when an earlier field decided</summary>

```gherkin
@test @proved @spotUnreadableFieldFails
Scenario: an unreadable field fails once reached, not when an earlier field decided
  Given 3.x/2.38, 3.x/3.0, 2.38/1.y, 2.38/2.y, 2.x/1.0, 2.38/2.38-1, 9.x.y/2.38
  When  each is compared
  Then  true and false in turn
```

</details>

<details>
<summary>Scenario: 2.35 at least 2.38 doesn't prove</summary>

```gherkin
@test @refuted @refuteOlderGlibcInstalls
Scenario: 2.35 at least 2.38 doesn't prove
  Given 2.35/2.38
  When  it is compared
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: 2.4 at least 2.38 doesn't prove</summary>

```gherkin
@test @refuted @refuteFieldsComparedAsText
Scenario: 2.4 at least 2.38 doesn't prove
  Given 2.4/2.38
  When  it is compared
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: 2.0 not at least 2 doesn't prove</summary>

```gherkin
@test @refuted @refuteMissingFieldNotZero
Scenario: 2.0 not at least 2 doesn't prove
  Given 2.0/2
  When  it is compared
  Then  the claim of false fails to prove
```

</details>

<details>
<summary>Scenario: 3.x at least 3.0 doesn't prove</summary>

```gherkin
@test @refuted @refuteUnreadableFieldPasses
Scenario: 3.x at least 3.0 doesn't prove
  Given 3.x/3.0
  When  it is compared
  Then  the claim of true fails to prove
```

</details>

</details>

<details>
<summary>The floor rule installs a Linux build only on a machine with a glibc at least each floor its parts name, and on any Linux when they name none</summary>

```mermaid
flowchart LR
  A["no floors, no glibc found"] -->|installs| A1["nothing to meet"]
  B["floor 2.17, no glibc found"] -->|doesn't install| B1["no glibc to compare"]
  C["glibc 2.35, floors 2.17 and 2.38"] -->|doesn't install| C1["2.35 is below 2.38"]
  D["glibc 2.38, floors 2.17 and 2.38"] -->|installs| D1["meets both floors"]
```

**Caption:** glibcAllows installs a build only when the machine's glibc meets every floor its parts name. 2.35 meets 2.17 but not 2.38, so that build doesn't install, while a build that names no floor installs even when no glibc is found. Value domain: glibc fields of ASCII digits, each under 2^53; there the rules read each field as Number did. A comparison that reaches an unreadable field fails there; outside the domain the rule is never at least where the old reading wasn't (test/install-rules-domain.test.ts). The committed test: [`install-rules-domain.test.ts:1-128`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-rules-domain.test.ts#L1-L128).

**Formal spec**

[`install-rules.ts:263-265`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L263-L265)

```typescript
export function glibcAllows(hasHost: boolean, host: string, floors: string[]): boolean {
  // The floor rule installs a Linux build only on a machine with a glibc at least each floor its parts name, and on any Linux when they name none
  //@ ensures \result <==> ((floors.length === 0 || hasHost) && forall(j: nat, j < floors.length ==> atLeastFrom(host, floors[j], 0)))
```

**Tests**

<details>
<summary>Scenario: a build that names no glibc installs on any Linux</summary>

```gherkin
@test @proved @spotNoFloors
Scenario: a build that names no glibc installs on any Linux
  Given no floors and no glibc found
  When  the floor rule decides
  Then  it installs
```

</details>

<details>
<summary>Scenario: a build with a floor doesn't install without a glibc</summary>

```gherkin
@test @proved @spotNoGlibcFound
Scenario: a build with a floor doesn't install without a glibc
  Given floor 2.17 and no glibc found
  When  the floor rule decides
  Then  it doesn't install
```

</details>

<details>
<summary>Scenario: a build in parts needs every floor, in either order</summary>

```gherkin
@test @proved @spotEveryFloor
Scenario: a build in parts needs every floor, in either order
  Given 2.35 and 2.38 against 2.17 and 2.38, both orders, and 2.39
  When  the floor rule decides
  Then  false, true, false, true
```

</details>

<details>
<summary>Scenario: installing without a glibc doesn't prove</summary>

```gherkin
@test @refuted @refuteNoGlibcFoundInstalls
Scenario: installing without a glibc doesn't prove
  Given floor 2.17, no glibc
  When  the floor rule decides
  Then  the claim of true fails to prove
```

</details>

<details>
<summary>Scenario: one floor being enough doesn't prove</summary>

```gherkin
@test @refuted @refuteOneFloorEnough
Scenario: one floor being enough doesn't prove
  Given 2.35 against 2.17 and 2.38
  When  the floor rule decides
  Then  the claim of true fails to prove
```

</details>

</details>

<details>
<summary>The remedy rule names every host the install downloads from and says to allow them, then the tool's own remedy or pdd-setup, and on Windows first says to check the unit on Linux</summary>

```mermaid
flowchart LR
  A["pal 124d56f8 on Linux, from github.com and apt.llvm.org"] --> A1["Its install downloads from github.com, apt.llvm.org: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup. Then run this again."]
  B["lemmascript 0.6.19, own remedy: run this again online"] --> B1["Its install downloads from registry.npmjs.org: ... allow them; otherwise run this again online. Then run this again."]
  C["pal 124d56f8 on Windows, from github.com"] --> C1["This is Windows, ... check this unit on Linux, such as in WSL. Its install downloads from github.com: ..."]
```

**Caption:** installRemedy names the hosts a failed install downloads from and says to allow them, then gives the tool's own remedy, as for lemmascript, or else pdd-setup. On Windows it first says to check the unit on Linux. Value domain: glibc fields of ASCII digits, each under 2^53; there the rules read each field as Number did. A comparison that reaches an unreadable field fails there; outside the domain the rule is never at least where the old reading wasn't (test/install-rules-domain.test.ts). The committed test: [`install-rules-domain.test.ts:1-128`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-rules-domain.test.ts#L1-L128).

**Formal spec**

[`install-rules.ts:286-289`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-rules.ts#L286-L289)

```typescript
export function installRemedy(tool: string, version: string, hosts: string[], hasRemedy: boolean, remedy: string, windows: boolean): string {
  // The remedy rule names every host the install downloads from and says to allow them, then the tool's own remedy or pdd-setup, and on Windows first says to check the unit on Linux
  //@ ensures !windows ==> \result === "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again."
  //@ ensures windows ==> \result === "This is Windows, and its install ran here as it is: when what it said is " + tool + " " + version + " itself not installing on Windows, check this unit on Linux, such as in WSL. " + "Its install downloads from " + hosts.join(", ") + ": when a network or sandbox blocks them, allow them; otherwise " + (hasRemedy ? remedy : "check the network, or install it with pdd-setup") + ". Then run this again."
```

**Tests**

<details>
<summary>Scenario: a failed install elsewhere than Windows names its hosts and the default remedy</summary>

```gherkin
@test @proved @spotRemedyElsewhere
Scenario: a failed install elsewhere than Windows names its hosts and the default remedy
  Given pal with github.com and apt.llvm.org, on Linux
  When  the remedy is written
  Then  the exact text
```

</details>

<details>
<summary>Scenario: a tool's own remedy replaces the default one</summary>

```gherkin
@test @proved @spotOwnRemedy
Scenario: a tool's own remedy replaces the default one
  Given lemmascript with its own remedy
  When  the remedy is written
  Then  the exact text
```

</details>

<details>
<summary>Scenario: on Windows the remedy first says to check the unit on Linux</summary>

```gherkin
@test @proved @spotRemedyOnWindows
Scenario: on Windows the remedy first says to check the unit on Linux
  Given pal with github.com, on Windows
  When  the remedy is written
  Then  the exact text
```

</details>

<details>
<summary>Scenario: the own remedy ignored doesn't prove</summary>

```gherkin
@test @refuted @refuteOwnRemedyIgnored
Scenario: the own remedy ignored doesn't prove
  Given lemmascript with its own remedy
  When  the remedy is written
  Then  the claim of the default text fails to prove
```

</details>

<details>
<summary>Scenario: the Windows text without the Linux advice doesn't prove</summary>

```gherkin
@test @refuted @refuteWindowsRemedyWithoutLinux
Scenario: the Windows text without the Linux advice doesn't prove
  Given pal on Windows
  When  the remedy is written
  Then  the claim fails to prove
```

</details>

</details>

<details>
<summary>pdd-kit installs a pinned tool into its own folder, refuses names and builds it can't place, and says what to do on a failure</summary>

```mermaid
flowchart LR
  P["pinnedToolHome: verus 0.2026.11.29.f823b28"] --> N{"isOneFolder and isPortableName?"}
  N -->|"no, such as .."| X["stops before any install step, no folder made"]
  N -->|yes| G{"glibcAllows: glibc 2.35, floor 2.38?"}
  G -->|no| Y["stops, naming the 2.38 floor"]
  G -->|yes| I["installs into tools home/verus/0.2026.11.29.f823b28"]
  I -->|"a step fails"| R["installRemedy's text"]
```

**Caption:** The install tests run pinnedToolHome with stand-in tools. A name the folder or portable-name rule refuses stops it before any install step, a glibc below a build's floor stops it naming that floor, and a failed step ends with the remedy text.

**Tests**

<details>
<summary>Scenario: backends-install.test.ts: the one-folder and portable-name stops fire before any install step and make no folder; the glibc floor stop with Node's report; the remedy on Windows</summary>

```gherkin
@integration @passed
Scenario: backends-install.test.ts: the one-folder and portable-name stops fire before any install step and make no folder; the glibc floor stop with Node's report; the remedy on Windows
  Given a fresh tools folder and stand-in tools
  When  pinnedToolHome runs
  Then  the tests' assertions hold
```

</details>

<details>
<summary>Scenario: install-rules-domain.test.ts: glibcAtLeast against split('.').map(Number), long versions without the stack, glibcAllows against the highest floor, the remedy text</summary>

```gherkin
@integration @passed
Scenario: install-rules-domain.test.ts: glibcAtLeast against split('.').map(Number), long versions without the stack, glibcAllows against the highest floor, the remedy text
  Given generated and named versions, builds and names
  When  the rules and the old expressions decide
  Then  they agree in the domain, and the rules are never laxer outside it
```

</details>

</details>

<details>
<summary>Every download in the proof tools' pin tables is pinned by a full commit, a SHA-256 on an https URL from an allowed host, or an exact version, but for named URLs that only shrink</summary>

```mermaid
flowchart LR
  A["fstarBuilds linux-x64 archive: .../fstar-v2026.10.25-Linux-x86_64.tar.gz"] -->|checksums.archive a7161539...| P["pinned"]
  B["palcsPin.source: github.com/FStarLang/pal-csharp"] -->|version b569258c..., a full commit| P
  C["ocaml 5.3.0 from opam.ocaml.org"] -->|exact version, a listed version source| P
  D["palcsFStar.z3Builds linux-x64: .../z3_solver-5.3.0.0-py3-none-manylinux_2_27_x86_64.whl"] -->|no SHA-256| L["listed unpinned until #376 pinned it; the list is empty now"]
  E["a new URL with no pin"] --> X["the test fails"]
  style P fill:#d4edda
  style L fill:#fff3cd
  style X fill:#f8d7da
```

**Caption:** Each URL is pinned by its own digest, a commit that selects it, or an exact version from a listed source (green); the four Z3 builds and the .NET install script were listed as unpinned until #376 pinned them, and the list is empty now (yellow); any new unpinned URL fails the test (red).

**Tests**

<details>
<summary>Scenario: pin every URL they name by a digest, a commit that selects it, or a tool's exact version, but the listed unpinned URLs</summary>

```gherkin
@integration @passed
Scenario: pin every URL they name by a digest, a commit that selects it, or a tool's exact version, but the listed unpinned URLs
  Given verus/release.ts, lean-kit/pins.ts, pulse-c/toolchain.ts and pulse-csharp/setup.ts at main d58dac69
  When  the check reads their exports and fstarInstallCommand()'s command
  Then  it finds no problem, and the list of unpinned URLs is empty
```

</details>

<details>
<summary>Scenario: a check of them refuses bad digests and commits, version ranges, http, an unknown host, and URLs nothing pins</summary>

```gherkin
@integration @passed
Scenario: a check of them refuses bad digests and commits, version ranges, http, an unknown host, and URLs nothing pins
  Given a table with a 63-hex SHA-256, versions 1.2.3 - 2.0.0 and ^1.2.0, a 7-hex commit, an http URL, host example.org, an empty and an inner-file-only checksums, a release asset with a 40-hex tag, a tool whose version names a file download, a release page beside a commit, a query-string archive and a .git source without a commit as version sources, and a stale version source
  When  the check reads it
  Then  it names each, and the URLs those bad pins left unpinned
```

</details>

<details>
<summary>Scenario: a check of them lets a listed URL stand only while it is unpinned, and covers a command's URL only when the tables pin the same URL</summary>

```gherkin
@integration @passed
Scenario: a check of them lets a listed URL stand only while it is unpinned, and covers a command's URL only when the tables pin the same URL
  Given a command that downloads a pinned archive and runs https://dot.net/v1/x.sh
  When  x.sh is listed, and then the pinned archive is listed too
  Then  the first passes, and the second names the archive's entry to delete
```

</details>

</details>

<details>
<summary>The archive installer takes only an https or file URL, a SHA-256 of 64 lowercase hex digits, a folder, and a path inside it with no drive, backslash, empty part or .. part</summary>

```mermaid
flowchart LR
  A["https://example.org/tool.zip, 64 hex, .verus, ."] -->|takesArguments| A1["taken"]
  B["http://example.org/tool.zip"] -->|not https or file| B1["refused"]
  C["into opt/.."] -->|a .. part| C1["refused"]
  D["into C:x"] -->|a drive| D1["refused"]
  E["a pin with a capital F"] -->|not 64 lowercase hex| E1["refused"]
```

**Caption:** takesArguments takes the arguments pdd-kit's own install passes, and refuses an http URL, an into path with a .. part or a drive, and a pin with a capital hex digit. Value domain: strings are proved as Unicode characters, while Node reads UTF-16 code units. Every rule tests single ASCII characters and fixed ASCII text, so the two readings agree, which the domain test checks on astral characters and lone surrogates.

**Formal spec**

[`artifact-rules.ts:90-92`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L90-L92)

```typescript
export function takesArguments(url: string, sha256: string, into: string, folder: string): boolean {
  // The archive installer takes only an https or file URL, a SHA-256 of 64 lowercase hex digits, a folder, and a path inside it with no drive, backslash, empty part or .. part
  //@ ensures \result <==> (isArchiveUrl(url) && sha256.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(sha256.slice(k, k + 1))) && into.length > 0 && !(isAsciiLetter(into.slice(0, 1)) && into.slice(1, 2) === ":") && forall(k: nat, k < into.length ==> !breaksAt(into, k)) && folder !== "")
```

[`artifact-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L36-L40)

```typescript
export function isArchiveUrl(url: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given URL.
  //@ ensures \result <==> (url.slice(0, 8) === "https://" || url.slice(0, 7) === "file://")
  return url.slice(0, 8) === "https://" || url.slice(0, 7) === "file://";
}
```

[`artifact-rules.ts:11-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L11-L15)

```typescript
export function isLowerHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f")))
  return c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f"));
}
```

[`artifact-rules.ts:43-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L43-L47)

```typescript
export function isAsciiLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z")))
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
}
```

[`artifact-rules.ts:54-61`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L54-L61)

```typescript
export function breaksAt(path: string, k: number): boolean {
  //@ requires k >= 0
  // Note: the rule itself, so a proof that imports this file can apply it at a given place.
  //@ ensures \result <==> (path.slice(k, k + 1) === "\\" || (path.slice(k, k + 1) === "/" && (k === 0 || k + 1 === path.length || path.slice(k + 1, k + 2) === "/")) || (path.slice(k, k + 2) === ".." && (k === 0 || path.slice(k - 1, k) === "/") && (k + 2 === path.length || path.slice(k + 2, k + 3) === "/")))
  if (path.slice(k, k + 1) === "\\") return true;
  if (path.slice(k, k + 1) === "/" && (k === 0 || k + 1 === path.length || path.slice(k + 1, k + 2) === "/")) return true;
  return path.slice(k, k + 2) === ".." && (k === 0 || path.slice(k - 1, k) === "/") && (k + 2 === path.length || path.slice(k + 2, k + 3) === "/");
}
```

**Tests**

<details>
<summary>Scenario: f is a lowercase hex digit</summary>

```gherkin
@test @proved @spotHexDigit
Scenario: f is a lowercase hex digit
  Given isLowerHexDigit("f")
  When  isLowerHexDigit decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: F, in capitals, is not</summary>

```gherkin
@test @proved @spotCapitalNotHexDigit
Scenario: F, in capitals, is not
  Given isLowerHexDigit("F")
  When  isLowerHexDigit decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: 64 lowercase hex digits are a pin</summary>

```gherkin
@test @proved @spotPinShape
Scenario: 64 lowercase hex digits are a pin
  Given isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
  When  isPinnedSha256 decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a pin with a capital hex digit is not one</summary>

```gherkin
@test @proved @spotPinCapital
Scenario: a pin with a capital hex digit is not one
  Given isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeF")
  When  isPinnedSha256 decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: 63 hex digits are not a pin</summary>

```gherkin
@test @proved @spotPinShort
Scenario: 63 hex digits are not a pin
  Given isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde")
  When  isPinnedSha256 decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: 65 hex digits are not a pin</summary>

```gherkin
@test @proved @spotPinLong
Scenario: 65 hex digits are not a pin
  Given isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0")
  When  isPinnedSha256 decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: capital pin</summary>

```gherkin
@test @refuted @refuteCapitalPin
Scenario: refuted: capital pin
  Given isPinnedSha256("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeF")
  When  a proof claims it answers true
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: an https URL is downloaded</summary>

```gherkin
@test @proved @spotHttpsUrl
Scenario: an https URL is downloaded
  Given isArchiveUrl("https://example.org/tool.zip")
  When  isArchiveUrl decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a file URL is downloaded</summary>

```gherkin
@test @proved @spotFileUrl
Scenario: a file URL is downloaded
  Given isArchiveUrl("file:///tmp/tool.zip")
  When  isArchiveUrl decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a plain http URL is not</summary>

```gherkin
@test @proved @spotHttpUrl
Scenario: a plain http URL is not
  Given isArchiveUrl("http://example.org/tool.zip")
  When  isArchiveUrl decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: the scheme is read as written, so HTTPS in capitals is not https</summary>

```gherkin
@test @proved @spotCapitalScheme
Scenario: the scheme is read as written, so HTTPS in capitals is not https
  Given isArchiveUrl("HTTPS://example.org/tool.zip")
  When  isArchiveUrl decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: http url downloaded</summary>

```gherkin
@test @refuted @refuteHttpUrlDownloaded
Scenario: refuted: http url downloaded
  Given isArchiveUrl("http://example.org/tool.zip")
  When  a proof claims it answers true
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: C is a letter, so C: names a drive</summary>

```gherkin
@test @proved @spotDriveLetter
Scenario: C is a letter, so C: names a drive
  Given isAsciiLetter("C")
  When  isAsciiLetter decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: c in lower case is a letter too</summary>

```gherkin
@test @proved @spotLowerDriveLetter
Scenario: c in lower case is a letter too
  Given isAsciiLetter("c")
  When  isAsciiLetter decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a digit is not a letter, so 1: names no drive</summary>

```gherkin
@test @proved @spotDigitNotLetter
Scenario: a digit is not a letter, so 1: names no drive
  Given isAsciiLetter("1")
  When  isAsciiLetter decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: the two dots of a last .. part break the rule</summary>

```gherkin
@test @proved @spotDotDotBreaks
Scenario: the two dots of a last .. part break the rule
  Given breaksAt("opt/..", 4)
  When  breaksAt decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a slash that ends the path breaks the rule</summary>

```gherkin
@test @proved @spotTrailingSlashBreaks
Scenario: a slash that ends the path breaks the rule
  Given breaksAt("opt/", 3)
  When  breaksAt decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: the two dots that start ..cache don't</summary>

```gherkin
@test @proved @spotDotDotNameKept
Scenario: the two dots that start ..cache don't
  Given breaksAt("..cache", 0)
  When  breaksAt decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a folder two deep is inside</summary>

```gherkin
@test @proved @spotInsideTwoDeep
Scenario: a folder two deep is inside
  Given isInsidePath("opt/deeper")
  When  isInsidePath decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: the folder itself, a dot, is inside</summary>

```gherkin
@test @proved @spotInsideDot
Scenario: the folder itself, a dot, is inside
  Given isInsidePath(".")
  When  isInsidePath decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a name that starts with two dots, such as ..cache, is inside</summary>

```gherkin
@test @proved @spotInsideDotDotName
Scenario: a name that starts with two dots, such as ..cache, is inside
  Given isInsidePath("..cache")
  When  isInsidePath decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: a path that starts with .. leaves the folder</summary>

```gherkin
@test @proved @spotParentFirst
Scenario: a path that starts with .. leaves the folder
  Given isInsidePath("../opt")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a .. part further on leaves it too</summary>

```gherkin
@test @proved @spotParentLater
Scenario: a .. part further on leaves it too
  Given isInsidePath("opt/..")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a .. part in the middle leaves it too</summary>

```gherkin
@test @proved @spotParentMiddle
Scenario: a .. part in the middle leaves it too
  Given isInsidePath("a/../b")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a path from the root is not inside</summary>

```gherkin
@test @proved @spotRooted
Scenario: a path from the root is not inside
  Given isInsidePath("/opt")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a path with a drive is not inside</summary>

```gherkin
@test @proved @spotDrive
Scenario: a path with a drive is not inside
  Given isInsidePath("C:opt")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a drive in lower case is not inside either</summary>

```gherkin
@test @proved @spotLowerDrive
Scenario: a drive in lower case is not inside either
  Given isInsidePath("c:opt")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a backslash, which Windows reads as a separator, is not taken</summary>

```gherkin
@test @proved @spotBackslash
Scenario: a backslash, which Windows reads as a separator, is not taken
  Given isInsidePath("opt\\deeper")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: an empty part between two slashes is not taken</summary>

```gherkin
@test @proved @spotEmptyPart
Scenario: an empty part between two slashes is not taken
  Given isInsidePath("opt//deeper")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a slash at the end, an empty last part, is not taken</summary>

```gherkin
@test @proved @spotTrailingSlash
Scenario: a slash at the end, an empty last part, is not taken
  Given isInsidePath("opt/")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: an empty path is not taken</summary>

```gherkin
@test @proved @spotEmptyPath
Scenario: an empty path is not taken
  Given isInsidePath("")
  When  isInsidePath decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: parent inside</summary>

```gherkin
@test @refuted @refuteParentInside
Scenario: refuted: parent inside
  Given isInsidePath("opt/..")
  When  a proof claims it answers true
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: the arguments pdd-kit's own install passes are taken</summary>

```gherkin
@test @proved @spotArgumentsTaken
Scenario: the arguments pdd-kit's own install passes are taken
  Given takesArguments("https://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", ".verus", ".")
  When  takesArguments decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: with no folder, nothing is taken</summary>

```gherkin
@test @proved @spotNoFolder
Scenario: with no folder, nothing is taken
  Given takesArguments("https://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", ".verus", "")
  When  takesArguments decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a plain http URL is not taken, even with every other argument right</summary>

```gherkin
@test @proved @spotHttpArgument
Scenario: a plain http URL is not taken, even with every other argument right
  Given takesArguments("http://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", ".verus", ".")
  When  takesArguments decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a pin in capitals is not taken, even with every other argument right</summary>

```gherkin
@test @proved @spotCapitalPinArgument
Scenario: a pin in capitals is not taken, even with every other argument right
  Given takesArguments("https://example.org/tool.zip", "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF", ".verus", ".")
  When  takesArguments decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: parent argument taken</summary>

```gherkin
@test @refuted @refuteParentArgumentTaken
Scenario: refuted: parent argument taken
  Given takesArguments("https://example.org/tool.zip", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "../tool", ".")
  When  a proof claims it answers true
  Then  the claim doesn't prove
```

</details>

</details>

<details>
<summary>A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link</summary>

```mermaid
flowchart LR
  H["SHA-256 of the downloaded archive"] -->|equals the pin| U["unpack"]
  H -->|another SHA-256| S["stop, nothing installed"]
  U --> W["each folder on the way, by lstat"]
  W -->|a link| S
  W -->|a file| S
  W -->|missing| M["make it"]
  W -->|a folder| G["go on"]
```

**Caption:** unpacks lets an archive be unpacked only when its SHA-256 is the 64-digit pin, and wayStep stops at a link or a file on the way, makes a missing folder and goes on through a folder, so nothing lands where a link leads. Value domain: strings are proved as Unicode characters, while Node reads UTF-16 code units. Every rule tests single ASCII characters and fixed ASCII text, so the two readings agree, which the domain test checks on astral characters and lone surrogates.

**Formal specs**

[`artifact-rules.ts:97-99`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L97-L99)

```typescript
export function unpacks(found: string, pinned: string): boolean {
  // A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link
  //@ ensures \result <==> (pinned.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(pinned.slice(k, k + 1))) && found === pinned)
```

[`artifact-rules.ts:107-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L107-L114)

```typescript
export function wayStep(found: boolean, isLink: boolean, isFolder: boolean, make: boolean): string {
  // A tool archive that pdd-kit pins by SHA-256 is unpacked only after its SHA-256 matches the pin, and never through a link
  //@ ensures \result === "a link" <==> (found && isLink)
  // Note: anything else there that isn't a folder stops it too, and is named so.
  //@ ensures \result === "not a folder" <==> (found && !isLink && !isFolder)
  // Note: a missing folder is made only when the caller makes them, and the way goes on only past a folder or a missing one.
  //@ ensures \result === "make" <==> (!found && make)
  //@ ensures \result === "" <==> ((found && !isLink && isFolder) || (!found && !make))
```

[`artifact-rules.ts:11-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L11-L15)

```typescript
export function isLowerHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f")))
  return c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f"));
}
```

**Tests**

<details>
<summary>Scenario: an archive whose SHA-256 is the pin is unpacked</summary>

```gherkin
@test @proved @spotPinnedUnpacked
Scenario: an archive whose SHA-256 is the pin is unpacked
  Given unpacks("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
  When  unpacks decides
  Then  it answers true
```

</details>

<details>
<summary>Scenario: an archive with another SHA-256 is not</summary>

```gherkin
@test @proved @spotOtherNotUnpacked
Scenario: an archive with another SHA-256 is not
  Given unpacks("ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
  When  unpacks decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: an empty SHA-256 never matches an empty pin</summary>

```gherkin
@test @proved @spotEmptyPinNotUnpacked
Scenario: an empty SHA-256 never matches an empty pin
  Given unpacks("", "")
  When  unpacks decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: a SHA-256 equal to a pin in capitals is not unpacked, since that pin is no SHA-256 pdd-kit pins</summary>

```gherkin
@test @proved @spotCapitalPinNotUnpacked
Scenario: a SHA-256 equal to a pin in capitals is not unpacked, since that pin is no SHA-256 pdd-kit pins
  Given unpacks("0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF", "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF")
  When  unpacks decides
  Then  it answers false
```

</details>

<details>
<summary>Scenario: refuted: other unpacked</summary>

```gherkin
@test @refuted @refuteOtherUnpacked
Scenario: refuted: other unpacked
  Given unpacks("ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
  When  a proof claims it answers true
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: empty pin unpacked</summary>

```gherkin
@test @refuted @refuteEmptyPinUnpacked
Scenario: refuted: empty pin unpacked
  Given unpacks("", "")
  When  a proof claims it answers true
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: a link on the way stops it, even where missing folders are made</summary>

```gherkin
@test @proved @spotLinkStops
Scenario: a link on the way stops it, even where missing folders are made
  Given wayStep(true, true, false, true)
  When  wayStep decides
  Then  it answers "a link"
```

</details>

<details>
<summary>Scenario: a file on the way stops it</summary>

```gherkin
@test @proved @spotFileStops
Scenario: a file on the way stops it
  Given wayStep(true, false, false, false)
  When  wayStep decides
  Then  it answers "not a folder"
```

</details>

<details>
<summary>Scenario: a missing folder is made where missing folders are made</summary>

```gherkin
@test @proved @spotMissingMade
Scenario: a missing folder is made where missing folders are made
  Given wayStep(false, false, false, true)
  When  wayStep decides
  Then  it answers "make"
```

</details>

<details>
<summary>Scenario: a missing folder is passed over where they aren't</summary>

```gherkin
@test @proved @spotMissingPassed
Scenario: a missing folder is passed over where they aren't
  Given wayStep(false, false, false, false)
  When  wayStep decides
  Then  it answers ""
```

</details>

<details>
<summary>Scenario: a folder on the way is gone through</summary>

```gherkin
@test @proved @spotFolderPassed
Scenario: a folder on the way is gone through
  Given wayStep(true, false, true, true)
  When  wayStep decides
  Then  it answers ""
```

</details>

<details>
<summary>Scenario: refuted: link passed</summary>

```gherkin
@test @refuted @refuteLinkPassed
Scenario: refuted: link passed
  Given wayStep(true, true, false, true)
  When  a proof claims it answers ""
  Then  the claim doesn't prove
```

</details>

</details>

<details>
<summary>Moving an unpacked archive into place moves an entry only to a name nothing holds, merges a folder only into a folder, and stops at anything else there</summary>

```mermaid
flowchart LR
  A["bin, nothing there"] -->|moveStep| A1["move"]
  B["lib, a folder in both"] -->|moveStep| B1["merge"]
  C["lib a folder, a file there"] -->|moveStep| C1["clash, stop"]
  D["tool a file, a folder there"] -->|moveStep| D1["clash, stop"]
```

**Caption:** moveStep moves an entry to a name nothing holds, merges a folder into a folder of its name, and answers clash, which stops the install, at anything else there, so no file is ever written over. Value domain: strings are proved as Unicode characters, while Node reads UTF-16 code units. Every rule tests single ASCII characters and fixed ASCII text, so the two readings agree, which the domain test checks on astral characters and lone surrogates.

**Formal spec**

[`artifact-rules.ts:126-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L126-L130)

```typescript
export function moveStep(thereFound: boolean, thereIsFolder: boolean, fromIsFolder: boolean): string {
  // Moving an unpacked archive into place moves an entry only to a name nothing holds, merges a folder only into a folder, and stops at anything else there
  //@ ensures \result === "move" <==> !thereFound
  //@ ensures \result === "merge" <==> (thereFound && thereIsFolder && fromIsFolder)
  //@ ensures \result === "clash" <==> (thereFound && !(thereIsFolder && fromIsFolder))
```

**Tests**

<details>
<summary>Scenario: an entry moves to a name nothing holds</summary>

```gherkin
@test @proved @spotMoveToFree
Scenario: an entry moves to a name nothing holds
  Given moveStep(false, false, true)
  When  moveStep decides
  Then  it answers "move"
```

</details>

<details>
<summary>Scenario: a folder merges into a folder of its name</summary>

```gherkin
@test @proved @spotMergeFolders
Scenario: a folder merges into a folder of its name
  Given moveStep(true, true, true)
  When  moveStep decides
  Then  it answers "merge"
```

</details>

<details>
<summary>Scenario: a file where the archive has a folder clashes</summary>

```gherkin
@test @proved @spotFileThereClashes
Scenario: a file where the archive has a folder clashes
  Given moveStep(true, false, true)
  When  moveStep decides
  Then  it answers "clash"
```

</details>

<details>
<summary>Scenario: a file of the archive's where a folder is clashes</summary>

```gherkin
@test @proved @spotFileOverFolderClashes
Scenario: a file of the archive's where a folder is clashes
  Given moveStep(true, true, false)
  When  moveStep decides
  Then  it answers "clash"
```

</details>

<details>
<summary>Scenario: refuted: file merged into folder</summary>

```gherkin
@test @refuted @refuteFileMergedIntoFolder
Scenario: refuted: file merged into folder
  Given moveStep(true, true, false)
  When  a proof claims it answers "merge"
  Then  the claim doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: file there overwritten</summary>

```gherkin
@test @refuted @refuteFileThereOverwritten
Scenario: refuted: file there overwritten
  Given moveStep(true, false, false)
  When  a proof claims it answers "move"
  Then  the claim doesn't prove
```

</details>

</details>

<details>
<summary>A pinned file counts as installed only when its SHA-256 could be read and equals the pinned one exactly</summary>

```mermaid
flowchart LR
  R{"SHA-256 could be read?"} -- no --> N["not installed"]
  R -- yes --> E{"equals the pin exactly?"}
  E -- no --> N
  E -- yes --> I["installed"]
```

**Caption:** The TLA+ tools jar counts as installed only when its SHA-256 could be read and is exactly the pinned one.

**Formal spec**

[`pinned-download-rules.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L23-L25)

```typescript
export function matchesPin(read: boolean, found: string, pinned: string): boolean {
  // A pinned file counts as installed only when its SHA-256 could be read and equals the pinned one exactly
  //@ ensures \result <==> (read && found === pinned)
```

**Tests**

<details>
<summary>Scenario: a SHA-256 that was read and is the pin is the pinned file</summary>

```gherkin
@test @proved @spotPinRead
Scenario: a SHA-256 that was read and is the pin is the pinned file
  Given the SHA-256 ab was read, and the pin is ab
  When  the pin check decides
  Then  the file is the pinned one
```

</details>

<details>
<summary>Scenario: a file whose SHA-256 couldn't be read is never the pinned one</summary>

```gherkin
@test @proved @spotUnreadNeverPin
Scenario: a file whose SHA-256 couldn't be read is never the pinned one
  Given nothing could be read, and the pin is empty
  When  the pin check decides
  Then  the file is not the pinned one
```

</details>

<details>
<summary>Scenario: another SHA-256, or one that starts with the pin, is not the pinned one</summary>

```gherkin
@test @proved @spotOtherSum
Scenario: another SHA-256, or one that starts with the pin, is not the pinned one
  Given ac or abc was read, and the pin is ab
  When  the pin check decides
  Then  neither is the pinned one
```

</details>

<details>
<summary>Scenario: the same digits in upper case are not the pinned SHA-256</summary>

```gherkin
@test @proved @spotCaseCounts
Scenario: the same digits in upper case are not the pinned SHA-256
  Given AB was read, and the pin is ab
  When  the pin check decides
  Then  the file is not the pinned one
```

</details>

<details>
<summary>Scenario: refuted: an unread file whose last read matches counts</summary>

```gherkin
@test @refuted @refuteUnreadMatches
Scenario: refuted: an unread file whose last read matches counts
  Given nothing could be read, and the found text is the pin
  When  the pin check decides
  Then  it would count, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: a prefix of the pin counts</summary>

```gherkin
@test @refuted @refutePrefixMatches
Scenario: refuted: a prefix of the pin counts
  Given a was read, and the pin is ab
  When  the pin check decides
  Then  it would count, which Lean doesn't prove
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
