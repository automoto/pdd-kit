/**
 * The decisions PDD Kit's release scripts make on plain values, kept apart from their files and processes so that they
 * are proved with LemmaScript: which files a release archive ships, which marker a shipped file must not mention,
 * whether two unpacked archives hold the same entries but each its own native module, and what a release version and
 * its tag are. `scripts/release-archive.mjs`, `scripts/release-version.mjs` and `scripts/release-notes.mjs` call them.
 */

/** What an unpacked archive's entry is: a file, a link, anything else, or an entry that changed while it was read. */
export type EntryKind = "file" | "link" | "other" | "changed";

/**
 * One entry of an unpacked archive, other than a folder. `name` is its path relative to the archive's folder, joined
 * with `/` and held one byte per character. `mode` is a file's permission bits, and 0 for anything else. `content` is
 * a file's SHA-256 or a link's target, as hex, and "" for anything else.
 */
export interface ArchiveEntry {
  name: string;
  kind: EntryKind;
  mode: number;
  content: string;
}

/** What a difference between two unpacked archives is. */
export type DifferenceKind =
  | "moduleCount"
  | "other"
  | "changed"
  | "moduleNotFile"
  | "sameModule"
  | "sameModuleBytes"
  | "onlyIn"
  | "differs";

/**
 * One difference between two unpacked archives. `side` is 0 for the sibling and 1 for the folder compared with it.
 * `name` is the entry's name, or a native module's; `other` is the second native module's name for "sameModuleBytes";
 * `count` is the number of native modules for "moduleCount".
 */
export interface ArchiveDifference {
  what: DifferenceKind;
  side: number;
  name: string;
  other: string;
  count: number;
}

/** The text after the last `/` of `path`, among its first `n` characters: a file's own name. */
//@ pure
export function baseNameOf(path: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0 || n > path.length) return path;
  if (path.slice(n - 1, n) === "/") return path.slice(n, path.length);
  return baseNameOf(path, n - 1);
}

/**
 * Whether a file the archive's pathspecs pack, as a path from the repository's root with `/`, stays in the archive.
 * The vendored grammars are compiled into the native module: their sources stay out, and a file whose own name starts
 * with LICENSE or NOTICE ships.
 */
export function shippedPath(path: string): boolean {
  // Note: the rule itself, which the spot functions below rely on.
  //@ ensures \result === (path.slice(0, 24) !== "packages/natives/vendor/" || baseNameOf(path, path.length).slice(0, 7) === "LICENSE" || baseNameOf(path, path.length).slice(0, 6) === "NOTICE")
  if (path.slice(0, 24) !== "packages/natives/vendor/") return true;
  const name = baseNameOf(path, path.length);
  return name.slice(0, 7) === "LICENSE" || name.slice(0, 6) === "NOTICE";
}

/**
 * The markers a shipped file must not mention that `text`, a text file's bytes one per character, holds, each once and
 * in this order: the release test's stand-in for gh and the variable that switches it on, each written in two parts
 * since this file ships too.
 */
export function mentionedMarkersIn(text: string): string[] {
  //@ ensures \result.length === (text.indexOf("gh-release-" + "shim") >= 0 ? 1 : 0) + (text.indexOf("PDD_KIT_RELEASE_" + "TEST") >= 0 ? 1 : 0)
  //@ ensures text.indexOf("gh-release-" + "shim") >= 0 ==> \result.length >= 1 && \result[0] === "gh-release-" + "shim"
  //@ ensures text.indexOf("PDD_KIT_RELEASE_" + "TEST") >= 0 ==> \result.length >= 1 && \result[\result.length - 1] === "PDD_KIT_RELEASE_" + "TEST"
  const found: string[] = [];
  if (text.indexOf("gh-release-" + "shim") >= 0) found.push("gh-release-" + "shim");
  if (text.indexOf("PDD_KIT_RELEASE_" + "TEST") >= 0) found.push("PDD_KIT_RELEASE_" + "TEST");
  return found;
}

