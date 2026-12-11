// The decisions behind packing a tool folder into a zip archive, the ones scripts/tools/pack-zip.mjs takes: which
// platforms it packs for and which of them keep symbolic links, which entries and link targets it refuses, the order of
// the entries, each entry's mode and flags, and when the ZIP64 fields are written. pack-zip.mjs reads the folder and
// writes the archive, compression, CRC-32 and the times included; this file only decides, so LemmaScript proves it
// (pack-zip-rules.proof.lean). The archives it decides are the ones image-unpack.mjs reads, so the link rule below is
// the unpacker's, and unpack-rules.ts's zip64Sizes reads a directory record back as the values it was written from.
//
// Values: a name's bytes are its UTF-8 bytes, the integers 0 to 255 Buffer.from gives; sizes, counts and offsets are
// whole numbers below 2^53. Node reads a string in UTF-16 code units and the proof in Unicode characters: they agree on
// every well-formed string, and the rules look only at ASCII characters, which a lone surrogate never is
// (test/pack-zip-rules-domain.test.ts checks them in Node on strings the proof can't hold).

import { zip64Sizes, type EntrySizes } from "./unpack-rules.ts";

/** An entry's three directory record fields, and the ZIP64 field's values for those too big for them, in its order. */
export interface DirectoryRecord {
  fileSize: number;
  compressedSize: number;
  offset: number;
  values: number[];
}

/** Whether `platform` is one pack-zip packs for: a platform pdd-kit builds for, or `any`. */
export function knownPlatform(platform: string): boolean {
  // pack-zip packs for linux-x64, linux-arm64, darwin-arm64, darwin-x64, win32-x64 and win32-arm64, and for any, a platform-independent archive
  //@ ensures \result <==> (platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64" || platform === "any")
  return platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" ||
    platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64" || platform === "any";
}

/** Whether an archive for `platform` keeps symbolic links: a linux-* or darwin-* one does; win32-* and `any` don't. */
export function linksKept(platform: string): boolean {
  // Symbolic links are packed only in linux-* and darwin-* archives; a win32-* or any archive refuses them
  //@ ensures \result <==> (platform.slice(0, 6) === "linux-" || platform.slice(0, 7) === "darwin-")
  return platform.slice(0, 6) === "linux-" || platform.slice(0, 7) === "darwin-";
}

/**
 * What an entry becomes from what lstat says it is: "folder", "file" or "link", or "" for anything else, such as a
 * socket, a FIFO or a device, which pack-zip refuses.
 */
export function entryKind(isFolder: boolean, isFile: boolean, isLink: boolean): string {
  // An entry is packed as a folder, a file or a symbolic link, and anything else is refused
  //@ ensures \result === (isFolder ? "folder" : isFile ? "file" : isLink ? "link" : "")
  if (isFolder) return "folder";
  if (isFile) return "file";
  if (isLink) return "link";
  return "";
}

/** Whether `s`, from its character at `k` on, holds no `c`. */
//@ pure
export function lacksFrom(s: string, c: string, k: number): boolean {
  //@ type k nat
  //@ decreases s.length - k
  if (k >= s.length) return true;
  if (s.slice(k, k + 1) === c) return false;
  return lacksFrom(s, c, k + 1);
}

/** Whether a name read from a folder is packed: not with a backslash, which Windows and the unpacker read as `/`. */
export function nameKept(name: string): boolean {
  // An entry is packed only when its name holds no backslash
  //@ ensures \result <==> forall(k: nat, k < name.length ==> name.slice(k, k + 1) !== "\\")
  return lacksFrom(name, "\\", 0);
}

/**
 * An entry's Unix mode, its file type and permission bits: a folder 040755, a link 0120777, and a file, `kind` "file",
 * 0100755 when it has an execute bit and 0100644 otherwise.
 */
export function entryMode(kind: string, executable: boolean): number {
  // Folders are packed with mode 0755, files with 0755 when they have an execute bit and 0644 otherwise, and links with 0777
  //@ ensures kind === "folder" ==> \result === 16877
  //@ ensures kind === "link" ==> \result === 41471
  //@ ensures kind !== "folder" && kind !== "link" ==> \result === (executable ? 33261 : 33188)
  if (kind === "folder") return 16877;
  if (kind === "link") return 41471;
  return executable ? 33261 : 33188;
}

/**
 * An entry's external attributes in its directory record, from its Unix `mode`, the 16-bit value entryMode gives: the
 * mode in the upper 16 bits, and for a folder MS-DOS's folder bit too.
 */
export function externalAttributes(kind: string, mode: number): number {
  // An entry's external attributes hold its Unix mode in their upper 16 bits, and a folder's also set MS-DOS's folder bit, 0x10
  //@ ensures \result === mode * 65536 + (kind === "folder" ? 16 : 0)
  return mode * 65536 + (kind === "folder" ? 16 : 0);
}

