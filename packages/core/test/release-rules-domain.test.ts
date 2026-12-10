import assert from "node:assert/strict";
import { basename, posix } from "node:path";
import { test } from "node:test";

import {
  allDigitsTo,
  type ArchiveDifference,
  type ArchiveEntry,
  archiveDifferences,
  isNativeModuleName,
  isPrerelease,
  isReleaseTag,
  isReleaseVersion,
  mentionedMarkersIn,
  releaseTagOf,
  shippedPath,
} from "../src/release-rules.ts";

// The proofs of release-rules.ts read a string as Unicode characters, and Node reads it as UTF-16 code units. An
// archive entry's name is its path's bytes, one per character, so every character is below 256 and both readings index
// it alike. The version, tag and path rules test only ASCII characters, which are one code unit each, and no half of a
// surrogate pair is one of them, so a character outside ASCII, astral or not, fails the same test in both readings. A
// file's path never ends in /. A mode is a whole number from 0 to 511, compared only for equality. Lean has no
// character for an unpaired surrogate, so strings that hold one are checked here against the scripts' earlier rules.

const marker = "gh-release-" + "shim";
const variable = "PDD_KIT_RELEASE_" + "TEST";

/** The scripts' earlier rules, which the proved ones replace. */
const versionPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;
const tagPattern = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;
const modulePattern = /^packages\/natives\/pdd-kit-natives\.[^/]+\.node$/;
// The earlier rule's basename split at \ too on Windows, where no file name holds one, so it matched POSIX's there.
const earlierShipped = (path: string) => !path.startsWith("packages/natives/vendor/") || /^(?:LICENSE|NOTICE)/.test(posix.basename(path));
const earlierMarkers = (text: string) => [marker, variable].filter(each => text.includes(each));

/** The earlier comparison, over each archive's entries keyed by name, with a file's permission bits beside its bytes. */
function earlierDifferences(a: ArchiveEntry[], b: ArchiveEntry[]): string[] {
  const value = (entry: ArchiveEntry) => (entry.kind === "file" ? `file ${entry.mode} ${entry.content}` : entry.kind === "link" ? `link ${entry.content}` : entry.kind);
  const read = (entries: ArchiveEntry[]) => {
    const files = new Map(entries.map(entry => [entry.name, value(entry)]));
    return { files, modules: [...files].filter(([file, kind]) => modulePattern.test(file) && kind.startsWith("file ")).map(([file]) => file) };
  };
  const [x, y] = [read(a), read(b)];
  const problems: string[] = [];
  for (const [at, held] of [["A", x], ["B", y]] as const) {
    if (held.modules.length !== 1) problems.push(`${at} holds ${held.modules.length} native modules, not one`);
    for (const [file, kind] of held.files) {
      if (kind === "other") problems.push(`${file} in ${at} is neither a file, a folder nor a link`);
      else if (kind === "changed") problems.push(`${file} in ${at} changed while it was read`);
      else if (modulePattern.test(file) && !kind.startsWith("file ")) problems.push(`${file} in ${at} is named as a native module but isn't a file`);
    }
  }
  for (const module of x.modules.filter(module => y.modules.includes(module))) problems.push(`A and B both hold the native module ${basename(module)}`);
  for (const ours of x.modules) {
    for (const theirs of y.modules) {
      // Two modules' sameness is their bytes, whatever their permission bits.
      if (ours !== theirs && x.files.get(ours)!.split(" ")[2] === y.files.get(theirs)!.split(" ")[2]) problems.push(`the native modules ${basename(ours)} and ${basename(theirs)} have the same bytes`);
    }
  }
  for (const [file, kind] of x.files) {
    if (modulePattern.test(file)) continue;
    if (!y.files.has(file)) problems.push(`${file} is only in A`);
    else if (y.files.get(file) !== kind) problems.push(`${file} differs`);
  }
  for (const file of y.files.keys()) if (!modulePattern.test(file) && !x.files.has(file)) problems.push(`${file} is only in B`);
  return problems;
}

/** The proved comparison's differences, written as the release script writes them, with the archives named A and B. */
function written(differences: ArchiveDifference[]): string[] {
  const at = (side: number) => (side === 0 ? "A" : side === 1 ? "B" : `side ${side}`);
  return differences.map(difference => {
    switch (difference.what) {
      case "moduleCount": return `${at(difference.side)} holds ${difference.count} native modules, not one`;
      case "other": return `${difference.name} in ${at(difference.side)} is neither a file, a folder nor a link`;
      case "changed": return `${difference.name} in ${at(difference.side)} changed while it was read`;
      case "moduleNotFile": return `${difference.name} in ${at(difference.side)} is named as a native module but isn't a file`;
      case "sameModule": return `A and B both hold the native module ${basename(difference.name)}`;
      case "sameModuleBytes": return `the native modules ${basename(difference.name)} and ${basename(difference.other)} have the same bytes`;
      case "onlyIn": return `${difference.name} is only in ${at(difference.side)}`;
      default: return `${difference.name} differs`;
    }
  });
}