/** Whether `name` names a native module the release adds to an archive: packages/natives/pdd-kit-natives.<platform>.node. */
//@ pure
export function isNativeModuleName(name: string): boolean {
  // Note: a call is the rule itself, which the loops' proofs rely on.
  //@ ensures \result === isNativeModuleName(name)
  return (
    name.length > 38 &&
    name.slice(0, 33) === "packages/natives/pdd-kit-natives." &&
    name.slice(name.length - 5, name.length) === ".node" &&
    name.slice(33, name.length - 5).indexOf("/") < 0
  );
}

/** Whether `entry` is a native module: a file under a native module's name. */
//@ pure
export function isNativeModule(entry: ArchiveEntry): boolean {
  // Note: a call is the rule itself, which the loops' proofs rely on.
  //@ ensures \result === isNativeModule(entry)
  return isNativeModuleName(entry.name) && entry.kind === "file";
}

/** Whether two entries match in name, kind, permission bits and bytes, or a link's target. */
//@ pure
export function sameEntry(x: ArchiveEntry, y: ArchiveEntry): boolean {
  return x.name === y.name && x.kind === y.kind && x.mode === y.mode && x.content === y.content;
}

/** How many of the first `n` entries are native modules. */
//@ pure
export function moduleCount(entries: ArchiveEntry[], n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0 || n > entries.length) return 0;
  return moduleCount(entries, n - 1) + (isNativeModule(entries[n - 1]!) ? 1 : 0);
}

/** Whether an entry of `entries` has the name `name`. */
function holdsName(entries: ArchiveEntry[], name: string): boolean {
  //@ type k nat
  //@ ensures \result === exists(j: nat, j < entries.length && entries[j].name === name)
  let k = 0;
  while (k < entries.length && entries[k]!.name !== name) {
    //@ invariant k <= entries.length
    //@ invariant forall(j: nat, j < k ==> entries[j].name !== name)
    //@ decreases entries.length - k
    k = k + 1;
  }
  return k < entries.length;
}

/** Whether an entry of `entries` matches `entry` in name, kind, mode and bytes. */
function holdsEntry(entries: ArchiveEntry[], entry: ArchiveEntry): boolean {
  //@ type k nat
  //@ ensures \result === exists(j: nat, j < entries.length && sameEntry(entries[j], entry))
  let k = 0;
  while (k < entries.length && !(entries[k]!.name === entry.name && entries[k]!.kind === entry.kind && entries[k]!.mode === entry.mode && entries[k]!.content === entry.content)) {
    //@ invariant k <= entries.length
    //@ invariant forall(j: nat, j < k ==> !sameEntry(entries[j], entry))
    //@ decreases entries.length - k
    k = k + 1;
  }
  return k < entries.length;
}

/**
 * Whether `entry` is what an archive may hold: a file or a link, and a file wherever it is named as a native module.
 */
//@ pure
export function isShippableEntry(entry: ArchiveEntry): boolean {
  // Note: a call is the rule itself, which the loops' proofs rely on.
  //@ ensures \result === isShippableEntry(entry)
  return (entry.kind === "file" || entry.kind === "link") && (!isNativeModuleName(entry.name) || entry.kind === "file");
}

/** How many entries of `entries` are native modules. */
function countModules(entries: ArchiveEntry[]): number {
  //@ type k nat
  //@ ensures \result === moduleCount(entries, entries.length)
  let count = 0;
  let k = 0;
  while (k < entries.length) {
    //@ invariant k <= entries.length
    //@ invariant count === moduleCount(entries, k)
    //@ decreases entries.length - k
    if (isNativeModule(entries[k]!)) count = count + 1;
    k = k + 1;
  }
  return count;
}

/**
 * The differences one archive has by itself, `side` 0 for the sibling and 1 for the folder: a native module count
 * other than one, then each entry that is neither a file, a folder nor a link, changed while it was read, or is named
 * as a native module but isn't a file.
 */