/**
 * Whether the bytes of `a` from its `k`th on sort before those of `b`: at the first byte where they differ, `a`'s is
 * smaller, or `a` runs out first.
 */
//@ pure
export function bytesBefore(a: number[], b: number[], k: number): boolean {
  //@ type k nat
  //@ decreases b.length - k
  if (k >= b.length) return false;
  if (k >= a.length) return true;
  if (a[k] !== b[k]) return a[k]! < b[k]!;
  return bytesBefore(a, b, k + 1);
}

/**
 * Whether the entry named by the UTF-8 bytes `aName` sorts before the one named `bName`: folders and files come first,
 * then links, each in bytewise order of their names.
 */
export function entryBefore(aLink: boolean, aName: number[], bLink: boolean, bName: number[]): boolean {
  // Folders and files are packed before links, and entries of the same rank in bytewise order of their UTF-8 names
  //@ ensures \result <==> ((!aLink && bLink) || (aLink === bLink && bytesBefore(aName, bName, 0)))
  if (aLink !== bLink) return !aLink;
  return bytesBefore(aName, bName, 0);
}

/** An entry's general purpose flags: bit 11, 0x0800, marks its name UTF-8, set when a byte of the name isn't ASCII. */
export function nameFlags(name: number[]): number {
  //@ type at nat
  // An entry's name is marked UTF-8, flag 0x0800, exactly when one of its bytes is 128 or more
  //@ ensures \result === 0 || \result === 2048
  //@ ensures \result === 0 <==> forall(j: nat, j < name.length ==> name[j] < 128)
  let ascii = true;
  let at = 0;
  while (at < name.length) {
    //@ invariant at <= name.length
    //@ invariant ascii <==> forall(j: nat, j < at ==> name[j] < 128)
    //@ decreases name.length - at
    if (name[at]! >= 128) ascii = false;
    at = at + 1;
  }
  return ascii ? 0 : 2048;
}

/** Whether `c` is one ASCII letter, A to Z or a to z. */
//@ pure
export function isAsciiLetter(c: string): boolean {
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
}

/**
 * Whether the target `target` of a link `depth` folders below the archive's root, read from its character at `k` on,
 * stays inside the root, when `piece` holds the characters of the part `k` is in that come before it: each part between
 * `/`s goes down into a folder, `..` up out of one, and an empty part or `.` nowhere, and a `..` in the root leaves it,
 * even when the rest would come back in.
 */
//@ pure
export function staysInside(target: string, k: number, depth: number, piece: string): boolean {
  //@ type k nat
  //@ type depth nat
  //@ decreases target.length - k
  if (k >= target.length) return piece !== ".." || depth > 0;
  if (target.slice(k, k + 1) === "/") {
    if (piece === "..") return depth > 0 && staysInside(target, k + 1, depth - 1, "");
    if (piece === "" || piece === ".") return staysInside(target, k + 1, depth, "");
    return staysInside(target, k + 1, depth + 1, "");
  }
  return staysInside(target, k + 1, depth, piece + target.slice(k, k + 1));
}

/** Whether a link's target is a relative path spelled the POSIX way: not empty, no leading `/`, backslash or drive. */
export function relativeTarget(target: string): boolean {
  // A link's target is a relative POSIX path only when it isn't empty and has no leading slash, no backslash and no drive
  //@ ensures \result <==> (target !== "" && target.slice(0, 1) !== "/" && forall(k: nat, k < target.length ==> target.slice(k, k + 1) !== "\\") && !(isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":"))
  if (target === "" || target.slice(0, 1) === "/" || !lacksFrom(target, "\\", 0)) return false;
  return !(isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":");
}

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
  if (target === "" || target.slice(0, 1) === "/" || !lacksFrom(target, "\\", 0)) return false;
  if (isAsciiLetter(target.slice(0, 1)) && target.slice(1, 2) === ":") return false;
  return staysInside(target, 0, depth, "");
}

/** Whether a file is stored with its compressed bytes rather than as it is: only when they are fewer. */
export function keepsCompressed(compressedSize: number, size: number): boolean {
  // A file keeps its compressed bytes only when they are fewer than its own, and is stored as it is otherwise
  //@ ensures \result <==> compressedSize < size
  return compressedSize < size;
}

/** Whether an entry of `size` bytes takes a ZIP64 field: one of 4 GiB - 1 or more, too big for a 32-bit field. */
export function entryZip64(size: number): boolean {
  // An entry takes ZIP64 fields exactly when it is 4 GiB - 1 bytes or more
  //@ ensures \result <==> size >= 4294967295
  return size >= 4294967295;
}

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
  const bigSize = size >= 4294967295;
  const bigCompressed = bigSize || compressed >= 4294967295;
  const bigOffset = offset >= 4294967295;
  const values: number[] = (bigSize ? [size] : []).concat(bigCompressed ? [compressed] : [])
    .concat(bigOffset ? [offset] : []);
  return {
    fileSize: bigSize ? 4294967295 : size,
    compressedSize: bigCompressed ? 4294967295 : compressed,
    offset: bigOffset ? 4294967295 : offset,
    values,
  };
}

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
  const record = directoryRecord(size, compressed, offset);
  return zip64Sizes(record.fileSize, record.compressedSize, record.offset, record.values);
}