/** A deterministic sequence of whole numbers below n, so a failure names an input that reproduces. */
function sequence(seed: number): (n: number) => number {
  let state = seed;
  return n => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor(state / 65536) % n;
  };
}

const astral = ["\u{1F600}", "\u{10000}", "\u{1D7CE}"];
const lone = ["\uD800", "\uDFFF", "\uDC00\uD800"];

test("a text has no n digits when it has fewer than n characters, though the version rule never asks past its end", () => {
  assert.equal(allDigitsTo("5", 2), false);
  assert.equal(allDigitsTo("", 1), false);
  assert.equal(allDigitsTo("55", 2), true);
  assert.equal(allDigitsTo("5x", 1), true);
});

test("the version and tag rules take what the earlier patterns took, on named versions and thousands of built ones", () => {
  const named = ["0.0.0", "0.2.0", "10.20.30", "0.2.0-rc.1", "1.0.0-alpha.1.2", "1.0.0-0", "1.0.0-00", "01.0.0", "0.01.0", "0.0.01", "0.2", "0.2.0.1",
    "0.2.0-", "0.2.0-rc..1", "0.2.0-.rc", "0.2.0-rc.", "0.2.0-rc-1", "0.2.0+build.1", "0.2.0 ", " 0.2.0", "", "v0.2.0", "0.2.0-r\u00e9", "0.2.0-\u{1D7CE}", "\uff10.2.0", "0.2.0-\uD800"];
  const pieces = ["0", "1", "9", "01", "10", ".", "-", "a", "Z", "rc", "_", "+", " ", "v", ...astral, ...lone];
  const next = sequence(17);
  const built = Array.from({ length: 20_000 }, () => {
    const core = `${next(3)}.${next(12)}.${[0, 7, 10][next(3)]}`;
    let tail = "";
    for (let k = next(5); k > 0; k--) tail += pieces[next(pieces.length)];
    return next(2) ? core + tail : tail;
  });
  let taken = 0;
  for (const version of [...named, ...built]) {
    assert.equal(isReleaseVersion(version), versionPattern.test(version), JSON.stringify(version));
    assert.equal(isReleaseTag(version), tagPattern.test(version), JSON.stringify(version));
    assert.equal(isReleaseTag(releaseTagOf(version)), isReleaseVersion(version), JSON.stringify(version));
    if (isReleaseVersion(version)) {
      taken++;
      assert.equal(isPrerelease(version), version.includes("-"), JSON.stringify(version));
    }
  }
  assert.ok(taken > 2000, `only ${taken} versions were taken`);
});

test("the archive's path rule and native module names read as the earlier rules did, on bytes held one per character", () => {
  const pieces = ["packages/natives/vendor/", "packages/natives/pdd-kit-natives.", "linux-x64-gnu", ".node", "/", "LICENSE", "NOTICE", "LICENSE-MIT", "src", "a.c", "\\", "\u00ff", "\u00e9", "\n", ".", " "];
  const next = sequence(19);
  for (let at = 0; at < 50_000; at++) {
    let path = "";
    for (let k = next(6); k > 0; k--) path += pieces[next(pieces.length)];
    // A file's path never ends in /, where path.basename would drop the / and read the folder's name.
    if (!path.endsWith("/")) assert.equal(shippedPath(path), earlierShipped(path), JSON.stringify(path));
    assert.equal(isNativeModuleName(path), modulePattern.test(path), JSON.stringify(path));
  }
  for (const path of ["packages/natives/vendor/LICENSE", "packages/natives/vendor/x/NOTICE.txt", "packages/natives/vendor/x/COPYING", "packages/natives/vendor", "packages/natives/vendorx/a.c",
    "packages/natives/pdd-kit-natives..node", "packages/natives/pdd-kit-natives.a/b.node", "packages/natives/pdd-kit-natives.x.node.bak", "packages/natives/pdd-kit-natives.\u{1F600}.node"]) {
    assert.equal(shippedPath(path), earlierShipped(path), path);
    assert.equal(isNativeModuleName(path), modulePattern.test(path), path);
  }
});

test("the marker rule finds what the earlier filter found, in texts read one byte per character", () => {
  const pieces = [marker, variable, "gh-release-", "shim", "PDD_KIT_RELEASE_", "TEST", "x", " ", "\u00ff", "\n"];
  const next = sequence(23);
  for (let at = 0; at < 20_000; at++) {
    let text = "";
    for (let k = next(6); k > 0; k--) text += pieces[next(pieces.length)];
    assert.deepEqual(mentionedMarkersIn(text), earlierMarkers(text), JSON.stringify(text));
  }
});