function ownDifferences(entries: ArchiveEntry[], side: number): ArchiveDifference[] {
  //@ type i nat
  //@ ensures \result.length === 0 <==> (moduleCount(entries, entries.length) === 1 && forall(k: nat, k < entries.length ==> isShippableEntry(entries[k])))
  const out: ArchiveDifference[] = [];
  const count = countModules(entries);
  if (count !== 1) out.push({ what: "moduleCount", side, name: "", other: "", count });
  let i = 0;
  while (i < entries.length) {
    //@ invariant i <= entries.length
    //@ invariant out.length === 0 <==> (count === 1 && forall(k: nat, k < i ==> isShippableEntry(entries[k])))
    //@ decreases entries.length - i
    const entry = entries[i]!;
    if (entry.kind === "other") out.push({ what: "other", side, name: entry.name, other: "", count: 0 });
    else if (entry.kind === "changed") out.push({ what: "changed", side, name: entry.name, other: "", count: 0 });
    else if (!isShippableEntry(entry)) out.push({ what: "moduleNotFile", side, name: entry.name, other: "", count: 0 });
    i = i + 1;
  }
  return out;
}

/** Whether an entry of `entries` is a native module named `name`. */
function holdsModuleNamed(entries: ArchiveEntry[], name: string): boolean {
  //@ type k nat
  //@ ensures \result === exists(j: nat, j < entries.length && isNativeModule(entries[j]) && entries[j].name === name)
  if (!isNativeModuleName(name)) return false;
  let k = 0;
  while (k < entries.length && !(entries[k]!.kind === "file" && entries[k]!.name === name)) {
    //@ invariant k <= entries.length
    //@ invariant forall(j: nat, j < k ==> !(entries[j].kind === "file" && entries[j].name === name))
    //@ decreases entries.length - k
    k = k + 1;
  }
  return k < entries.length;
}

/** Each native module of the sibling `a` that the folder `b` holds under the same name. */
function sharedModules(a: ArchiveEntry[], b: ArchiveEntry[]): ArchiveDifference[] {
  //@ type i nat
  //@ ensures \result.length === 0 <==> forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> a[i].name !== b[j].name))
  const out: ArchiveDifference[] = [];
  let i = 0;
  while (i < a.length) {
    //@ invariant i <= a.length
    //@ invariant out.length === 0 <==> forall(k: nat, forall(j: nat, k < i && j < b.length && isNativeModule(a[k]) && isNativeModule(b[j]) ==> a[k].name !== b[j].name))
    //@ decreases a.length - i
    if (isNativeModule(a[i]!) && holdsModuleNamed(b, a[i]!.name)) out.push({ what: "sameModule", side: 0, name: a[i]!.name, other: "", count: 0 });
    i = i + 1;
  }
  return out;
}

/** Each native module of `b` named other than `module` with the same bytes, `module` a native module of `a`. */
function sameBytesAs(module: ArchiveEntry, b: ArchiveEntry[]): ArchiveDifference[] {
  //@ type j nat
  //@ requires isNativeModule(module)
  //@ ensures \result.length === 0 <==> forall(k: nat, k < b.length && isNativeModule(b[k]) && module.name !== b[k].name ==> module.content !== b[k].content)
  const out: ArchiveDifference[] = [];
  let j = 0;
  while (j < b.length) {
    //@ invariant j <= b.length
    //@ invariant out.length === 0 <==> forall(k: nat, k < j && isNativeModule(b[k]) && module.name !== b[k].name ==> module.content !== b[k].content)
    //@ decreases b.length - j
    const theirs = b[j]!;
    if (isNativeModule(theirs) && module.name !== theirs.name && module.content === theirs.content) {
      out.push({ what: "sameModuleBytes", side: 0, name: module.name, other: theirs.name, count: 0 });
    }
    j = j + 1;
  }
  return out;
}

