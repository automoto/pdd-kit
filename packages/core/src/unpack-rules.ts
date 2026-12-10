// The decisions behind unpacking a zip archive, the ones scripts/image-unpack.mjs takes: where each entry lands, which
// ZIP64 value stands for which of an entry's sizes and offset, and how much of an archive is read at once.
// image-unpack.mjs reads the archive and writes the files; this file only decides, so LemmaScript proves it
// (unpack-rules.proof.lean).

/** The path an entry's name gives: whether the name is accepted, and the parts of the path, in order. */
export interface EntryPath {
  ok: boolean;
  parts: string[];
}

/** An entry's size, compressed size and local header offset once its ZIP64 field is read, and whether it could be. */
export interface EntrySizes {
  ok: boolean;
  fileSize: number;
  compressedSize: number;
  offset: number;
}

/** Whether `name` holds a `..` part that starts at `k`: two dots, with a `/` or the name's end on each side. */
//@ pure
export function isDotDotAt(name: string, k: number): boolean {
  //@ type k nat
  // Note: a call is the rule itself, which entryPath relies on.
  //@ ensures \result === isDotDotAt(name, k)
  return name.slice(k, k + 2) === ".." && (k === 0 || name.slice(k - 1, k) === "/") && (k + 2 === name.length || name.slice(k + 2, k + 3) === "/");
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

/** Whether `part` is a plain name: not empty, not `.` or `..`, and with no `/` or `\` in it. */
//@ pure
export function isPlainPart(part: string): boolean {
  return part !== "" && part !== "." && part !== ".." && lacksFrom(part, "/", 0) && lacksFrom(part, "\\", 0);
}

/**
 * The parts of `name` from its character at `k` on that name something, in order, when `part` holds the characters of
 * the part `k` is in that come before it: each run of characters between `/`s, or the name's ends, that isn't empty, `.`
 * or `..`.
 */
//@ pure
export function keptFrom(name: string, k: number, part: string): string[] {
  //@ type k nat
  //@ decreases name.length - k
  if (k >= name.length) return part !== "" && part !== "." && part !== ".." ? [part] : [];
  if (name.slice(k, k + 1) === "/") return (part !== "" && part !== "." && part !== ".." ? [part] : []).concat(keptFrom(name, k + 1, ""));
  return keptFrom(name, k + 1, part + name.slice(k, k + 1));
}

/**
 * The path the entry `name` gives inside the folder it is unpacked into: refused when the name starts with `/`, holds a
 * `\`, or has a `..` part, and otherwise its parts, without the empty and `.` ones, which name nothing. This reads the
 * name alone: whether the file then lands there, past links and what is in the folder already, is for the unpacker's
 * own checks as it writes.
 */
export function entryPath(name: string): EntryPath {
  //@ type i nat
  // An archive entry's name is accepted only when it is relative and has no backslash and no .. part, and then its path is the name's parts that name something, each a plain name
  //@ ensures \result.ok <==> (name.slice(0, 1) !== "/" && forall(k: nat, k < name.length ==> name.slice(k, k + 1) !== "\\") && forall(k: nat, !isDotDotAt(name, k)))
  //@ ensures \result.ok ==> forall(j: nat, j < \result.parts.length ==> isPlainPart(\result.parts[j]))
  //@ ensures !\result.ok ==> \result.parts.length === 0
  //@ ensures \result.ok ==> \result.parts.length === keptFrom(name, 0, "").length && forall(j: nat, j < \result.parts.length ==> \result.parts[j] === keptFrom(name, 0, "")[j])
  let ok = name.slice(0, 1) !== "/";
  const parts: string[] = [];
  let part = "";
  let i = 0;
  while (i < name.length) {
    //@ invariant i <= name.length
    //@ invariant ok <==> (name.slice(0, 1) !== "/" && forall(k: nat, k < i ==> name.slice(k, k + 1) !== "\\" && !isDotDotAt(name, k)))
    //@ invariant lacksFrom(part, "/", 0)
    //@ invariant ok ==> lacksFrom(part, "\\", 0)
    //@ invariant ok ==> forall(j: nat, j < parts.length ==> isPlainPart(parts[j]))
    //@ invariant parts.concat(keptFrom(name, i, part)) === keptFrom(name, 0, "")
    //@ decreases name.length - i
    const c = name.slice(i, i + 1);
    if (c === "\\" || isDotDotAt(name, i)) ok = false;
    if (c === "/") {
      if (part !== "" && part !== "." && part !== "..") parts.push(part);
      part = "";
    } else {
      part = part + c;
    }
    i = i + 1;
  }
  if (part !== "" && part !== "." && part !== "..") parts.push(part);
  if (!ok) return { ok: false, parts: [] };
  return { ok: true, parts };
}

/**
 * The size, compressed size and local header offset of an entry whose directory record holds `fileSize`,
 * `compressedSize` and `offset`: each one that is 0xffffffff, too big for its field, is the next of `values`, the ZIP64
 * field's values in the order they stand there. It is refused when `values` runs out first.
 */
export function zip64Sizes(fileSize: number, compressedSize: number, offset: number, values: number[]): EntrySizes {
  //@ type next nat
  // Each of an entry's sizes and offset that its directory record leaves to ZIP64 is read from the ZIP64 field in the format's order, and an entry whose field is too short is refused
  //@ ensures \result.ok <==> values.length >= (fileSize === 4294967295 ? 1 : 0) + (compressedSize === 4294967295 ? 1 : 0) + (offset === 4294967295 ? 1 : 0)
  //@ ensures \result.ok ==> (fileSize === 4294967295 ? values.length >= 1 && \result.fileSize === values[0] : \result.fileSize === fileSize)
  //@ ensures \result.ok ==> (compressedSize === 4294967295 ? (fileSize === 4294967295 ? values.length >= 2 && \result.compressedSize === values[1] : values.length >= 1 && \result.compressedSize === values[0]) : \result.compressedSize === compressedSize)
  //@ ensures \result.ok ==> (offset === 4294967295 ? (fileSize === 4294967295 && compressedSize === 4294967295 ? values.length >= 3 && \result.offset === values[2] : (fileSize === 4294967295 || compressedSize === 4294967295 ? values.length >= 2 && \result.offset === values[1] : values.length >= 1 && \result.offset === values[0])) : \result.offset === offset)
  //@ ensures !\result.ok ==> \result.fileSize === 0 && \result.compressedSize === 0 && \result.offset === 0
  let next = 0;
  let size = fileSize;
  let compressed = compressedSize;
  let at = offset;
  if (fileSize === 4294967295) {
    if (next >= values.length) return { ok: false, fileSize: 0, compressedSize: 0, offset: 0 };
    size = values[next]!;
    next = next + 1;
  }
  if (compressedSize === 4294967295) {
    if (next >= values.length) return { ok: false, fileSize: 0, compressedSize: 0, offset: 0 };
    compressed = values[next]!;
    next = next + 1;
  }
  if (offset === 4294967295) {
    if (next >= values.length) return { ok: false, fileSize: 0, compressedSize: 0, offset: 0 };
    at = values[next]!;
  }
  return { ok: true, fileSize: size, compressedSize: compressed, offset: at };
}

/**
 * Whether a central directory of `directorySize` bytes, for `count` entries, may be read whole: at most 64 MiB, and at
 * most what `count` headers can take at their longest, 46 bytes then a name, an extra field and a comment of 65,535
 * bytes each.
 */
export function directoryFits(directorySize: number, count: number): boolean {
  // A central directory is read only when it is at most 64 MiB and at most what its entries' headers can be, and an entry is read whole only up to 16 MiB, a link's target only up to 65,535 bytes
  //@ ensures \result <==> (directorySize <= 67108864 && directorySize <= count * 196651)
  return directorySize <= 67108864 && directorySize <= count * 196651;
}

/** Whether an entry is read and unpacked whole, rather than streamed to its file: a link always is, any other entry up to 16 MiB. */
export function readsWhole(isLink: boolean, fileSize: number, compressedSize: number): boolean {
  //@ ensures \result <==> (isLink || (fileSize <= 16777216 && compressedSize <= 16777216))
  return isLink || (fileSize <= 16777216 && compressedSize <= 16777216);
}

/** Whether a link's entry is small enough to hold a link's target: at most 65,535 bytes, from at most 16 MiB stored. */
export function linkFits(fileSize: number, compressedSize: number): boolean {
  //@ ensures \result <==> (fileSize <= 65535 && compressedSize <= 16777216)
  return fileSize <= 65535 && compressedSize <= 16777216;
}

// The spot functions sit here, beside the helpers entryPath's contract names: lsc writes an imported function's contract
// into a test module with those helpers unqualified and without their module, so it can't build there.
// unpack-rules.test.ts runs each one, and claims a wrong answer from each in a refuted spot.

// pdd_spot: an entry's path is its parts, in order.
//@ ensures \result.ok && \result.parts.length === 2 && \result.parts[0] === "lib" && \result.parts[1] === "krml.h"
export function spotPlainName(): EntryPath {
  return entryPath("lib/krml.h");
}

// pdd_spot: empty and `.` parts name nothing, so they are dropped, a trailing `/` too.
//@ ensures \result.ok && \result.parts.length === 2 && \result.parts[0] === "a" && \result.parts[1] === "b"
export function spotDroppedParts(): EntryPath {
  return entryPath("./a//b/.");
}

// pdd_spot: dots inside a name, or three of them, are no `..` part.
//@ ensures \result.ok && \result.parts.length === 3 && \result.parts[0] === "a..b" && \result.parts[1] === "..c" && \result.parts[2] === "..."
export function spotDotsInNames(): EntryPath {
  return entryPath("a..b/..c/...");
}

// pdd_spot: a `..` part is refused, wherever it stands.
//@ ensures !\result.ok && \result.parts.length === 0
export function spotDotDotRefused(): EntryPath {
  return entryPath("bin/../../outside");
}

// pdd_spot: a name that is `..` alone, or ends with it, is refused too.
//@ ensures !\result.ok
export function spotTrailingDotDotRefused(): EntryPath {
  return entryPath("bin/..");
}

// pdd_spot: a name that starts with a `..` part is refused, `..` alone too.
//@ ensures !\result.ok
export function spotLeadingDotDotRefused(): EntryPath {
  return entryPath("../x");
}

// pdd_spot: an absolute name is refused.
//@ ensures !\result.ok
export function spotAbsoluteRefused(): EntryPath {
  return entryPath("/etc/passwd");
}

// pdd_spot: a backslash is refused, which Windows reads as a separator.
//@ ensures !\result.ok
export function spotBackslashRefused(): EntryPath {
  return entryPath("bin\\..\\x");
}

// pdd_spot: the ZIP64 values stand for the size, then the offset, when the compressed size fits its field.
//@ ensures \result.ok && \result.fileSize === 7 && \result.compressedSize === 10 && \result.offset === 9
export function spotZip64SizeThenOffset(): EntrySizes {
  return zip64Sizes(4294967295, 10, 4294967295, [7, 9]);
}

// pdd_spot: all three left to ZIP64 take its values in the format's order.
//@ ensures \result.ok && \result.fileSize === 1 && \result.compressedSize === 2 && \result.offset === 3
export function spotZip64AllThree(): EntrySizes {
  return zip64Sizes(4294967295, 4294967295, 4294967295, [1, 2, 3]);
}

// pdd_spot: when only the compressed size is left to ZIP64, it takes the field's first value.
//@ ensures \result.ok && \result.fileSize === 10 && \result.compressedSize === 7 && \result.offset === 20
export function spotZip64CompressedOnly(): EntrySizes {
  return zip64Sizes(10, 4294967295, 20, [7]);
}

// pdd_spot: a ZIP64 field with fewer values than the record leaves to it is refused.
//@ ensures !\result.ok
export function spotZip64Short(): EntrySizes {
  return zip64Sizes(4294967295, 4294967295, 5, [7]);
}

// pdd_spot: a record that leaves nothing to ZIP64 keeps its own values.
//@ ensures \result.ok && \result.fileSize === 4 && \result.compressedSize === 3 && \result.offset === 0
export function spotZip64None(): EntrySizes {
  return zip64Sizes(4, 3, 0, []);
}

// pdd_spot: one entry's directory may be as long as its header can be, and no longer.
//@ ensures \result === true
export function spotDirectoryOneHeader(): boolean {
  return directoryFits(196651, 1);
}

// pdd_spot: a directory a byte longer than its headers can be is refused.
//@ ensures \result === false
export function spotDirectoryOverHeaders(): boolean {
  return directoryFits(196652, 1);
}

// pdd_spot: a directory over 64 MiB is refused, however many entries it has.
//@ ensures \result === false
export function spotDirectoryOver64MiB(): boolean {
  return directoryFits(67108865, 1000);
}

// pdd_spot: an entry over 16 MiB streams to its file.
//@ ensures \result === false
export function spotBigEntryStreams(): boolean {
  return readsWhole(false, 16777217, 1);
}

// pdd_spot: an entry whose compressed bytes are over 16 MiB streams too.
//@ ensures \result === false
export function spotBigCompressedStreams(): boolean {
  return readsWhole(false, 1, 16777217);
}

// pdd_spot: an entry of 16 MiB exactly is read whole.
//@ ensures \result === true
export function spotSixteenMiBReadWhole(): boolean {
  return readsWhole(false, 16777216, 16777216);
}

// pdd_spot: a link is read whole, whatever its sizes say.
//@ ensures \result === true
export function spotLinkReadWhole(): boolean {
  return readsWhole(true, 16777217, 16777217);
}

// pdd_spot: a link's target may be 65,535 bytes, and no more.
//@ ensures \result === false
export function spotLinkTooLong(): boolean {
  return linkFits(65536, 10);
}

// pdd_spot: a link's target of 65,535 bytes, from 16 MiB stored, fits.
//@ ensures \result === true
export function spotLinkLongestFits(): boolean {
  return linkFits(65535, 16777216);
}

// pdd_spot: a link stored in over 16 MiB is refused, however short its target.
//@ ensures \result === false
export function spotLinkStoredTooBig(): boolean {
  return linkFits(10, 16777217);
}
