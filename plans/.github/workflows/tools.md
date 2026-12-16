Status: draft

# `tools.yml` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Builds every proof tool the backends install from pinned inputs on each platform, smoke-tests it, and publishes the set, checksummed and attested, as one release.
- **Entrypoints:**
  - `tools.yml` → `tools`, `knownPlatform`, `linksKept`, `entryKind`, `nameKept`, `entryMode`, `externalAttributes`, `entryBefore`, `nameFlags`, `relativeTarget`, `linkKept`, `keepsCompressed`, `entryZip64`, `directoryRecord`, `readBack`, `zip64End`, `versionNeeded`, `glibcVersions`, `floorIndex`, `platformOf`, `endRecordAt`, `lastEndAt`, `centralEntries`, `zip64Block`, `blockAfter`, `entrySpans`, `partsOf`, `firstTooLarge`, `readyModules`, `missingSources`, `isToolsTag`, `isCommit`, `unlisted`, `eachOnce`, `missingParts`, `wrongSums`, `tripleOf`, `bundleOf`, `lookup`, `renamed`, `archiveOf`, `toolchainArchives`, `fetchTakesArguments`, `wrongDigests`, `copyAllowed`: Builds every proof tool the backends install from pinned inputs on each platform, smoke-tests it, and publishes the set, checksummed and attested, as one release.