/** Each pair of native modules, one of `a` and one of `b`, under two names with the same bytes. */
function sameBytesModules(a: ArchiveEntry[], b: ArchiveEntry[]): ArchiveDifference[] {
  //@ type i nat
  //@ ensures \result.length === 0 <==> forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) && a[i].name !== b[j].name ==> a[i].content !== b[j].content))
  let out: ArchiveDifference[] = [];
  let i = 0;
  while (i < a.length) {
    //@ invariant i <= a.length
    //@ invariant out.length === 0 <==> forall(k: nat, forall(j: nat, k < i && j < b.length && isNativeModule(a[k]) && isNativeModule(b[j]) && a[k].name !== b[j].name ==> a[k].content !== b[j].content))
    //@ decreases a.length - i
    if (isNativeModule(a[i]!)) out = out.concat(sameBytesAs(a[i]!, b));
    i = i + 1;
  }
  return out;
}

/**
 * Each entry of `a`, the archive on `side`, not named as a native module, that `b` doesn't match in name, kind, mode
 * and bytes: "differs" when `b` has an entry of that name, and "onlyIn" when it has none.
 */
function unmatchedEntries(a: ArchiveEntry[], b: ArchiveEntry[], side: number): ArchiveDifference[] {
  //@ type i nat
  //@ ensures \result.length === 0 <==> forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i])))
  const out: ArchiveDifference[] = [];
  let i = 0;
  while (i < a.length) {
    //@ invariant i <= a.length
    //@ invariant out.length === 0 <==> forall(k: nat, k < i && !isNativeModuleName(a[k].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[k])))
    //@ decreases a.length - i
    const entry = a[i]!;
    if (!isNativeModuleName(entry.name) && !holdsEntry(b, entry)) {
      out.push({ what: holdsName(b, entry.name) ? "differs" : "onlyIn", side, name: entry.name, other: "", count: 0 });
    }
    i = i + 1;
  }
  return out;
}

/** Each entry of `b`, the archive on `side`, not named as a native module, whose name `a` doesn't hold. */
function absentEntries(b: ArchiveEntry[], a: ArchiveEntry[], side: number): ArchiveDifference[] {
  //@ type j nat
  //@ ensures \result.length === 0 <==> forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && a[i].name === b[j].name))
  const out: ArchiveDifference[] = [];
  let j = 0;
  while (j < b.length) {
    //@ invariant j <= b.length
    //@ invariant out.length === 0 <==> forall(k: nat, k < j && !isNativeModuleName(b[k].name) ==> exists(i: nat, i < a.length && a[i].name === b[k].name))
    //@ decreases b.length - j
    const entry = b[j]!;
    if (!isNativeModuleName(entry.name) && !holdsName(a, entry.name)) {
      out.push({ what: "onlyIn", side, name: entry.name, other: "", count: 0 });
    }
    j = j + 1;
  }
  return out;
}

/**
 * Why the unpacked archive `b` doesn't hold what its sibling, the unpacked archive `a`, holds: each of `a`'s and then
 * `b`'s own differences, each native module both hold under one name, each pair of native modules with the same
 * bytes, and each entry not named as a native module that one holds and the other doesn't match. None when they hold
 * the same entries, but each its own native module. Each archive names an entry once.
 */
export function archiveDifferences(a: ArchiveEntry[], b: ArchiveEntry[]): ArchiveDifference[] {
  //@ requires forall(i: nat, forall(j: nat, i < j && j < a.length ==> a[i].name !== a[j].name))
  //@ requires forall(i: nat, forall(j: nat, i < j && j < b.length ==> b[i].name !== b[j].name))
  // Two release archives compare equal apart from the native module only when every other entry matches in name, kind, mode and bytes
  //@ ensures \result.length === 0 ==> forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i])))
  //@ ensures \result.length === 0 ==> forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && sameEntry(a[i], b[j])))
  //@ ensures \result.length === 0 ==> (moduleCount(a, a.length) === 1 && moduleCount(b, b.length) === 1)
  //@ ensures \result.length === 0 ==> (forall(i: nat, i < a.length ==> isShippableEntry(a[i])) && forall(j: nat, j < b.length ==> isShippableEntry(b[j])))
  //@ ensures \result.length === 0 ==> forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> (a[i].name !== b[j].name && a[i].content !== b[j].content)))
  // Note: and the converse: two archives that hold the same entries, but each its own native module, compare equal.
  //@ ensures (forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i]))) && forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && sameEntry(a[i], b[j]))) && moduleCount(a, a.length) === 1 && moduleCount(b, b.length) === 1 && forall(i: nat, i < a.length ==> isShippableEntry(a[i])) && forall(j: nat, j < b.length ==> isShippableEntry(b[j])) && forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> (a[i].name !== b[j].name && a[i].content !== b[j].content)))) ==> \result.length === 0
  return ownDifferences(a, 0)
    .concat(ownDifferences(b, 1))
    .concat(sharedModules(a, b))
    .concat(sameBytesModules(a, b))
    .concat(unmatchedEntries(a, b, 0))
    .concat(absentEntries(b, a, 1));
}