test("the archive comparison names what the earlier one named, on thousands of built archives", () => {
  const names = ["README.md", "bin/pdd-kit", "CLAUDE.md", "n\u00ff", "n\u00fe", "pipe",
    "packages/natives/pdd-kit-natives.linux-x64-gnu.node", "packages/natives/pdd-kit-natives.linux-x64-musl.node", "packages/natives/pdd-kit-natives.win32-x64-msvc.node"];
  const kinds = ["file", "file", "file", "link", "other", "changed"] as const;
  const next = sequence(29);
  const archive = (): ArchiveEntry[] => {
    const entries: ArchiveEntry[] = [];
    for (const name of names) {
      if (next(3) === 0) continue;
      const kind = kinds[next(kinds.length)]!;
      entries.push({ name, kind, mode: kind === "file" ? [420, 493][next(2)]! : 0, content: kind === "file" || kind === "link" ? ["aa", "bb"][next(2)]! : "" });
    }
    return entries;
  };
  for (let at = 0; at < 20_000; at++) {
    const a = archive();
    const b = next(4) === 0 ? a.map(entry => ({ ...entry })) : archive();
    assert.deepEqual(written(archiveDifferences(a, b)), earlierDifferences(a, b), JSON.stringify({ a, b }));
  }
  // Two archives with each its own native module and the same other entries compare equal.
  const module = (platform: string, content: string): ArchiveEntry => ({ name: `packages/natives/pdd-kit-natives.${platform}.node`, kind: "file", mode: 493, content });
  const readme: ArchiveEntry = { name: "README.md", kind: "file", mode: 420, content: "aa" };
  assert.deepEqual(archiveDifferences([readme, module("linux-x64-gnu", "11")], [module("linux-x64-musl", "22"), { ...readme }]), []);
  assert.deepEqual(written(archiveDifferences([readme, module("linux-x64-gnu", "11")], [{ ...readme, content: "ab" }, module("linux-x64-musl", "22")])), ["README.md differs"]);
  assert.deepEqual(written(archiveDifferences([readme, module("linux-x64-gnu", "11")], [{ ...readme, mode: 493 }, module("linux-x64-musl", "22")])), ["README.md differs"]);
});

test("each difference names its kind, the archive it is in, its entry, and a native module count only where one is meant", () => {
  const module = (platform: string, content: string): ArchiveEntry => ({ name: `packages/natives/pdd-kit-natives.${platform}.node`, kind: "file", mode: 493, content });
  const a: ArchiveEntry[] = [{ name: "README.md", kind: "file", mode: 420, content: "aa" }, { name: "pipe", kind: "other", mode: 0, content: "" }, module("linux-x64-gnu", "11")];
  const b: ArchiveEntry[] = [{ name: "extra.md", kind: "file", mode: 420, content: "bb" }, { name: "README.md", kind: "link", mode: 0, content: "aa" }, module("linux-x64-musl", "11"), module("linux-arm64-musl", "33")];
  const none = { other: "", count: 0 };
  assert.deepEqual(archiveDifferences(a, b), [
    { what: "other", side: 0, name: "pipe", ...none },
    { what: "moduleCount", side: 1, name: "", other: "", count: 2 },
    { what: "sameModuleBytes", side: 0, name: "packages/natives/pdd-kit-natives.linux-x64-gnu.node", other: "packages/natives/pdd-kit-natives.linux-x64-musl.node", count: 0 },
    { what: "differs", side: 0, name: "README.md", ...none },
    { what: "onlyIn", side: 0, name: "pipe", ...none },
    { what: "onlyIn", side: 1, name: "extra.md", ...none },
  ]);
});

test("a changed entry, a link under a native module's name and a module both archives hold are each named exactly", () => {
  const gnu = "packages/natives/pdd-kit-natives.linux-x64-gnu.node";
  const musl = "packages/natives/pdd-kit-natives.linux-x64-musl.node";
  const a: ArchiveEntry[] = [{ name: "x", kind: "changed", mode: 0, content: "" }, { name: gnu, kind: "file", mode: 493, content: "11" }];
  const b: ArchiveEntry[] = [{ name: gnu, kind: "file", mode: 493, content: "22" }, { name: musl, kind: "link", mode: 0, content: "11" }];
  assert.deepEqual(archiveDifferences(a, b), [
    { what: "changed", side: 0, name: "x", other: "", count: 0 },
    { what: "moduleNotFile", side: 1, name: musl, other: "", count: 0 },
    { what: "sameModule", side: 0, name: gnu, other: "", count: 0 },
    { what: "onlyIn", side: 0, name: "x", other: "", count: 0 },
  ]);
});