/**
 * Whether the archive ends with the ZIP64 end records: when an entry took a ZIP64 field, there are 65,535 entries or
 * more, or the directory starts at, or is, 4 GiB - 1 bytes or more.
 */
export function zip64End(anyEntryZip64: boolean, count: number, directoryStart: number, directorySize: number): boolean {
  // The archive ends with the ZIP64 end records exactly when an entry took a ZIP64 field, it has 65,535 entries or more, or its directory starts at or is 4 GiB - 1 bytes or more
  //@ ensures \result <==> (anyEntryZip64 || count >= 65535 || directoryStart >= 4294967295 || directorySize >= 4294967295)
  return anyEntryZip64 || count >= 65535 || directoryStart >= 4294967295 || directorySize >= 4294967295;
}

/** The zip version an entry needs to be read: 6.3 for zstd, method 93, 4.5 for ZIP64 fields, and 2.0 otherwise. */
export function versionNeeded(method: number, zip64: boolean): number {
  // An entry needs zip 6.3 when it is zstd's, method 93, 4.5 when it has ZIP64 fields, and 2.0 otherwise
  //@ ensures \result === (method === 93 ? 63 : zip64 ? 45 : 20)
  if (method === 93) return 63;
  return zip64 ? 45 : 20;
}

// The spot functions of entryBefore, relativeTarget and linkKept sit here, beside the helpers their contracts name: lsc
// writes an imported function's contract into a test module with those helpers unqualified and without their module, so
// it can't build there. pack-zip-rules.test.ts holds the other rules' spots, runs these, and claims a wrong answer from
// each spot in a refuted one.

// pdd_spot: a file comes before a link, whatever their names.
//@ ensures \result === true
export function spotFileBeforeLink(): boolean {
  return entryBefore(false, [], true, []);
}

// pdd_spot: a name sorts before a longer one it starts.
//@ ensures \result === true
export function spotPrefixFirst(): boolean {
  return entryBefore(false, [], false, [0]);
}

// pdd_spot: U+FFFD, first byte 0xEF, sorts before U+1F600, first byte 0xF0, though UTF-16 orders them the other way.
//@ ensures \result === true
export function spotUtf8Order(): boolean {
  return entryBefore(false, [239], false, [240]);
}

// pdd_spot: no entry sorts before one of the same name and rank.
//@ ensures \result === false
export function spotSameNameNotBefore(): boolean {
  return entryBefore(false, [], false, []);
}

// pdd_spot: a link at the root to a file in a folder is kept.
//@ ensures \result === true
export function spotLinkInside(): boolean {
  return linkKept(0, "b/file");
}

// pdd_spot: a link in a folder may go up to the root and down again.
//@ ensures \result === true
export function spotLinkUpAndIn(): boolean {
  return linkKept(1, "../b/file");
}

// pdd_spot: a link in a folder may lead to the root itself.
//@ ensures \result === true
export function spotLinkToRoot(): boolean {
  return linkKept(1, "..");
}

// pdd_spot: a link that goes up out of the root is refused.
//@ ensures \result === false
export function spotLinkLeavesRoot(): boolean {
  return linkKept(0, "../outside");
}

// pdd_spot: a link that leaves the root is refused even when the rest would come back in.
//@ ensures \result === false
export function spotLinkLeavesAndReturns(): boolean {
  return linkKept(1, "../../root/b");
}

// pdd_spot: a link to a name that merely starts with two dots is kept.
//@ ensures \result === true
export function spotLinkDotsName(): boolean {
  return linkKept(0, "..cache");
}

// pdd_spot: empty and `.` parts go nowhere.
//@ ensures \result === true
export function spotLinkDotParts(): boolean {
  return linkKept(0, "./b//file");
}

// pdd_spot: a target with a leading slash isn't relative.
//@ ensures \result === false
export function spotAbsoluteTargetNotRelative(): boolean {
  return relativeTarget("/usr/bin/env");
}

// pdd_spot: a target with a backslash isn't relative.
//@ ensures \result === false
export function spotBackslashTargetNotRelative(): boolean {
  return relativeTarget("b\\file");
}

// pdd_spot: a target that climbs out is still spelled relative: leaving the root is the link rule's to refuse.
//@ ensures \result === true
export function spotClimbingTargetRelative(): boolean {
  return relativeTarget("../../outside");
}

// pdd_spot: a target that starts with a drive isn't relative.
//@ ensures \result === false
export function spotDriveTargetNotRelative(): boolean {
  return relativeTarget("C:tool");
}

// pdd_spot: an empty target isn't relative.
//@ ensures \result === false
export function spotEmptyTargetNotRelative(): boolean {
  return relativeTarget("");
}