/** Whether the first `n` characters of `text` are each an ASCII digit. */
//@ pure
export function allDigitsTo(text: string, n: number): boolean {
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  if (n > text.length) return false;
  return "0123456789".indexOf(text.slice(n - 1, n)) >= 0 && allDigitsTo(text, n - 1);
}

/** Whether `text` is a whole number as a release version writes it: ASCII digits, with no leading 0 but in 0 itself. */
//@ pure
export function isVersionNumber(text: string): boolean {
  return text.length > 0 && allDigitsTo(text, text.length) && (text === "0" || text.slice(0, 1) !== "0");
}

/**
 * Whether `text` from index `i` on goes on as a run of prerelease identifiers that began at index `start`: ASCII
 * letters and digits, the identifiers separated by single dots, none of them empty.
 */
//@ pure
export function identifiersFrom(text: string, i: number, start: number): boolean {
  //@ type i nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return text.length > start;
  const c = text.slice(i, i + 1);
  if (c === ".") return i > start && identifiersFrom(text, i + 1, i + 1);
  return "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".indexOf(c) >= 0 && identifiersFrom(text, i + 1, start);
}

/**
 * Whether `version` is a version the installer takes as a release: MAJOR.MINOR.PATCH, each a whole number with no
 * leading 0, then perhaps a prerelease such as -rc.1 or -alpha.1.
 */
//@ pure
export function isReleaseVersion(version: string): boolean {
  const dash = version.indexOf("-");
  const core = dash < 0 ? version : version.slice(0, dash);
  const firstDot = core.indexOf(".");
  const rest = core.slice(firstDot + 1, core.length);
  const secondDot = rest.indexOf(".");
  if (secondDot < 0) return false;
  const patch = rest.slice(secondDot + 1, rest.length);
  return (
    isVersionNumber(core.slice(0, firstDot)) &&
    isVersionNumber(rest.slice(0, secondDot)) &&
    patch.indexOf(".") < 0 &&
    isVersionNumber(patch) &&
    (dash < 0 || identifiersFrom(version.slice(dash + 1, version.length), 0, 0))
  );
}

/** Whether `tag` is a release tag: v and a release version, such as v0.2.0 or v0.2.0-rc.1. */
export function isReleaseTag(tag: string): boolean {
  // Note: the rule itself, which the release notes' spots rely on.
  //@ ensures \result === (tag.slice(0, 1) === "v" && isReleaseVersion(tag.slice(1, tag.length)))
  return tag.slice(0, 1) === "v" && isReleaseVersion(tag.slice(1, tag.length));
}

/** The tag of the release `version`: v and the version. */
export function releaseTagOf(version: string): string {
  // The release notes take a tag only when it is v and a version the version check takes as a release
  //@ ensures isReleaseTag(\result) === isReleaseVersion(version)
  //@ ensures \result === "v" + version
  return "v" + version;
}