[Module](__plan__.md) · [Research](../../../research/.github/workflows/tools.md) · [Proof strategy](../../../research/.github/workflows/tools.md#proof-strategy) · [Source](../../../.github/workflows/tools.yml)

[PDD Kit scope and limits](../../../research/verification-scope.md)

**Conditions and security:** Build archives from the pinned sources for the supported platforms. Never publish an incomplete or unchecked set.

## Decisions

[Review: PDD Kit](../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `tools.yml` → [`tools`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/.github/workflows/tools.yml#L1-L339), [`knownPlatform`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L23-L26), `linksKept`, `entryKind`, `nameKept`, `entryMode`, `externalAttributes`, `entryBefore`, `nameFlags`, `relativeTarget`, `linkKept`, `keepsCompressed`, `entryZip64`, `directoryRecord`, `readBack`, `zip64End`, `versionNeeded`, `glibcVersions`, `floorIndex`, `platformOf`, `endRecordAt`, `lastEndAt`, `centralEntries`, `zip64Block`, `blockAfter`, `entrySpans`, `partsOf`, `firstTooLarge`, `readyModules`, `missingSources`, `isToolsTag`, `isCommit`, `unlisted`, `eachOnce`, `missingParts`, `wrongSums`, `tripleOf`, `bundleOf`, `lookup`, `renamed`, `archiveOf`, `toolchainArchives`, `fetchTakesArguments`, `wrongDigests`, `copyAllowed`

- **Description:** Builds every proof tool the backends install from pinned inputs on each platform, smoke-tests it, and publishes the set, checksummed and attested, as one release.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`pack-zip-rules.ts:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L23-L26)

```typescript
/** Whether `platform` is one pack-zip packs for: a platform pdd-kit builds for, or `any`. */
export function knownPlatform(platform: string): boolean {
  // pack-zip packs for linux-x64, linux-arm64, darwin-arm64, darwin-x64, win32-x64 and win32-arm64, and for any, a platform-independent archive
  //@ ensures \result <==> (platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64" || platform === "any")
```

[`pack-zip-rules.ts:31-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L31-L34)

```typescript
/** Whether an archive for `platform` keeps symbolic links: a linux-* or darwin-* one does; win32-* and `any` don't. */
export function linksKept(platform: string): boolean {
  // Symbolic links are packed only in linux-* and darwin-* archives; a win32-* or any archive refuses them
  //@ ensures \result <==> (platform.slice(0, 6) === "linux-" || platform.slice(0, 7) === "darwin-")
```

[`pack-zip-rules.ts:38-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L38-L44)

```typescript
/**
 * What an entry becomes from what lstat says it is: "folder", "file" or "link", or "" for anything else, such as a
 * socket, a FIFO or a device, which pack-zip refuses.
 */
export function entryKind(isFolder: boolean, isFile: boolean, isLink: boolean): string {
  // An entry is packed as a folder, a file or a symbolic link, and anything else is refused
  //@ ensures \result === (isFolder ? "folder" : isFile ? "file" : isLink ? "link" : "")
```

[`pack-zip-rules.ts:61-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L61-L64)

```typescript
/** Whether a name read from a folder is packed: not with a backslash, which Windows and the unpacker read as `/`. */
export function nameKept(name: string): boolean {
  // An entry is packed only when its name holds no backslash
  //@ ensures \result <==> forall(k: nat, k < name.length ==> name.slice(k, k + 1) !== "\\")
```

[`pack-zip-rules.ts:68-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L68-L76)

```typescript
/**
 * An entry's Unix mode, its file type and permission bits: a folder 040755, a link 0120777, and a file, `kind` "file",
 * 0100755 when it has an execute bit and 0100644 otherwise.
 */
export function entryMode(kind: string, executable: boolean): number {
  // Folders are packed with mode 0755, files with 0755 when they have an execute bit and 0644 otherwise, and links with 0777
  //@ ensures kind === "folder" ==> \result === 16877
  //@ ensures kind === "link" ==> \result === 41471
  //@ ensures kind !== "folder" && kind !== "link" ==> \result === (executable ? 33261 : 33188)
```

[`pack-zip-rules.ts:82-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L82-L88)

```typescript
/**
 * An entry's external attributes in its directory record, from its Unix `mode`, the 16-bit value entryMode gives: the
 * mode in the upper 16 bits, and for a folder MS-DOS's folder bit too.
 */
export function externalAttributes(kind: string, mode: number): number {
  // An entry's external attributes hold its Unix mode in their upper 16 bits, and a folder's also set MS-DOS's folder bit, 0x10
  //@ ensures \result === mode * 65536 + (kind === "folder" ? 16 : 0)
```

[`pack-zip-rules.ts:106-112`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L106-L112)

```typescript
/**
 * Whether the entry named by the UTF-8 bytes `aName` sorts before the one named `bName`: folders and files come first,
 * then links, each in bytewise order of their names.
 */
export function entryBefore(aLink: boolean, aName: number[], bLink: boolean, bName: number[]): boolean {
  // Folders and files are packed before links, and entries of the same rank in bytewise order of their UTF-8 names
  //@ ensures \result <==> ((!aLink && bLink) || (aLink === bLink && bytesBefore(aName, bName, 0)))
```

[`pack-zip-rules.ts:117-122`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L117-L122)

```typescript
/** An entry's general purpose flags: bit 11, 0x0800, marks its name UTF-8, set when a byte of the name isn't ASCII. */
export function nameFlags(name: number[]): number {
  //@ type at nat
  // An entry's name is marked UTF-8, flag 0x0800, exactly when one of its bytes is 128 or more
  //@ ensures \result === 0 || \result === 2048
  //@ ensures \result === 0 <==> forall(j: nat, j < name.length ==> name[j] < 128)
```

[`pack-zip-rules.ts:161-164`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L161-L164)

```typescript
/** Whether a link's target is a relative path spelled the POSIX way: not empty, no leading `/`, backslash or drive. */
export function relativeTarget(target: string): boolean {
  // A link's target is a relative POSIX path only when it isn't empty and has no leading slash, no backslash and no drive
  //@ ensures \result <==> (target !== "" && target.slice(0, 1) !== "/" && forall(k: nat, k < target.length ==> target.slice(k, k + 1) !== "\\") && !(isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":"))
```

[`pack-zip-rules.ts:169-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L169-L178)

```typescript
/**
 * Whether a link `depth` folders below the archive's root, to `target`, is packed, as far as the target's text says:
 * the target is a relative path spelled the POSIX way, with no leading `/`, backslash or drive, and read from the link's
 * folder it never leaves the root. These are image-unpack.mjs's own rules for a link it unpacks; that the target is
 * there, and stays inside past the links on the way, is for pack-zip.mjs's realpath check.
 */
export function linkKept(depth: number, target: string): boolean {
  //@ type depth nat
  // A link is packed only when its target is a relative POSIX path, with no leading slash, backslash or drive, that never climbs above the archive's root
  //@ ensures \result <==> (target !== "" && target.slice(0, 1) !== "/" && forall(k: nat, k < target.length ==> target.slice(k, k + 1) !== "\\") && !(isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":") && staysInside(target, 0, depth, ""))
```

[`pack-zip-rules.ts:184-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L184-L187)

```typescript
/** Whether a file is stored with its compressed bytes rather than as it is: only when they are fewer. */
export function keepsCompressed(compressedSize: number, size: number): boolean {
  // A file keeps its compressed bytes only when they are fewer than its own, and is stored as it is otherwise
  //@ ensures \result <==> compressedSize < size
```

[`pack-zip-rules.ts:191-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L191-L194)

```typescript
/** Whether an entry of `size` bytes takes a ZIP64 field: one of 4 GiB - 1 or more, too big for a 32-bit field. */
export function entryZip64(size: number): boolean {
  // An entry takes ZIP64 fields exactly when it is 4 GiB - 1 bytes or more
  //@ ensures \result <==> size >= 4294967295
```

[`pack-zip-rules.ts:198-208`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L198-L208)

```typescript
/**
 * An entry's directory record fields for its `size`, `compressed` size and `offset`, each 0xffffffff when it is that or
 * more, and then the ZIP64 field's values for those, in the format's order. The compressed size goes in the ZIP64 field
 * along with a size that does, as the format asks.
 */
export function directoryRecord(size: number, compressed: number, offset: number): DirectoryRecord {
  // A size, compressed size or offset of 4 GiB - 1 or more is written as 0xffffffff, and its value goes in the ZIP64 field, in the order size, compressed size, offset
  //@ ensures \result.fileSize === (size >= 4294967295 ? 4294967295 : size)
  //@ ensures \result.compressedSize === (size >= 4294967295 || compressed >= 4294967295 ? 4294967295 : compressed)
  //@ ensures \result.offset === (offset >= 4294967295 ? 4294967295 : offset)
  //@ ensures \result.values === (size >= 4294967295 ? [size, compressed] : compressed >= 4294967295 ? [compressed] : []).concat(offset >= 4294967295 ? [offset] : [])
```

[`pack-zip-rules.ts:222-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L222-L232)

```typescript
/**
 * What unpack-rules.ts's zip64Sizes, the unpacker's rule, reads from the directory record pack-zip writes for an entry
 * of `size` bytes, `compressed` of them stored, at `offset`. pack-zip.mjs doesn't call it: it states, proved, that what
 * pack-zip writes the unpacker reads back as it was.
 */
export function readBack(size: number, compressed: number, offset: number): EntrySizes {
  // The unpacker's ZIP64 rule reads back the size, compressed size and offset of every directory record pack-zip writes as they were
  //@ ensures \result.ok
  //@ ensures \result.fileSize === size
  //@ ensures \result.compressedSize === compressed
  //@ ensures \result.offset === offset
```

[`pack-zip-rules.ts:237-243`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L237-L243)

```typescript
/**
 * Whether the archive ends with the ZIP64 end records: when an entry took a ZIP64 field, there are 65,535 entries or
 * more, or the directory starts at, or is, 4 GiB - 1 bytes or more.
 */
export function zip64End(anyEntryZip64: boolean, count: number, directoryStart: number, directorySize: number): boolean {
  // The archive ends with the ZIP64 end records exactly when an entry took a ZIP64 field, it has 65,535 entries or more, or its directory starts at or is 4 GiB - 1 bytes or more
  //@ ensures \result <==> (anyEntryZip64 || count >= 65535 || directoryStart >= 4294967295 || directorySize >= 4294967295)
```

[`pack-zip-rules.ts:247-250`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L247-L250)

```typescript
/** The zip version an entry needs to be read: 6.3 for zstd, method 93, 4.5 for ZIP64 fields, and 2.0 otherwise. */
export function versionNeeded(method: number, zip64: boolean): number {
  // An entry needs zip 6.3 when it is zstd's, method 93, 4.5 when it has ZIP64 fields, and 2.0 otherwise
  //@ ensures \result === (method === 93 ? 63 : zip64 ? 45 : 20)
```

[`glibc-floor-rules.ts:128-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L128-L132)

```typescript
export function glibcVersions(text: string): string[] {
  //@ type i nat
  // The glibc reader takes from readelf's text each GLIBC_ version, a number and dot-separated numbers, in order, and no name of any other form, such as GLIBC_PRIVATE
  //@ ensures \result === versionsFrom(text, 0)
  //@ ensures forall(k: nat, k < \result.length ==> readableFrom(\result[k], 0) && \result[k] !== "")
```

[`glibc-floor-rules.ts:314-322`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L314-L322)

```typescript
export function floorIndex(versions: string[]): number {
  //@ type k nat
  //@ requires forall(j: nat, j < versions.length ==> readableFrom(versions[j], 0))
  // A platform's floor is the first of the versions its files need that is at least every one of them, so a glibc is at least it exactly when it is at least each; none when they need none
  //@ ensures \result >= 0 - 1 && \result < versions.length
  //@ ensures \result < 0 <==> versions.length === 0
  //@ ensures \result >= 0 ==> forall(j: nat, j < versions.length ==> atLeastFrom(versions[\result], versions[j], 0))
  //@ ensures \result >= 0 ==> forall(j: nat, j < \result ==> !atLeastFrom(versions[j], versions[\result], 0))
  //@ ensures \result >= 0 ==> forall(h: string, atLeastFrom(h, versions[\result], 0) <==> forall(j: nat, j < versions.length ==> atLeastFrom(h, versions[j], 0)))
```

[`glibc-floor-rules.ts:355-357`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L355-L357)

```typescript
export function platformOf(data: number, low: number, high: number): string {
  // The platform of an ELF file is linux-x64 for machine 62 and linux-arm64 for machine 183, read in the file's own byte order, and none for any other machine
  //@ ensures \result === (machineOf(data, low, high) === 62 ? "linux-x64" : machineOf(data, low, high) === 183 ? "linux-arm64" : "")
```

[`zip-read-rules.ts:169-182`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L169-L182)

```typescript
export function endRecordAt(tail: Byte[], e: number, tailStart: number): Place {
  //@ type e nat
  //@ type tailStart nat
  // An end record is read only when it ends the file and is for one disk, and either its directory ends where it starts or a ZIP64 locator for one disk stands right before it
  //@ ensures \result.ok <==> (endsAt(tail, e) && oneDisk(tail, e) && (locatorBefore(tail, e) ? locatorOk(tail, e) : !endSaturated(tail, e) && u32(tail, e + 16) + u32(tail, e + 12) === tailStart + e))
  //@ ensures \result.ok ==> \result.zip64 === locatorBefore(tail, e) && \result.count === u16(tail, e + 10) && \result.size === u32(tail, e + 12) && \result.start === u32(tail, e + 16)
  //@ ensures \result.ok && \result.zip64 ==> e >= 20 && \result.recordAt === u64(tail, e - 12) && \result.locatorAt === tailStart + (e - 20)
  //@ ensures \result.ok && !\result.zip64 ==> \result.start + \result.size === tailStart + e
  //@ ensures !\result.ok ==> !\result.zip64
  //@ ensures !\result.ok ==> \result.recordAt === 0
  //@ ensures !\result.ok ==> \result.locatorAt === 0
  //@ ensures !\result.ok ==> \result.count === 0
  //@ ensures !\result.ok ==> \result.start === 0
  //@ ensures !\result.ok ==> \result.size === 0
```

[`zip-read-rules.ts:112-119`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L112-L119)

```typescript
export function lastEndAt(tail: Byte[]): number {
  //@ type \result nat
  // The end record read is the last one whose comment ends exactly where the file does
  //@ ensures \result === lastEndFrom(tail, 0)
  //@ ensures \result <= tail.length
  //@ ensures \result < tail.length ==> endsAt(tail, \result)
  //@ ensures forall(e: nat, \result < e ==> !endsAt(tail, e))
  //@ ensures \result === tail.length ==> forall(e: nat, !endsAt(tail, e))
```

[`zip-read-rules.ts:200-214`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L200-L214)

```typescript
export function zip64End(record: Byte[], recordAt: number, locatorAt: number, endCount: number, endSize: number, endStart: number): Place {
  //@ type recordAt nat
  //@ type locatorAt nat
  //@ type endCount nat
  //@ type endSize nat
  //@ type endStart nat
  // A ZIP64 end record is read only when it ends where its locator starts and is for one disk, its counts agree with each other and the end record's, and its directory ends where it starts
  //@ ensures \result.ok <==> (56 <= record.length && u32(record, 0) === 101075792 && u32(record, 8) === 0 && 44 <= u32(record, 4) && recordAt + 12 + u32(record, 4) === locatorAt && u32(record, 16) === 0 && u32(record, 20) === 0 && exact(record, 24) && exact(record, 32) && exact(record, 40) && exact(record, 48) && u64(record, 24) === u64(record, 32) && (endCount === 65535 || endCount === u64(record, 32)) && (endSize === 4294967295 || endSize === u64(record, 40)) && (endStart === 4294967295 || endStart === u64(record, 48)) && u64(record, 48) + u64(record, 40) === recordAt)
  //@ ensures \result.ok ==> \result.zip64 && \result.recordAt === recordAt && \result.locatorAt === locatorAt && \result.count === u64(record, 32) && \result.size === u64(record, 40) && \result.start === u64(record, 48)
  //@ ensures !\result.ok ==> !\result.zip64
  //@ ensures !\result.ok ==> \result.recordAt === 0
  //@ ensures !\result.ok ==> \result.locatorAt === 0
  //@ ensures !\result.ok ==> \result.count === 0
  //@ ensures !\result.ok ==> \result.start === 0
  //@ ensures !\result.ok ==> \result.size === 0
```

[`zip-read-rules.ts:446-451`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L446-L451)

```typescript
export function centralEntries(d: Byte[], count: number): Central {
  //@ type count nat
  // A central directory is read only when it holds exactly its count of headers, one after another and each one this reader takes, filling it exactly, and each entry's fields are its header's
  //@ ensures \result.ok <==> headersFrom(d, 0, count)
  //@ ensures \result.ok ==> \result.methods.length === count && \result.compressed.length === count && \result.locals.length === count && \result.names.length === count && \result.nameLengths.length === count
  //@ ensures \result.ok ==> forall(k: nat, k < \result.methods.length && k < \result.compressed.length && k < \result.locals.length && k < \result.names.length && k < \result.nameLengths.length ==> \result.methods[k] === u16(d, headerAt(d, 0, k) + 10) && \result.compressed[k] === compressedWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && \result.locals[k] === localWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && \result.names[k] === headerAt(d, 0, k) + 46 && \result.nameLengths[k] === u16(d, headerAt(d, 0, k) + 28))
```

[`zip-read-rules.ts:286-289`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L286-L289)

```typescript
export function zip64Block(d: Byte[], from: number, end: number): number {
  //@ type \result nat
  // The ZIP64 block read is the first block with id 1, walking the extra field's blocks while each lies inside it
  //@ ensures \result === zip64BlockFrom(d, from, end)
```

[`zip-read-rules.ts:260-265`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L260-L265)

```typescript
export function blockAfter(d: Byte[], x: number): number {
  //@ type x nat
  //@ type \result nat
  // The block after one starts past its 4 bytes of id and length and the bytes its length counts
  //@ ensures \result === x + 4 + u16(d, x + 2)
  //@ ensures \result >= 4
```

[`zip-read-rules.ts:546-553`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L546-L553)

```typescript
export function entrySpans(locals: number[], compressed: number[], headers: Byte[], directoryStart: number): Spans {
  //@ type directoryStart nat
  //@ type k nat
  // Each entry's local header, name, extra field and data lie before the central directory, one after another in the order given, so no two overlap
  //@ ensures \result.ok <==> (compressed.length === locals.length && headers.length === 30 * locals.length && forall(k: nat, k < locals.length ==> entryFits(locals, compressed, headers, k, directoryStart)))
  //@ ensures \result.ok ==> forall(i: nat, forall(j: nat, i < j && j < locals.length ==> spanEndOf(locals, compressed, headers, i) <= locals[j]))
  //@ ensures \result.ok ==> forall(k: nat, k < locals.length ==> 0 <= locals[k] && locals[k] <= dataStartOf(locals, headers, k) && dataStartOf(locals, headers, k) <= spanEndOf(locals, compressed, headers, k) && spanEndOf(locals, compressed, headers, k) <= directoryStart)
  //@ ensures \result.ok ==> \result.data.length === locals.length && forall(k: nat, k < \result.data.length ==> \result.data[k] === dataStartOf(locals, headers, k))
```

[`part-rules.ts:90-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L90-L101)

```typescript
export function partsOf(names: string[], sizes: number[], budget: number): number[] {
  //@ type i nat
  //@ requires sizes.length === names.length
  //@ requires 0 <= budget
  //@ requires forall(j: nat, j < names.length && !ridesFirst(names[j]) ==> sizes[j] <= budget)
  // Each file goes in one part, by the split's rule; licenses and the manifest go in the first, and no part's other files pass the budget
  //@ ensures \result.length === names.length
  //@ ensures partsFrom(names, sizes, budget, 0, 0, 0, false).length === names.length
  //@ ensures forall(j: nat, j < names.length ==> \result[j] === partFrom(names, sizes, budget, 0, 0, 0, false, j))
  //@ ensures forall(j: nat, j < names.length && ridesFirst(names[j]) ==> \result[j] === 0)
  //@ ensures forall(p: nat, partBytes(names, sizes, \result, p, 0) <= budget)
  //@ ensures forall(j: nat, forall(k: nat, j < k && k < names.length && !ridesFirst(names[j]) && !ridesFirst(names[k]) ==> 0 <= \result[j] && \result[j] <= \result[k]))
```

[`part-rules.ts:65-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L65-L71)

```typescript
export function firstTooLarge(names: string[], sizes: number[], budget: number): number {
  //@ type i nat
  //@ requires sizes.length === names.length
  // A file that splits by size and is larger than the budget is found, the first of them; a file that rides first never is
  //@ ensures 0 <= \result && \result <= names.length
  //@ ensures forall(j: nat, j < \result ==> ridesFirst(names[j]) || sizes[j] <= budget)
  //@ ensures \result < names.length ==> !ridesFirst(names[\result]) && sizes[\result] > budget
```

[`fstar-lib-rules.ts:44-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L44-L52)

```typescript
export function readyModules(modules: string[], needFrom: number[], needTo: number[], done: boolean[], running: boolean[]): number[] {
  //@ type i nat
  // A module is checked only once every module of the library it needs is, and never again once it is checked or being checked
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < modules.length && !marked(done, \result[j]) && !marked(running, \result[j]) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === \result[j] ==> marked(done, needTo[k])))
  // Every module that can be checked is offered, each once, in the order the modules are numbered
  //@ ensures forall(m: nat, m < modules.length && !marked(done, m) && !marked(running, m) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m ==> marked(done, needTo[k])) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  // With none being checked and none ready, each module left needs a module left, so the modules left hold a cycle and the check stops
  //@ ensures \result.length === 0 && forall(m: nat, m < modules.length ==> !marked(running, m)) ==> forall(m: nat, m < modules.length && !marked(done, m) ==> exists(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m && !marked(done, needTo[k])))
```

[`fstar-lib-rules.ts:68-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L68-L73)

```typescript
export function missingSources(sources: string[], ruled: string[]): string[] {
  //@ type i nat
  // A library file F* gave no rule for is refused, by name, and no file F* gave a rule for is
  //@ ensures forall(j: nat, j < \result.length ==> sources.includes(\result[j]) && !ruled.includes(\result[j]))
  //@ ensures forall(k: nat, k < sources.length && !ruled.includes(sources[k]) ==> \result.includes(sources[k]))
  //@ ensures \result.length <= sources.length
```

[`tool-manifest-rules.ts:18-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L18-L21)

```typescript
export function isToolsTag(tag: string): boolean {
  //@ type i nat
  // The manifest's tag is tools-, a four-digit year, a dot, a two-digit month, a dot and a two-digit day, then maybe a dot and one or more digits, and nothing else
  //@ ensures \result <==> (tag.slice(0, 6) === "tools-" && tag.slice(10, 11) === "." && tag.slice(13, 14) === "." && (tag.length === 16 || (tag.length > 17 && tag.slice(16, 17) === ".")) && forall(k: nat, k < tag.length && 6 <= k && k !== 10 && k !== 13 && k !== 16 ==> "0123456789".indexOf(tag.slice(k, k + 1)) >= 0))
```

[`tool-manifest-rules.ts:38-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L38-L41)

```typescript
export function isCommit(commit: string): boolean {
  //@ type i nat
  // The manifest's commit is exactly 40 lowercase hex digits
  //@ ensures \result <==> (commit.length === 40 && forall(k: nat, k < commit.length ==> "0123456789abcdef".indexOf(commit.slice(k, k + 1)) >= 0))
```

[`tool-manifest-rules.ts:60-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L60-L68)

```typescript
export function unlisted(want: string[], have: string[]): string[] {
  //@ type i nat
  // A name is reported exactly when no name of the other list is it, and each such name once
  //@ ensures forall(j: nat, j < \result.length ==> want.includes(\result[j]) && !have.includes(\result[j]))
  //@ ensures forall(k: nat, k < want.length && !have.includes(want[k]) ==> \result.includes(want[k]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  // No name is reported exactly when every name is in the other list, so the set holds exactly the inventory's archives when neither way reports one
  //@ ensures \result.length === 0 <==> forall(k: nat, k < want.length ==> have.includes(want[k]))
  //@ ensures \result.length <= want.length
```

[`tool-manifest-rules.ts:87-92`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L87-L92)

```typescript
export function eachOnce(files: string[]): string[] {
  // SHA256SUMS lists every archive of the set and each once, though an alias lists one archive for two platforms
  //@ ensures forall(k: nat, k < files.length ==> \result.includes(files[k]))
  //@ ensures forall(j: nat, j < \result.length ==> files.includes(\result[j]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures \result.length <= files.length
```

[`tool-manifest-rules.ts:97-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L97-L103)

```typescript
export function missingParts(have: number[], parts: number): number[] {
  //@ type n nat
  // A tool in parts is whole only with every part from 1 to its count, and each part it lacks is reported once, in order
  //@ ensures forall(j: nat, j < \result.length ==> 1 <= \result[j] && \result[j] <= parts && !have.includes(\result[j]))
  //@ ensures forall(m: nat, 1 <= m && m <= parts && !have.includes(m) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length === 0 || \result.length <= parts
```

[`tool-manifest-rules.ts:124-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L124-L131)

```typescript
export function wrongSums(wantFiles: string[], wantSums: string[], haveFiles: string[], haveSums: string[]): number[] {
  //@ type k nat
  //@ type i nat
  // A source archive the inventory pins is refused when the set holds its name with any other SHA-256
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < wantFiles.length && \result[j] < wantSums.length && exists(h: nat, h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[\result[j]] && haveSums[h] !== wantSums[\result[j]]))
  //@ ensures forall(p: nat, forall(h: nat, p < wantFiles.length && p < wantSums.length && h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[p] && haveSums[h] !== wantSums[p] ==> \result.includes(p)))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length <= wantFiles.length
```

[`toolset-rules.ts:29-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L29-L37)

```typescript
export function tripleOf(platform: string): string {
  // The triple rule names each platform's Rust target: x86_64 or aarch64, linux-gnu, apple-darwin or pc-windows-msvc, and no other platform has one
  //@ ensures platform === "linux-x64" ==> \result === "x86_64-unknown-linux-gnu"
  //@ ensures platform === "linux-arm64" ==> \result === "aarch64-unknown-linux-gnu"
  //@ ensures platform === "darwin-arm64" ==> \result === "aarch64-apple-darwin"
  //@ ensures platform === "darwin-x64" ==> \result === "x86_64-apple-darwin"
  //@ ensures platform === "win32-x64" ==> \result === "x86_64-pc-windows-msvc"
  //@ ensures platform === "win32-arm64" ==> \result === "aarch64-pc-windows-msvc"
  //@ ensures !(platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64") ==> \result === ""
```

[`toolset-rules.ts:48-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L48-L56)

```typescript
export function bundleOf(platform: string): string {
  // The bundle rule names Verus's release bundle of each platform the tool set builds for, and none for any other
  //@ ensures platform === "linux-x64" ==> \result === "x86-linux"
  //@ ensures platform === "linux-arm64" ==> \result === "arm64-linux"
  //@ ensures platform === "darwin-arm64" ==> \result === "arm64-macos"
  //@ ensures platform === "darwin-x64" ==> \result === "x86-macos"
  //@ ensures platform === "win32-x64" ==> \result === "x86-win"
  //@ ensures platform === "win32-arm64" ==> \result === "arm64-win"
  //@ ensures !(platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64") ==> \result === ""
```

[`toolset-rules.ts:245-248`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L245-L248)

```typescript
export function lookup(lines: string[], header: string, key: string): Found {
  // The lookup rule gives a key the value the last [header] section's last line setting it gives, and none when no such section or line is there
  //@ ensures \result.found === valueIn(lines, header, key).found
  //@ ensures \result.value === valueIn(lines, header, key).value
```

[`toolset-rules.ts:276-278`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L276-L278)

```typescript
export function renamed(lines: string[], name: string): string {
  // The rename rule takes a component by the name its renames section gives it, and by its own name when there is none
  //@ ensures \result === renamedIn(lines, name)
```

[`toolset-rules.ts:285-290`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L285-L290)

```typescript
export function archiveOf(lines: string[], name: string, target: string): Archive {
  // The archive rule takes a component's archive only from its pkg section when that says available = true and gives a URL and a SHA-256 of 64 hex digits, the xz ones first
  //@ ensures \result.status === "unavailable" || \result.status === "unlisted" || \result.status === "listed"
  //@ ensures \result.status === "unavailable" <==> !availableIn(lines, sectionOf(name, target))
  //@ ensures \result.status === "listed" <==> listedIn(lines, sectionOf(name, target))
  //@ ensures \result.status === "listed" ==> \result.url === urlIn(lines, sectionOf(name, target)) && \result.sha256 === hashIn(lines, sectionOf(name, target))
```

[`toolset-rules.ts:318-329`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L318-L329)

```typescript
export function toolchainArchives(lines: string[], found: string, pinned: string, triple: string): Toolchain {
  // The toolchain rule reads a manifest only when its SHA-256 is the pinned one, then takes each of the six components the toolchain needs with the SHA-256 it gives, or names the first it doesn't list
  //@ ensures \result.status === "hash" || \result.status === "listed" || \result.status === "unavailable" || \result.status === "unlisted"
  //@ ensures \result.failed >= 0
  //@ ensures (\result.status === "hash") <==> found !== pinned
  //@ ensures found !== pinned ==> \result.names.length === 0 && \result.urls.length === 0 && \result.hashes.length === 0
  //@ ensures found === pinned ==> ((\result.status === "listed") <==> forall(j: nat, j < 6 ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j)))))
  //@ ensures \result.status === "listed" ==> \result.names.length === 6 && \result.urls.length === 6 && \result.hashes.length === 6 && forall(j: nat, j < 6 ==> \result.names[j] === needName(lines, j) && \result.urls[j] === urlIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))) && \result.hashes[j] === hashIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
  //@ ensures (\result.status === "unavailable" || \result.status === "unlisted") ==> \result.failed < 6 && !listedIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed))) && forall(j: nat, j < \result.failed ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
  //@ ensures \result.status === "unavailable" ==> \result.failed < 6 && !availableIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed)))
  //@ ensures \result.status === "unlisted" ==> \result.failed < 6 && availableIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed)))
  //@ ensures (\result.status === "unavailable" || \result.status === "unlisted") ==> \result.failedName === needName(lines, \result.failed)
```

[`pinned-download-rules.ts:51-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L51-L53)

```typescript
export function fetchTakesArguments(url: string, out: string, sha256: string, sha512: string, sha512Given: boolean): boolean {
  // A palcs download is fetched only from an https URL into a named file, against a SHA-256 of 64 lowercase hex digits and any SHA-512 given of 128
  //@ ensures \result <==> (url.slice(0, 8) === "https://" && out !== "" && sha256.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(sha256.slice(k, k + 1))) && (!sha512Given || (sha512.length === 128 && forall(k: nat, k < 128 ==> isLowerHexDigit(sha512.slice(k, k + 1))))))
```

[`pinned-download-rules.ts:61-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L61-L68)

```typescript
export function wrongDigests(found256: string, pinned256: string, found512: string, pinned512: string, sha512Pinned: boolean): string[] {
  // A palcs download is kept only when its SHA-256, and its SHA-512 when one is pinned, are the pinned ones
  //@ ensures \result.length === 0 <==> (found256 === pinned256 && (!sha512Pinned || found512 === pinned512))
  // Note: each wrong digest is named once, the SHA-256 first.
  //@ ensures \result.length <= 2
  //@ ensures \result.length === 2 <==> (found256 !== pinned256 && sha512Pinned && found512 !== pinned512)
  //@ ensures found256 !== pinned256 ==> \result[0] === "sha256"
  //@ ensures (sha512Pinned && found512 !== pinned512) ==> (0 < \result.length && \result[\result.length - 1] === "sha512")
```

[`nuget-rules.ts:54-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-csharp/nuget-rules.ts#L54-L64)

```typescript
export function copyAllowed(pinKeys: string[], pinShas: string[], restoredKeys: string[], read: boolean[], found: string[], licensed: boolean[]): boolean {
  //@ type j nat
  //@ type k nat
  //@ requires pinShas.length === pinKeys.length
  //@ requires read.length === restoredKeys.length && found.length === restoredKeys.length && licensed.length === restoredKeys.length
  // Every NuGet package the palcs build copies is one palcsPackages pins, its .nupkg holding the pinned SHA-256, and has a license; any other package refuses the whole copy
  //@ ensures \result ==> forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m])))
  // The palcs build copies its NuGet packages only when every package palcsPackages pins was restored
  //@ ensures \result ==> forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))
  // Note: and it copies them whenever both hold, so a pinned, matching, licensed restore is never refused.
  //@ ensures (forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m]))) && forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))) ==> \result
```

</details>

### Invariants

<details>
<summary>pack-zip packs for linux-x64, linux-arm64, darwin-arm64, darwin-x64, win32-x64 and win32-arm64, and for any, a platform-independent archive</summary>

```mermaid
flowchart LR
  A["linux-x64, darwin-arm64, win32-arm64, any"] --> Y["packed for"]
  B["linux, with no processor"] --> N["refused: no platform pdd-kit builds for"]
```

**Caption:** pack-zip packs for the six platform keys and for any, and refuses linux alone, which names no processor.

**Formal spec**

[`pack-zip-rules.ts:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L23-L26)

```typescript
/** Whether `platform` is one pack-zip packs for: a platform pdd-kit builds for, or `any`. */
export function knownPlatform(platform: string): boolean {
  // pack-zip packs for linux-x64, linux-arm64, darwin-arm64, darwin-x64, win32-x64 and win32-arm64, and for any, a platform-independent archive
  //@ ensures \result <==> (platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64" || platform === "any")
```

**Tests**

<details>
<summary>Scenario: `any`, a platform-independent archive, is one pack-zip packs</summary>

```gherkin
@test @proved @spotAnyIsPlatform
Scenario: `any`, a platform-independent archive, is one pack-zip packs
  Given knownPlatform("any")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a system without its processor is no platform pdd-kit builds for</summary>

```gherkin
@test @proved @spotBarePlatformRefused
Scenario: a system without its processor is no platform pdd-kit builds for
  Given knownPlatform("linux")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: `any`, a platform-independent archive, is one pack-zip packs: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteAnyIsPlatform
Scenario: `any`, a platform-independent archive, is one pack-zip packs: the opposite claim doesn't prove
  Given knownPlatform("any")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a system without its processor is no platform pdd-kit builds for: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteBarePlatformRefused
Scenario: a system without its processor is no platform pdd-kit builds for: the opposite claim doesn't prove
  Given knownPlatform("linux")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

</details>

<details>
<summary>Symbolic links are packed only in linux-* and darwin-* archives; a win32-* or any archive refuses them</summary>

```mermaid
flowchart LR
  L["linux-arm64"] --> K["links kept"]
  D["darwin-x64"] --> K
  W["win32-x64"] --> R["a link refuses the archive"]
  A["any"] --> R
```

**Caption:** Linux and macOS archives keep links; a Windows or platform-independent archive with a link is refused.

**Formal spec**

[`pack-zip-rules.ts:31-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L31-L34)

```typescript
/** Whether an archive for `platform` keeps symbolic links: a linux-* or darwin-* one does; win32-* and `any` don't. */
export function linksKept(platform: string): boolean {
  // Symbolic links are packed only in linux-* and darwin-* archives; a win32-* or any archive refuses them
  //@ ensures \result <==> (platform.slice(0, 6) === "linux-" || platform.slice(0, 7) === "darwin-")
```

**Tests**

<details>
<summary>Scenario: a Linux archive keeps links</summary>

```gherkin
@test @proved @spotLinuxKeepsLinks
Scenario: a Linux archive keeps links
  Given linksKept("linux-arm64")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a macOS archive keeps links</summary>

```gherkin
@test @proved @spotDarwinKeepsLinks
Scenario: a macOS archive keeps links
  Given linksKept("darwin-x64")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a Windows archive refuses links</summary>

```gherkin
@test @proved @spotWindowsRefusesLinks
Scenario: a Windows archive refuses links
  Given linksKept("win32-x64")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a platform-independent archive refuses links</summary>

```gherkin
@test @proved @spotAnyRefusesLinks
Scenario: a platform-independent archive refuses links
  Given linksKept("any")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a Linux archive keeps links: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinuxKeepsLinks
Scenario: a Linux archive keeps links: the opposite claim doesn't prove
  Given linksKept("linux-arm64")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a macOS archive keeps links: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteDarwinKeepsLinks
Scenario: a macOS archive keeps links: the opposite claim doesn't prove
  Given linksKept("darwin-x64")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a Windows archive refuses links: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteWindowsRefusesLinks
Scenario: a Windows archive refuses links: the opposite claim doesn't prove
  Given linksKept("win32-x64")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: a platform-independent archive refuses links: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteAnyRefusesLinks
Scenario: a platform-independent archive refuses links: the opposite claim doesn't prove
  Given linksKept("any")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

</details>

<details>
<summary>An entry is packed as a folder, a file or a symbolic link, and anything else is refused</summary>

```mermaid
flowchart LR
  F["lstat: a folder"] --> F1["folder"]
  G["lstat: a file"] --> G1["file"]
  L["lstat: a link"] --> L1["link"]
  S["lstat: a socket"] --> S1["refused"]
```

**Caption:** A folder, a file and a link are packed as what they are; a socket, FIFO or device is refused.

**Formal spec**

[`pack-zip-rules.ts:38-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L38-L44)

```typescript
/**
 * What an entry becomes from what lstat says it is: "folder", "file" or "link", or "" for anything else, such as a
 * socket, a FIFO or a device, which pack-zip refuses.
 */
export function entryKind(isFolder: boolean, isFile: boolean, isLink: boolean): string {
  // An entry is packed as a folder, a file or a symbolic link, and anything else is refused
  //@ ensures \result === (isFolder ? "folder" : isFile ? "file" : isLink ? "link" : "")
```

**Tests**

<details>
<summary>Scenario: a socket, FIFO or device is neither a folder, a file nor a link</summary>

```gherkin
@test @proved @spotOtherKindRefused
Scenario: a socket, FIFO or device is neither a folder, a file nor a link
  Given entryKind(false, false, false)
  When  the rule decides
  Then  the result === ""
```

</details>

<details>
<summary>Scenario: a symbolic link is packed as a link</summary>

```gherkin
@test @proved @spotLinkKind
Scenario: a symbolic link is packed as a link
  Given entryKind(false, false, true)
  When  the rule decides
  Then  the result === "link"
```

</details>

<details>
<summary>Scenario: a socket, FIFO or device is neither a folder, a file nor a link: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteOtherKindRefused
Scenario: a socket, FIFO or device is neither a folder, a file nor a link: the opposite claim doesn't prove
  Given entryKind(false, false, false)
  When  the rule decides
  Then  the claim that the result === "file" fails to prove
```

</details>

<details>
<summary>Scenario: a symbolic link is packed as a link: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkKind
Scenario: a symbolic link is packed as a link: the opposite claim doesn't prove
  Given entryKind(false, false, true)
  When  the rule decides
  Then  the claim that the result === "file" fails to prove
```

</details>

</details>

<details>
<summary>An entry is packed only when its name holds no backslash</summary>

```mermaid
flowchart LR
  A["..cache"] --> K["kept"]
  B["bin\tool"] --> R["refused: a backslash"]
```

**Caption:** A name that merely starts with two dots is kept; one holding a backslash, which Windows reads as a separator, is refused.

**Formal spec**

[`pack-zip-rules.ts:61-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L61-L64)

```typescript
/** Whether a name read from a folder is packed: not with a backslash, which Windows and the unpacker read as `/`. */
export function nameKept(name: string): boolean {
  // An entry is packed only when its name holds no backslash
  //@ ensures \result <==> forall(k: nat, k < name.length ==> name.slice(k, k + 1) !== "\\")
```

**Tests**

<details>
<summary>Scenario: a name with a backslash is refused</summary>

```gherkin
@test @proved @spotBackslashNameRefused
Scenario: a name with a backslash is refused
  Given nameKept("bin\\tool")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a name that merely starts with two dots is kept</summary>

```gherkin
@test @proved @spotDotsNameKept
Scenario: a name that merely starts with two dots is kept
  Given nameKept("..cache")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a name with a backslash is refused: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteBackslashNameRefused
Scenario: a name with a backslash is refused: the opposite claim doesn't prove
  Given nameKept("bin\\tool")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: a name that merely starts with two dots is kept: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteDotsNameKept
Scenario: a name that merely starts with two dots is kept: the opposite claim doesn't prove
  Given nameKept("..cache")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

</details>

<details>
<summary>Folders are packed with mode 0755, files with 0755 when they have an execute bit and 0644 otherwise, and links with 0777</summary>

```mermaid
flowchart LR
  F["folder"] --> M1["040755"]
  X["file with an execute bit"] --> M2["0100755"]
  P["file without one"] --> M3["0100644"]
  L["link"] --> M4["0120777"]
```

**Caption:** A folder gets 040755, a file 0100755 or 0100644 by its execute bit, and a link 0120777.

**Formal spec**

[`pack-zip-rules.ts:68-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L68-L76)

```typescript
/**
 * An entry's Unix mode, its file type and permission bits: a folder 040755, a link 0120777, and a file, `kind` "file",
 * 0100755 when it has an execute bit and 0100644 otherwise.
 */
export function entryMode(kind: string, executable: boolean): number {
  // Folders are packed with mode 0755, files with 0755 when they have an execute bit and 0644 otherwise, and links with 0777
  //@ ensures kind === "folder" ==> \result === 16877
  //@ ensures kind === "link" ==> \result === 41471
  //@ ensures kind !== "folder" && kind !== "link" ==> \result === (executable ? 33261 : 33188)
```

**Tests**

<details>
<summary>Scenario: a folder's mode is 040755</summary>

```gherkin
@test @proved @spotFolderMode
Scenario: a folder's mode is 040755
  Given entryMode("folder", false)
  When  the rule decides
  Then  the result === 16877
```

</details>

<details>
<summary>Scenario: a file with an execute bit has mode 0100755</summary>

```gherkin
@test @proved @spotExecutableFileMode
Scenario: a file with an execute bit has mode 0100755
  Given entryMode("file", true)
  When  the rule decides
  Then  the result === 33261
```

</details>

<details>
<summary>Scenario: a file without one has mode 0100644</summary>

```gherkin
@test @proved @spotPlainFileMode
Scenario: a file without one has mode 0100644
  Given entryMode("file", false)
  When  the rule decides
  Then  the result === 33188
```

</details>

<details>
<summary>Scenario: a link's mode is 0120777</summary>

```gherkin
@test @proved @spotLinkMode
Scenario: a link's mode is 0120777
  Given entryMode("link", false)
  When  the rule decides
  Then  the result === 41471
```

</details>

<details>
<summary>Scenario: a folder's mode is 040755: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteFolderMode
Scenario: a folder's mode is 040755: the opposite claim doesn't prove
  Given entryMode("folder", false)
  When  the rule decides
  Then  the claim that the result === 16893 fails to prove
```

</details>

<details>
<summary>Scenario: a file with an execute bit has mode 0100755: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteExecutableFileMode
Scenario: a file with an execute bit has mode 0100755: the opposite claim doesn't prove
  Given entryMode("file", true)
  When  the rule decides
  Then  the claim that the result === 33188 fails to prove
```

</details>

<details>
<summary>Scenario: a file without one has mode 0100644: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refutePlainFileMode
Scenario: a file without one has mode 0100644: the opposite claim doesn't prove
  Given entryMode("file", false)
  When  the rule decides
  Then  the claim that the result === 33261 fails to prove
```

</details>

<details>
<summary>Scenario: a link's mode is 0120777: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkMode
Scenario: a link's mode is 0120777: the opposite claim doesn't prove
  Given entryMode("link", false)
  When  the rule decides
  Then  the claim that the result === 41453 fails to prove
```

</details>

</details>

<details>
<summary>An entry's external attributes hold its Unix mode in their upper 16 bits, and a folder's also set MS-DOS's folder bit, 0x10</summary>

```mermaid
flowchart LR
  F["folder, mode 16877"] --> F1["16877 x 65536 + 16 = 1106051088"]
  L["link, mode 41471"] --> L1["41471 x 65536 = 2717843456"]
```

**Caption:** The mode fills the upper 16 bits; a folder adds MS-DOS's folder bit, 16, and a link doesn't.

**Formal spec**

[`pack-zip-rules.ts:82-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L82-L88)

```typescript
/**
 * An entry's external attributes in its directory record, from its Unix `mode`, the 16-bit value entryMode gives: the
 * mode in the upper 16 bits, and for a folder MS-DOS's folder bit too.
 */
export function externalAttributes(kind: string, mode: number): number {
  // An entry's external attributes hold its Unix mode in their upper 16 bits, and a folder's also set MS-DOS's folder bit, 0x10
  //@ ensures \result === mode * 65536 + (kind === "folder" ? 16 : 0)
```

**Tests**

<details>
<summary>Scenario: a folder's external attributes are 040755 in the upper 16 bits and the folder bit, 0x10</summary>

```gherkin
@test @proved @spotFolderAttributes
Scenario: a folder's external attributes are 040755 in the upper 16 bits and the folder bit, 0x10
  Given externalAttributes("folder", 16877)
  When  the rule decides
  Then  the result === 1106051088
```

</details>

<details>
<summary>Scenario: a link's external attributes are its mode, 0120777, in the upper 16 bits, and no folder bit</summary>

```gherkin
@test @proved @spotLinkAttributes
Scenario: a link's external attributes are its mode, 0120777, in the upper 16 bits, and no folder bit
  Given externalAttributes("link", 41471)
  When  the rule decides
  Then  the result === 2717843456
```

</details>

<details>
<summary>Scenario: a folder's external attributes are 040755 in the upper 16 bits and the folder bit, 0x10: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteFolderAttributes
Scenario: a folder's external attributes are 040755 in the upper 16 bits and the folder bit, 0x10: the opposite claim doesn't prove
  Given externalAttributes("folder", 16877)
  When  the rule decides
  Then  the claim that the result === 1106051072 fails to prove
```

</details>

<details>
<summary>Scenario: a link's external attributes are its mode, 0120777, in the upper 16 bits, and no folder bit: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkAttributes
Scenario: a link's external attributes are its mode, 0120777, in the upper 16 bits, and no folder bit: the opposite claim doesn't prove
  Given externalAttributes("link", 41471)
  When  the rule decides
  Then  the claim that the result === 2717843472 fails to prove
```

</details>

</details>

<details>
<summary>Folders and files are packed before links, and entries of the same rank in bytewise order of their UTF-8 names</summary>

```mermaid
flowchart LR
  A["entries: a, B, é, a/, link 0link, link Z"] --> B["B, a, a/, é, then 0link, Z"]
```

**Caption:** Files and folders come first, bytewise by UTF-8 name, so B (0x42) before a (0x61) and é (0xC3 0xA9) after a/; the links follow.

**Formal spec**

[`pack-zip-rules.ts:106-112`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L106-L112)

```typescript
/**
 * Whether the entry named by the UTF-8 bytes `aName` sorts before the one named `bName`: folders and files come first,
 * then links, each in bytewise order of their names.
 */
export function entryBefore(aLink: boolean, aName: number[], bLink: boolean, bName: number[]): boolean {
  // Folders and files are packed before links, and entries of the same rank in bytewise order of their UTF-8 names
  //@ ensures \result <==> ((!aLink && bLink) || (aLink === bLink && bytesBefore(aName, bName, 0)))
```

**Tests**

<details>
<summary>Scenario: a file comes before a link, whatever their names</summary>

```gherkin
@test @proved @spotFileBeforeLink
Scenario: a file comes before a link, whatever their names
  Given entryBefore(false, [], true, [])
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a name sorts before a longer one it starts</summary>

```gherkin
@test @proved @spotPrefixFirst
Scenario: a name sorts before a longer one it starts
  Given entryBefore(false, [], false, [0])
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: U+FFFD, first byte 0xEF, sorts before U+1F600, first byte 0xF0, though UTF-16 orders them the other way</summary>

```gherkin
@test @proved @spotUtf8Order
Scenario: U+FFFD, first byte 0xEF, sorts before U+1F600, first byte 0xF0, though UTF-16 orders them the other way
  Given entryBefore(false, [239], false, [240])
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: no entry sorts before one of the same name and rank</summary>

```gherkin
@test @proved @spotSameNameNotBefore
Scenario: no entry sorts before one of the same name and rank
  Given entryBefore(false, [], false, [])
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a file comes before a link, whatever their names: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteFileBeforeLink
Scenario: a file comes before a link, whatever their names: the opposite claim doesn't prove
  Given entryBefore(false, [], true, [])
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a name sorts before a longer one it starts: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refutePrefixFirst
Scenario: a name sorts before a longer one it starts: the opposite claim doesn't prove
  Given entryBefore(false, [], false, [0])
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: U+FFFD, first byte 0xEF, sorts before U+1F600, first byte 0xF0, though UTF-16 orders them the other way: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteUtf8Order
Scenario: U+FFFD, first byte 0xEF, sorts before U+1F600, first byte 0xF0, though UTF-16 orders them the other way: the opposite claim doesn't prove
  Given entryBefore(false, [239], false, [240])
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: no entry sorts before one of the same name and rank: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteSameNameNotBefore
Scenario: no entry sorts before one of the same name and rank: the opposite claim doesn't prove
  Given entryBefore(false, [], false, [])
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: entries sort as Buffer.compare orders their UTF-8 bytes, folders and files before links</summary>

```gherkin
@integration @passed
Scenario: entries sort as Buffer.compare orders their UTF-8 bytes, folders and files before links
  Given 400 generated names, lone surrogates and astral characters included
  When  entryBefore orders each pair, as links or not
  Then  it agrees with Buffer.compare on their UTF-8 bytes, folders and files first
```

</details>

</details>

<details>
<summary>An entry's name is marked UTF-8, flag 0x0800, exactly when one of its bytes is 128 or more</summary>

```mermaid
flowchart LR
  A["bin/lsc: every byte below 128"] --> Z["flags 0"]
  B["café: bytes 0xC3 0xA9"] --> U["flags 0x0800: UTF-8"]
```

**Caption:** An ASCII name sets no flag; a name with a byte of 128 or more is marked UTF-8.

**Formal spec**

[`pack-zip-rules.ts:117-122`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L117-L122)

```typescript
/** An entry's general purpose flags: bit 11, 0x0800, marks its name UTF-8, set when a byte of the name isn't ASCII. */
export function nameFlags(name: number[]): number {
  //@ type at nat
  // An entry's name is marked UTF-8, flag 0x0800, exactly when one of its bytes is 128 or more
  //@ ensures \result === 0 || \result === 2048
  //@ ensures \result === 0 <==> forall(j: nat, j < name.length ==> name[j] < 128)
```

**Tests**

<details>
<summary>Scenario: an ASCII name, bin/lsc, sets no flag</summary>

```gherkin
@test @proved @spotAsciiNameFlags
Scenario: an ASCII name, bin/lsc, sets no flag
  Given nameFlags([98, 105, 110, 47, 108, 115, 99])
  When  the rule decides
  Then  the result === 0
```

</details>

<details>
<summary>Scenario: a byte of 127, DEL, is still ASCII</summary>

```gherkin
@test @proved @spotDelIsAscii
Scenario: a byte of 127, DEL, is still ASCII
  Given nameFlags([97, 127])
  When  the rule decides
  Then  the result === 0
```

</details>

<details>
<summary>Scenario: a byte of 128 is the first that isn't</summary>

```gherkin
@test @proved @spotByte128NotAscii
Scenario: a byte of 128 is the first that isn't
  Given nameFlags([97, 128])
  When  the rule decides
  Then  the result === 2048
```

</details>

<details>
<summary>Scenario: a name with a byte of 128 or more, café, is marked UTF-8</summary>

```gherkin
@test @proved @spotUtf8NameFlags
Scenario: a name with a byte of 128 or more, café, is marked UTF-8
  Given nameFlags([99, 97, 102, 195, 169])
  When  the rule decides
  Then  the result === 2048
```

</details>

<details>
<summary>Scenario: an ASCII name, bin/lsc, sets no flag: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteAsciiNameFlags
Scenario: an ASCII name, bin/lsc, sets no flag: the opposite claim doesn't prove
  Given nameFlags([98, 105, 110, 47, 108, 115, 99])
  When  the rule decides
  Then  the claim that the result === 2048 fails to prove
```

</details>

<details>
<summary>Scenario: a byte of 127, DEL, is still ASCII: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteDelIsAscii
Scenario: a byte of 127, DEL, is still ASCII: the opposite claim doesn't prove
  Given nameFlags([97, 127])
  When  the rule decides
  Then  the claim that the result === 2048 fails to prove
```

</details>

<details>
<summary>Scenario: a byte of 128 is the first that isn't: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteByte128NotAscii
Scenario: a byte of 128 is the first that isn't: the opposite claim doesn't prove
  Given nameFlags([97, 128])
  When  the rule decides
  Then  the claim that the result === 0 fails to prove
```

</details>

<details>
<summary>Scenario: a name with a byte of 128 or more, café, is marked UTF-8: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteUtf8NameFlags
Scenario: a name with a byte of 128 or more, café, is marked UTF-8: the opposite claim doesn't prove
  Given nameFlags([99, 97, 102, 195, 169])
  When  the rule decides
  Then  the claim that the result === 0 fails to prove
```

</details>

</details>

<details>
<summary>A link's target is a relative POSIX path only when it isn't empty and has no leading slash, no backslash and no drive</summary>

```mermaid
flowchart LR
  A["../../outside"] --> Y["relative"]
  B["/usr/bin/env"] --> N["not relative"]
  C["b\file"] --> N
  D["C:tool"] --> N
  E["empty"] --> N
```

**Caption:** Only the spelling counts here: ../../outside is relative, and a leading slash, a backslash, a drive or nothing is not.

**Formal spec**

[`pack-zip-rules.ts:161-164`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L161-L164)

```typescript
/** Whether a link's target is a relative path spelled the POSIX way: not empty, no leading `/`, backslash or drive. */
export function relativeTarget(target: string): boolean {
  // A link's target is a relative POSIX path only when it isn't empty and has no leading slash, no backslash and no drive
  //@ ensures \result <==> (target !== "" && target.slice(0, 1) !== "/" && forall(k: nat, k < target.length ==> target.slice(k, k + 1) !== "\\") && !(isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":"))
```

**Tests**

<details>
<summary>Scenario: a target with a leading slash isn't relative</summary>

```gherkin
@test @proved @spotAbsoluteTargetNotRelative
Scenario: a target with a leading slash isn't relative
  Given relativeTarget("/usr/bin/env")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a target with a backslash isn't relative</summary>

```gherkin
@test @proved @spotBackslashTargetNotRelative
Scenario: a target with a backslash isn't relative
  Given relativeTarget("b\\file")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a target that climbs out is still spelled relative: leaving the root is the link rule's to refuse</summary>

```gherkin
@test @proved @spotClimbingTargetRelative
Scenario: a target that climbs out is still spelled relative: leaving the root is the link rule's to refuse
  Given relativeTarget("../../outside")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a target that starts with a drive isn't relative</summary>

```gherkin
@test @proved @spotDriveTargetNotRelative
Scenario: a target that starts with a drive isn't relative
  Given relativeTarget("C:tool")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: an empty target isn't relative</summary>

```gherkin
@test @proved @spotEmptyTargetNotRelative
Scenario: an empty target isn't relative
  Given relativeTarget("")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a target with a leading slash isn't relative: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteAbsoluteTargetNotRelative
Scenario: a target with a leading slash isn't relative: the opposite claim doesn't prove
  Given relativeTarget("/usr/bin/env")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: a target with a backslash isn't relative: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteBackslashTargetNotRelative
Scenario: a target with a backslash isn't relative: the opposite claim doesn't prove
  Given relativeTarget("b\\file")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: a target that climbs out is still spelled relative: leaving the root is the link rule's to refuse: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteClimbingTargetRelative
Scenario: a target that climbs out is still spelled relative: leaving the root is the link rule's to refuse: the opposite claim doesn't prove
  Given relativeTarget("../../outside")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a target that starts with a drive isn't relative: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteDriveTargetNotRelative
Scenario: a target that starts with a drive isn't relative: the opposite claim doesn't prove
  Given relativeTarget("C:tool")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: an empty target isn't relative: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteEmptyTargetNotRelative
Scenario: an empty target isn't relative: the opposite claim doesn't prove
  Given relativeTarget("")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

</details>

<details>
<summary>A link is packed only when its target is a relative POSIX path, with no leading slash, backslash or drive, that never climbs above the archive's root</summary>

```mermaid
flowchart LR
  A["b/up -> ../b/file"] --> K["kept: up to the root, down to b/file"]
  B["up -> ../outside"] --> R["refused: above the root"]
  C["b/x -> ../../root/b"] --> R2["refused: above the root, though it comes back"]
```

**Caption:** A link may climb to the root and back down, but a .. at the root refuses it, even when the rest would come back in.

**Formal spec**

[`pack-zip-rules.ts:169-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L169-L178)

```typescript
/**
 * Whether a link `depth` folders below the archive's root, to `target`, is packed, as far as the target's text says:
 * the target is a relative path spelled the POSIX way, with no leading `/`, backslash or drive, and read from the link's
 * folder it never leaves the root. These are image-unpack.mjs's own rules for a link it unpacks; that the target is
 * there, and stays inside past the links on the way, is for pack-zip.mjs's realpath check.
 */
export function linkKept(depth: number, target: string): boolean {
  //@ type depth nat
  // A link is packed only when its target is a relative POSIX path, with no leading slash, backslash or drive, that never climbs above the archive's root
  //@ ensures \result <==> (target !== "" && target.slice(0, 1) !== "/" && forall(k: nat, k < target.length ==> target.slice(k, k + 1) !== "\\") && !(isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":") && staysInside(target, 0, depth, ""))
```

**Tests**

<details>
<summary>Scenario: a link at the root to a file in a folder is kept</summary>

```gherkin
@test @proved @spotLinkInside
Scenario: a link at the root to a file in a folder is kept
  Given linkKept(0, "b/file")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a link in a folder may go up to the root and down again</summary>

```gherkin
@test @proved @spotLinkUpAndIn
Scenario: a link in a folder may go up to the root and down again
  Given linkKept(1, "../b/file")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a link in a folder may lead to the root itself</summary>

```gherkin
@test @proved @spotLinkToRoot
Scenario: a link in a folder may lead to the root itself
  Given linkKept(1, "..")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a link that goes up out of the root is refused</summary>

```gherkin
@test @proved @spotLinkLeavesRoot
Scenario: a link that goes up out of the root is refused
  Given linkKept(0, "../outside")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a link that leaves the root is refused even when the rest would come back in</summary>

```gherkin
@test @proved @spotLinkLeavesAndReturns
Scenario: a link that leaves the root is refused even when the rest would come back in
  Given linkKept(1, "../../root/b")
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a link to a name that merely starts with two dots is kept</summary>

```gherkin
@test @proved @spotLinkDotsName
Scenario: a link to a name that merely starts with two dots is kept
  Given linkKept(0, "..cache")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: empty and `.` parts go nowhere</summary>

```gherkin
@test @proved @spotLinkDotParts
Scenario: empty and `.` parts go nowhere
  Given linkKept(0, "./b//file")
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: a link at the root to a file in a folder is kept: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkInside
Scenario: a link at the root to a file in a folder is kept: the opposite claim doesn't prove
  Given linkKept(0, "b/file")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a link in a folder may go up to the root and down again: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkUpAndIn
Scenario: a link in a folder may go up to the root and down again: the opposite claim doesn't prove
  Given linkKept(1, "../b/file")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a link in a folder may lead to the root itself: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkToRoot
Scenario: a link in a folder may lead to the root itself: the opposite claim doesn't prove
  Given linkKept(1, "..")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: a link that goes up out of the root is refused: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkLeavesRoot
Scenario: a link that goes up out of the root is refused: the opposite claim doesn't prove
  Given linkKept(0, "../outside")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: a link that leaves the root is refused even when the rest would come back in: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkLeavesAndReturns
Scenario: a link that leaves the root is refused even when the rest would come back in: the opposite claim doesn't prove
  Given linkKept(1, "../../root/b")
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

<details>
<summary>Scenario: a link to a name that merely starts with two dots is kept: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkDotsName
Scenario: a link to a name that merely starts with two dots is kept: the opposite claim doesn't prove
  Given linkKept(0, "..cache")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: empty and `.` parts go nowhere: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteLinkDotParts
Scenario: empty and `.` parts go nowhere: the opposite claim doesn't prove
  Given linkKept(0, "./b//file")
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: the link rules are image-unpack.mjs's on every target, lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the link rules are image-unpack.mjs's on every target, lone surrogates included
  Given 20,000 generated targets of `/`, `.`, `..`, ..cache, backslashes, drives, lone surrogates and astral characters
  When  relativeTarget and linkKept decide each, from depths 0 to 3
  Then  each answer is image-unpack.mjs's spelling check and its walk's
```

</details>

<details>
<summary>Scenario: pack-zip's archive unpacks to the folder it packed</summary>

```gherkin
@integration @passed
Scenario: pack-zip's archive unpacks to the folder it packed
  Given a folder with nested folders, an executable, a UTF-8 name, a link up and back down and a link to ..cache
  When  pack-zip packs it for linux-x64 and image-unpack.mjs unpacks the archive
  Then  every name, mode, byte and link target is as it was
```

</details>

</details>

<details>
<summary>A file keeps its compressed bytes only when they are fewer than its own, and is stored as it is otherwise</summary>

```mermaid
flowchart LR
  A["10 bytes deflate to 7"] --> C["kept compressed, method 8"]
  B["10 bytes deflate to 10"] --> S["stored, method 0"]
```

**Caption:** A file keeps its compressed bytes only when they are fewer, and is stored otherwise.

**Formal spec**

[`pack-zip-rules.ts:184-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L184-L187)

```typescript
/** Whether a file is stored with its compressed bytes rather than as it is: only when they are fewer. */
export function keepsCompressed(compressedSize: number, size: number): boolean {
  // A file keeps its compressed bytes only when they are fewer than its own, and is stored as it is otherwise
  //@ ensures \result <==> compressedSize < size
```

**Tests**

<details>
<summary>Scenario: a file that compresses to as many bytes is stored</summary>

```gherkin
@test @proved @spotStoredWhenNotSmaller
Scenario: a file that compresses to as many bytes is stored
  Given keepsCompressed(10, 10)
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: a file that compresses to as many bytes is stored: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteStoredWhenNotSmaller
Scenario: a file that compresses to as many bytes is stored: the opposite claim doesn't prove
  Given keepsCompressed(10, 10)
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

</details>

<details>
<summary>An entry takes ZIP64 fields exactly when it is 4 GiB - 1 bytes or more</summary>

```mermaid
flowchart LR
  A["4294967294 bytes"] --> N["no ZIP64 field"]
  B["4294967295 bytes"] --> Y["ZIP64 field"]
```

**Caption:** An entry of 0xffffffff bytes or more takes ZIP64 fields; one a byte smaller doesn't.

**Formal spec**

[`pack-zip-rules.ts:191-194`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L191-L194)

```typescript
/** Whether an entry of `size` bytes takes a ZIP64 field: one of 4 GiB - 1 or more, too big for a 32-bit field. */
export function entryZip64(size: number): boolean {
  // An entry takes ZIP64 fields exactly when it is 4 GiB - 1 bytes or more
  //@ ensures \result <==> size >= 4294967295
```

**Tests**

<details>
<summary>Scenario: an entry of 0xffffffff bytes takes ZIP64 fields</summary>

```gherkin
@test @proved @spotZip64AtThreshold
Scenario: an entry of 0xffffffff bytes takes ZIP64 fields
  Given entryZip64(4294967295)
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: one a byte smaller doesn't</summary>

```gherkin
@test @proved @spotNoZip64Below
Scenario: one a byte smaller doesn't
  Given entryZip64(4294967294)
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: an entry of 0xffffffff bytes takes ZIP64 fields: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteZip64AtThreshold
Scenario: an entry of 0xffffffff bytes takes ZIP64 fields: the opposite claim doesn't prove
  Given entryZip64(4294967295)
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: one a byte smaller doesn't: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteNoZip64Below
Scenario: one a byte smaller doesn't: the opposite claim doesn't prove
  Given entryZip64(4294967294)
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

</details>

<details>
<summary>A size, compressed size or offset of 4 GiB - 1 or more is written as 0xffffffff, and its value goes in the ZIP64 field, in the order size, compressed size, offset</summary>

```mermaid
flowchart LR
  A["size 5000000000, compressed 300, offset 20"] --> F["fields 0xffffffff, 0xffffffff, 20"]
  A --> V["ZIP64 values 5000000000, 300"]
```

**Caption:** A 5 GB file puts both sizes in the ZIP64 field, size first, and keeps its small offset in the record.

**Formal spec**

[`pack-zip-rules.ts:198-208`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L198-L208)

```typescript
/**
 * An entry's directory record fields for its `size`, `compressed` size and `offset`, each 0xffffffff when it is that or
 * more, and then the ZIP64 field's values for those, in the format's order. The compressed size goes in the ZIP64 field
 * along with a size that does, as the format asks.
 */
export function directoryRecord(size: number, compressed: number, offset: number): DirectoryRecord {
  // A size, compressed size or offset of 4 GiB - 1 or more is written as 0xffffffff, and its value goes in the ZIP64 field, in the order size, compressed size, offset
  //@ ensures \result.fileSize === (size >= 4294967295 ? 4294967295 : size)
  //@ ensures \result.compressedSize === (size >= 4294967295 || compressed >= 4294967295 ? 4294967295 : compressed)
  //@ ensures \result.offset === (offset >= 4294967295 ? 4294967295 : offset)
  //@ ensures \result.values === (size >= 4294967295 ? [size, compressed] : compressed >= 4294967295 ? [compressed] : []).concat(offset >= 4294967295 ? [offset] : [])
```

**Tests**

<details>
<summary>Scenario: a small entry's record holds its own values and no ZIP64 field</summary>

```gherkin
@test @proved @spotRecordSmall
Scenario: a small entry's record holds its own values and no ZIP64 field
  Given directoryRecord(10, 7, 20)
  When  the rule decides
  Then  the result.fileSize === 10
  And   the result.compressedSize === 7
  And   the result.offset === 20
  And   the result.values === []
```

</details>

<details>
<summary>Scenario: a file of 5 GB puts both sizes in the ZIP64 field, the size first</summary>

```gherkin
@test @proved @spotRecordBigFile
Scenario: a file of 5 GB puts both sizes in the ZIP64 field, the size first
  Given directoryRecord(5000000000, 300, 20)
  When  the rule decides
  Then  the result.fileSize === 4294967295
  And   the result.compressedSize === 4294967295
  And   the result.offset === 20
  And   the result.values === [5000000000, 300]
```

</details>

<details>
<summary>Scenario: an entry past 4 GiB puts its offset alone in the ZIP64 field</summary>

```gherkin
@test @proved @spotRecordBigOffset
Scenario: an entry past 4 GiB puts its offset alone in the ZIP64 field
  Given directoryRecord(10, 7, 6000000000)
  When  the rule decides
  Then  the result.fileSize === 10
  And   the result.compressedSize === 7
  And   the result.offset === 4294967295
  And   the result.values === [6000000000]
```

</details>

<details>
<summary>Scenario: a small entry's record holds its own values and no ZIP64 field: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteRecordSmall
Scenario: a small entry's record holds its own values and no ZIP64 field: the opposite claim doesn't prove
  Given directoryRecord(10, 7, 20)
  When  the rule decides
  Then  the claim that the result.values.length === 1 fails to prove
```

</details>

<details>
<summary>Scenario: a file of 5 GB puts both sizes in the ZIP64 field, the size first: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteRecordBigFile
Scenario: a file of 5 GB puts both sizes in the ZIP64 field, the size first: the opposite claim doesn't prove
  Given directoryRecord(5000000000, 300, 20)
  When  the rule decides
  Then  the claim that the result.compressedSize === 300 fails to prove
```

</details>

<details>
<summary>Scenario: an entry past 4 GiB puts its offset alone in the ZIP64 field: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteRecordBigOffset
Scenario: an entry past 4 GiB puts its offset alone in the ZIP64 field: the opposite claim doesn't prove
  Given directoryRecord(10, 7, 6000000000)
  When  the rule decides
  Then  the claim that the result.values.length === 3 fails to prove
```

</details>

</details>

<details>
<summary>The unpacker's ZIP64 rule reads back the size, compressed size and offset of every directory record pack-zip writes as they were</summary>

```mermaid
flowchart LR
  A["size 5000000000, compressed 300, offset 20"] --> R["directoryRecord"]
  R --> Z["zip64Sizes, the unpacker's rule"]
  Z --> B["5000000000, 300, 20"]
```

**Caption:** What pack-zip writes for a 5 GB file, the unpacker's ZIP64 rule reads back as the same size, compressed size and offset.

**Formal spec**

[`pack-zip-rules.ts:222-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L222-L232)

```typescript
/**
 * What unpack-rules.ts's zip64Sizes, the unpacker's rule, reads from the directory record pack-zip writes for an entry
 * of `size` bytes, `compressed` of them stored, at `offset`. pack-zip.mjs doesn't call it: it states, proved, that what
 * pack-zip writes the unpacker reads back as it was.
 */
export function readBack(size: number, compressed: number, offset: number): EntrySizes {
  // The unpacker's ZIP64 rule reads back the size, compressed size and offset of every directory record pack-zip writes as they were
  //@ ensures \result.ok
  //@ ensures \result.fileSize === size
  //@ ensures \result.compressedSize === compressed
  //@ ensures \result.offset === offset
```

**Tests**

<details>
<summary>Scenario: every directory record pack-zip writes reads back as it was, at and around each 4 GiB boundary</summary>

```gherkin
@integration @passed
Scenario: every directory record pack-zip writes reads back as it was, at and around each 4 GiB boundary
  Given sizes, compressed sizes and offsets of 0, 1, 2^32 - 2, 2^32 - 1, 2^32 and 2^53 - 1
  When  readBack reads each record back through zip64Sizes
  Then  it gives the same three values
```

</details>

</details>

<details>
<summary>The archive ends with the ZIP64 end records exactly when an entry took a ZIP64 field, it has 65,535 entries or more, or its directory starts at or is 4 GiB - 1 bytes or more</summary>

```mermaid
flowchart LR
  A["65535 entries"] --> Y["ZIP64 end records"]
  B["3 entries, one with a ZIP64 field"] --> Y
  C["65534 entries, directory below 4 GiB - 1"] --> N["no ZIP64 end records"]
```

**Caption:** 65,535 entries, or one entry with a ZIP64 field, ends the archive with the ZIP64 records; fewer entries in a smaller archive don't.

**Formal spec**

[`pack-zip-rules.ts:237-243`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L237-L243)

```typescript
/**
 * Whether the archive ends with the ZIP64 end records: when an entry took a ZIP64 field, there are 65,535 entries or
 * more, or the directory starts at, or is, 4 GiB - 1 bytes or more.
 */
export function zip64End(anyEntryZip64: boolean, count: number, directoryStart: number, directorySize: number): boolean {
  // The archive ends with the ZIP64 end records exactly when an entry took a ZIP64 field, it has 65,535 entries or more, or its directory starts at or is 4 GiB - 1 bytes or more
  //@ ensures \result <==> (anyEntryZip64 || count >= 65535 || directoryStart >= 4294967295 || directorySize >= 4294967295)
```

**Tests**

<details>
<summary>Scenario: an archive of 65,535 entries ends with the ZIP64 records</summary>

```gherkin
@test @proved @spotZip64EndAtEntries
Scenario: an archive of 65,535 entries ends with the ZIP64 records
  Given zip64End(false, 65535, 0, 0)
  When  the rule decides
  Then  the result === true
```

</details>

<details>
<summary>Scenario: one with fewer entries, and a directory starting and running below 4 GiB - 1, doesn't</summary>

```gherkin
@test @proved @spotNoZip64EndBelow
Scenario: one with fewer entries, and a directory starting and running below 4 GiB - 1, doesn't
  Given zip64End(false, 65534, 4294967294, 4294967294)
  When  the rule decides
  Then  the result === false
```

</details>

<details>
<summary>Scenario: an archive of 65,535 entries ends with the ZIP64 records: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteZip64EndAtEntries
Scenario: an archive of 65,535 entries ends with the ZIP64 records: the opposite claim doesn't prove
  Given zip64End(false, 65535, 0, 0)
  When  the rule decides
  Then  the claim that the result === false fails to prove
```

</details>

<details>
<summary>Scenario: one with fewer entries, and a directory starting and running below 4 GiB - 1, doesn't: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteNoZip64EndBelow
Scenario: one with fewer entries, and a directory starting and running below 4 GiB - 1, doesn't: the opposite claim doesn't prove
  Given zip64End(false, 65534, 4294967294, 4294967294)
  When  the rule decides
  Then  the claim that the result === true fails to prove
```

</details>

</details>

<details>
<summary>An entry needs zip 6.3 when it is zstd's, method 93, 4.5 when it has ZIP64 fields, and 2.0 otherwise</summary>

```mermaid
flowchart LR
  Z["zstd, method 93"] --> V1["6.3"]
  D["deflate with ZIP64 fields"] --> V2["4.5"]
  S["stored, no ZIP64"] --> V3["2.0"]
```

**Caption:** A zstd entry needs zip 6.3, a ZIP64 one 4.5, and any other 2.0.

**Formal spec**

[`pack-zip-rules.ts:247-250`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/pack-zip-rules.ts#L247-L250)

```typescript
/** The zip version an entry needs to be read: 6.3 for zstd, method 93, 4.5 for ZIP64 fields, and 2.0 otherwise. */
export function versionNeeded(method: number, zip64: boolean): number {
  // An entry needs zip 6.3 when it is zstd's, method 93, 4.5 when it has ZIP64 fields, and 2.0 otherwise
  //@ ensures \result === (method === 93 ? 63 : zip64 ? 45 : 20)
```

**Tests**

<details>
<summary>Scenario: a zstd entry needs zip 6.3, ZIP64 or not</summary>

```gherkin
@test @proved @spotZstdVersion
Scenario: a zstd entry needs zip 6.3, ZIP64 or not
  Given versionNeeded(93, true)
  When  the rule decides
  Then  the result === 63
```

</details>

<details>
<summary>Scenario: a deflated entry with ZIP64 fields needs 4.5</summary>

```gherkin
@test @proved @spotZip64Version
Scenario: a deflated entry with ZIP64 fields needs 4.5
  Given versionNeeded(8, true)
  When  the rule decides
  Then  the result === 45
```

</details>

<details>
<summary>Scenario: a stored entry without them needs 2.0</summary>

```gherkin
@test @proved @spotPlainVersion
Scenario: a stored entry without them needs 2.0
  Given versionNeeded(0, false)
  When  the rule decides
  Then  the result === 20
```

</details>

<details>
<summary>Scenario: a zstd entry needs zip 6.3, ZIP64 or not: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteZstdVersion
Scenario: a zstd entry needs zip 6.3, ZIP64 or not: the opposite claim doesn't prove
  Given versionNeeded(93, true)
  When  the rule decides
  Then  the claim that the result === 45 fails to prove
```

</details>

<details>
<summary>Scenario: a deflated entry with ZIP64 fields needs 4.5: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refuteZip64Version
Scenario: a deflated entry with ZIP64 fields needs 4.5: the opposite claim doesn't prove
  Given versionNeeded(8, true)
  When  the rule decides
  Then  the claim that the result === 20 fails to prove
```

</details>

<details>
<summary>Scenario: a stored entry without them needs 2.0: the opposite claim doesn't prove</summary>

```gherkin
@test @refuted @refutePlainVersion
Scenario: a stored entry without them needs 2.0: the opposite claim doesn't prove
  Given versionNeeded(0, false)
  When  the rule decides
  Then  the claim that the result === 45 fails to prove
```

</details>

</details>

<details>
<summary>The glibc reader takes from readelf's text each GLIBC_ version, a number and dot-separated numbers, in order, and no name of any other form, such as GLIBC_PRIVATE</summary>

```mermaid
flowchart LR
  T["Name: GLIBC_2.17 Name: GLIBC_PRIVATE Name: GLIBC_2.17.3x Name: GLIBC_2.34"] --> R["glibcVersions"]
  R --> A["2.17"]
  R --> B["2.17"]
  R --> C["2.34"]
  R -.-> N["GLIBC_PRIVATE: no version"]
```

**Caption:** glibcVersions reads 2.17, then 2.17 from 2.17.3x, whose last group a letter follows, then 2.34, and nothing from GLIBC_PRIVATE. Value domain: readelf's text, fields under 2^53; Lean's Unicode characters and Node's UTF-16 code units agree, since the rules compare only ASCII at ASCII characters (domain test with lone surrogates and astral characters).

**Formal spec**

[`glibc-floor-rules.ts:128-132`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L128-L132)

```typescript
export function glibcVersions(text: string): string[] {
  //@ type i nat
  // The glibc reader takes from readelf's text each GLIBC_ version, a number and dot-separated numbers, in order, and no name of any other form, such as GLIBC_PRIVATE
  //@ ensures \result === versionsFrom(text, 0)
  //@ ensures forall(k: nat, k < \result.length ==> readableFrom(\result[k], 0) && \result[k] !== "")
```

[`glibc-floor-rules.ts:65-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L65-L73)

```typescript
//@ pure
export function versionsFrom(text: string, i: number): string[] {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return [];
  const stop = versionEnd(text, i + 12);
  if (text.slice(i, i + 12) === "Name: GLIBC_" && stop >= 0) return [text.slice(i + 12, stop)].concat(versionsFrom(text, i + 1));
  return versionsFrom(text, i + 1);
}
```

[`glibc-floor-rules.ts:57-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L57-L62)

```typescript
//@ pure
export function versionEnd(s: string, p: number): number {
  //@ type p nat
  if (p < s.length && isDigit(s.slice(p, p + 1))) return versionEndFrom(s, p, 0, 0, false);
  return -1;
}
```

[`glibc-floor-rules.ts:41-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L41-L54)

```typescript
//@ pure
export function versionEndFrom(s: string, i: number, first: number, prev: number, inGroup: boolean): number {
  //@ type i nat
  //@ type first nat
  //@ type prev nat
  //@ decreases s.length - i
  if (i < s.length && isDigit(s.slice(i, i + 1))) return versionEndFrom(s, i + 1, first, prev, inGroup);
  const more = i + 1 < s.length && s.slice(i, i + 1) === "." && isDigit(s.slice(i + 1, i + 2));
  if (!inGroup) return more ? versionEndFrom(s, i + 1, i, i, true) : -1;
  if (more) return versionEndFrom(s, i + 1, first, i, true);
  if (!isWordChar(s.slice(i, i + 1))) return i;
  if (prev > first) return prev;
  return -1;
}
```

[`glibc-floor-rules.ts:76-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L76-L83)

```typescript
//@ pure
export function readableFrom(s: string, k: number): boolean {
  //@ type k nat
  //@ decreases s.length - k
  if (k >= s.length) return true;
  if (!isDigit(s.slice(k, k + 1)) && s.slice(k, k + 1) !== ".") return false;
  return readableFrom(s, k + 1);
}
```

**Tests**

<details>
<summary>Scenario: spotVersionsInOrder</summary>

```gherkin
@test @proved @spotVersionsInOrder
Scenario: spotVersionsInOrder
  Given readelf's text "Name: GLIBC_2.17 Name: GLIBC_2.34"
  When  the reader reads it
  Then  it gives ["2.17", "2.34"]
```

</details>

<details>
<summary>Scenario: spotNamesRefused</summary>

```gherkin
@test @proved @spotNamesRefused
Scenario: spotNamesRefused
  Given readelf's text "Name: GLIBC_PRIVATE Name: GLIBC_2 Name: GLIBC_2.17x"
  When  the reader reads it
  Then  it gives no version
```

</details>

<details>
<summary>Scenario: spotLastGroupDropped</summary>

```gherkin
@test @proved @spotLastGroupDropped
Scenario: spotLastGroupDropped
  Given readelf's text "Name: GLIBC_2.17.3x"
  When  the reader reads it
  Then  it gives ["2.17"]
```

</details>

<details>
<summary>Scenario: spotWordCharacters</summary>

```gherkin
@test @proved @spotWordCharacters
Scenario: spotWordCharacters
  Given readelf's text "Name: GLIBC_2.1A Name: GLIBC_2.1z Name: GLIBC_2.1_ Name: GLIBC_2.1-"
  When  the reader reads it
  Then  it gives ["2.1"], from the last name only
```

</details>

<details>
<summary>Scenario: spotTrailingDot</summary>

```gherkin
@test @proved @spotTrailingDot
Scenario: spotTrailingDot
  Given readelf's text "Name: GLIBC_2.38."
  When  the reader reads it
  Then  it gives ["2.38"]
```

</details>

<details>
<summary>Scenario: refuteVersionsReversed</summary>

```gherkin
@test @refuted @refuteVersionsReversed
Scenario: refuteVersionsReversed
  Given readelf's text "Name: GLIBC_2.17 Name: GLIBC_2.34"
  When  a claim says the first version read is "2.34"
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteLetterAfterNumberRead</summary>

```gherkin
@test @refuted @refuteLetterAfterNumberRead
Scenario: refuteLetterAfterNumberRead
  Given the text of spotNamesRefused
  When  a claim says one version is read
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteLastGroupKept</summary>

```gherkin
@test @refuted @refuteLastGroupKept
Scenario: refuteLastGroupKept
  Given readelf's text "Name: GLIBC_2.17.3x"
  When  a claim says it reads "2.17.3"
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteCapitalLetterEndsVersion</summary>

```gherkin
@test @refuted @refuteCapitalLetterEndsVersion
Scenario: refuteCapitalLetterEndsVersion
  Given the text of spotWordCharacters
  When  a claim says two versions are read
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteTrailingDotKept</summary>

```gherkin
@test @refuted @refuteTrailingDotKept
Scenario: refuteTrailingDotKept
  Given readelf's text "Name: GLIBC_2.38."
  When  a claim says it reads "2.38."
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: glibcVersions reads readelf's text as the regular expression glibc-floor.mjs used did, and as its definition says</summary>

```gherkin
@integration @passed
Scenario: glibcVersions reads readelf's text as the regular expression glibc-floor.mjs used did, and as its definition says
  Given every text of up to four pieces (Name: GLIBC_, digits, dots, x, A, Z, z, _, -, PRIVATE, an astral character, both lone surrogates, é) and 20,000 seeded readelf-like texts
  When  glibcVersions reads each
  Then  it gives what /Name: GLIBC_([0-9]+(?:\.[0-9]+)+)\b/g gives, and versionsFrom(text, 0), each version readable and non-empty
```

</details>

<details>
<summary>Scenario: versionEndOf ends a version where its definition does, from every place in every text</summary>

```gherkin
@integration @passed
Scenario: versionEndOf ends a version where its definition does, from every place in every text
  Given 13 texts with groups, trailing dots, letters, _ and surrogates
  When  versionEndOf reads from every index
  Then  it gives versionEnd's answer
```

</details>

</details>

<details>
<summary>A platform's floor is the first of the versions its files need that is at least every one of them, so a glibc is at least it exactly when it is at least each; none when they need none</summary>

```mermaid
flowchart LR
  V["needed: 2.4, 2.34, 2.17"] --> F["floorIndex: 1, so 2.34"]
  F --> H1["host 2.35: at least 2.34, and at least each"]
  F --> H2["host 2.33: below 2.34, so not at least each"]
```

**Caption:** 2.34 is the floor because 34 is the largest second number; a host passes 2.34 exactly when it passes 2.4, 2.34 and 2.17. Value domain: readelf's text, fields under 2^53; Lean's Unicode characters and Node's UTF-16 code units agree, since the rules compare only ASCII at ASCII characters (domain test with lone surrogates and astral characters).

**Formal spec**

[`glibc-floor-rules.ts:314-322`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L314-L322)

```typescript
export function floorIndex(versions: string[]): number {
  //@ type k nat
  //@ requires forall(j: nat, j < versions.length ==> readableFrom(versions[j], 0))
  // A platform's floor is the first of the versions its files need that is at least every one of them, so a glibc is at least it exactly when it is at least each; none when they need none
  //@ ensures \result >= 0 - 1 && \result < versions.length
  //@ ensures \result < 0 <==> versions.length === 0
  //@ ensures \result >= 0 ==> forall(j: nat, j < versions.length ==> atLeastFrom(versions[\result], versions[j], 0))
  //@ ensures \result >= 0 ==> forall(j: nat, j < \result ==> !atLeastFrom(versions[j], versions[\result], 0))
  //@ ensures \result >= 0 ==> forall(h: string, atLeastFrom(h, versions[\result], 0) <==> forall(j: nat, j < versions.length ==> atLeastFrom(h, versions[j], 0)))
```

[`glibc-floor-rules.ts:218-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L218-L228)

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

[`glibc-floor-rules.ts:205-211`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L205-L211)

```typescript
//@ pure
export function fieldAt(s: string, k: number): number {
  //@ type k nat
  const start = fieldStart(s, k);
  if (start > s.length) return 0;
  return fieldFrom(s, start, 0);
}
```

**Tests**

<details>
<summary>Scenario: spotNewestByNumber</summary>

```gherkin
@test @proved @spotNewestByNumber
Scenario: spotNewestByNumber
  Given the versions ["2.4", "2.34", "2.17"]
  When  the floor is chosen
  Then  it is index 1, "2.34"
```

</details>

<details>
<summary>Scenario: spotFirstOfEqual</summary>

```gherkin
@test @proved @spotFirstOfEqual
Scenario: spotFirstOfEqual
  Given the versions ["2.38", "2.038", "2.4"]
  When  the floor is chosen
  Then  it is index 0, the first of the equal two
```

</details>

<details>
<summary>Scenario: spotThirdField</summary>

```gherkin
@test @proved @spotThirdField
Scenario: spotThirdField
  Given the versions ["2.17", "2.17.1"]
  When  the floor is chosen
  Then  it is index 1
```

</details>

<details>
<summary>Scenario: spotNoVersions</summary>

```gherkin
@test @proved @spotNoVersions
Scenario: spotNoVersions
  Given no versions
  When  the floor is chosen
  Then  it is -1, no floor
```

</details>

<details>
<summary>Scenario: spotDigitValues</summary>

```gherkin
@test @proved @spotDigitValues
Scenario: spotDigitValues
  Given the characters 0 to 9 and .
  When  the order reads each as a field's digit
  Then  they are 0 to 9, and . is -1
```

</details>

<details>
<summary>Scenario: refuteLaterIsNewer</summary>

```gherkin
@test @refuted @refuteLaterIsNewer
Scenario: refuteLaterIsNewer
  Given the versions ["2.4", "2.34", "2.17"]
  When  a claim says the floor is the last, index 2
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteLaterEqualKept</summary>

```gherkin
@test @refuted @refuteLaterEqualKept
Scenario: refuteLaterEqualKept
  Given the versions ["2.38", "2.038", "2.4"]
  When  a claim says the floor is index 1
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteThirdFieldIgnored</summary>

```gherkin
@test @refuted @refuteThirdFieldIgnored
Scenario: refuteThirdFieldIgnored
  Given the versions ["2.17", "2.17.1"]
  When  a claim says the floor is index 0
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteFloorWithoutVersions</summary>

```gherkin
@test @refuted @refuteFloorWithoutVersions
Scenario: refuteFloorWithoutVersions
  Given no versions
  When  a claim says the floor is index 0
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteNineReadAsEight</summary>

```gherkin
@test @refuted @refuteNineReadAsEight
Scenario: refuteNineReadAsEight
  Given the digit 9
  When  a claim says it reads as 8
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: floorIndex picks the version glibc-floor.mjs picked, and meets its contract</summary>

```gherkin
@integration @passed
Scenario: floorIndex picks the version glibc-floor.mjs picked, and meets its contract
  Given 120,000 seeded lists of up to 5 versions of 1 to 3 fields, every digit and leading zeros included, and a host glibc
  When  floorIndex chooses
  Then  it is glibc-floor.mjs's old choice, at least every version, newer than every earlier one, and the host is at least it exactly when it is at least every version
```

</details>

</details>

<details>
<summary>The platform of an ELF file is linux-x64 for machine 62 and linux-arm64 for machine 183, read in the file's own byte order, and none for any other machine</summary>

```mermaid
flowchart LR
  A["EI_DATA 1, bytes 62 0"] --> X["machine 62: linux-x64"]
  B["EI_DATA 2, bytes 0 183"] --> Y["machine 183: linux-arm64"]
  C["EI_DATA 2, bytes 62 0"] --> Z["machine 15872: none"]
```

**Caption:** The machine field is read little-endian unless EI_DATA is 2, so 62 0 is x86-64 only in a little-endian file. Value domain: readelf's text, fields under 2^53; Lean's Unicode characters and Node's UTF-16 code units agree, since the rules compare only ASCII at ASCII characters (domain test with lone surrogates and astral characters).

**Formal spec**

[`glibc-floor-rules.ts:355-357`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L355-L357)

```typescript
export function platformOf(data: number, low: number, high: number): string {
  // The platform of an ELF file is linux-x64 for machine 62 and linux-arm64 for machine 183, read in the file's own byte order, and none for any other machine
  //@ ensures \result === (machineOf(data, low, high) === 62 ? "linux-x64" : machineOf(data, low, high) === 183 ? "linux-arm64" : "")
```

[`glibc-floor-rules.ts:344-349`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/glibc-floor-rules.ts#L344-L349)

```typescript
//@ pure
export function machineOf(data: number, low: number, high: number): number {
  // Note: a call is the rule itself, which platformOf's contract names.
  //@ ensures \result === machineOf(data, low, high)
  return data === 2 ? low * 256 + high : high * 256 + low;
}
```

**Tests**

<details>
<summary>Scenario: spotPlatforms</summary>

```gherkin
@test @proved @spotPlatforms
Scenario: spotPlatforms
  Given headers (2, 0, 183), (2, 62, 0), (1, 62, 0) and (1, 183, 0)
  When  their platforms are read
  Then  they are linux-arm64, none, linux-x64 and linux-arm64
```

</details>

<details>
<summary>Scenario: spotMachines</summary>

```gherkin
@test @proved @spotMachines
Scenario: spotMachines
  Given headers (1, 52, 18), (2, 52, 18), (1, 255, 255) and (2, 1, 0)
  When  their machine fields are read
  Then  they are 4660, 13330, 65535 and 256
```

</details>

<details>
<summary>Scenario: refuteByteOrderIgnored</summary>

```gherkin
@test @refuted @refuteByteOrderIgnored
Scenario: refuteByteOrderIgnored
  Given the big-endian header (2, 62, 0)
  When  a claim says it is linux-x64
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: refuteBigEndianReadLittle</summary>

```gherkin
@test @refuted @refuteBigEndianReadLittle
Scenario: refuteBigEndianReadLittle
  Given the big-endian header (2, 52, 18)
  When  a claim says its machine field is 4660
  Then  it fails to prove
```

</details>

<details>
<summary>Scenario: machineOf reads the machine field as Buffer does, and platformOf names the platform glibc-floor.mjs named, for every byte order and machine</summary>

```gherkin
@integration @passed
Scenario: machineOf reads the machine field as Buffer does, and platformOf names the platform glibc-floor.mjs named, for every byte order and machine
  Given every EI_DATA byte from 0 to 3 and every pair of machine bytes
  When  machineOf and platformOf read them
  Then  machineOf is Buffer's readUInt16BE or readUInt16LE, and platformOf names glibc-floor.mjs's old platform, "" for none
```

</details>

</details>

<details>
<summary>The readers run as loops, so no text or version deepens the stack</summary>

```mermaid
flowchart LR
  T["Name: GLIBC_2.17 repeated 12,000 times"] --> R["glibcVersions: 12,000 versions"]
  L["1.1.1... 200,001 characters"] --> E["versionEndOf: its whole length"]
```

**Caption:** Long texts and versions are read by loops proved equal to the recursive definitions, so they never run out of stack.

**Tests**

<details>
<summary>Scenario: the readers run as loops: texts and versions of 200,000 characters don't run out of stack</summary>

```gherkin
@integration @passed
Scenario: the readers run as loops: texts and versions of 200,000 characters don't run out of stack
  Given a text naming GLIBC_2.17 12,000 times and a version of 200,001 characters
  When  the rules read them
  Then  they give 12,000 versions, the whole version, and the floor 2.17
```

</details>

</details>

<details>
<summary>glibc-floor.mjs writes what it wrote before</summary>

```mermaid
flowchart LR
  D["Verus folder"] --> O["main's glibc-floor.mjs: linux-x64 needs glibc 2.39"]
  D --> N["this one: linux-x64 needs glibc 2.39"]
  O --> S["same output and pdd-kit-build.json"]
  N --> S
```

**Caption:** On the same folders, the old script and the one that calls the proved rules print the same floors and write the same JSON.

**Tests**

<details>
<summary>Scenario: main's glibc-floor.mjs and this one, run on the same folders, print the same lines and write the same pdd-kit-build.json</summary>

```gherkin
@integration @passed
Scenario: main's glibc-floor.mjs and this one, run on the same folders, print the same lines and write the same pdd-kit-build.json
  Given a mixed folder (x86-64 binaries, an AArch64-marked and a LoongArch-marked binary, a jar with x86-64, AArch64, LoongArch, Windows and non-ELF entries), that jar alone, a folder with no ELF file, the installed Temurin JRE and the installed Verus
  When  both scripts run on copies
  Then  their output and the JSON are byte-identical
```

</details>

</details>

<details>
<summary>An end record is read only when it ends the file and is for one disk, and either its directory ends where it starts or a ZIP64 locator for one disk stands right before it</summary>

```mermaid
flowchart LR
  T["the file's last bytes"] --> L["the last PK\\5\\6 whose comment ends the file"] --> D{"one disk?"}
  D -- no --> X["refused"]
  D -- yes --> K{"ZIP64 locator right before it?"}
  K -- no --> S{"count, size, start saturated?"}
  S -- yes --> X
  S -- no --> E{"directory ends where the end record starts?"}
  E -- no --> X
  E -- yes --> P["the directory: start, size, count"]
  K -- yes --> O{"locator: disk 0 of 1, offset below 2^53?"}
  O -- no --> X
  O -- yes --> Z["read the ZIP64 end record it names"]
```

**Caption:** The end record read is the last one that ends the file. Its directory must end where it starts, unless a ZIP64 locator stands before it, as pack-zip writes one whenever an entry needs ZIP64.

**Formal spec**

[`zip-read-rules.ts:169-182`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L169-L182)

```typescript
export function endRecordAt(tail: Byte[], e: number, tailStart: number): Place {
  //@ type e nat
  //@ type tailStart nat
  // An end record is read only when it ends the file and is for one disk, and either its directory ends where it starts or a ZIP64 locator for one disk stands right before it
  //@ ensures \result.ok <==> (endsAt(tail, e) && oneDisk(tail, e) && (locatorBefore(tail, e) ? locatorOk(tail, e) : !endSaturated(tail, e) && u32(tail, e + 16) + u32(tail, e + 12) === tailStart + e))
  //@ ensures \result.ok ==> \result.zip64 === locatorBefore(tail, e) && \result.count === u16(tail, e + 10) && \result.size === u32(tail, e + 12) && \result.start === u32(tail, e + 16)
  //@ ensures \result.ok && \result.zip64 ==> e >= 20 && \result.recordAt === u64(tail, e - 12) && \result.locatorAt === tailStart + (e - 20)
  //@ ensures \result.ok && !\result.zip64 ==> \result.start + \result.size === tailStart + e
  //@ ensures !\result.ok ==> !\result.zip64
  //@ ensures !\result.ok ==> \result.recordAt === 0
  //@ ensures !\result.ok ==> \result.locatorAt === 0
  //@ ensures !\result.ok ==> \result.count === 0
  //@ ensures !\result.ok ==> \result.start === 0
  //@ ensures !\result.ok ==> \result.size === 0
```

[`zip-read-rules.ts:88-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L88-L98)

```typescript
/**
 * Whether an end record starts at `e` of `tail`, the file's last bytes: its signature, PK\5\6, stands there, and its
 * comment, as long as its last field says, ends exactly where the file does.
 */
//@ pure
export function endsAt(tail: Byte[], e: number): boolean {
  //@ type e nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === endsAt(tail, e)
  return e + 22 <= tail.length && u32(tail, e) === 101010256 && e + 22 + u16(tail, e + 20) === tail.length;
}
```

[`zip-read-rules.ts:133-138`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L133-L138)

```typescript
/** Whether the end record at `e` of `tail` is for one disk: both its disk numbers are 0, and the count on this disk is the whole count. */
//@ pure
export function oneDisk(tail: Byte[], e: number): boolean {
  //@ type e nat
  return u16(tail, e + 4) === 0 && u16(tail, e + 6) === 0 && u16(tail, e + 8) === u16(tail, e + 10);
}
```

[`zip-read-rules.ts:140-145`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L140-L145)

```typescript
/** Whether a ZIP64 locator's signature, PK\6\7, stands in the 20 bytes right before the end record at `e` of `tail`. */
//@ pure
export function locatorBefore(tail: Byte[], e: number): boolean {
  //@ type e nat
  return e >= 20 && u32(tail, e - 20) === 117853008;
}
```

[`zip-read-rules.ts:147-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L147-L152)

```typescript
/** Whether the end record at `e` of `tail` leaves its count (0xffff), directory size or directory start (0xffffffff) to ZIP64. */
//@ pure
export function endSaturated(tail: Byte[], e: number): boolean {
  //@ type e nat
  return u16(tail, e + 10) === 65535 || u32(tail, e + 12) === 4294967295 || u32(tail, e + 16) === 4294967295;
}
```

[`zip-read-rules.ts:154-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L154-L162)

```typescript
/**
 * Whether the ZIP64 locator before the end record at `e` of `tail` is for one disk: the ZIP64 end record is on disk 0
 * of 1, at an offset below 2^53.
 */
//@ pure
export function locatorOk(tail: Byte[], e: number): boolean {
  //@ type e nat
  return e >= 20 && u32(tail, e - 16) === 0 && exact(tail, e - 12) && u32(tail, e - 4) === 1;
}
```

**Tests**

<details>
<summary>Scenario: an archive with no entries is its end record alone, its empty directory ending where the end record starts</summary>

```gherkin
@test @proved @spotEmptyArchive
Scenario: an archive with no entries is its end record alone, its empty directory ending where the end record starts
  Given the 22 bytes of an end record for no entries, at the file's start
  When  the rule reads it
  Then  an archive with no entries is its end record alone, its empty directory ending where the end record starts.
```

</details>

<details>
<summary>Scenario: refuted: the empty archive's count is 1</summary>

```gherkin
@test @refuted @refuteEmptyArchiveHasAnEntry
Scenario: refuted: the empty archive's count is 1
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the empty archive's count is 1, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the directory's start and size come from the end record, and the directory ends where the end record starts</summary>

```gherkin
@test @proved @spotDirectoryRightBefore
Scenario: the directory's start and size come from the end record, and the directory ends where the end record starts
  Given 10 bytes of directory then an end record for 1 entry, 10 bytes from 100, the tail starting at 100
  When  the rule reads it
  Then  the directory's start and size come from the end record, and the directory ends where the end record starts.
```

</details>

<details>
<summary>Scenario: refuted: its directory starts at 110</summary>

```gherkin
@test @refuted @refuteDirectoryStartPastItsEnd
Scenario: refuted: its directory starts at 110
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  its directory starts at 110, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a directory that ends a byte before the end record is refused</summary>

```gherkin
@test @proved @spotDirectoryGapRefused
Scenario: a directory that ends a byte before the end record is refused
  Given the same tail with a directory of 9 bytes
  When  the rule reads it
  Then  a directory that ends a byte before the end record is refused.
```

</details>

<details>
<summary>Scenario: refuted: the gap is read</summary>

```gherkin
@test @refuted @refuteDirectoryGapRead
Scenario: refuted: the gap is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the gap is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an end record whose comment ends the file is read</summary>

```gherkin
@test @proved @spotCommentEndsFile
Scenario: an end record whose comment ends the file is read
  Given an end record with a 3-byte comment, the file's last 3 bytes
  When  the rule reads it
  Then  an end record whose comment ends the file is read.
```

</details>

<details>
<summary>Scenario: refuted: it is refused</summary>

```gherkin
@test @refuted @refuteCommentRefused
Scenario: refuted: it is refused
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is refused, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an end record whose comment would run past the file's end is refused</summary>

```gherkin
@test @proved @spotCommentPastFileRefused
Scenario: an end record whose comment would run past the file's end is refused
  Given an end record whose comment says 4 bytes where 3 follow
  When  the rule reads it
  Then  an end record whose comment would run past the file's end is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteCommentPastFileRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an end record for an archive of more than one disk is refused</summary>

```gherkin
@test @proved @spotSecondDiskRefused
Scenario: an end record for an archive of more than one disk is refused
  Given an end record on disk 1
  When  the rule reads it
  Then  an end record for an archive of more than one disk is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteSecondDiskRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an end record that leaves its count to ZIP64 with no locator before it is refused</summary>

```gherkin
@test @proved @spotSaturatedNeedsLocator
Scenario: an end record that leaves its count to ZIP64 with no locator before it is refused
  Given an end record counting 0xffff entries with no locator before it
  When  the rule reads it
  Then  an end record that leaves its count to ZIP64 with no locator before it is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteSaturatedWithoutLocatorRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a directory start left to ZIP64 with no locator is refused, even where start and size would end at the end record</summary>

```gherkin
@test @proved @spotSaturatedStartRefused
Scenario: a directory start left to ZIP64 with no locator is refused, even where start and size would end at the end record
  Given an end record whose directory start is 0xffffffff and size 0, no locator before it, the tail at 0xffffffff
  When  the rule reads it
  Then  a directory start left to ZIP64 with no locator is refused, even where start and size would end at the end record.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteSaturatedStartWithoutLocatorRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 locator before the end record names the ZIP64 end record, which ends where the locator starts</summary>

```gherkin
@test @proved @spotZip64Locator
Scenario: a ZIP64 locator before the end record names the ZIP64 end record, which ends where the locator starts
  Given a locator naming the ZIP64 end record at 100, at 156, then a saturated end record
  When  the rule reads it
  Then  a ZIP64 locator before the end record names the ZIP64 end record, which ends where the locator starts.
```

</details>

<details>
<summary>Scenario: refuted: the locator is placed at the end record, 176</summary>

```gherkin
@test @refuted @refuteLocatorAtEndRecord
Scenario: refuted: the locator is placed at the end record, 176
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the locator is placed at the end record, 176, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 locator is read even when the end record's own values fit, as pack-zip writes it when an entry needs ZIP64</summary>

```gherkin
@test @proved @spotUnsaturatedLocator
Scenario: a ZIP64 locator is read even when the end record's own values fit, as pack-zip writes it when an entry needs ZIP64
  Given a locator, then an end record for 2 entries whose values fit
  When  the rule reads it
  Then  a ZIP64 locator is read even when the end record's own values fit, as pack-zip writes it when an entry needs ZIP64.
```

</details>

<details>
<summary>Scenario: refuted: the locator is ignored</summary>

```gherkin
@test @refuted @refuteUnsaturatedLocatorIgnored
Scenario: refuted: the locator is ignored
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the locator is ignored, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 locator for an archive of more than one disk is refused</summary>

```gherkin
@test @proved @spotLocatorSecondDiskRefused
Scenario: a ZIP64 locator for an archive of more than one disk is refused
  Given a locator that counts 2 disks
  When  the rule reads it
  Then  a ZIP64 locator for an archive of more than one disk is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteLocatorSecondDiskRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>The end record read is the last one whose comment ends exactly where the file does</summary>

```mermaid
flowchart LR
  T["44-byte tail: end record A at 0, its 22-byte comment end record B at 22"] --> C0{"comment 0: B at 22 ends the tail?"}
  C0 -- yes --> R["B, at 22, is read"]
  C0 -- no --> C1["comment 1, 2, ...: one byte further back each"]
```

**Caption:** The search starts from an end record with no comment and moves back a byte at a time, so the end record read is the last one whose comment ends exactly at the file's end: B, not A.

**Formal spec**

[`zip-read-rules.ts:112-119`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L112-L119)

```typescript
export function lastEndAt(tail: Byte[]): number {
  //@ type \result nat
  // The end record read is the last one whose comment ends exactly where the file does
  //@ ensures \result === lastEndFrom(tail, 0)
  //@ ensures \result <= tail.length
  //@ ensures \result < tail.length ==> endsAt(tail, \result)
  //@ ensures forall(e: nat, \result < e ==> !endsAt(tail, e))
  //@ ensures \result === tail.length ==> forall(e: nat, !endsAt(tail, e))
```

[`zip-read-rules.ts:100-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L100-L109)

```typescript
/** Where the last end record of `tail` starts, among those with a comment of `c` bytes or more, or tail.length when none does. */
//@ pure
export function lastEndFrom(tail: Byte[], c: number): number {
  //@ type \result nat
  //@ type c nat
  //@ decreases tail.length - c
  if (c + 22 > tail.length) return tail.length;
  if (endsAt(tail, tail.length - 22 - c)) return tail.length - 22 - c;
  return lastEndFrom(tail, c + 1);
}
```

[`zip-read-rules.ts:88-98`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L88-L98)

```typescript
/**
 * Whether an end record starts at `e` of `tail`, the file's last bytes: its signature, PK\5\6, stands there, and its
 * comment, as long as its last field says, ends exactly where the file does.
 */
//@ pure
export function endsAt(tail: Byte[], e: number): boolean {
  //@ type e nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === endsAt(tail, e)
  return e + 22 <= tail.length && u32(tail, e) === 101010256 && e + 22 + u16(tail, e + 20) === tail.length;
}
```

**Tests**

<details>
<summary>Scenario: of two end records that both end the file, the last is read</summary>

```gherkin
@test @proved @spotLastEndRecord
Scenario: of two end records that both end the file, the last is read
  Given an end record whose 22-byte comment is itself an end record, both ending the tail
  When  the rule reads it
  Then  of two end records that both end the file, the last is read.
```

</details>

<details>
<summary>Scenario: refuted: the first is read</summary>

```gherkin
@test @refuted @refuteFirstEndRecordRead
Scenario: refuted: the first is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the first is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a tail too short for an end record has none</summary>

```gherkin
@test @proved @spotNoEndRecord
Scenario: a tail too short for an end record has none
  Given 21 bytes of zeros
  When  the rule reads it
  Then  a tail too short for an end record has none.
```

</details>

<details>
<summary>Scenario: refuted: an end record is found at 0</summary>

```gherkin
@test @refuted @refuteNoEndRecordFoundAt0
Scenario: refuted: an end record is found at 0
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  an end record is found at 0, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>A ZIP64 end record is read only when it ends where its locator starts and is for one disk, its counts agree with each other and the end record's, and its directory ends where it starts</summary>

```mermaid
flowchart LR
  R["ZIP64 end record at recordAt"] --> A{"PK\\6\\6, ends at the locator, disk 0, counts agree, values below 2^53?"}
  A -- no --> X["refused"]
  A -- yes --> B{"each end-record value saturated or equal?"}
  B -- no --> X
  B -- yes --> C{"directory ends at recordAt?"}
  C -- no --> X
  C -- yes --> P["the directory: start, size, count"]
```

**Caption:** With ZIP64, the end record's values are either saturated or the record's own, and the directory ends where the ZIP64 end record starts.

**Formal spec**

[`zip-read-rules.ts:200-214`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L200-L214)

```typescript
export function zip64End(record: Byte[], recordAt: number, locatorAt: number, endCount: number, endSize: number, endStart: number): Place {
  //@ type recordAt nat
  //@ type locatorAt nat
  //@ type endCount nat
  //@ type endSize nat
  //@ type endStart nat
  // A ZIP64 end record is read only when it ends where its locator starts and is for one disk, its counts agree with each other and the end record's, and its directory ends where it starts
  //@ ensures \result.ok <==> (56 <= record.length && u32(record, 0) === 101075792 && u32(record, 8) === 0 && 44 <= u32(record, 4) && recordAt + 12 + u32(record, 4) === locatorAt && u32(record, 16) === 0 && u32(record, 20) === 0 && exact(record, 24) && exact(record, 32) && exact(record, 40) && exact(record, 48) && u64(record, 24) === u64(record, 32) && (endCount === 65535 || endCount === u64(record, 32)) && (endSize === 4294967295 || endSize === u64(record, 40)) && (endStart === 4294967295 || endStart === u64(record, 48)) && u64(record, 48) + u64(record, 40) === recordAt)
  //@ ensures \result.ok ==> \result.zip64 && \result.recordAt === recordAt && \result.locatorAt === locatorAt && \result.count === u64(record, 32) && \result.size === u64(record, 40) && \result.start === u64(record, 48)
  //@ ensures !\result.ok ==> !\result.zip64
  //@ ensures !\result.ok ==> \result.recordAt === 0
  //@ ensures !\result.ok ==> \result.locatorAt === 0
  //@ ensures !\result.ok ==> \result.count === 0
  //@ ensures !\result.ok ==> \result.start === 0
  //@ ensures !\result.ok ==> \result.size === 0
```

[`zip-read-rules.ts:71-77`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L71-L77)

```typescript
/** The 64-bit little-endian number at `i` of `b`: its low 32 bits, then its high 32 bits. */
//@ pure
export function u64(b: Byte[], i: number): number {
  //@ type i nat
  //@ type \result nat
  return u32(b, i) + 4294967296 * u32(b, i + 4);
}
```

[`zip-read-rules.ts:79-84`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L79-L84)

```typescript
/** Whether the 64-bit number at `i` of `b` is below 2^53, which Node holds exactly: its high 32 bits are below 2^21. */
//@ pure
export function exact(b: Byte[], i: number): boolean {
  //@ type i nat
  return u32(b, i + 4) < 2097152;
}
```

**Tests**

<details>
<summary>Scenario: the ZIP64 end record gives the count, start and size the end record left to it</summary>

```gherkin
@test @proved @spotZip64End
Scenario: the ZIP64 end record gives the count, start and size the end record left to it
  Given a ZIP64 end record at 100 for 2 entries, 60 bytes from 40, its locator at 156, the end record saturated
  When  the rule reads it
  Then  the ZIP64 end record gives the count, start and size the end record left to it.
```

</details>

<details>
<summary>Scenario: refuted: the start is read as 60</summary>

```gherkin
@test @refuted @refuteZip64StartAndSizeSwapped
Scenario: refuted: the start is read as 60
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the start is read as 60, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 end record is read beside an end record whose values fit and agree with it</summary>

```gherkin
@test @proved @spotZip64AgreesWithEnd
Scenario: a ZIP64 end record is read beside an end record whose values fit and agree with it
  Given the same record beside an end record giving 2, 60 and 40 itself
  When  the rule reads it
  Then  a ZIP64 end record is read beside an end record whose values fit and agree with it.
```

</details>

<details>
<summary>Scenario: refuted: it is refused</summary>

```gherkin
@test @refuted @refuteZip64AgreeingRefused
Scenario: refuted: it is refused
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is refused, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 end record whose count differs from one the end record states is refused</summary>

```gherkin
@test @proved @spotZip64DisagreesRefused
Scenario: a ZIP64 end record whose count differs from one the end record states is refused
  Given the same record beside an end record counting 3
  When  the rule reads it
  Then  a ZIP64 end record whose count differs from one the end record states is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64DisagreeingRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 end record that doesn't end where its locator starts is refused</summary>

```gherkin
@test @proved @spotZip64NotAtLocatorRefused
Scenario: a ZIP64 end record that doesn't end where its locator starts is refused
  Given the same record with its locator at 157
  When  the rule reads it
  Then  a ZIP64 end record that doesn't end where its locator starts is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64AwayFromLocatorRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 directory size of 2^53 or more, which Node can't hold exactly, is refused</summary>

```gherkin
@test @proved @spotZip64TooBigRefused
Scenario: a ZIP64 directory size of 2^53 or more, which Node can't hold exactly, is refused
  Given a record whose directory size is 2^53 or more
  When  the rule reads it
  Then  a ZIP64 directory size of 2^53 or more, which Node can't hold exactly, is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64TooBigRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the field readers read what Buffer reads, 0 past the bytes, and a 64-bit field only below 2^53 as exact</summary>

```gherkin
@integration @passed
Scenario: the field readers read what Buffer reads, 0 past the bytes, and a 64-bit field only below 2^53 as exact
  Given 3000 seeded buffers of up to 13 edge and random bytes
  When  each field is read at each place
  Then  u16 and u32 are Buffer's, 0 past the bytes, and exact holds exactly when the 64-bit field is below 2^53, where u64 is Buffer's
```

</details>

<details>
<summary>Scenario: a ZIP64 end record is read in Node as its clause reads it on BigInt, its values and offsets near 2^53</summary>

```gherkin
@integration @passed
Scenario: a ZIP64 end record is read in Node as its clause reads it on BigInt, its values and offsets near 2^53
  Given record offsets, starts and sizes up to 2^53 - 1
  When  zip64End reads each
  Then  it is read exactly when its clause, computed on BigInt, holds
```

</details>

</details>

<details>
<summary>A central directory is read only when it holds exactly its count of headers, one after another and each one this reader takes, filling it exactly, and each entry's fields are its header's</summary>

```mermaid
flowchart LR
  H["header k at its place"] --> S{"PK\\1\\2, inside the directory, disk 0?"}
  S -- no --> X["refused"]
  S -- yes --> Z{"a value at 0xffffffff?"}
  Z -- yes --> B{"first ZIP64 block inside the extra field, 8 bytes each, below 2^53?"}
  B -- no --> X
  B -- yes --> N
  Z -- no --> N["its fields; the next header starts where it ends"]
  N --> C{"count headers read?"}
  C -- no --> H
  C -- yes --> E{"the directory's end reached exactly?"}
  E -- no --> X
  E -- yes --> OK["the entries"]
```

**Caption:** The directory is read header by header; the count must use it up exactly, and a value left to ZIP64 comes from the first ZIP64 block, in the format's order.

**Formal spec**

[`zip-read-rules.ts:446-451`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L446-L451)

```typescript
export function centralEntries(d: Byte[], count: number): Central {
  //@ type count nat
  // A central directory is read only when it holds exactly its count of headers, one after another and each one this reader takes, filling it exactly, and each entry's fields are its header's
  //@ ensures \result.ok <==> headersFrom(d, 0, count)
  //@ ensures \result.ok ==> \result.methods.length === count && \result.compressed.length === count && \result.locals.length === count && \result.names.length === count && \result.nameLengths.length === count
  //@ ensures \result.ok ==> forall(k: nat, k < \result.methods.length && k < \result.compressed.length && k < \result.locals.length && k < \result.names.length && k < \result.nameLengths.length ==> \result.methods[k] === u16(d, headerAt(d, 0, k) + 10) && \result.compressed[k] === compressedWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && \result.locals[k] === localWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && \result.names[k] === headerAt(d, 0, k) + 46 && \result.nameLengths[k] === u16(d, headerAt(d, 0, k) + 28))
```

[`zip-read-rules.ts:435-443`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L435-L443)

```typescript
/** Whether `left` headers this reader takes stand one after another from `at` of `d`, the last ending exactly where `d` does. */
//@ pure
export function headersFrom(d: Byte[], at: number, left: number): boolean {
  //@ type at nat
  //@ type left nat
  //@ decreases left
  if (left === 0) return at === d.length;
  return headerOk(d, at) && headersFrom(d, headerEnd(d, at), left - 1);
}
```

[`zip-read-rules.ts:424-433`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L424-L433)

```typescript
/** Where the `k`th header after the one at `at` of `d` starts, each header right after the one before it. */
//@ pure
export function headerAt(d: Byte[], at: number, k: number): number {
  //@ type at nat
  //@ type \result nat
  //@ type k nat
  //@ decreases k
  if (k === 0) return at;
  return headerAt(d, headerEnd(d, at), k - 1);
}
```

[`zip-read-rules.ts:407-412`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L407-L412)

```typescript
/** Whether the header at `at` of `d` is one this reader takes, with its own ZIP64 block. */
//@ pure
export function headerOk(d: Byte[], at: number): boolean {
  //@ type at nat
  return headerOkWith(d, at, zip64BlockOf(d, at));
}
```

[`zip-read-rules.ts:360-375`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L360-L375)

```typescript
/**
 * Whether the header at `at` of `d` is one this reader takes, when its ZIP64 block, if any, starts at `block`: its
 * signature, PK\1\2, stands there, it lies in `d` whole, its entry starts on disk 0, and when it leaves a value to ZIP64,
 * the block lies inside its extra field and holds 8 bytes for each such value, the compressed size and offset below 2^53.
 */
//@ pure
export function headerOkWith(d: Byte[], at: number, block: number): boolean {
  //@ type at nat
  //@ type block nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === headerOkWith(d, at, block)
  return at + 46 <= d.length && u32(d, at) === 33639248 && at + headerLength(d, at) <= d.length && u16(d, at + 34) === 0 &&
    (zip64Needs(d, at) === 0 ||
      (block < extraEnd(d, at) && 8 * zip64Needs(d, at) <= u16(d, block + 2) &&
        (!compressedSaturated(d, at) || exact(d, compressedSlot(d, at, block))) && (!localSaturated(d, at) || exact(d, localSlot(d, at, block)))));
}
```

[`zip-read-rules.ts:269-283`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L269-L283)

```typescript
/**
 * Where the first ZIP64 block (id 1) starts among the extra field's blocks from `x` up to `end`, each 4 bytes of id
 * and length then that many bytes; or `end` when a block runs past `end` before one is ZIP64, or none is.
 */
//@ pure
export function zip64BlockFrom(d: Byte[], x: number, end: number): number {
  //@ type \result nat
  //@ type x nat
  //@ type end nat
  //@ decreases end - x
  if (x + 4 > end) return end;
  if (x + 4 + u16(d, x + 2) > end) return end;
  if (u16(d, x) === 1) return x;
  return zip64BlockFrom(d, x + 4 + u16(d, x + 2), end);
}
```

[`zip-read-rules.ts:377-386`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L377-L386)

```typescript
/** The compressed size the header at `at` of `d` gives, from its ZIP64 block at `block` when it leaves it there. */
//@ pure
export function compressedWith(d: Byte[], at: number, block: number): number {
  //@ type at nat
  //@ type block nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === compressedWith(d, at, block)
  return compressedSaturated(d, at) ? u64(d, compressedSlot(d, at, block)) : u32(d, at + 20);
}
```

[`zip-read-rules.ts:388-397`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L388-L397)

```typescript
/** The local header offset the header at `at` of `d` gives, from its ZIP64 block at `block` when it leaves it there. */
//@ pure
export function localWith(d: Byte[], at: number, block: number): number {
  //@ type at nat
  //@ type block nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === localWith(d, at, block)
  return localSaturated(d, at) ? u64(d, localSlot(d, at, block)) : u32(d, at + 42);
}
```

**Tests**

<details>
<summary>Scenario: a directory of one header gives that entry's method, compressed size, offset and name</summary>

```gherkin
@test @proved @spotOneHeader
Scenario: a directory of one header gives that entry's method, compressed size, offset and name
  Given one 47-byte header: deflated, 5 bytes compressed, 9 bytes in all, at offset 0, named a
  When  the rule reads it
  Then  a directory of one header gives that entry's method, compressed size, offset and name.
```

</details>

<details>
<summary>Scenario: refuted: its compressed size is read as 9</summary>

```gherkin
@test @refuted @refuteSizeReadAsCompressedSize
Scenario: refuted: its compressed size is read as 9
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  its compressed size is read as 9, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a directory with bytes left after its count of headers is refused</summary>

```gherkin
@test @proved @spotCountTooSmallRefused
Scenario: a directory with bytes left after its count of headers is refused
  Given the same header with a count of 0
  When  the rule reads it
  Then  a directory with bytes left after its count of headers is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteCountTooSmallRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a directory that ends before its count of headers is refused</summary>

```gherkin
@test @proved @spotCountTooLargeRefused
Scenario: a directory that ends before its count of headers is refused
  Given the same header with a count of 2
  When  the rule reads it
  Then  a directory that ends before its count of headers is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteCountTooLargeRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a header without its signature is refused</summary>

```gherkin
@test @proved @spotHeaderSignatureRefused
Scenario: a header without its signature is refused
  Given a header whose signature is PK\1\3
  When  the rule reads it
  Then  a header without its signature is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteHeaderSignatureIgnored
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 block without room for every value its header leaves to it is refused</summary>

```gherkin
@test @proved @spotZip64BlockShortRefused
Scenario: a ZIP64 block without room for every value its header leaves to it is refused
  Given the same header with a ZIP64 block of 8 bytes
  When  the rule reads it
  Then  a ZIP64 block without room for every value its header leaves to it is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64ShortBlockRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a ZIP64 block a byte short of the 8 bytes its one value takes is refused</summary>

```gherkin
@test @proved @spotZip64BlockByteShortRefused
Scenario: a ZIP64 block a byte short of the 8 bytes its one value takes is refused
  Given a header leaving only its compressed size at 0xffffffff, its ZIP64 block 7 bytes long
  When  the rule reads it
  Then  a ZIP64 block a byte short of the 8 bytes its one value takes is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64ByteShortBlockRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>The ZIP64 block read is the first block with id 1, walking the extra field's blocks while each lies inside it</summary>

```mermaid
flowchart LR
  X["extra field: block 0xcafe, length 0, then block 1, length 16"] --> A{"0xcafe: id 1?"}
  A -- no --> B["next block 4 bytes on"]
  B --> C{"id 1, inside the field?"}
  C -- yes --> Z["the ZIP64 block: 7, then 9"]
  E["empty extra field"] --> N["no ZIP64 block: the field's end, and the header is refused"]
```

**Caption:** The walk steps from block to block by each one's length and stops at the first with id 1; a block that runs past the field, or no such block, leaves the header with no ZIP64 values.

**Formal spec**

[`zip-read-rules.ts:286-289`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L286-L289)

```typescript
export function zip64Block(d: Byte[], from: number, end: number): number {
  //@ type \result nat
  // The ZIP64 block read is the first block with id 1, walking the extra field's blocks while each lies inside it
  //@ ensures \result === zip64BlockFrom(d, from, end)
```

[`zip-read-rules.ts:269-283`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L269-L283)

```typescript
/**
 * Where the first ZIP64 block (id 1) starts among the extra field's blocks from `x` up to `end`, each 4 bytes of id
 * and length then that many bytes; or `end` when a block runs past `end` before one is ZIP64, or none is.
 */
//@ pure
export function zip64BlockFrom(d: Byte[], x: number, end: number): number {
  //@ type \result nat
  //@ type x nat
  //@ type end nat
  //@ decreases end - x
  if (x + 4 > end) return end;
  if (x + 4 + u16(d, x + 2) > end) return end;
  if (u16(d, x) === 1) return x;
  return zip64BlockFrom(d, x + 4 + u16(d, x + 2), end);
}
```

**Tests**

<details>
<summary>Scenario: a ZIP64 block in the header's comment, past its extra field, is no ZIP64 block</summary>

```gherkin
@test @proved @spotZip64BlockInCommentRefused
Scenario: a ZIP64 block in the header's comment, past its extra field, is no ZIP64 block
  Given a header leaving its compressed size at 0xffffffff, with no extra field and a comment holding a ZIP64 block for 7
  When  the rule reads it
  Then  a ZIP64 block in the header's comment, past its extra field, is no ZIP64 block.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64BlockInCommentRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a header that leaves a value to ZIP64 with no ZIP64 block is refused</summary>

```gherkin
@test @proved @spotZip64BlockMissingRefused
Scenario: a header that leaves a value to ZIP64 with no ZIP64 block is refused
  Given a header leaving its compressed size at 0xffffffff with no extra field
  When  the rule reads it
  Then  a header that leaves a value to ZIP64 with no ZIP64 block is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteZip64MissingBlockRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>The block after one starts past its 4 bytes of id and length and the bytes its length counts</summary>

```mermaid
flowchart LR
  A["block 0xcafe at 0: 4 bytes of id and length, length 0"] --> B["the next block starts at 0 + 4 + 0 = 4"]
  B --> Z["block 1 at 4, length 16: ZIP64 values 7, then 9"]
```

**Caption:** Each block takes 4 bytes of id and length, then as many bytes as its length says, so the walk finds the ZIP64 block at 4, past the empty 0xcafe block, and reads 7 and 9 there.

**Formal spec**

[`zip-read-rules.ts:260-265`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L260-L265)

```typescript
export function blockAfter(d: Byte[], x: number): number {
  //@ type x nat
  //@ type \result nat
  // The block after one starts past its 4 bytes of id and length and the bytes its length counts
  //@ ensures \result === x + 4 + u16(d, x + 2)
  //@ ensures \result >= 4
```

**Tests**

<details>
<summary>Scenario: a header that leaves its compressed size and offset to ZIP64 takes them in order from its ZIP64 block, past another block</summary>

```gherkin
@test @proved @spotZip64Header
Scenario: a header that leaves its compressed size and offset to ZIP64 takes them in order from its ZIP64 block, past another block
  Given a header leaving its compressed size and offset at 0xffffffff, its extra field a 0xcafe block of length 0, then a ZIP64 block holding 7 and 9
  When  the rule reads it
  Then  a header that leaves its compressed size and offset to ZIP64 takes them in order from its ZIP64 block, past another block.
```

</details>

<details>
<summary>Scenario: refuted: its offset is read as 7</summary>

```gherkin
@test @refuted @refuteZip64CompressedSizeReadAsOffset
Scenario: refuted: its offset is read as 7
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  its offset is read as 7, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>Each entry's local header, name, extra field and data lie before the central directory, one after another in the order given, so no two overlap</summary>

```mermaid
flowchart LR
  O["entries in offset order"] --> F{"each: PK\\3\\4, size 0 or more, starts at or after the one before ends, ends by the directory?"}
  F -- no --> X["refused"]
  F -- yes --> D["each entry's data start"]
```

**Caption:** Entries are checked in offset order: each starts where the one before it ends or later and ends by the directory, so every range lies in the file and no two overlap.

**Formal spec**

[`zip-read-rules.ts:546-553`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L546-L553)

```typescript
export function entrySpans(locals: number[], compressed: number[], headers: Byte[], directoryStart: number): Spans {
  //@ type directoryStart nat
  //@ type k nat
  // Each entry's local header, name, extra field and data lie before the central directory, one after another in the order given, so no two overlap
  //@ ensures \result.ok <==> (compressed.length === locals.length && headers.length === 30 * locals.length && forall(k: nat, k < locals.length ==> entryFits(locals, compressed, headers, k, directoryStart)))
  //@ ensures \result.ok ==> forall(i: nat, forall(j: nat, i < j && j < locals.length ==> spanEndOf(locals, compressed, headers, i) <= locals[j]))
  //@ ensures \result.ok ==> forall(k: nat, k < locals.length ==> 0 <= locals[k] && locals[k] <= dataStartOf(locals, headers, k) && dataStartOf(locals, headers, k) <= spanEndOf(locals, compressed, headers, k) && spanEndOf(locals, compressed, headers, k) <= directoryStart)
  //@ ensures \result.ok ==> \result.data.length === locals.length && forall(k: nat, k < \result.data.length ==> \result.data[k] === dataStartOf(locals, headers, k))
```

[`zip-read-rules.ts:526-539`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L526-L539)

```typescript
/**
 * Whether the `k`th entry lies where it may: its local header starts with its signature, its compressed size is a
 * size, and its bytes start no earlier than the entry before it ends and end no later than the central directory, at
 * `directoryStart`, starts.
 */
//@ pure
export function entryFits(locals: number[], compressed: number[], headers: Byte[], k: number, directoryStart: number): boolean {
  //@ type k nat
  //@ type directoryStart nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === entryFits(locals, compressed, headers, k, directoryStart)
  return k < locals.length && k < compressed.length && localHeaderAt(headers, k) && 0 <= compressed[k]! &&
    endBefore(locals, compressed, headers, k) <= locals[k]! && spanEndOf(locals, compressed, headers, k) <= directoryStart;
}
```

[`zip-read-rules.ts:519-524`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L519-L524)

```typescript
/** Where the entry before the `k`th one ends, or 0 for the first: no entry's bytes start before it. */
//@ pure
export function endBefore(locals: number[], compressed: number[], headers: Byte[], k: number): number {
  //@ type k nat
  return k > 0 ? spanEndOf(locals, compressed, headers, k - 1) : 0;
}
```

[`zip-read-rules.ts:498-508`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L498-L508)

```typescript
/**
 * Where the `k`th entry's compressed bytes start: at its offset in `locals`, after its 30-byte local header in
 * `headers` and the name and extra field that header gives the lengths of. 0 when `locals` has no `k`th entry.
 */
//@ pure
export function dataStartOf(locals: number[], headers: Byte[], k: number): number {
  //@ type k nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === dataStartOf(locals, headers, k)
  return k < locals.length ? locals[k]! + 30 + u16(headers, 30 * k + 26) + u16(headers, 30 * k + 28) : 0;
}
```

[`zip-read-rules.ts:510-517`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L510-L517)

```typescript
/** Where the `k`th entry's bytes end: its compressed size in `compressed` after where they start. 0 when it has no `k`th entry. */
//@ pure
export function spanEndOf(locals: number[], compressed: number[], headers: Byte[], k: number): number {
  //@ type k nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === spanEndOf(locals, compressed, headers, k)
  return k < compressed.length ? dataStartOf(locals, headers, k) + compressed[k]! : 0;
}
```

[`zip-read-rules.ts:489-496`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/zip-read-rules.ts#L489-L496)

```typescript
/** Whether the `k`th local header of `headers`, 30 bytes each, starts with its signature, PK\3\4. */
//@ pure
export function localHeaderAt(headers: Byte[], k: number): boolean {
  //@ type k nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === localHeaderAt(headers, k)
  return u32(headers, 30 * k) === 67324752;
}
```

**Tests**

<details>
<summary>Scenario: entries back to back before the directory are read, each one's data after its header, name and extra field</summary>

```gherkin
@test @proved @spotEntriesBackToBack
Scenario: entries back to back before the directory are read, each one's data after its header, name and extra field
  Given entries at 0 and 40 of 5 and 6 bytes, their headers giving names of 5 and 2 bytes and an extra field of 2, the directory at 80
  When  the rule reads it
  Then  entries back to back before the directory are read, each one's data after its header, name and extra field.
```

</details>

<details>
<summary>Scenario: refuted: the second entry's data is placed at 72</summary>

```gherkin
@test @refuted @refuteExtraFieldSkipped
Scenario: refuted: the second entry's data is placed at 72
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  the second entry's data is placed at 72, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an entry that starts before the one before it ends is refused</summary>

```gherkin
@test @proved @spotEntriesOverlapRefused
Scenario: an entry that starts before the one before it ends is refused
  Given the same entries, the second at 39
  When  the rule reads it
  Then  an entry that starts before the one before it ends is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteOverlapRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an entry that runs into the central directory is refused</summary>

```gherkin
@test @proved @spotEntryIntoDirectoryRefused
Scenario: an entry that runs into the central directory is refused
  Given the same entries with the directory at 79
  When  the rule reads it
  Then  an entry that runs into the central directory is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteIntoDirectoryRead
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an entry whose local header lacks its signature is refused</summary>

```gherkin
@test @proved @spotLocalSignatureRefused
Scenario: an entry whose local header lacks its signature is refused
  Given the same entries, the second's local header signature PK\3\5
  When  the rule reads it
  Then  an entry whose local header lacks its signature is refused.
```

</details>

<details>
<summary>Scenario: refuted: it is read</summary>

```gherkin
@test @refuted @refuteLocalSignatureIgnored
Scenario: refuted: it is read
  Given the same bytes as the SPOT it claims about
  When  the rule reads them
  Then  it is read, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: zip-read reads back every entry pack-zip packs, in pack's order, with the bytes packed</summary>

```gherkin
@integration @passed
Scenario: zip-read reads back every entry pack-zip packs, in pack's order, with the bytes packed
  Given a folder with nested files, an empty file, a file named ..cache and, off Windows, a link
  When  pack-zip.mjs packs it and zip-read.mjs reads it
  Then  the names are collect()'s, in its order, and each entry's bytes are its file's, or its link's target
```

</details>

<details>
<summary>Scenario: zip-read reads an archive with a comment, and the ZIP64 records and fields the format allows</summary>

```gherkin
@integration @passed
Scenario: zip-read reads an archive with a comment, and the ZIP64 records and fields the format allows
  Given two stored entries, with a comment holding PK\5\6, with a saturated or unsaturated ZIP64 end record, and with entries leaving their sizes and offsets to ZIP64 after another block
  When  zip-read reads each
  Then  it reads the same two entries and bytes
```

</details>

<details>
<summary>Scenario: zip-read refuses an archive whose end record, counts or entries' bytes don't agree</summary>

```gherkin
@integration @passed
Scenario: zip-read refuses an archive whose end record, counts or entries' bytes don't agree
  Given the same archive cut short, with a byte after it, a count one more or less, an entry starting inside or past the one before it, or a ZIP64 block too short
  When  zip-read reads each
  Then  it refuses each, naming what doesn't agree
```

</details>

</details>

<details>
<summary>Each file goes in one part, by the split's rule; licenses and the manifest go in the first, and no part's other files pass the budget</summary>

```mermaid
flowchart LR
  A["a: 3 bytes"] --> P1["part 1: a, b (6 of 6 bytes)"]
  B["b: 3 bytes"] --> P1
  C["c: 3 bytes"] --> P2["part 2: c (3 bytes)"]
  L["licenses/LICENSE: 100 bytes"] --> P1L["part 1, outside the budget"]
  M["pdd-kit-build.json"] --> P1L
```

**Caption:** At a budget of 6 bytes, a and b fill part 1 exactly and c starts part 2; the license and the manifest ride in part 1 without counting against its 6 bytes. Value domain: any strings, since the one string rule compares a name with ASCII text, which reads the same in UTF-16 and in Lean's characters; sizes and the budget are safe integers, the budget at most 2^52. Both files are inside the faithful subset, code and clauses, with no pending entry.

**Formal spec**

[`part-rules.ts:90-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L90-L101)

```typescript
export function partsOf(names: string[], sizes: number[], budget: number): number[] {
  //@ type i nat
  //@ requires sizes.length === names.length
  //@ requires 0 <= budget
  //@ requires forall(j: nat, j < names.length && !ridesFirst(names[j]) ==> sizes[j] <= budget)
  // Each file goes in one part, by the split's rule; licenses and the manifest go in the first, and no part's other files pass the budget
  //@ ensures \result.length === names.length
  //@ ensures partsFrom(names, sizes, budget, 0, 0, 0, false).length === names.length
  //@ ensures forall(j: nat, j < names.length ==> \result[j] === partFrom(names, sizes, budget, 0, 0, 0, false, j))
  //@ ensures forall(j: nat, j < names.length && ridesFirst(names[j]) ==> \result[j] === 0)
  //@ ensures forall(p: nat, partBytes(names, sizes, \result, p, 0) <= budget)
  //@ ensures forall(j: nat, forall(k: nat, j < k && k < names.length && !ridesFirst(names[j]) && !ridesFirst(names[k]) ==> 0 <= \result[j] && \result[j] <= \result[k]))
```

[`part-rules.ts:40-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L40-L47)

```typescript
export function partsFrom(names: string[], sizes: number[], budget: number, i: number, part: number, used: number, held: boolean): number[] {
  //@ type i nat
  //@ decreases names.length - i
  if (i >= names.length || i >= sizes.length) return [];
  if (ridesFirst(names[i]!)) return [0].concat(partsFrom(names, sizes, budget, i + 1, part, used, held));
  if (held && used + sizes[i]! > budget) return [part + 1].concat(partsFrom(names, sizes, budget, i + 1, part + 1, sizes[i]!, true));
  return [part].concat(partsFrom(names, sizes, budget, i + 1, part, used + sizes[i]!, true));
}
```

[`part-rules.ts:54-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L54-L59)

```typescript
export function partFrom(names: string[], sizes: number[], budget: number, i: number, part: number, used: number, held: boolean, j: number): number {
  //@ type i nat
  //@ type j nat
  const parts = partsFrom(names, sizes, budget, i, part, used, held);
  return j < parts.length ? parts[j]! : 0;
}
```

[`part-rules.ts:25-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L25-L32)

```typescript
export function partBytes(names: string[], sizes: number[], parts: number[], p: number, k: number): number {
  //@ type k nat
  // Note: a call is the sum itself, which the spot functions below rely on.
  //@ ensures \result === partBytes(names, sizes, parts, p, k)
  //@ decreases names.length - k
  if (k >= names.length || k >= sizes.length || k >= parts.length) return 0;
  return (!ridesFirst(names[k]!) && parts[k] === p ? sizes[k]! : 0) + partBytes(names, sizes, parts, p, k + 1);
}
```

[`part-rules.ts:17-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L17-L21)

```typescript
export function ridesFirst(name: string): boolean {
  // Note: a call is the rule itself, which firstTooLarge and partsOf rely on.
  //@ ensures \result === ridesFirst(name)
  return name === "pdd-kit-build.json" || name.slice(0, 9) === "licenses/";
}
```

**Tests**

<details>
<summary>Scenario: the third of three 3-byte files starts the second part</summary>

```gherkin
@test @proved @spotThirdFileStartsAPart
Scenario: the third of three 3-byte files starts the second part
  Given the files a, b and c of 3 bytes each and a budget of 6
  When  partsOf splits them
  Then  they go in parts 0, 0 and 1
```

</details>

<details>
<summary>Scenario: an exact fit shares a part</summary>

```gherkin
@test @proved @spotExactFitSharesAPart
Scenario: an exact fit shares a part
  Given the files a and b of 3 bytes each and a budget of 6
  When  partsOf splits them
  Then  both go in part 0
```

</details>

<details>
<summary>Scenario: the next part fills from the file that didn't fit</summary>

```gherkin
@test @proved @spotNextPartFillsFromTheFile
Scenario: the next part fills from the file that didn't fit
  Given the files a, b and c of 5, 2 and 4 bytes and a budget of 6
  When  partsOf splits them
  Then  they go in parts 0, 1 and 1
```

</details>

<details>
<summary>Scenario: a license rides in part 0 and its bytes aren't counted</summary>

```gherkin
@test @proved @spotLicenseOutsideTheBudget
Scenario: a license rides in part 0 and its bytes aren't counted
  Given the files a and b of 3 bytes and licenses/LICENSE of 100 bytes, and a budget of 6
  When  partsOf splits them
  Then  all three go in part 0
  And   part 0's bytes that split by size are 6
```

</details>

<details>
<summary>Scenario: riders only are one part</summary>

```gherkin
@test @proved @spotRidersOnly
Scenario: riders only are one part
  Given licenses/LICENSE and pdd-kit-build.json and a budget of 6
  When  partsOf splits them
  Then  both go in part 0
```

</details>

<details>
<summary>Scenario: no files, no parts</summary>

```gherkin
@test @proved @spotNoFiles
Scenario: no files, no parts
  Given no files and a budget of 6
  When  partsOf splits them
  Then  it gives no part
```

</details>

<details>
<summary>Scenario: an empty file fits a full part</summary>

```gherkin
@test @proved @spotEmptyFileFitsAFullPart
Scenario: an empty file fits a full part
  Given the files a, b and c of 6, 0 and 1 bytes and a budget of 6
  When  partsOf splits them
  Then  they go in parts 0, 0 and 1
```

</details>

<details>
<summary>Scenario: only licenses/ and the manifest ride first</summary>

```gherkin
@test @proved @spotOnlyTheLicensesFolderRides
Scenario: only licenses/ and the manifest ride first
  Given the names licenses/LICENSE, pdd-kit-build.json, licenses, licenses-a/LICENSE, a/licenses/LICENSE and pdd-kit-build.part2.json
  When  ridesFirst reads each
  Then  only the first two ride first
```

</details>

<details>
<summary>Scenario: an exact fit doesn't open a part</summary>

```gherkin
@test @refuted @refuteExactFitOpensAPart
Scenario: an exact fit doesn't open a part
  Given spotExactFitSharesAPart's proved contract
  When  a claim says its check fails, as an exact fit opening a part would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: the third file doesn't stay in the first part</summary>

```gherkin
@test @refuted @refuteThirdFileStays
Scenario: the third file doesn't stay in the first part
  Given spotThirdFileStartsAPart's proved contract
  When  a claim says its check fails, as the third file staying would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: the next part doesn't start empty</summary>

```gherkin
@test @refuted @refuteNextPartStartsEmpty
Scenario: the next part doesn't start empty
  Given spotNextPartFillsFromTheFile's proved contract
  When  a claim says its check fails, as a next part starting empty would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: a license isn't counted against the budget</summary>

```gherkin
@test @refuted @refuteLicenseCounted
Scenario: a license isn't counted against the budget
  Given spotLicenseOutsideTheBudget's proved contract
  When  a claim says its check fails, as a counted license would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: riders don't get a part of their own</summary>

```gherkin
@test @refuted @refuteRidersOwnPart
Scenario: riders don't get a part of their own
  Given spotRidersOnly's proved contract
  When  a claim says its check fails, as riders in a part of their own would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: part-rules-domain.test.ts: the rules split 20,000 generated folders into the parts the old loop did, and refuse the file it did</summary>

```gherkin
@integration @passed
Scenario: part-rules-domain.test.ts: the rules split 20,000 generated folders into the parts the old loop did, and refuse the file it did
  Given generated folders of licenses, manifests and other files, sizes up to past the budget, budgets 1 to 12
  When  the rules and split.mjs's old loop split each
  Then  they give the same parts, or refuse the same file
```

</details>

<details>
<summary>Scenario: part-rules-domain.test.ts: at a budget of 2^52 the sums stay exact, no part passes it, and the split is the old one</summary>

```gherkin
@integration @passed
Scenario: part-rules-domain.test.ts: at a budget of 2^52 the sums stay exact, no part passes it, and the split is the old one
  Given sizes 2^52, 1, 2^52 - 1, 2^52 - 1 and 1 and a license, at a budget of 2^52
  When  partsOf splits them
  Then  the parts are 0, 1, 1, 2, 2 and 0, and each part's exact sum is at most 2^52
```

</details>

<details>
<summary>Scenario: part-rules-domain.test.ts: a name rides first exactly when it is the manifest or starts with licenses/, outside the BMP and with lone surrogates too</summary>

```gherkin
@integration @passed
Scenario: part-rules-domain.test.ts: a name rides first exactly when it is the manifest or starts with licenses/, outside the BMP and with lone surrogates too
  Given 100,000 names from ASCII pieces, an astral character and lone surrogates
  When  ridesFirst reads each
  Then  it agrees with startsWith("licenses/") or the manifest's name
```

</details>

<details>
<summary>Scenario: tools-lean-split.test.ts: split.mjs end to end on a staged folder at a budget of 6</summary>

```gherkin
@integration @passed
Scenario: tools-lean-split.test.ts: split.mjs end to end on a staged folder at a budget of 6
  Given a staged folder with files, a license, the manifest and an empty folder
  When  split.mjs splits it
  Then  the parts hold the files in path order, part 1 holds the license, the empty folder and the manifest, and each part has its manifest
```

</details>

</details>

<details>
<summary>A file that splits by size and is larger than the budget is found, the first of them; a file that rides first never is</summary>

```mermaid
flowchart LR
  A["a: 6 bytes, the budget"] --> F["fits"]
  B["b: 7 bytes"] --> R["refused: the first file too large"]
  L["licenses/LICENSE: 7 bytes"] --> K["never refused: it rides first"]
```

**Caption:** At a budget of 6 bytes, a file of exactly 6 fits, the first larger one that splits by size is refused before anything is placed, and a larger license never is. Value domain: any strings, since the one string rule compares a name with ASCII text, which reads the same in UTF-16 and in Lean's characters; sizes and the budget are safe integers, the budget at most 2^52. Both files are inside the faithful subset, code and clauses, with no pending entry.

**Formal spec**

[`part-rules.ts:65-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/part-rules.ts#L65-L71)

```typescript
export function firstTooLarge(names: string[], sizes: number[], budget: number): number {
  //@ type i nat
  //@ requires sizes.length === names.length
  // A file that splits by size and is larger than the budget is found, the first of them; a file that rides first never is
  //@ ensures 0 <= \result && \result <= names.length
  //@ ensures forall(j: nat, j < \result ==> ridesFirst(names[j]) || sizes[j] <= budget)
  //@ ensures \result < names.length ==> !ridesFirst(names[\result]) && sizes[\result] > budget
```

**Tests**

<details>
<summary>Scenario: the first file too large is the one refused</summary>

```gherkin
@test @proved @spotTooLargeFileFound
Scenario: the first file too large is the one refused
  Given the files a, b and c of 3, 7 and 8 bytes and a budget of 6
  When  firstTooLarge looks
  Then  it finds b, at 1
```

</details>

<details>
<summary>Scenario: a file of exactly the budget fits</summary>

```gherkin
@test @proved @spotFileAtTheBudgetFits
Scenario: a file of exactly the budget fits
  Given the files a and b of 6 and 7 bytes and a budget of 6
  When  firstTooLarge looks
  Then  it finds b, at 1
```

</details>

<details>
<summary>Scenario: a large license isn't refused</summary>

```gherkin
@test @proved @spotLargeLicenseNotTooLarge
Scenario: a large license isn't refused
  Given the file a of 3 bytes and licenses/LICENSE of 7 bytes, and a budget of 6
  When  firstTooLarge looks
  Then  it finds none, giving 2
```

</details>

<details>
<summary>Scenario: a large license isn't too large</summary>

```gherkin
@test @refuted @refuteLargeLicenseTooLarge
Scenario: a large license isn't too large
  Given spotLargeLicenseNotTooLarge's proved contract
  When  a claim says its check fails, as a license refused would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: a file of exactly the budget isn't too large</summary>

```gherkin
@test @refuted @refuteFileAtTheBudgetTooLarge
Scenario: a file of exactly the budget isn't too large
  Given spotFileAtTheBudgetFits's proved contract
  When  a claim says its check fails, as a file at the budget refused would make it
  Then  Lean doesn't prove the claim
```

</details>

<details>
<summary>Scenario: tools-lean-split.test.ts: a file too large stops the split before any part is written; a large license is placed</summary>

```gherkin
@integration @passed
Scenario: tools-lean-split.test.ts: a file too large stops the split before any part is written; a large license is placed
  Given a 7-byte file, or a 7-byte license, at a budget of 6
  When  split.mjs splits the folder
  Then  the file stops the split with no part written, and the license is placed in part 1
```

</details>

</details>

<details>
<summary>A module is checked only once every module of the library it needs is, and never again once it is checked or being checked</summary>

```mermaid
flowchart LR
  S0["nothing checked"] -->|ready| R0["A"]
  S1["A checked"] -->|ready| R1["B and C, together"]
  S2["A checked, B being checked"] -->|ready| R2["C only"]
  S3["A and B checked"] -->|ready| R3["C; D waits for C"]
  S4["A, B and C checked"] -->|ready| R4["D, offered once"]
```

**Caption:** In the diamond where B and C need A and D needs both, A is ready first, then B and C together. A module being checked is never offered again, and D is offered once, only when both B and C are checked. Value domain: any strings; module numbers are natural numbers below the number of modules, as the script makes them. Both files are inside the faithful subset, code and clauses, with no pending entry.

**Formal spec**

[`fstar-lib-rules.ts:44-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L44-L52)

```typescript
export function readyModules(modules: string[], needFrom: number[], needTo: number[], done: boolean[], running: boolean[]): number[] {
  //@ type i nat
  // A module is checked only once every module of the library it needs is, and never again once it is checked or being checked
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < modules.length && !marked(done, \result[j]) && !marked(running, \result[j]) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === \result[j] ==> marked(done, needTo[k])))
  //@ ensures forall(m: nat, m < modules.length && !marked(done, m) && !marked(running, m) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m ==> marked(done, needTo[k])) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length === 0 && forall(m: nat, m < modules.length ==> !marked(running, m)) ==> forall(m: nat, m < modules.length && !marked(done, m) ==> exists(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m && !marked(done, needTo[k])))
```

[`fstar-lib-rules.ts:24-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L24-L27)

```typescript
export function needsDone(module: number, needFrom: number[], needTo: number[], done: boolean[]): boolean {
  //@ type e nat
  // Note: the rule itself, so the contracts that call it can be read.
  //@ ensures \result <==> forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === module ==> marked(done, needTo[k]))
```

[`fstar-lib-rules.ts:14-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L14-L16)

```typescript
export function marked(flags: boolean[], x: number): boolean {
  // Note: the rule itself, so the contracts that call it can be read.
  //@ ensures \result <==> (0 <= x && x < flags.length && flags[x])
```

**Tests**

<details>
<summary>Scenario: a module is marked only by a true flag at its own number, never by a number outside the flags</summary>

```gherkin
@test @proved @spotMarkedOnlyByItsFlag
Scenario: a module is marked only by a true flag at its own number, never by a number outside the flags
  Given the values written in the call
  When  it runs marked([false, true], 1) && !marked([false, true], 0) && !marked([false, true], 2) && !marked([true], 0 - 1)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a module whose every need is checked is ready, and one with a need left is not</summary>

```gherkin
@test @proved @spotNeedsDoneOnlyWhenEveryNeedIs
Scenario: a module whose every need is checked is ready, and one with a need left is not
  Given the values written in the call
  When  it runs needsDone(3, [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true]) && !needsDone(3, [1, 2, 3, 3], [0, 0, 1, 2], [true, true])
  Then  it gives true
```

</details>

<details>
<summary>Scenario: in a diamond, only the module that needs nothing is ready at first</summary>

```gherkin
@test @proved @spotDiamondBaseFirst
Scenario: in a diamond, only the module that needs nothing is ready at first
  Given const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [], []);
  When  it runs ready.includes(0) && !ready.includes(1) && !ready.includes(2) && !ready.includes(3)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a module being checked is not offered again</summary>

```gherkin
@test @proved @spotDiamondRunningSkipped
Scenario: a module being checked is not offered again
  Given const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], [false, true]);
  When  it runs ready.includes(2) && !ready.includes(1) && !ready.includes(3)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: the top waits for both middles</summary>

```gherkin
@test @proved @spotDiamondTopWaitsOnBoth
Scenario: the top waits for both middles
  Given const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true], []);
  When  it runs ready.includes(2) && !ready.includes(3)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a claim that number past flags marked is refused</summary>

```gherkin
@test @refuted @refuteNumberPastFlagsMarked
Scenario: a claim that number past flags marked is refused
  Given the call marked([true], 1)
  When  a proof claims marked([true], 1) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that diamond top ready first is refused</summary>

```gherkin
@test @refuted @refuteDiamondTopReadyFirst
Scenario: a claim that diamond top ready first is refused
  Given the call readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [], []).includes(3)
  When  a proof claims readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [], []).includes(3) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that top ready with one middle is refused</summary>

```gherkin
@test @refuted @refuteTopReadyWithOneMiddle
Scenario: a claim that top ready with one middle is refused
  Given the call readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true], []).includes(3)
  When  a proof claims readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true], []).includes(3) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that checked module offered again is refused</summary>

```gherkin
@test @refuted @refuteCheckedModuleOfferedAgain
Scenario: a claim that checked module offered again is refused
  Given the call readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], []).includes(0)
  When  a proof claims readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], []).includes(0) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that running module offered again is refused</summary>

```gherkin
@test @refuted @refuteRunningModuleOfferedAgain
Scenario: a claim that running module offered again is refused
  Given the call readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], [false, true]).includes(1)
  When  a proof claims readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], [false, true]).includes(1) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: fstar-lib-rules-differential.test.ts: the ready rule and the missing-rule check against the code they replaced, on 20,000 generated libraries each</summary>

```gherkin
@integration @passed
Scenario: fstar-lib-rules-differential.test.ts: the ready rule and the missing-rule check against the code they replaced, on 20,000 generated libraries each
  Given generated libraries with needs inside and outside them, self-needs, and checked and running modules
  When  the rules and the script's old filters run on each
  Then  they give the same modules in the same order
```

</details>

<details>
<summary>Scenario: tools-check-fstar-lib.test.ts: the script against a stand-in fstar.exe on a diamond, a cycle of three, a file with no rule and an empty library</summary>

```gherkin
@integration @passed
Scenario: tools-check-fstar-lib.test.ts: the script against a stand-in fstar.exe on a diamond, a cycle of three, a file with no rule and an empty library
  Given a library folder and a stand-in fstar.exe writing the .depend
  When  check-fstar-lib.mjs runs with --jobs 1 and 2
  Then  a diamond is checked in order once each, a cycle stops the run naming the modules left, and a file with no rule or an empty library is refused
```

</details>

</details>

<details>
<summary>Every module that can be checked is offered, each once, in the order the modules are numbered</summary>

```mermaid
flowchart LR
  S1["A checked; B and C need only A"] -->|offered, in order| R1["B, then C"]
  S2["A, B and C checked; D needs B and C"] -->|offered| R2["D, once: the list holds one module"]
  S3["one module whose only need is outside the library"] -->|offered| R3["that module"]
```

**Caption:** Every module that can be checked is in the list, in order and once each: B and C together once A is checked, D alone once B and C are, and a module whose only need is outside the library at once. Value domain: any strings; module numbers are natural numbers below the number of modules, as the script makes them. Both files are inside the faithful subset, code and clauses, with no pending entry.

**Formal spec**

[`fstar-lib-rules.ts:44-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L44-L52)

```typescript
export function readyModules(modules: string[], needFrom: number[], needTo: number[], done: boolean[], running: boolean[]): number[] {
  //@ type i nat
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < modules.length && !marked(done, \result[j]) && !marked(running, \result[j]) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === \result[j] ==> marked(done, needTo[k])))
  // Every module that can be checked is offered, each once, in the order the modules are numbered
  //@ ensures forall(m: nat, m < modules.length && !marked(done, m) && !marked(running, m) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m ==> marked(done, needTo[k])) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length === 0 && forall(m: nat, m < modules.length ==> !marked(running, m)) ==> forall(m: nat, m < modules.length && !marked(done, m) ==> exists(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m && !marked(done, needTo[k])))
```

**Tests**

<details>
<summary>Scenario: once the base is checked, both middles are ready together, and the base is never offered again</summary>

```gherkin
@test @proved @spotDiamondMiddlesTogether
Scenario: once the base is checked, both middles are ready together, and the base is never offered again
  Given const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true], []);
  When  it runs ready.includes(1) && ready.includes(2) && !ready.includes(0) && !ready.includes(3)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: the top is ready once both middles are checked, and it is the only one</summary>

```gherkin
@test @proved @spotDiamondTopLast
Scenario: the top is ready once both middles are checked, and it is the only one
  Given const ready = readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []);
  When  it runs ready.includes(3) && !ready.includes(0) && !ready.includes(1) && !ready.includes(2)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: the top is offered once, not twice, when it is the only module ready</summary>

```gherkin
@test @proved @spotDiamondTopOfferedOnce
Scenario: the top is offered once, not twice, when it is the only module ready
  Given the values written in the call
  When  it runs readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []).length
  Then  it gives 1
```

</details>

<details>
<summary>Scenario: a module whose only need is outside the library, already checked there, has no need here and is ready</summary>

```gherkin
@test @proved @spotNeedOutsideLibraryReady
Scenario: a module whose only need is outside the library, already checked there, has no need here and is ready
  Given the values written in the call
  When  it runs readyModules(["A"], [], [], [], []).includes(0)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a claim that ready module offered twice is refused</summary>

```gherkin
@test @refuted @refuteReadyModuleOfferedTwice
Scenario: a claim that ready module offered twice is refused
  Given the call readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []).length
  When  a proof claims readyModules(["A", "B", "C", "D"], [1, 2, 3, 3], [0, 0, 1, 2], [true, true, true], []).length gives 2
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>With none being checked and none ready, each module left needs a module left, so the modules left hold a cycle and the check stops</summary>

```mermaid
flowchart LR
  A["A needs A"] -->|ready| A1["nothing: the check stops with A left"]
  B["A needs B, B needs C, C needs A; D needs nothing"] -->|ready| B1["D only"]
  B1 -->|D checked| B2["nothing: the check stops with A, B and C left"]
  E["an empty library"] -->|ready| E1["nothing to check"]
```

**Caption:** A module that needs itself, or a cycle of three, is never ready. Once the free module D is checked, nothing is ready and nothing runs, so the check stops with the cycle's modules left. Value domain: any strings; module numbers are natural numbers below the number of modules, as the script makes them. Both files are inside the faithful subset, code and clauses, with no pending entry.

**Formal spec**

[`fstar-lib-rules.ts:44-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L44-L52)

```typescript
export function readyModules(modules: string[], needFrom: number[], needTo: number[], done: boolean[], running: boolean[]): number[] {
  //@ type i nat
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < modules.length && !marked(done, \result[j]) && !marked(running, \result[j]) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === \result[j] ==> marked(done, needTo[k])))
  //@ ensures forall(m: nat, m < modules.length && !marked(done, m) && !marked(running, m) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m ==> marked(done, needTo[k])) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  // With none being checked and none ready, each module left needs a module left, so the modules left hold a cycle and the check stops
  //@ ensures \result.length === 0 && forall(m: nat, m < modules.length ==> !marked(running, m)) ==> forall(m: nat, m < modules.length && !marked(done, m) ==> exists(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m && !marked(done, needTo[k])))
```

**Tests**

<details>
<summary>Scenario: a module that needs itself is never ready, so the check stops with it left</summary>

```gherkin
@test @proved @spotSelfLoopNeverReady
Scenario: a module that needs itself is never ready, so the check stops with it left
  Given the values written in the call
  When  it runs readyModules(["A"], [0], [0], [], []).length
  Then  it gives 0
```

</details>

<details>
<summary>Scenario: in a cycle of three, none is ready, and a module outside it still is</summary>

```gherkin
@test @proved @spotCycleOfThreeWaits
Scenario: in a cycle of three, none is ready, and a module outside it still is
  Given const ready = readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [], []);
  When  it runs ready.includes(3) && !ready.includes(0) && !ready.includes(1) && !ready.includes(2)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: once the module outside the cycle is checked, nothing is ready, so the check stops with the cycle left</summary>

```gherkin
@test @proved @spotCycleOfThreeStops
Scenario: once the module outside the cycle is checked, nothing is ready, so the check stops with the cycle left
  Given the values written in the call
  When  it runs readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [false, false, false, true], []).length
  Then  it gives 0
```

</details>

<details>
<summary>Scenario: an empty library has no module to check</summary>

```gherkin
@test @proved @spotEmptyLibraryNothingReady
Scenario: an empty library has no module to check
  Given the values written in the call
  When  it runs readyModules([], [], [], [], []).length
  Then  it gives 0
```

</details>

<details>
<summary>Scenario: a claim that self loop ready is refused</summary>

```gherkin
@test @refuted @refuteSelfLoopReady
Scenario: a claim that self loop ready is refused
  Given the call readyModules(["A"], [0], [0], [], []).includes(0)
  When  a proof claims readyModules(["A"], [0], [0], [], []).includes(0) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that cycle module ready is refused</summary>

```gherkin
@test @refuted @refuteCycleModuleReady
Scenario: a claim that cycle module ready is refused
  Given the call readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [false, false, false, true], []).includes(0)
  When  a proof claims readyModules(["A", "B", "C", "D"], [0, 1, 2], [1, 2, 0], [false, false, false, true], []).includes(0) gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A library file F* gave no rule for is refused, by name, and no file F* gave a rule for is</summary>

```mermaid
flowchart LR
  L["library files A.fst, A.fsti, B.fst"] --> M["missingSources"]
  R["F* gave rules for A.fst and B.fst"] --> M
  M --> O["A.fsti refused, by name"]
  L2["A.fst and A.fsti, both with rules"] --> M2["missingSources"]
  M2 --> O2["none missing"]
```

**Caption:** With rules for A.fst and B.fst only, A.fsti is the one file refused, named. When F* gives every file a rule, none is missing. Value domain: any strings; module numbers are natural numbers below the number of modules, as the script makes them. Both files are inside the faithful subset, code and clauses, with no pending entry.

**Formal spec**

[`fstar-lib-rules.ts:68-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/fstar-lib-rules.ts#L68-L73)

```typescript
export function missingSources(sources: string[], ruled: string[]): string[] {
  //@ type i nat
  // A library file F* gave no rule for is refused, by name, and no file F* gave a rule for is
  //@ ensures forall(j: nat, j < \result.length ==> sources.includes(\result[j]) && !ruled.includes(\result[j]))
  //@ ensures forall(k: nat, k < sources.length && !ruled.includes(sources[k]) ==> \result.includes(sources[k]))
  //@ ensures \result.length <= sources.length
```

**Tests**

<details>
<summary>Scenario: a file F* gave no rule for is refused by name, and the files it gave a rule for are not</summary>

```gherkin
@test @proved @spotMissingSourceRefused
Scenario: a file F* gave no rule for is refused by name, and the files it gave a rule for are not
  Given const missing = missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]);
  When  it runs missing.includes("A.fsti") && !missing.includes("A.fst") && !missing.includes("B.fst")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: when F* gives every file a rule, none is missing</summary>

```gherkin
@test @proved @spotEveryFileRuled
Scenario: when F* gives every file a rule, none is missing
  Given the values written in the call
  When  it runs missingSources(["A.fst", "A.fsti"], ["A.fsti", "A.fst"]).length
  Then  it gives 0
```

</details>

<details>
<summary>Scenario: a claim that missing source accepted is refused</summary>

```gherkin
@test @refuted @refuteMissingSourceAccepted
Scenario: a claim that missing source accepted is refused
  Given the call missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]).includes("A.fsti")
  When  a proof claims missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]).includes("A.fsti") gives false
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that ruled source refused is refused</summary>

```gherkin
@test @refuted @refuteRuledSourceRefused
Scenario: a claim that ruled source refused is refused
  Given the call missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]).includes("A.fst")
  When  a proof claims missingSources(["A.fst", "A.fsti", "B.fst"], ["A.fst", "B.fst"]).includes("A.fst") gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The manifest's tag is tools-, a four-digit year, a dot, a two-digit month, a dot and a two-digit day, then maybe a dot and one or more digits, and nothing else</summary>

```mermaid
flowchart LR
  A["tools-2026.12.11"] --> Y["tools tag"]
  B["tools-2026.12.11.2"] --> Y
  C["tools-2026.12.11."] --> N["usage error, exit 2"]
  D["tools-2026.1.11"] --> N
  E["v2026.12.11"] --> N
```

**Caption:** A day's tag, or a day's tag and a run number, names a tool set; anything else stops the script before it reads the folder. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:18-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L18-L21)

```typescript
export function isToolsTag(tag: string): boolean {
  //@ type i nat
  // The manifest's tag is tools-, a four-digit year, a dot, a two-digit month, a dot and a two-digit day, then maybe a dot and one or more digits, and nothing else
  //@ ensures \result <==> (tag.slice(0, 6) === "tools-" && tag.slice(10, 11) === "." && tag.slice(13, 14) === "." && (tag.length === 16 || (tag.length > 17 && tag.slice(16, 17) === ".")) && forall(k: nat, k < tag.length && 6 <= k && k !== 10 && k !== 13 && k !== 16 ==> "0123456789".indexOf(tag.slice(k, k + 1)) >= 0))
```

**Tests**

<details>
<summary>Scenario: a day's tool set tag is a tools tag.</summary>

```gherkin
@test @proved @spotDailyToolsTag
Scenario: a day's tool set tag is a tools tag.
  Given the tag "tools-2026.12.11"
  When  isToolsTag reads it
  Then  it is a tools tag
```

</details>

<details>
<summary>Scenario: a day's second run, with a dot and its number, is a tools tag.</summary>

```gherkin
@test @proved @spotRunToolsTag
Scenario: a day's second run, with a dot and its number, is a tools tag.
  Given the tag "tools-2026.12.11.2"
  When  isToolsTag reads it
  Then  it is a tools tag
```

</details>

<details>
<summary>Scenario: a tag that ends in a dot with no run number is no tools tag.</summary>

```gherkin
@test @proved @spotTagDotWithoutRun
Scenario: a tag that ends in a dot with no run number is no tools tag.
  Given the tag "tools-2026.12.11."
  When  isToolsTag reads it
  Then  it is no tools tag
```

</details>

<details>
<summary>Scenario: refuted: tag dot without run taken</summary>

```gherkin
@test @refuted @refuteTagDotWithoutRun
Scenario: refuted: tag dot without run taken
  Given the tag "tools-2026.12.11."
  When  isToolsTag reads it
  Then  it would be a tools tag, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a one-digit month is no tools tag.</summary>

```gherkin
@test @proved @spotTagOneDigitMonth
Scenario: a one-digit month is no tools tag.
  Given the tag "tools-2026.1.11"
  When  isToolsTag reads it
  Then  it is no tools tag
```

</details>

<details>
<summary>Scenario: refuted: tag one digit month taken</summary>

```gherkin
@test @refuted @refuteTagOneDigitMonth
Scenario: refuted: tag one digit month taken
  Given the tag "tools-2026.1.11"
  When  isToolsTag reads it
  Then  it would be a tools tag, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a tag with anything after its day but a dot and digits is no tools tag.</summary>

```gherkin
@test @proved @spotTagTrailingLetter
Scenario: a tag with anything after its day but a dot and digits is no tools tag.
  Given the tag "tools-2026.12.11x"
  When  isToolsTag reads it
  Then  it is no tools tag
```

</details>

<details>
<summary>Scenario: refuted: tag trailing letter taken</summary>

```gherkin
@test @refuted @refuteTagTrailingLetter
Scenario: refuted: tag trailing letter taken
  Given the tag "tools-2026.12.11x"
  When  isToolsTag reads it
  Then  it would be a tools tag, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a release tag of pdd-kit itself is no tools tag.</summary>

```gherkin
@test @proved @spotReleaseTagNotTools
Scenario: a release tag of pdd-kit itself is no tools tag.
  Given the tag "v2026.12.11"
  When  isToolsTag reads it
  Then  it is no tools tag
```

</details>

<details>
<summary>Scenario: a tag or commit of another shape stops the script before it reads the folder</summary>

```gherkin
@integration @passed
Scenario: a tag or commit of another shape stops the script before it reads the folder
  Given a folder of small zip archives and an inventory
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>The manifest's commit is exactly 40 lowercase hex digits</summary>

```mermaid
flowchart LR
  A["40 lowercase hex digits"] --> Y["commit"]
  B["an uppercase digit"] --> N["usage error, exit 2"]
  C["39 digits"] --> N
```

**Caption:** Only git's full lowercase name of a commit goes in the manifest. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:38-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L38-L41)

```typescript
export function isCommit(commit: string): boolean {
  //@ type i nat
  // The manifest's commit is exactly 40 lowercase hex digits
  //@ ensures \result <==> (commit.length === 40 && forall(k: nat, k < commit.length ==> "0123456789abcdef".indexOf(commit.slice(k, k + 1)) >= 0))
```

**Tests**

<details>
<summary>Scenario: a commit's full name, 40 lowercase hex digits, is a commit.</summary>

```gherkin
@test @proved @spotManifestCommit
Scenario: a commit's full name, 40 lowercase hex digits, is a commit.
  Given 40 lowercase hex digits
  When  isCommit reads it
  Then  it is a commit
```

</details>

<details>
<summary>Scenario: a commit's name in uppercase hex is refused.</summary>

```gherkin
@test @proved @spotManifestCommitUpper
Scenario: a commit's name in uppercase hex is refused.
  Given 40 hex digits, the first an uppercase A
  When  isCommit reads it
  Then  it is refused
```

</details>

<details>
<summary>Scenario: refuted: manifest commit upper taken</summary>

```gherkin
@test @refuted @refuteManifestCommitUpper
Scenario: refuted: manifest commit upper taken
  Given 40 hex digits, the first an uppercase A
  When  isCommit reads it
  Then  it would be a commit, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a commit's short name, 39 hex digits, is refused.</summary>

```gherkin
@test @proved @spotManifestCommitShort
Scenario: a commit's short name, 39 hex digits, is refused.
  Given 39 lowercase hex digits
  When  isCommit reads it
  Then  it is refused
```

</details>

<details>
<summary>Scenario: refuted: manifest commit short taken</summary>

```gherkin
@test @refuted @refuteManifestCommitShort
Scenario: refuted: manifest commit short taken
  Given 39 lowercase hex digits
  When  isCommit reads it
  Then  it would be a commit, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>A name is reported exactly when no name of the other list is it, and each such name once</summary>

```mermaid
flowchart LR
  I["inventory: lean linux-x64, lean win32-x64, pal linux-x64"] --> U{"unlisted"}
  S["set: lean win32-x64"] --> U
  U --> R["the set has no lean linux-x64, nor pal linux-x64"]
```

**Caption:** Each archive the inventory names and the set lacks is reported once, and so is each the set has that the inventory doesn't name. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:60-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L60-L68)

```typescript
export function unlisted(want: string[], have: string[]): string[] {
  //@ type i nat
  // A name is reported exactly when no name of the other list is it, and each such name once
  //@ ensures forall(j: nat, j < \result.length ==> want.includes(\result[j]) && !have.includes(\result[j]))
  //@ ensures forall(k: nat, k < want.length && !have.includes(want[k]) ==> \result.includes(want[k]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures \result.length === 0 <==> forall(k: nat, k < want.length ==> have.includes(want[k]))
  //@ ensures \result.length <= want.length
```

**Tests**

<details>
<summary>Scenario: the inventory's archives the set lacks are reported, and the one it has is not.</summary>

```gherkin
@test @proved @spotUnlistedMissing
Scenario: the inventory's archives the set lacks are reported, and the one it has is not.
  Given the inventory's "lean 4 linux-x64", "lean 4 win32-x64" and "pal 1 linux-x64", and a set with only "lean 4 win32-x64"
  When  unlisted compares them
  Then  it reports "lean 4 linux-x64" and "pal 1 linux-x64", and not "lean 4 win32-x64"
```

</details>

<details>
<summary>Scenario: refuted: present archive reported</summary>

```gherkin
@test @refuted @refutePresentArchiveReported
Scenario: refuted: present archive reported
  Given the inventory's "lean 4 linux-x64" and "lean 4 win32-x64", and a set with only "lean 4 win32-x64"
  When  unlisted compares them
  Then  it would report "lean 4 win32-x64", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: an archive named twice, as a tool's parts are, is reported once.</summary>

```gherkin
@test @proved @spotUnlistedOnce
Scenario: an archive named twice, as a tool's parts are, is reported once.
  Given the name "verus 1 linux-x64" twice, as a tool's two parts give it, and nothing to compare it with
  When  unlisted compares them
  Then  it reports the name once
```

</details>

<details>
<summary>Scenario: refuted: unlisted reported twice</summary>

```gherkin
@test @refuted @refuteUnlistedReportedTwice
Scenario: refuted: unlisted reported twice
  Given the name "verus 1 linux-x64" twice, and nothing to compare it with
  When  unlisted compares them
  Then  it would report the name twice, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>No name is reported exactly when every name is in the other list, so the set holds exactly the inventory's archives when neither way reports one</summary>

```mermaid
flowchart LR
  A["inventory against set: nothing reported"] --> E{"both empty?"}
  B["set against inventory: nothing reported"] --> E
  E -- yes --> W["the set is exactly the inventory's: SHA256SUMS and the manifest are written"]
  E -- no --> X["refused, exit 1, nothing written"]
```

**Caption:** The two calls, the inventory against the set and the set against the inventory, both report nothing exactly when the set is the inventory's. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:60-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L60-L68)

```typescript
export function unlisted(want: string[], have: string[]): string[] {
  //@ type i nat
  //@ ensures forall(j: nat, j < \result.length ==> want.includes(\result[j]) && !have.includes(\result[j]))
  //@ ensures forall(k: nat, k < want.length && !have.includes(want[k]) ==> \result.includes(want[k]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  // No name is reported exactly when every name is in the other list, so the set holds exactly the inventory's archives when neither way reports one
  //@ ensures \result.length === 0 <==> forall(k: nat, k < want.length ==> have.includes(want[k]))
  //@ ensures \result.length <= want.length
```

**Tests**

<details>
<summary>Scenario: nothing is reported when every name is in the other list.</summary>

```gherkin
@test @proved @spotUnlistedNone
Scenario: nothing is reported when every name is in the other list.
  Given the inventory's "tla2tools 1 (every platform)", and a set with it and "apalache 2 (every platform)"
  When  unlisted compares the inventory with the set
  Then  it reports nothing
```

</details>

<details>
<summary>Scenario: refuted: listed archive reported</summary>

```gherkin
@test @refuted @refuteListedArchiveReported
Scenario: refuted: listed archive reported
  Given the inventory's "tla2tools 1 (every platform)", and a set with it and "apalache 2 (every platform)"
  When  unlisted compares the inventory with the set
  Then  it would report one name, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a set that lacks an archive the inventory names, or has one it doesn't, is refused, and nothing is written</summary>

```gherkin
@integration @passed
Scenario: a set that lacks an archive the inventory names, or has one it doesn't, is refused, and nothing is written
  Given a folder of small zip archives and an inventory
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>SHA256SUMS lists every archive of the set and each once, though an alias lists one archive for two platforms</summary>

```mermaid
flowchart LR
  A["row: lean win32-x64"] --> F["lean-4-win32-x64.zip"]
  B["row: lean win32-arm64, alias of win32-x64"] --> F
  F --> L["one SHA256SUMS line"]
```

**Caption:** An alias lists an archive for a second platform, and SHA256SUMS still names that file once. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:87-92`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L87-L92)

```typescript
export function eachOnce(files: string[]): string[] {
  // SHA256SUMS lists every archive of the set and each once, though an alias lists one archive for two platforms
  //@ ensures forall(k: nat, k < files.length ==> \result.includes(files[k]))
  //@ ensures forall(j: nat, j < \result.length ==> files.includes(\result[j]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures \result.length <= files.length
```

**Tests**

<details>
<summary>Scenario: an archive an alias lists for a second platform, the same file as its platform's row, is one line of SHA256SUMS.</summary>

```gherkin
@test @proved @spotAliasListedOnce
Scenario: an archive an alias lists for a second platform, the same file as its platform's row, is one line of SHA256SUMS.
  Given the rows "lean-4-win32-x64.zip" for win32-x64 and for win32-arm64, an alias of it
  When  eachOnce lists their files
  Then  it lists the file once
```

</details>

<details>
<summary>Scenario: refuted: alias listed twice</summary>

```gherkin
@test @refuted @refuteAliasListedTwice
Scenario: refuted: alias listed twice
  Given the rows "lean-4-win32-x64.zip" for win32-x64 and for win32-arm64
  When  eachOnce lists their files
  Then  it would list it twice, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: every archive of the set is a line of SHA256SUMS.</summary>

```gherkin
@test @proved @spotEveryArchiveListed
Scenario: every archive of the set is a line of SHA256SUMS.
  Given the archives "lean-4-linux-x64.zip" and "lean-4-win32-x64.zip"
  When  eachOnce lists them
  Then  it lists both
```

</details>

<details>
<summary>Scenario: refuted: archive left out</summary>

```gherkin
@test @refuted @refuteArchiveLeftOut
Scenario: refuted: archive left out
  Given the archives "lean-4-linux-x64.zip" and "lean-4-win32-x64.zip"
  When  eachOnce lists them
  Then  it would leave out "lean-4-linux-x64.zip", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a set that holds exactly the inventory's archives gets SHA256SUMS with each archive once, and a manifest with its tag and commit</summary>

```gherkin
@integration @passed
Scenario: a set that holds exactly the inventory's archives gets SHA256SUMS with each archive once, and a manifest with its tag and commit
  Given a folder of small zip archives and an inventory
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>A tool in parts is whole only with every part from 1 to its count, and each part it lacks is reported once, in order</summary>

```mermaid
flowchart LR
  H["parts held: 1, 3"] --> M{"missingParts, count 3"}
  M --> R["part 2 of 3 is missing"]
```

**Caption:** Each part from 1 to the tool's count must be in the set; a part past the count stands in for none. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:97-103`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L97-L103)

```typescript
export function missingParts(have: number[], parts: number): number[] {
  //@ type n nat
  // A tool in parts is whole only with every part from 1 to its count, and each part it lacks is reported once, in order
  //@ ensures forall(j: nat, j < \result.length ==> 1 <= \result[j] && \result[j] <= parts && !have.includes(\result[j]))
  //@ ensures forall(m: nat, 1 <= m && m <= parts && !have.includes(m) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length === 0 || \result.length <= parts
```

**Tests**

<details>
<summary>Scenario: a tool with all of its parts lacks none.</summary>

```gherkin
@test @proved @spotPartsWhole
Scenario: a tool with all of its parts lacks none.
  Given parts 2, 1 and 3 of a tool in 3 parts
  When  missingParts checks them
  Then  it lacks none
```

</details>

<details>
<summary>Scenario: a tool without its second part lacks exactly that part.</summary>

```gherkin
@test @proved @spotPartMissing
Scenario: a tool without its second part lacks exactly that part.
  Given parts 1 and 3 of a tool in 3 parts
  When  missingParts checks them
  Then  it lacks part 2 alone
```

</details>

<details>
<summary>Scenario: refuted: missing part unreported</summary>

```gherkin
@test @refuted @refuteMissingPartUnreported
Scenario: refuted: missing part unreported
  Given parts 1 and 3 of a tool in 3 parts
  When  missingParts checks them
  Then  it would lack none, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a part past the tool's count doesn't stand in for a part it lacks.</summary>

```gherkin
@test @proved @spotPartPastCount
Scenario: a part past the tool's count doesn't stand in for a part it lacks.
  Given parts 1 and 4 of a tool in 2 parts
  When  missingParts checks them
  Then  it lacks part 2 alone
```

</details>

<details>
<summary>Scenario: refuted: part past count counted</summary>

```gherkin
@test @refuted @refutePartPastCountCounted
Scenario: refuted: part past count counted
  Given parts 1 and 4 of a tool in 2 parts
  When  missingParts checks them
  Then  it would lack none, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a tool in parts is refused without each of its parts</summary>

```gherkin
@integration @passed
Scenario: a tool in parts is refused without each of its parts
  Given a folder of small zip archives and an inventory
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>A source archive the inventory pins is refused when the set holds its name with any other SHA-256</summary>

```mermaid
flowchart LR
  P["pin: gmp-6.3.0.tar.xz, SHA-256 aa"] --> W{"wrongSums"}
  S["set: gmp-6.3.0.tar.xz, SHA-256 ab"] --> W
  W --> R["gmp-6.3.0.tar.xz has SHA-256 ab, not the pinned aa"]
```

**Caption:** A source archive the release carries must have the bytes the code pins. Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a character at a time where Node counts UTF-16 code units; the tag and commit rules compare characters only with ASCII digits, letters, dots and tools-, so a string with anything else is refused by both readings. test/tool-manifest-rules-domain.test.ts compares each rule with the regular expressions and the Set and Map code it replaced, astral characters and lone surrogates included. The committed test: [`tool-manifest-rules-domain.test.ts:1-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/tool-manifest-rules-domain.test.ts#L1-L117).

**Formal spec**

[`tool-manifest-rules.ts:124-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tool-manifest-rules.ts#L124-L131)

```typescript
export function wrongSums(wantFiles: string[], wantSums: string[], haveFiles: string[], haveSums: string[]): number[] {
  //@ type k nat
  //@ type i nat
  // A source archive the inventory pins is refused when the set holds its name with any other SHA-256
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < wantFiles.length && \result[j] < wantSums.length && exists(h: nat, h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[\result[j]] && haveSums[h] !== wantSums[\result[j]]))
  //@ ensures forall(p: nat, forall(h: nat, p < wantFiles.length && p < wantSums.length && h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[p] && haveSums[h] !== wantSums[p] ==> \result.includes(p)))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length <= wantFiles.length
```

**Tests**

<details>
<summary>Scenario: a source archive the set holds with its pinned SHA-256 is accepted.</summary>

```gherkin
@test @proved @spotPinnedSumMatches
Scenario: a source archive the set holds with its pinned SHA-256 is accepted.
  Given the pin "gmp-6.3.0.tar.xz" at aa, and the set's gmp-6.3.0.tar.xz at aa
  When  wrongSums compares them
  Then  it refuses none
```

</details>

<details>
<summary>Scenario: a source archive the set holds with another SHA-256 is refused, by its place in the inventory.</summary>

```gherkin
@test @proved @spotPinnedSumDiffers
Scenario: a source archive the set holds with another SHA-256 is refused, by its place in the inventory.
  Given the pins jre-sources.tar.gz at bb and gmp-6.3.0.tar.xz at aa, and the set's gmp at ab and jre at bb
  When  wrongSums compares them
  Then  it refuses the second pin alone
```

</details>

<details>
<summary>Scenario: refuted: other sum accepted</summary>

```gherkin
@test @refuted @refuteOtherSumAccepted
Scenario: refuted: other sum accepted
  Given the pin "gmp-6.3.0.tar.xz" at aa, and the set's gmp-6.3.0.tar.xz at ab
  When  wrongSums compares them
  Then  it would refuse none, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a source archive the set lacks has no wrong SHA-256; the inventory check reports it as missing instead.</summary>

```gherkin
@test @proved @spotAbsentSourceNotWrong
Scenario: a source archive the set lacks has no wrong SHA-256; the inventory check reports it as missing instead.
  Given the pin "gmp-6.3.0.tar.xz" at aa, and a set with only jre-sources.tar.gz
  When  wrongSums compares them
  Then  it refuses none, since unlisted reports gmp as missing
```

</details>

<details>
<summary>Scenario: the names and SHA-256s are read in step: a name with no SHA-256 beside it, or a SHA-256 or pin with no name, is never a wrong SHA-256.</summary>

```gherkin
@test @proved @spotSumsReadInStep
Scenario: the names and SHA-256s are read in step: a name with no SHA-256 beside it, or a SHA-256 or pin with no name, is never a wrong SHA-256.
  Given a name with no SHA-256 beside it, a pin with no name, and a SHA-256 with no name
  When  wrongSums compares each
  Then  it refuses none of them
```

</details>

<details>
<summary>Scenario: refuted: sum read out of step</summary>

```gherkin
@test @refuted @refuteSumReadOutOfStep
Scenario: refuted: sum read out of step
  Given the pin "gmp-6.3.0.tar.xz" at aa, and the set's gmp-6.3.0.tar.xz with no SHA-256 beside it
  When  wrongSums compares them
  Then  it would refuse the pin, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a source archive the inventory pins is refused under another SHA-256, missing, or unnamed</summary>

```gherkin
@integration @passed
Scenario: a source archive the inventory pins is refused under another SHA-256, missing, or unnamed
  Given a folder of small zip archives and an inventory
  When  node --test runs the test
  Then  it passes
```

</details>

</details>

<details>
<summary>The triple rule names each platform's Rust target: x86_64 or aarch64, linux-gnu, apple-darwin or pc-windows-msvc, and no other platform has one</summary>

```mermaid
flowchart LR
  A["linux-x64"] --> A1["x86_64-unknown-linux-gnu"]
  B["darwin-arm64"] --> B1["aarch64-apple-darwin"]
  C["win32-arm64"] --> C1["aarch64-pc-windows-msvc"]
  D["linux-x64-musl"] --> D1["no triple"]
```

**Caption:** tripleOf names the Rust target of each of the six platforms, such as aarch64-apple-darwin for darwin-arm64. A platform the tool set doesn't build for, such as linux-x64-musl, gets none. Value domain: the one manifest whose SHA-256 the code pins, ASCII lines each ending in at most spaces, tabs and a carriage return; there the rules read each line as pins.mjs's regular expressions did (test/verus-toolset-rules-domain.test.ts). The committed test: [`verus-toolset-rules-domain.test.ts:1-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-toolset-rules-domain.test.ts#L1-L188).

**Formal spec**

[`toolset-rules.ts:29-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L29-L37)

```typescript
export function tripleOf(platform: string): string {
  // The triple rule names each platform's Rust target: x86_64 or aarch64, linux-gnu, apple-darwin or pc-windows-msvc, and no other platform has one
  //@ ensures platform === "linux-x64" ==> \result === "x86_64-unknown-linux-gnu"
  //@ ensures platform === "linux-arm64" ==> \result === "aarch64-unknown-linux-gnu"
  //@ ensures platform === "darwin-arm64" ==> \result === "aarch64-apple-darwin"
  //@ ensures platform === "darwin-x64" ==> \result === "x86_64-apple-darwin"
  //@ ensures platform === "win32-x64" ==> \result === "x86_64-pc-windows-msvc"
  //@ ensures platform === "win32-arm64" ==> \result === "aarch64-pc-windows-msvc"
  //@ ensures !(platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64") ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: each platform's Rust triple, and none for a platform the tool set doesn't build for</summary>

```gherkin
@test @proved @spotTriples
Scenario: each platform's Rust triple, and none for a platform the tool set doesn't build for
  Given linux-x64, linux-arm64, darwin-arm64, darwin-x64, win32-x64, win32-arm64 and linux-x64-musl
  When  each one's triple is taken
  Then  x86_64-unknown-linux-gnu, aarch64-unknown-linux-gnu, aarch64-apple-darwin, x86_64-apple-darwin, x86_64-pc-windows-msvc, aarch64-pc-windows-msvc and ""
```

</details>

<details>
<summary>Scenario: a triple for linux-x64-musl doesn't prove</summary>

```gherkin
@test @refuted @refuteMuslHasATriple
Scenario: a triple for linux-x64-musl doesn't prove
  Given linux-x64-musl
  When  its triple is taken
  Then  the claim of x86_64-unknown-linux-musl fails to prove
```

</details>

<details>
<summary>Scenario: win32-arm64 taking the x64 triple doesn't prove</summary>

```gherkin
@test @refuted @refuteWindowsArmTakesX64
Scenario: win32-arm64 taking the x64 triple doesn't prove
  Given win32-arm64
  When  its triple is taken
  Then  the claim of x86_64-pc-windows-msvc fails to prove
```

</details>

</details>

<details>
<summary>The bundle rule names Verus's release bundle of each platform the tool set builds for, and none for any other</summary>

```mermaid
flowchart LR
  A["linux-x64"] --> A1["x86-linux"]
  B["darwin-arm64"] --> B1["arm64-macos"]
  C["win32-x64"] --> C1["x86-win"]
  D["linux-arm64-musl"] --> D1["no bundle"]
```

**Caption:** bundleOf names Verus's release bundle of each of the six platforms, such as arm64-macos for darwin-arm64, which isn't its Rust triple. linux-arm64-musl gets none. Value domain: the one manifest whose SHA-256 the code pins, ASCII lines each ending in at most spaces, tabs and a carriage return; there the rules read each line as pins.mjs's regular expressions did (test/verus-toolset-rules-domain.test.ts). The committed test: [`verus-toolset-rules-domain.test.ts:1-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-toolset-rules-domain.test.ts#L1-L188).

**Formal spec**

[`toolset-rules.ts:48-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L48-L56)

```typescript
export function bundleOf(platform: string): string {
  // The bundle rule names Verus's release bundle of each platform the tool set builds for, and none for any other
  //@ ensures platform === "linux-x64" ==> \result === "x86-linux"
  //@ ensures platform === "linux-arm64" ==> \result === "arm64-linux"
  //@ ensures platform === "darwin-arm64" ==> \result === "arm64-macos"
  //@ ensures platform === "darwin-x64" ==> \result === "x86-macos"
  //@ ensures platform === "win32-x64" ==> \result === "x86-win"
  //@ ensures platform === "win32-arm64" ==> \result === "arm64-win"
  //@ ensures !(platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64") ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: each platform's Verus bundle, and none for a platform the tool set doesn't build for</summary>

```gherkin
@test @proved @spotBundles
Scenario: each platform's Verus bundle, and none for a platform the tool set doesn't build for
  Given the six platforms and linux-arm64-musl
  When  each one's bundle is taken
  Then  x86-linux, arm64-linux, arm64-macos, x86-macos, x86-win, arm64-win and ""
```

</details>

<details>
<summary>Scenario: darwin-arm64's bundle named as its triple doesn't prove</summary>

```gherkin
@test @refuted @refuteBundleNamedForTriple
Scenario: darwin-arm64's bundle named as its triple doesn't prove
  Given darwin-arm64
  When  its bundle is taken
  Then  the claim of aarch64-apple-darwin fails to prove
```

</details>

</details>

<details>
<summary>The lookup rule gives a key the value the last [header] section's last line setting it gives, and none when no such section or line is there</summary>

```mermaid
flowchart LR
  L1["[pkg.a]"] --> L2["url = #quot;first#quot;"] --> L3["[pkg.b]"] --> L4["[pkg.a] "] --> L5["url = #quot;second#quot;"] --> L6["url = #quot;third#quot;"]
  L6 --> R["url in pkg.a: third; url in pkg.c: none"]
```

**Caption:** Looking up url in pkg.a finds third. The second [pkg.a] section replaces the first, and its last url line replaces the one before it. Looking up url in pkg.c finds nothing, since no section has that header. Value domain: the one manifest whose SHA-256 the code pins, ASCII lines each ending in at most spaces, tabs and a carriage return; there the rules read each line as pins.mjs's regular expressions did (test/verus-toolset-rules-domain.test.ts). The committed test: [`verus-toolset-rules-domain.test.ts:1-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-toolset-rules-domain.test.ts#L1-L188).

**Formal spec**

[`toolset-rules.ts:245-248`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L245-L248)

```typescript
export function lookup(lines: string[], header: string, key: string): Found {
  // The lookup rule gives a key the value the last [header] section's last line setting it gives, and none when no such section or line is there
  //@ ensures \result.found === valueIn(lines, header, key).found
  //@ ensures \result.value === valueIn(lines, header, key).value
```

[`toolset-rules.ts:160-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L160-L162)

```typescript
export function valueIn(lines: string[], header: string, key: string): Found {
  return scanFrom(lines, header, key, 0, false, false, "");
}
```

[`toolset-rules.ts:144-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L144-L152)

```typescript
export function scanFrom(lines: string[], header: string, key: string, i: number, open: boolean, found: boolean, value: string): Found {
  //@ type i nat
  //@ decreases lines.length - i
  if (i >= lines.length) return { found: found, value: value };
  if (headerOf(lines[i]!) === header) return scanFrom(lines, header, key, i + 1, true, false, "");
  if (headerOf(lines[i]!) !== "") return scanFrom(lines, header, key, i + 1, false, found, value);
  if (open && keyOf(lines[i]!) === key && key !== "") return scanFrom(lines, header, key, i + 1, true, true, valueOf(lines[i]!));
  return scanFrom(lines, header, key, i + 1, open, found, value);
}
```

**Tests**

<details>
<summary>Scenario: a key's value comes from the last section with its header, from the last line there setting it</summary>

```gherkin
@test @proved @spotLookups
Scenario: a key's value comes from the last section with its header, from the last line there setting it
  Given [pkg.a] url first, [pkg.b] url b, then [pkg.a] again with url second, url third ending in a carriage return, x = 1 and available = true
  When  url and available are looked up in pkg.a, available in pkg.b, url in pkg.c
  Then  third and true are found in pkg.a, and nothing in pkg.b or pkg.c
```

</details>

<details>
<summary>Scenario: the first [pkg.a] section's url winning doesn't prove</summary>

```gherkin
@test @refuted @refuteFirstSectionWins
Scenario: the first [pkg.a] section's url winning doesn't prove
  Given the same lines
  When  url is looked up in pkg.a
  Then  the claim of first fails to prove
```

</details>

<details>
<summary>Scenario: available found in pkg.b from pkg.a's line doesn't prove</summary>

```gherkin
@test @refuted @refuteKeyFromAnotherSection
Scenario: available found in pkg.b from pkg.a's line doesn't prove
  Given the same lines
  When  available is looked up in pkg.b
  Then  the claim that it is found fails to prove
```

</details>

</details>

<details>
<summary>The rename rule takes a component by the name its renames section gives it, and by its own name when there is none</summary>

```mermaid
flowchart LR
  S1["[renames.rustfmt], to = #quot;rustfmt-preview#quot;"] --> A["rustfmt is taken as rustfmt-preview"]
  S2["[pkg.clippy.target.t], to = #quot;x#quot;"] -->|"not a renames section"| B["clippy keeps its own name"]
```

**Caption:** renamed takes rustfmt as rustfmt-preview, the name its renames section gives it. A to line in another section, such as pkg.clippy's, renames nothing, so clippy keeps its own name. Value domain: the one manifest whose SHA-256 the code pins, ASCII lines each ending in at most spaces, tabs and a carriage return; there the rules read each line as pins.mjs's regular expressions did (test/verus-toolset-rules-domain.test.ts). The committed test: [`verus-toolset-rules-domain.test.ts:1-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-toolset-rules-domain.test.ts#L1-L188).

**Formal spec**

[`toolset-rules.ts:276-278`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L276-L278)

```typescript
export function renamed(lines: string[], name: string): string {
  // The rename rule takes a component by the name its renames section gives it, and by its own name when there is none
  //@ ensures \result === renamedIn(lines, name)
```

[`toolset-rules.ts:217-220`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L217-L220)

```typescript
export function renamedIn(lines: string[], name: string): string {
  if (valueIn(lines, "renames." + name, "to").found) return valueIn(lines, "renames." + name, "to").value;
  return name;
}
```

**Tests**

<details>
<summary>Scenario: a component is taken by the name its renames section gives it, never by a to = line of another section</summary>

```gherkin
@test @proved @spotRenames
Scenario: a component is taken by the name its renames section gives it, never by a to = line of another section
  Given [renames.rustfmt] to rustfmt-preview, and [pkg.clippy.target.t] to x
  When  rustfmt and clippy are renamed
  Then  rustfmt-preview and clippy
```

</details>

<details>
<summary>Scenario: rustfmt keeping its own name doesn't prove</summary>

```gherkin
@test @refuted @refuteRenameIgnored
Scenario: rustfmt keeping its own name doesn't prove
  Given the same lines
  When  rustfmt is renamed
  Then  the claim of rustfmt fails to prove
```

</details>

<details>
<summary>Scenario: clippy taking x from another section doesn't prove</summary>

```gherkin
@test @refuted @refuteRenameFromAnotherSection
Scenario: clippy taking x from another section doesn't prove
  Given the same lines
  When  clippy is renamed
  Then  the claim of x fails to prove
```

</details>

</details>

<details>
<summary>The archive rule takes a component's archive only from its pkg section when that says available = true and gives a URL and a SHA-256 of 64 hex digits, the xz ones first</summary>

```mermaid
flowchart LR
  A["rustc: available, url u, xz_url u.xz, xz_hash of 64 hex digits"] -->|listed| A1["u.xz, with its xz_hash"]
  B["cargo: available = false"] -->|unavailable| B1["no archive"]
  C["rust-std: available, url s, hash not hex"] -->|unlisted| C1["no archive"]
```

**Caption:** archiveOf takes rustc's xz archive over its plain one, finds cargo unavailable, and leaves rust-std unlisted, since its SHA-256 isn't 64 hex digits. Value domain: the one manifest whose SHA-256 the code pins, ASCII lines each ending in at most spaces, tabs and a carriage return; there the rules read each line as pins.mjs's regular expressions did (test/verus-toolset-rules-domain.test.ts). The committed test: [`verus-toolset-rules-domain.test.ts:1-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-toolset-rules-domain.test.ts#L1-L188).

**Formal spec**

[`toolset-rules.ts:285-290`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L285-L290)

```typescript
export function archiveOf(lines: string[], name: string, target: string): Archive {
  // The archive rule takes a component's archive only from its pkg section when that says available = true and gives a URL and a SHA-256 of 64 hex digits, the xz ones first
  //@ ensures \result.status === "unavailable" || \result.status === "unlisted" || \result.status === "listed"
  //@ ensures \result.status === "unavailable" <==> !availableIn(lines, sectionOf(name, target))
  //@ ensures \result.status === "listed" <==> listedIn(lines, sectionOf(name, target))
  //@ ensures \result.status === "listed" ==> \result.url === urlIn(lines, sectionOf(name, target)) && \result.sha256 === hashIn(lines, sectionOf(name, target))
```

[`toolset-rules.ts:211-213`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L211-L213)

```typescript
export function listedIn(lines: string[], section: string): boolean {
  return availableIn(lines, section) && urlIn(lines, section) !== "" && isSha256(hashIn(lines, section));
}
```

[`toolset-rules.ts:191-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L191-L193)

```typescript
export function availableIn(lines: string[], section: string): boolean {
  return valueIn(lines, section, "available").found && valueIn(lines, section, "available").value === "true";
}
```

[`toolset-rules.ts:197-200`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L197-L200)

```typescript
export function urlIn(lines: string[], section: string): string {
  if (valueIn(lines, section, "xz_url").found) return valueIn(lines, section, "xz_url").value;
  return valueIn(lines, section, "url").value;
}
```

[`toolset-rules.ts:204-207`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L204-L207)

```typescript
export function hashIn(lines: string[], section: string): string {
  if (valueIn(lines, section, "xz_hash").found) return valueIn(lines, section, "xz_hash").value;
  return valueIn(lines, section, "hash").value;
}
```

[`toolset-rules.ts:185-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L185-L187)

```typescript
export function sectionOf(name: string, target: string): string {
  return "pkg." + name + ".target." + target;
}
```

**Tests**

<details>
<summary>Scenario: an archive is the xz one when the section gives it, the plain one else, and none unless available</summary>

```gherkin
@test @proved @spotArchives
Scenario: an archive is the xz one when the section gives it, the plain one else, and none unless available
  Given rustc available with u and u.xz and a hex xz_hash, cargo available = false, rust-std available with hash not hex
  When  each one's archive on t is taken
  Then  rustc listed with u.xz and its xz_hash, cargo unavailable, rust-std unlisted
```

</details>

<details>
<summary>Scenario: the plain url over the xz one doesn't prove</summary>

```gherkin
@test @refuted @refutePlainArchiveOverXz
Scenario: the plain url over the xz one doesn't prove
  Given the same lines
  When  rustc's archive is taken
  Then  the claim of u fails to prove
```

</details>

<details>
<summary>Scenario: an unavailable component listed doesn't prove</summary>

```gherkin
@test @refuted @refuteUnavailableArchiveListed
Scenario: an unavailable component listed doesn't prove
  Given the same lines
  When  cargo's archive is taken
  Then  the claim of listed fails to prove
```

</details>

<details>
<summary>Scenario: an archive whose SHA-256 isn't hex listed doesn't prove</summary>

```gherkin
@test @refuted @refuteBadHashListed
Scenario: an archive whose SHA-256 isn't hex listed doesn't prove
  Given the same lines
  When  rust-std's archive is taken
  Then  the claim of listed fails to prove
```

</details>

</details>

<details>
<summary>The toolchain rule reads a manifest only when its SHA-256 is the pinned one, then takes each of the six components the toolchain needs with the SHA-256 it gives, or names the first it doesn't list</summary>

```mermaid
flowchart TD
  M["a manifest whose SHA-256 is found"] --> H{"found is the pinned SHA-256?"}
  H -->|"no: aa, pinned bb"| X["hash: no archive"]
  H -->|yes| K["rustc, cargo, rust-std, rust-src, rustfmt, clippy, in turn"]
  K -->|"each listed"| L["listed: six archives, each with the manifest's SHA-256"]
  K -->|"only cargo listed"| U["unavailable at component 0, rustc"]
```

**Caption:** toolchainArchives reads nothing from a manifest whose SHA-256 isn't the pinned one. From the pinned one it takes the six components in turn, each with the SHA-256 the manifest gives it, and names the first it doesn't list: rustc, when only cargo is there. Value domain: the one manifest whose SHA-256 the code pins, ASCII lines each ending in at most spaces, tabs and a carriage return; there the rules read each line as pins.mjs's regular expressions did (test/verus-toolset-rules-domain.test.ts). The committed test: [`verus-toolset-rules-domain.test.ts:1-188`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/verus-toolset-rules-domain.test.ts#L1-L188).

**Formal spec**

[`toolset-rules.ts:318-329`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L318-L329)

```typescript
export function toolchainArchives(lines: string[], found: string, pinned: string, triple: string): Toolchain {
  // The toolchain rule reads a manifest only when its SHA-256 is the pinned one, then takes each of the six components the toolchain needs with the SHA-256 it gives, or names the first it doesn't list
  //@ ensures \result.status === "hash" || \result.status === "listed" || \result.status === "unavailable" || \result.status === "unlisted"
  //@ ensures \result.failed >= 0
  //@ ensures (\result.status === "hash") <==> found !== pinned
  //@ ensures found !== pinned ==> \result.names.length === 0 && \result.urls.length === 0 && \result.hashes.length === 0
  //@ ensures found === pinned ==> ((\result.status === "listed") <==> forall(j: nat, j < 6 ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j)))))
  //@ ensures \result.status === "listed" ==> \result.names.length === 6 && \result.urls.length === 6 && \result.hashes.length === 6 && forall(j: nat, j < 6 ==> \result.names[j] === needName(lines, j) && \result.urls[j] === urlIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))) && \result.hashes[j] === hashIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
  //@ ensures (\result.status === "unavailable" || \result.status === "unlisted") ==> \result.failed < 6 && !listedIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed))) && forall(j: nat, j < \result.failed ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
  //@ ensures \result.status === "unavailable" ==> \result.failed < 6 && !availableIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed)))
  //@ ensures \result.status === "unlisted" ==> \result.failed < 6 && availableIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed)))
  //@ ensures (\result.status === "unavailable" || \result.status === "unlisted") ==> \result.failedName === needName(lines, \result.failed)
```

[`toolset-rules.ts:224-233`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L224-L233)

```typescript
export function needName(lines: string[], k: number): string {
  // Note: a call is the function itself, which toolchainArchives's loop relies on for its first four components.
  //@ ensures \result === needName(lines, k)
  if (k === 0) return "rustc";
  if (k === 1) return "cargo";
  if (k === 2) return "rust-std";
  if (k === 3) return "rust-src";
  if (k === 4) return renamedIn(lines, "rustfmt");
  return renamedIn(lines, "clippy");
}
```

[`toolset-rules.ts:237-242`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/toolset-rules.ts#L237-L242)

```typescript
export function needTarget(triple: string, k: number): string {
  // Note: a call is the function itself, which toolchainArchives's loop relies on.
  //@ ensures \result === needTarget(triple, k)
  if (k === 3) return "\"*\"";
  return triple;
}
```

**Tests**

<details>
<summary>Scenario: a manifest whose SHA-256 isn't the pinned one gives no archive, whatever it lists</summary>

```gherkin
@test @proved @spotUnpinnedManifest
Scenario: a manifest whose SHA-256 isn't the pinned one gives no archive, whatever it lists
  Given a manifest listing rustc on t, found aa, pinned bb
  When  the toolchain's archives are taken
  Then  the status is hash, with no archive
```

</details>

<details>
<summary>Scenario: the first component the pinned manifest doesn't list is the one named</summary>

```gherkin
@test @proved @spotFirstMissing
Scenario: the first component the pinned manifest doesn't list is the one named
  Given a manifest listing only cargo on t, found and pinned aa
  When  the toolchain's archives are taken
  Then  the status is unavailable, failing at component 0, rustc
```

</details>

<details>
<summary>Scenario: reading a manifest that isn't the pinned one doesn't prove</summary>

```gherkin
@test @refuted @refuteUnpinnedManifestRead
Scenario: reading a manifest that isn't the pinned one doesn't prove
  Given found aa, pinned bb
  When  the toolchain's archives are taken
  Then  the claim of unavailable fails to prove
```

</details>

<details>
<summary>Scenario: skipping the missing rustc doesn't prove</summary>

```gherkin
@test @refuted @refuteMissingComponentSkipped
Scenario: skipping the missing rustc doesn't prove
  Given only cargo listed
  When  the toolchain's archives are taken
  Then  the claim that component 1 fails first fails to prove
```

</details>

</details>

<details>
<summary>The Verus tool set's build reads the pinned channel manifest as pins.mjs's regular expressions did, and builds for each platform with the same triple, bundle and archives</summary>

```mermaid
flowchart LR
  G["3,000 generated manifests"] --> N["toolchainArchives"]
  G --> O["pins.mjs's old regular expressions"]
  N --> E{"same status, failed component and archives?"}
  O --> E
  E -->|"in every manifest"| P["pass"]
```

**Caption:** The domain test reads each generated manifest with the rules and with pins.mjs's old regular expressions. They agree on the status, the failed component and the archives in every manifest.

**Tests**

<details>
<summary>Scenario: verus-toolset-rules-domain.test.ts: tripleOf and bundleOf are the tables pins.mjs held, and name no other platform</summary>

```gherkin
@integration @passed
Scenario: verus-toolset-rules-domain.test.ts: tripleOf and bundleOf are the tables pins.mjs held, and name no other platform
  Given the six platforms, two musl ones, "", darwin and win32
  When  the rules and the old tables name each one's triple and bundle
  Then  they agree
```

</details>

<details>
<summary>Scenario: verus-toolset-rules-domain.test.ts: trimmedEnd, headerOf, keyOf and valueOf read each line as pins.mjs's expressions did</summary>

```gherkin
@integration @passed
Scenario: verus-toolset-rules-domain.test.ts: trimmedEnd, headerOf, keyOf and valueOf read each line as pins.mjs's expressions did
  Given the lines of 300 generated manifests, near-miss header and key lines included
  When  the rules and the old expressions read each line
  Then  they agree
```

</details>

<details>
<summary>Scenario: verus-toolset-rules-domain.test.ts: lookup gives each section's key the value pins.mjs's sections gave it</summary>

```gherkin
@integration @passed
Scenario: verus-toolset-rules-domain.test.ts: lookup gives each section's key the value pins.mjs's sections gave it
  Given 300 generated manifests, each section, a missing one and "", and eight keys, "" included
  When  lookup and the old sections give each key's value
  Then  they agree
```

</details>

<details>
<summary>Scenario: verus-toolset-rules-domain.test.ts: toolchainArchives takes the components pins.mjs took, or stops at the same one, and reads no manifest that isn't the pinned one</summary>

```gherkin
@integration @passed
Scenario: verus-toolset-rules-domain.test.ts: toolchainArchives takes the components pins.mjs took, or stops at the same one, and reads no manifest that isn't the pinned one
  Given 3,000 generated manifests, half listing every component, each perhaps spoiled once
  When  toolchainArchives and the old reading take the components
  Then  the status, the failed component and the archives agree, and a manifest that isn't the pinned one gives nothing
```

</details>

<details>
<summary>Scenario: verus-toolset-rules-domain.test.ts: toolchainArchives reads a manifest longer than the real one without running out of stack, as pins.mjs did</summary>

```gherkin
@integration @passed
Scenario: verus-toolset-rules-domain.test.ts: toolchainArchives reads a manifest longer than the real one without running out of stack, as pins.mjs did
  Given a manifest of over 30,000 lines listing every component
  When  toolchainArchives takes the components
  Then  it lists the same six archives as the old reading
```

</details>

</details>

<details>
<summary>A palcs download is fetched only from an https URL into a named file, against a SHA-256 of 64 lowercase hex digits and any SHA-512 given of 128</summary>

```mermaid
flowchart LR
  A["https://builds.dotnet.microsoft.com/…/dotnet-runtime-10.0.16-linux-x64.tar.gz, a file, SHA-256 44eba459…f123, SHA-512 b4cd850a…265d"] -->|fetched| Y1["yes"]
  B["the same with no SHA-512 given"] -->|fetched| Y2["yes"]
  C["the same at http:// or HTTPS://"] -->|fetched| N1["no"]
  D["no file, a 63-digit or capitalized SHA-256, or a SHA-512 of 64 digits"] -->|fetched| N2["no"]
```

**Caption:** The .NET runtime's download is fetched with or without its SHA-512. An http or capitalized HTTPS URL, a missing file, or a digest of the wrong length or case is refused. Value domain: any strings. The rules compare whole strings and test only single ASCII characters and fixed ASCII text, so Lean's characters and Node's UTF-16 units answer alike, which pinned-download-rules-domain.test.ts checks on astral characters and lone surrogates. The committed test: [`pinned-download-rules-domain.test.ts:1-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/pinned-download-rules-domain.test.ts#L1-L102).

**Formal spec**

[`pinned-download-rules.ts:51-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L51-L53)

```typescript
export function fetchTakesArguments(url: string, out: string, sha256: string, sha512: string, sha512Given: boolean): boolean {
  // A palcs download is fetched only from an https URL into a named file, against a SHA-256 of 64 lowercase hex digits and any SHA-512 given of 128
  //@ ensures \result <==> (url.slice(0, 8) === "https://" && out !== "" && sha256.length === 64 && forall(k: nat, k < 64 ==> isLowerHexDigit(sha256.slice(k, k + 1))) && (!sha512Given || (sha512.length === 128 && forall(k: nat, k < 128 ==> isLowerHexDigit(sha512.slice(k, k + 1))))))
```

[`pinned-download-rules.ts:30-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L30-L33)

```typescript
export function isPinnedSha512(s: string): boolean {
  //@ type i nat
  // Note: the pin's shape, which the fetch's argument rule reads.
  //@ ensures \result <==> (s.length === 128 && forall(k: nat, k < 128 ==> isLowerHexDigit(s.slice(k, k + 1))))
```

**Tests**

<details>
<summary>Scenario: a pin's digits are lowercase: f is a hex digit, F is not</summary>

```gherkin
@test @proved @spotLowerHexDigit
Scenario: a pin's digits are lowercase: f is a hex digit, F is not
  Given the values written in the call
  When  it runs isLowerHexDigit("f") && !isLowerHexDigit("F")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: 128 lowercase hex digits, the .NET runtime's pinned SHA-512, are a SHA-512 pin</summary>

```gherkin
@test @proved @spotSha512Pin
Scenario: 128 lowercase hex digits, the .NET runtime's pinned SHA-512, are a SHA-512 pin
  Given the values written in the call
  When  it runs isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d")
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a SHA-512 with a capital hex digit, or with 129 digits, is not a pin</summary>

```gherkin
@test @proved @spotSha512Shape
Scenario: a SHA-512 with a capital hex digit, or with 129 digits, is not a pin
  Given the values written in the call
  When  it runs isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265D") || isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d0")
  Then  it gives false
```

</details>

<details>
<summary>Scenario: the .NET runtime's download, as palcs's build passes it, is fetched</summary>

```gherkin
@test @proved @spotRuntimeFetched
Scenario: the .NET runtime's download, as palcs's build passes it, is fetched
  Given the values written in the call
  When  it runs fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: the SHA-512 is optional: with none given, the URL, the file and the SHA-256 are enough</summary>

```gherkin
@test @proved @spotNoSha512Fetched
Scenario: the SHA-512 is optional: with none given, the URL, the file and the SHA-256 are enough
  Given the values written in the call
  When  it runs fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "", false)
  Then  it gives true
```

</details>

<details>
<summary>Scenario: a plain http URL, or HTTPS in capitals, is not fetched, even with every other argument right</summary>

```gherkin
@test @proved @spotHttpNotFetched
Scenario: a plain http URL, or HTTPS in capitals, is not fetched, even with every other argument right
  Given || fetchTakesArguments("HTTPS://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
  When  it runs fetchTakesArguments("http://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: with no file to write, nothing is fetched</summary>

```gherkin
@test @proved @spotNoFileNotFetched
Scenario: with no file to write, nothing is fetched
  Given the values written in the call
  When  it runs fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a SHA-256 of 63 digits, or in capitals, is not fetched against</summary>

```gherkin
@test @proved @spotBadSha256NotFetched
Scenario: a SHA-256 of 63 digits, or in capitals, is not fetched against
  Given the values written in the call
  When  it runs fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f12", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true) || fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44EBA45968AB7C657BB4EED34DE8833C0E682703AB86D0748BB837F0E349F123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a SHA-512 given that is a SHA-256's 64 digits, or empty, is not fetched against</summary>

```gherkin
@test @proved @spotBadSha512NotFetched
Scenario: a SHA-512 given that is a SHA-256's 64 digits, or empty, is not fetched against
  Given the values written in the call
  When  it runs fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", true) || fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "", true)
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a claim that sha512 of capitals pinned is refused</summary>

```gherkin
@test @refuted @refuteCapitalSha512
Scenario: a claim that sha512 of capitals pinned is refused
  Given the call isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265D")
  When  a proof claims isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265D") gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that http url fetched is refused</summary>

```gherkin
@test @refuted @refuteHttpFetched
Scenario: a claim that http url fetched is refused
  Given the call fetchTakesArguments("http://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  When  a proof claims fetchTakesArguments("http://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true) gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that sha256 given as sha512 fetched is refused</summary>

```gherkin
@test @refuted @refuteSha256AsSha512
Scenario: a claim that sha256 given as sha512 fetched is refused
  Given the call fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", true)
  When  a proof claims fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", true) gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>A palcs download is kept only when its SHA-256, and its SHA-512 when one is pinned, are the pinned ones</summary>

```mermaid
flowchart LR
  A["SHA-256 and SHA-512 found are the pinned ones"] -->|wrong digests| A1["none: kept"]
  B["SHA-256 found 00; SHA-512 the pinned one"] -->|wrong digests| B1["sha256: removed"]
  C["SHA-256 the pinned one; SHA-512 found 00"] -->|wrong digests| C1["sha512: removed"]
  D["both found 00"] -->|wrong digests| D1["sha256, then sha512: removed"]
  E["SHA-512 found 00, but none pinned"] -->|wrong digests| E1["none: kept"]
```

**Caption:** A download is kept only when wrongDigests names nothing. A wrong SHA-256 or a wrong pinned SHA-512 is named, both when both are wrong, SHA-256 first, and an unpinned SHA-512 never counts. Value domain: any strings. The rules compare whole strings and test only single ASCII characters and fixed ASCII text, so Lean's characters and Node's UTF-16 units answer alike, which pinned-download-rules-domain.test.ts checks on astral characters and lone surrogates. The committed test: [`pinned-download-rules-domain.test.ts:1-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/pinned-download-rules-domain.test.ts#L1-L102).

**Formal spec**

[`pinned-download-rules.ts:61-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L61-L68)

```typescript
export function wrongDigests(found256: string, pinned256: string, found512: string, pinned512: string, sha512Pinned: boolean): string[] {
  // A palcs download is kept only when its SHA-256, and its SHA-512 when one is pinned, are the pinned ones
  //@ ensures \result.length === 0 <==> (found256 === pinned256 && (!sha512Pinned || found512 === pinned512))
  // Note: each wrong digest is named once, the SHA-256 first.
  //@ ensures \result.length <= 2
  //@ ensures \result.length === 2 <==> (found256 !== pinned256 && sha512Pinned && found512 !== pinned512)
  //@ ensures found256 !== pinned256 ==> \result[0] === "sha256"
  //@ ensures (sha512Pinned && found512 !== pinned512) ==> (0 < \result.length && \result[\result.length - 1] === "sha512")
```

[`pinned-download-rules.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L23-L25)

```typescript
export function matchesPin(read: boolean, found: string, pinned: string): boolean {
  //@ ensures \result <==> (read && found === pinned)
```

**Tests**

<details>
<summary>Scenario: a download whose SHA-256 and SHA-512 are both the pinned ones has no wrong digest</summary>

```gherkin
@test @proved @spotBothDigestsPinned
Scenario: a download whose SHA-256 and SHA-512 are both the pinned ones has no wrong digest
  Given the values written in the call
  When  it runs wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives \result.length === 0
```

</details>

<details>
<summary>Scenario: a wrong SHA-256 is named, even when the SHA-512 is the pinned one</summary>

```gherkin
@test @proved @spotWrongSha256
Scenario: a wrong SHA-256 is named, even when the SHA-512 is the pinned one
  Given the values written in the call
  When  it runs wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives \result.length === 1
```

</details>

<details>
<summary>Scenario: a wrong SHA-512 is named when one is pinned, even when the SHA-256 is the pinned one</summary>

```gherkin
@test @proved @spotWrongSha512
Scenario: a wrong SHA-512 is named when one is pinned, even when the SHA-256 is the pinned one
  Given the values written in the call
  When  it runs wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives \result.length === 1
```

</details>

<details>
<summary>Scenario: both wrong are both named, the SHA-256 first</summary>

```gherkin
@test @proved @spotBothWrong
Scenario: both wrong are both named, the SHA-256 first
  Given the values written in the call
  When  it runs wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  Then  it gives \result.length === 2
```

</details>

<details>
<summary>Scenario: with no SHA-512 pinned, the SHA-512 found is never wrong</summary>

```gherkin
@test @proved @spotUnpinnedSha512
Scenario: with no SHA-512 pinned, the SHA-512 found is never wrong
  Given the values written in the call
  When  it runs wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "", false)
  Then  it gives \result.length === 0
```

</details>

<details>
<summary>Scenario: a digest is compared exactly, so the pinned SHA-256 in capitals is wrong</summary>

```gherkin
@test @proved @spotDigestCaseCounts
Scenario: a digest is compared exactly, so the pinned SHA-256 in capitals is wrong
  Given the values written in the call
  When  it runs wrongDigests("44EBA45968AB7C657BB4EED34DE8833C0E682703AB86D0748BB837F0E349F123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "", "", false)
  Then  it gives \result.length === 1
```

</details>

<details>
<summary>Scenario: a claim that wrong sha512 kept is refused</summary>

```gherkin
@test @refuted @refuteWrongSha512Kept
Scenario: a claim that wrong sha512 kept is refused
  Given the call wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  When  a proof claims wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true) gives \result.length === 0
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that unpinned sha512 wrong is refused</summary>

```gherkin
@test @refuted @refuteUnpinnedSha512Wrong
Scenario: a claim that unpinned sha512 wrong is refused
  Given the call wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "", false)
  When  a proof claims wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "", false) gives \result.length === 1
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that sha512 named first is refused</summary>

```gherkin
@test @refuted @refuteSha512First
Scenario: a claim that sha512 named first is refused
  Given the call wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  When  a proof claims wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true) gives \result[0] === "sha512"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a claim that wrong sha256 named twice is refused</summary>

```gherkin
@test @refuted @refuteSha256Twice
Scenario: a claim that wrong sha256 named twice is refused
  Given the call wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
  When  a proof claims wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true) gives \result.length === 2
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: pinned-download-fetch-differential.test.ts: both rules against the code they replaced, on 20,000 generated inputs each</summary>

```gherkin
@integration @passed
Scenario: pinned-download-fetch-differential.test.ts: both rules against the code they replaced, on 20,000 generated inputs each
  Given generated argument lists with missing, empty, http and capitalized URLs and digests of the wrong length or with a wrong character
  And   generated downloads whose digests match their pins or don't, with and without a pinned SHA-512
  When  the rules and the script's old regular expressions and filter run on each
  Then  they take the same arguments and name the same digests in the same order
```

</details>

<details>
<summary>Scenario: tools-palcs-fetch.test.ts: the script with a stand-in for Node's fetch</summary>

```gherkin
@integration @passed
Scenario: tools-palcs-fetch.test.ts: the script with a stand-in for Node's fetch
  Given a stand-in fetch that answers with a status and a body, and fails the transfer after the body when asked
  When  fetch.mjs runs with pinned, wrong and refused arguments
  Then  a matching download is kept and its digests printed; a wrong one is removed with a line per wrong digest; refused arguments print the usage and ask for nothing; and a run that fails leaves no file at its out
```

</details>

</details>

<details>
<summary>Every NuGet package the palcs build copies is one palcsPackages pins, its .nupkg holding the pinned SHA-256, and has a license; any other package refuses the whole copy</summary>

```mermaid
flowchart TD
  R["restored package system.memory/4.5.5"] --> P{"a pin names its key?"}
  P -- no --> X["refuse: copy nothing"]
  P -- yes --> H{".nupkg read, SHA-256 the pinned one?"}
  H -- no --> X
  H -- yes --> L{"license file or .nuspec license?"}
  L -- no --> X
  L -- yes --> OK["this package may be copied"]
```

**Caption:** One package that isn't pinned, doesn't hold its pinned SHA-256 or has no license refuses the whole copy. Value domain: keys and SHA-256s are compared as whole texts, which Lean's characters and JavaScript's UTF-16 compare alike; the domain test checks Node on astral characters and lone surrogates. The arrays must have one entry per restored package and per pin (the requires): a missing SHA-256 reads as "" in Lean and undefined in Node, which refuteShortFoundAccepted shows the contract doesn't cover.

**Formal spec**

[`nuget-rules.ts:54-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-csharp/nuget-rules.ts#L54-L64)

```typescript
export function copyAllowed(pinKeys: string[], pinShas: string[], restoredKeys: string[], read: boolean[], found: string[], licensed: boolean[]): boolean {
  //@ type j nat
  //@ type k nat
  //@ requires pinShas.length === pinKeys.length
  //@ requires read.length === restoredKeys.length && found.length === restoredKeys.length && licensed.length === restoredKeys.length
  // Every NuGet package the palcs build copies is one palcsPackages pins, its .nupkg holding the pinned SHA-256, and has a license; any other package refuses the whole copy
  //@ ensures \result ==> forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m])))
  //@ ensures \result ==> forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))
  // Note: and it copies them whenever both hold, so a pinned, matching, licensed restore is never refused.
  //@ ensures (forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m]))) && forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))) ==> \result
```

[`nuget-rules.ts:33-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-csharp/nuget-rules.ts#L33-L36)

```typescript
export function packageAccepted(pinKeys: string[], pinShas: string[], key: string, read: boolean, found: string, licensed: boolean): boolean {
  //@ type i nat
  //@ requires pinShas.length === pinKeys.length
  //@ ensures \result <==> (licensed && read && exists(k: nat, k < pinKeys.length && pinKeys[k] === key && pinShas[k] === found))
```

**Tests**

<details>
<summary>Scenario: two pinned packages, restored in another order, each with its pinned SHA-256 and a license, may be copied.</summary>

```gherkin
@test @proved @spotPinnedRestoreCopies
Scenario: two pinned packages, restored in another order, each with its pinned SHA-256 and a license, may be copied.
  Given pins a/1 (SHA-256 aa) and b/2 (bb)
  And   a restore of b/2 then a/1, each .nupkg read with its pinned SHA-256 and each licensed
  When  copyAllowed decides
  Then  it allows the copy
```

</details>

<details>
<summary>Scenario: a restored package no pin names refuses the whole copy, though the pinned one beside it is fine.</summary>

```gherkin
@test @proved @spotUnpinnedRefused
Scenario: a restored package no pin names refuses the whole copy, though the pinned one beside it is fine.
  Given the pin a/1 (aa)
  And   a restore of a/1 (aa) and c/3 (cc), both read and licensed
  When  copyAllowed decides
  Then  it refuses the copy
```

</details>

<details>
<summary>Scenario: a .nupkg whose SHA-256 isn't the pinned one refuses the copy.</summary>

```gherkin
@test @proved @spotHashMismatchRefused
Scenario: a .nupkg whose SHA-256 isn't the pinned one refuses the copy.
  Given the pin a/1 (aa)
  And   a restore of a/1 whose .nupkg has SHA-256 ab, licensed
  When  copyAllowed decides
  Then  it refuses the copy
```

</details>

<details>
<summary>Scenario: a package whose .nupkg couldn't be hashed refuses the copy, whatever SHA-256 is recorded for it.</summary>

```gherkin
@test @proved @spotUnreadNupkgRefused
Scenario: a package whose .nupkg couldn't be hashed refuses the copy, whatever SHA-256 is recorded for it.
  Given the pin a/1 (aa)
  And   a restore of a/1 whose .nupkg couldn't be hashed, with aa recorded
  When  copyAllowed decides
  Then  it refuses the copy
```

</details>

<details>
<summary>Scenario: a pinned, matching package with no license refuses the copy.</summary>

```gherkin
@test @proved @spotUnlicensedRefused
Scenario: a pinned, matching package with no license refuses the copy.
  Given the pin a/1 (aa)
  And   a restore of a/1 with SHA-256 aa and no license
  When  copyAllowed decides
  Then  it refuses the copy
```

</details>

<details>
<summary>Scenario: with nothing pinned and nothing restored, there is nothing to refuse.</summary>

```gherkin
@test @proved @spotNothingPinnedNothingRestored
Scenario: with nothing pinned and nothing restored, there is nothing to refuse.
  Given no pins and an empty restore
  When  copyAllowed decides
  Then  it allows the copy, of nothing
```

</details>

<details>
<summary>Scenario: another pin's SHA-256 is no match: a package matches only the pin that names its own key.</summary>

```gherkin
@test @proved @spotOtherPinsHashRefused
Scenario: another pin's SHA-256 is no match: a package matches only the pin that names its own key.
  Given pins a/1 (aa) and b/2 (bb)
  When  packageAccepted judges a/1 with SHA-256 bb, read and licensed
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: unpinned_package_copied</summary>

```gherkin
@test @refuted @refuteUnpinnedCopied
Scenario: unpinned_package_copied
  Given the pin a/1 and a restore of a/1 and the unpinned c/3
  When  copyAllowed decides
  Then  it allows the copy, which it can't
```

</details>

<details>
<summary>Scenario: hash_mismatch_copied</summary>

```gherkin
@test @refuted @refuteHashMismatchCopied
Scenario: hash_mismatch_copied
  Given the pin a/1 (aa) and a restore of a/1 with SHA-256 ab
  When  copyAllowed decides
  Then  it allows the copy, which it can't
```

</details>

<details>
<summary>Scenario: unlicensed_package_copied</summary>

```gherkin
@test @refuted @refuteUnlicensedCopied
Scenario: unlicensed_package_copied
  Given the pin a/1 (aa) and a restore of a/1 (aa) with no license
  When  copyAllowed decides
  Then  it allows the copy, which it can't
```

</details>

<details>
<summary>Scenario: other_pins_hash_matches</summary>

```gherkin
@test @refuted @refuteOtherPinsHashMatches
Scenario: other_pins_hash_matches
  Given pins a/1 (aa) and b/2 (bb)
  When  packageAccepted judges a/1 with SHA-256 bb
  Then  it accepts it, which it can't
```

</details>

<details>
<summary>Scenario: pinned_restore_refused</summary>

```gherkin
@test @refuted @refutePinnedRestoreRefused
Scenario: pinned_restore_refused
  Given pins a/1 (aa) and b/2 (bb) and a restore of both, each matching and licensed
  When  copyAllowed decides
  Then  it refuses the copy, which it can't
```

</details>

<details>
<summary>Scenario: short_found_list_accepted</summary>

```gherkin
@test @refuted @refuteShortFoundAccepted
Scenario: short_found_list_accepted
  Given the pin a/1 with SHA-256 "" and a restore of a/1, read and licensed, with no SHA-256 given for it
  When  copyAllowed decides
  Then  it allows the copy, which the contract can't promise: Node reads the missing SHA-256 as undefined and refuses
```

</details>

<details>
<summary>Scenario: the rule gives every generated restore the earlier decision, refusing besides only a package with no license</summary>

```gherkin
@integration @passed
Scenario: the rule gives every generated restore the earlier decision, refusing besides only a package with no license
  Given nuget.mjs's earlier decision, transcribed, and 100,000 restores from a fixed seed
  When  it and copyAllowed judge each
  Then  they agree, but for a package with no license, which only the rule refuses
```

</details>

<details>
<summary>Scenario: hasKey and packageAccepted keep their contracts in Node on edge texts, lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: hasKey and packageAccepted keep their contracts in Node on edge texts, lone surrogates included
  Given keys and SHA-256s with astral characters, lone surrogates and a key one character longer than another
  When  hasKey and packageAccepted run in Node
  Then  each answers as its contract reads in JavaScript
```

</details>

<details>
<summary>Scenario: nuget.mjs refuses a restore that isn't the pinned one, names each problem, and copies no license</summary>

```gherkin
@integration @passed
Scenario: nuget.mjs refuses a restore that isn't the pinned one, names each problem, and copies no license
  Given a restore with a pinned package whose .nupkg is a stand-in, one with no .nupkg, an unpinned one with no license, and missing pins
  When  nuget.mjs runs
  Then  it exits 1, names every problem, and creates no licenses folder
```

</details>

<details>
<summary>Scenario: nuget.mjs refuses a restore of every pinned package when their .nupkg files aren't the pinned ones, and copies nothing</summary>

```gherkin
@integration @passed
Scenario: nuget.mjs refuses a restore of every pinned package when their .nupkg files aren't the pinned ones, and copies nothing
  Given every pinned package restored with a stand-in .nupkg
  When  nuget.mjs runs
  Then  it exits 1 with one SHA-256 message per package and copies nothing
```

</details>

<details>
<summary>Scenario: palcsPackages names each package once, with a 64-digit SHA-256, so a pin's key finds one SHA-256 as the rule and the earlier Map both read it</summary>

```gherkin
@integration @passed
Scenario: palcsPackages names each package once, with a 64-digit SHA-256, so a pin's key finds one SHA-256 as the rule and the earlier Map both read it
  Given palcsPackages
  When  its keys and SHA-256s are read
  Then  no key repeats and each SHA-256 is 64 lowercase hex digits
```

</details>

</details>

<details>
<summary>The palcs build copies its NuGet packages only when every package palcsPackages pins was restored</summary>

```mermaid
flowchart LR
  P1["pin a/1"] --> R1["restored a/1"]
  P2["pin b/2"] -.-> N["not restored"]
  N --> X["refuse: copy nothing"]
```

**Caption:** A pinned package the restore left out refuses the copy too. Value domain: keys and SHA-256s are compared as whole texts, which Lean's characters and JavaScript's UTF-16 compare alike; the domain test checks Node on astral characters and lone surrogates. The arrays must have one entry per restored package and per pin (the requires): a missing SHA-256 reads as "" in Lean and undefined in Node, which refuteShortFoundAccepted shows the contract doesn't cover.

**Formal spec**

[`nuget-rules.ts:54-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-csharp/nuget-rules.ts#L54-L64)

```typescript
export function copyAllowed(pinKeys: string[], pinShas: string[], restoredKeys: string[], read: boolean[], found: string[], licensed: boolean[]): boolean {
  //@ type j nat
  //@ type k nat
  //@ requires pinShas.length === pinKeys.length
  //@ requires read.length === restoredKeys.length && found.length === restoredKeys.length && licensed.length === restoredKeys.length
  //@ ensures \result ==> forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m])))
  // The palcs build copies its NuGet packages only when every package palcsPackages pins was restored
  //@ ensures \result ==> forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))
  // Note: and it copies them whenever both hold, so a pinned, matching, licensed restore is never refused.
  //@ ensures (forall(m: nat, m < restoredKeys.length ==> (licensed[m] && read[m] && exists(p: nat, p < pinKeys.length && pinKeys[p] === restoredKeys[m] && pinShas[p] === found[m]))) && forall(p: nat, p < pinKeys.length ==> exists(m: nat, m < restoredKeys.length && restoredKeys[m] === pinKeys[p]))) ==> \result
```

[`nuget-rules.ts:14-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-csharp/nuget-rules.ts#L14-L16)

```typescript
export function hasKey(keys: string[], key: string): boolean {
  //@ type i nat
  //@ ensures \result <==> exists(k: nat, k < keys.length && keys[k] === key)
```

**Tests**

<details>
<summary>Scenario: a pinned package that wasn't restored refuses the copy of the ones that were.</summary>

```gherkin
@test @proved @spotPinNotRestoredRefused
Scenario: a pinned package that wasn't restored refuses the copy of the ones that were.
  Given pins a/1 (aa) and b/2 (bb)
  And   a restore of a/1 alone, read with aa and licensed
  When  copyAllowed decides
  Then  it refuses the copy
```

</details>

<details>
<summary>Scenario: a package is matched by its whole key, never by a key it starts.</summary>

```gherkin
@test @proved @spotKeyPrefixIsNoKey
Scenario: a package is matched by its whole key, never by a key it starts.
  Given the keys a/1 and b/2
  When  hasKey looks for a/10
  Then  it finds nothing
```

</details>

<details>
<summary>Scenario: a key held at any position is found.</summary>

```gherkin
@test @proved @spotKeyFound
Scenario: a key held at any position is found.
  Given the keys a/1 and b/2
  When  hasKey looks for b/2
  Then  it finds it
```

</details>

<details>
<summary>Scenario: missing_pin_copied</summary>

```gherkin
@test @refuted @refuteMissingPinCopied
Scenario: missing_pin_copied
  Given pins a/1 and b/2 and a restore of a/1 alone
  When  copyAllowed decides
  Then  it allows the copy, which it can't
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
