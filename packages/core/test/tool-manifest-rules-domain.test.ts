import assert from "node:assert/strict";
import { test } from "node:test";

import { eachOnce, isCommit, isToolsTag, missingParts, unlisted, wrongSums } from "../src/tool-manifest-rules.ts";

// tool-manifest-rules.ts's proofs read strings as Unicode characters, and Node reads them as UTF-16 code units. The tag
// and commit rules compare a string only with ASCII digits, letters, dots and "tools-", so a string holding anything
// else is refused by both readings; this test runs each rule in Node, astral characters and lone surrogates included,
// against the regular expressions and the Set and Map code scripts/tools/manifest.mjs used before.

/** manifest.mjs's tag and commit tests before. */
const oldTag = (tag: string) => /^tools-\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(tag);
const oldCommit = (commit: string) => /^[0-9a-f]{40}$/.test(commit);

/** manifest.mjs's inventory check before: the names of `want`, each once, that `have` lacks, in a Set's order. */
const oldUnlisted = (want: string[], have: string[]) => {
  const found = new Set(have);
  return [...new Set(want)].filter(name => !found.has(name));
};

/** manifest.mjs's SHA256SUMS names before: a Map's keys, each once, in the order they first come. */
const oldEachOnce = (files: string[]) => [...new Map(files.map(file => [file, true])).keys()];

/** manifest.mjs's part check before. */
const oldMissingParts = (have: number[], parts: number) => {
  const missing: number[] = [];
  for (let n = 1; n <= parts; n++) if (!have.includes(n)) missing.push(n);
  return missing;
};

/** manifest.mjs's source check before, for a set whose names are a folder's, so each once: the pins it holds under another SHA-256. */
const oldWrongSums = (wantFiles: string[], wantSums: string[], haveFiles: string[], haveSums: string[]) => {
  const wrong: number[] = [];
  for (let k = 0; k < wantFiles.length; k++) {
    const at = haveFiles.indexOf(wantFiles[k]!);
    if (at >= 0 && haveSums[at] !== wantSums[k]) wrong.push(k);
  }
  return wrong;
};

let seed = 20261211;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;

/** A text built from `pieces`, `n` of them at most, picked at random. */
const textOf = (pieces: string[], n: number) => Array.from({ length: Math.floor(random() * (n + 1)) }, () => pick(pieces)).join("");

const tagPieces = ["tools-", "tools", "-", "2026", "12", "11", "1", "0", "9", ".", "..", "a", "x", "١", "😀", "\ud800", "\udc00", "\n", " ", "٣"];

test("isToolsTag takes exactly the tags the regular expression manifest.mjs used did", () => {
  const tags = ["tools-2026.12.11", "tools-2026.12.11.2", "tools-2026.12.11.", "tools-2026.12.11.10", "tools-0000.00.00.0", "tools-2026.12.1", "tools-2026.1.11",
    "tools-2026.12.11x", "tools-2026.12.11.2x", "tools-2026.12.11\n", "tools-2026.12.11.😀", "tools-2026.12.1😀", "tools-٢٠٢٦.12.11", "Tools-2026.12.11", "tools-2026.12.11.2.3", ""];
  const digits = (n: number) => Array.from({ length: n }, () => pick(["0", "1", "9"])).join("");
  const near = (n: number) => digits(random() < 0.8 ? n : Math.floor(random() * 6));
  for (let k = 0; k < 200_000; k++) {
    const run = random() < 0.5 ? "" : `${pick([".", ".", "", ","])}${near(1 + Math.floor(random() * 3))}`;
    const shaped = `${pick(["tools-", "tools-", "tools-", "tools", "tool-"])}${near(4)}${pick([".", ".", "-"])}${near(2)}${pick([".", ".", "-"])}${near(2)}${run}`;
    tags.push(random() < 0.3 ? textOf(tagPieces, 8) : random() < 0.8 ? shaped : shaped + textOf(tagPieces, 1));
  }
  let taken = 0;
  for (const tag of tags) {
    assert.equal(isToolsTag(tag), oldTag(tag), JSON.stringify(tag));
    if (oldTag(tag)) taken++;
  }
  assert.ok(taken > 500, `only ${taken} tags taken`);
});

test("isCommit takes exactly the commits the regular expression manifest.mjs used did", () => {
  const hex = "0123456789abcdef";
  const commits = ["", "0".repeat(40), "f".repeat(40), "F".repeat(40), "0".repeat(39), "0".repeat(41), `${"0".repeat(39)}😀`, `${"0".repeat(38)}😀`, `${"0".repeat(39)}\ud800`, `${"0".repeat(39)}g`];
  for (let k = 0; k < 200_000; k++) {
    const length = pick([38, 39, 40, 40, 40, 41]);
    commits.push(Array.from({ length }, () => (random() < 0.98 ? pick([...hex]) : pick(["A", "g", "😀", "\ud800", " ", "\n"]))).join(""));
  }
  let taken = 0;
  for (const commit of commits) {
    assert.equal(isCommit(commit), oldCommit(commit), JSON.stringify(commit));
    if (oldCommit(commit)) taken++;
  }
  assert.ok(taken > 10_000, `only ${taken} commits taken`);
});

const names = ["lean 4 linux-x64", "lean 4 win32-x64", "pal 1 (every platform)", "a", "", "😀", "\ud800", "lean-4-linux-x64.zip"];

test("unlisted reports what the Set code manifest.mjs used did, in the same order, and eachOnce lists what its Map did", () => {
  for (let k = 0; k < 100_000; k++) {
    const want = Array.from({ length: Math.floor(random() * 7) }, () => pick(names));
    const have = Array.from({ length: Math.floor(random() * 7) }, () => pick(names));
    assert.deepEqual(unlisted(want, have), oldUnlisted(want, have), JSON.stringify([want, have]));
    assert.deepEqual(eachOnce(want), oldEachOnce(want), JSON.stringify(want));
  }
});

test("missingParts reports the parts the loop manifest.mjs used did", () => {
  for (let k = 0; k < 100_000; k++) {
    const parts = Math.floor(random() * 8);
    const have = Array.from({ length: Math.floor(random() * 8) }, () => Math.floor(random() * 10) - 1);
    assert.deepEqual(missingParts(have, parts), oldMissingParts(have, parts), JSON.stringify([have, parts]));
  }
});

test("wrongSums refuses the pins the source check manifest.mjs used did, for a folder's names, each once", () => {
  const files = ["gmp.tar.xz", "jre.tar.gz", "llvm.tar.xz", "zlib.tar.gz"];
  const sums = ["aa", "bb", "AA", ""];
  for (let k = 0; k < 100_000; k++) {
    const haveFiles = files.filter(() => random() < 0.6);
    const haveSums = haveFiles.map(() => pick(sums));
    const wantFiles = [...new Set(Array.from({ length: Math.floor(random() * 5) }, () => pick(files)))];
    const wantSums = wantFiles.map(() => pick(sums));
    assert.deepEqual(wrongSums(wantFiles, wantSums, haveFiles, haveSums), oldWrongSums(wantFiles, wantSums, haveFiles, haveSums), JSON.stringify([wantFiles, wantSums, haveFiles, haveSums]));
  }
});