/** Whether the release `version` is a prerelease: one with a prerelease part, such as 0.2.0-rc.1. */
export function isPrerelease(version: string): boolean {
  //@ ensures \result === (version.indexOf("-") >= 0)
  return version.indexOf("-") >= 0;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by
// release-rules.test.ts. Each takes its rule's answer into a variable first, so its proof reads the rule's contract,
// never the rule's body. They sit here, beside the helpers the contracts name: lsc writes an imported function's
// contract into another module with those helpers unqualified and without their module, so a spot in
// release-rules.test.ts can't build.

// pdd_spot: two archives that hold the same files, each with its own native module, compare equal.
//@ ensures \result === true
export function spotOwnModulesEqual(): boolean {
  const a: ArchiveEntry[] = [
    { name: "README.md", kind: "file", mode: 420, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
    { name: "README.md", kind: "file", mode: 420, content: "aa" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: a file whose bytes differ is a difference.
//@ ensures \result === false
export function spotBytesDiffer(): boolean {
  const a: ArchiveEntry[] = [
    { name: "README.md", kind: "file", mode: 420, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "README.md", kind: "file", mode: 420, content: "ab" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: a file whose permission bits differ, such as a lost executable bit, is a difference.
//@ ensures \result === false
export function spotModeDiffers(): boolean {
  const a: ArchiveEntry[] = [
    { name: "bin/pdd-kit", kind: "file", mode: 493, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "bin/pdd-kit", kind: "file", mode: 420, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: a link where the sibling has a file of the same bytes, and here the same mode, is a difference.
//@ ensures \result === false
export function spotLinkForFile(): boolean {
  const a: ArchiveEntry[] = [
    { name: "CLAUDE.md", kind: "link", mode: 0, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "CLAUDE.md", kind: "file", mode: 0, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: a file only the folder holds is a difference.
//@ ensures \result === false
export function spotExtraFile(): boolean {
  const a: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "extra.md", kind: "file", mode: 420, content: "aa" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: two native modules with the same bytes, under two platforms' names, are a difference.
//@ ensures \result === false
export function spotCopiedModule(): boolean {
  const a: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "11" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: the same native module in both archives is a difference.
//@ ensures \result === false
export function spotSameModule(): boolean {
  const a: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "22" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: an archive with two native modules is a difference.
//@ ensures \result === false
export function spotTwoModules(): boolean {
  const a: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
    { name: "packages/natives/pdd-kit-natives.linux-arm64-musl.node", kind: "file", mode: 493, content: "33" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: a link under a native module's name is no native module, and is a difference.
//@ ensures \result === false
export function spotLinkedModule(): boolean {
  const a: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "link", mode: 0, content: "11" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: an entry that is neither a file, a folder nor a link is a difference, even when both archives hold it.
//@ ensures \result === false
export function spotPipeInBoth(): boolean {
  const a: ArchiveEntry[] = [
    { name: "pipe", kind: "other", mode: 0, content: "" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", kind: "file", mode: 493, content: "11" },
  ];
  const b: ArchiveEntry[] = [
    { name: "pipe", kind: "other", mode: 0, content: "" },
    { name: "packages/natives/pdd-kit-natives.linux-x64-musl.node", kind: "file", mode: 493, content: "22" },
  ];
  const differences = archiveDifferences(a, b);
  return differences.length === 0;
}

// pdd_spot: a vendored grammar's source stays out of the archive.
//@ ensures \result === false
export function spotGrammarSourceLeftOut(): boolean {
  let answer: boolean = false;
  answer = shippedPath("packages/natives/vendor/tree-sitter-rust/src/parser.c");
  return answer;
}

// pdd_spot: a vendored grammar's license ships.
//@ ensures \result === true
export function spotGrammarLicenseShips(): boolean {
  let answer: boolean = false;
  answer = shippedPath("packages/natives/vendor/tree-sitter-rust/LICENSE-MIT");
  return answer;
}

// pdd_spot: a file under a folder named like a license is still a grammar's source.
//@ ensures \result === false
export function spotLicenseFolderLeftOut(): boolean {
  let answer: boolean = false;
  answer = shippedPath("packages/natives/vendor/LICENSE/parser.c");
  return answer;
}

// pdd_spot: a file outside the vendored grammars ships.
//@ ensures \result === true
export function spotOtherFileShips(): boolean {
  let answer: boolean = false;
  answer = shippedPath("packages/core/src/cli.ts");
  return answer;
}

// pdd_spot: a text that names the stand-in for gh mentions one marker.
//@ ensures \result === 1
export function spotOneMarkerCount(): number {
  let found: string[] = [];
  found = mentionedMarkersIn("run gh-release-" + "shim first");
  return found.length;
}

// pdd_spot: the one marker a text that names the stand-in for gh mentions is that stand-in.
//@ ensures \result === "gh-release-" + "shim"
export function spotOneMarkerName(): string {
  let found: string[] = [];
  found = mentionedMarkersIn("run gh-release-" + "shim first");
  return found[0]!;
}

// pdd_spot: a text that names both markers, one twice, mentions two.
//@ ensures \result === 2
export function spotBothMarkersCount(): number {
  let found: string[] = [];
  found = mentionedMarkersIn("PDD_KIT_RELEASE_" + "TEST=1 gh-release-" + "shim PDD_KIT_RELEASE_" + "TEST");
  return found.length;
}

// pdd_spot: of both markers, the stand-in for gh comes first, though the text names the other first.
//@ ensures \result === "gh-release-" + "shim"
export function spotBothMarkersFirst(): string {
  let found: string[] = [];
  found = mentionedMarkersIn("PDD_KIT_RELEASE_" + "TEST=1 gh-release-" + "shim PDD_KIT_RELEASE_" + "TEST");
  return found[0]!;
}

// pdd_spot: of both markers, the variable comes second.
//@ ensures \result === "PDD_KIT_RELEASE_" + "TEST"
export function spotBothMarkersSecond(): string {
  let found: string[] = [];
  found = mentionedMarkersIn("PDD_KIT_RELEASE_" + "TEST=1 gh-release-" + "shim PDD_KIT_RELEASE_" + "TEST");
  return found[1]!;
}

// pdd_spot: a stable release's tag.
//@ ensures \result === true
export function spotStableTag(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v0.2.0");
  return answer;
}

// pdd_spot: a prerelease's tag.
//@ ensures \result === true
export function spotPrereleaseTag(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v0.2.0-rc.1");
  return answer;
}

// pdd_spot: a tag without its v is no release tag.
//@ ensures \result === false
export function spotTagWithoutV(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("0.2.0");
  return answer;
}

// pdd_spot: a leading 0 makes no release version.
//@ ensures \result === false
export function spotLeadingZero(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v02.0.0");
  return answer;
}

// pdd_spot: a version with two parts is no release version.
//@ ensures \result === false
export function spotTwoParts(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v0.2");
  return answer;
}

// pdd_spot: a prerelease identifier holds no dash.
//@ ensures \result === false
export function spotDashInPrerelease(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v0.2.0-rc-1");
  return answer;
}

// pdd_spot: a prerelease identifier is never empty.
//@ ensures \result === false
export function spotEmptyIdentifier(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v0.2.0-rc..1");
  return answer;
}

// pdd_spot: build metadata makes no release version.
//@ ensures \result === false
export function spotBuildMetadata(): boolean {
  let answer: boolean = false;
  answer = isReleaseTag("v0.2.0+build.1");
  return answer;
}

// pdd_spot: the tag of 0.2.0-rc.1 is v0.2.0-rc.1.
//@ ensures \result === "v0.2.0-rc.1"
export function spotPrereleaseTagOf(): string {
  let answer: string = "";
  answer = releaseTagOf("0.2.0-rc.1");
  return answer;
}

// pdd_spot: 0.2.0-rc.1 is a prerelease.
//@ ensures \result === true
export function spotPrereleaseFlag(): boolean {
  let answer: boolean = false;
  answer = isPrerelease("0.2.0-rc.1");
  return answer;
}

// pdd_spot: 0.2.0 is no prerelease.
//@ ensures \result === false
export function spotStableFlag(): boolean {
  let answer: boolean = false;
  answer = isPrerelease("0.2.0");
  return answer;
}
