import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { sha256Tree } from "../scripts/sha256-tree.mjs";
import { checkWritable, entryLine, isWritable, treeText, type TreeEntry } from "../src/tree-digest-rules.ts";
import { temporary } from "./support/hermetic.ts";

const sums = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const zeros = "0".repeat(64);

/** treeText's and checkWritable's contracts restated in JavaScript and checked on JavaScript strings, where the proof's are Unicode characters. */
function meetsContract(entries: TreeEntry[]): void {
  const result = treeText(entries);
  for (const entry of entries) assert.equal(checkWritable(entry), isWritable(entry), JSON.stringify(entry));
  assert.equal(result.ok, entries.every(isWritable), JSON.stringify(entries));
  assert.equal(result.text, result.ok ? entries.map(entryLine).join("") : "", JSON.stringify(entries));
}

test("the tree text meets its contract in Node on paths and digests with astral characters, lone surrogates and line breaks", () => {
  const paths = ["./a", "./😀", "./\uD800", "./\uDFFF", "./\uDFFF\uD800", "./a\nb", "\n", "./é", "./e\u0301", ""];
  const digests = [sums, zeros, "", sums.toUpperCase(), sums.slice(1), `${sums.slice(0, 63)}😀`, `${sums.slice(0, 62)}😀`, `${sums.slice(0, 63)}\uD800`];
  for (const path of paths)
    for (const digest of digests)
      for (const isFile of [true, false]) {
        meetsContract([{ path, isFile, digest }]);
        meetsContract([{ path: "./z", isFile: true, digest: sums }, { path, isFile, digest }]);
      }
});

/** A seeded stream of numbers in [0, 1), so a failure names inputs a rerun finds again. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pieces = ["a", "b", "/", ".", " ", "  ", "\n", "\r", "\\", "😀", "\uD800", "\uDFFF", "\uFEFF", "\uFFFD", "é", "e\u0301", "not a file", "0", "f", "F", "g"];

/** An entry drawn from paths and digests near every edge the rule draws: line breaks, surrogates, case, length. */
function drawEntry(next: () => number): TreeEntry {
  const pick = <T>(items: T[]): T => items[Math.floor(next() * items.length)]!;
  let path = "./";
  for (let n = Math.floor(next() * 5); n > 0; n--) path += pick(pieces);
  const at = Math.floor(next() * 64);
  const digest = pick([sums, zeros, "", sums.toUpperCase(), sums.slice(1), `${sums}0`, `${sums.slice(0, at)}${pick(pieces)}${sums.slice(at + 1)}`]);
  return { path, isFile: next() < 0.5, digest };
}

test("the tree text meets its contract in Node on a few thousand drawn entries and lists", () => {
  const next = seeded(23);
  for (let n = 0; n < 3000; n++) meetsContract([drawEntry(next)]);
  for (let n = 0; n < 1000; n++) meetsContract(Array.from({ length: 1 + Math.floor(next() * 3) }, () => drawEntry(next)));
});

test("two accepted lists drawn from names built to collide give the same text only when they are the same list", () => {
  const next = seeded(6);
  const names = ["./a", "./a  b", "./b", "./ab", "./a b", `./a  ${sums}`, "./not a file", "./  not a file  ./b", "./😀", "./\uFEFFa"];
  const lists: TreeEntry[][] = [];
  while (lists.length < 400) {
    const list = Array.from({ length: Math.floor(next() * 4) }, (): TreeEntry => {
      const isFile = next() < 0.5;
      return { path: names[Math.floor(next() * names.length)]!, isFile, digest: isFile ? (next() < 0.5 ? sums : zeros) : "" };
    });
    if (treeText(list).ok) lists.push(list);
  }
  for (const left of lists)
    for (const right of lists)
      if (treeText(left).text === treeText(right).text) assert.deepEqual(left, right);
});

test("a lone surrogate's line differs from the character it would pair into, but the walk never hands one to the rule", () => {
  const lone = treeText([{ path: "./\uD83D", isFile: false, digest: "" }]);
  const paired = treeText([{ path: "./😀", isFile: false, digest: "" }]);
  assert.ok(lone.ok && paired.ok);
  assert.notEqual(lone.text, paired.text);
});

const posixNames = process.platform === "linux";

test("the folder digest is the one find, sort and sha256sum give on Linux", { skip: !posixNames }, async () => {
  const root = temporary("pdd-tree-");
  try {
    mkdirSync(join(root, "lib", "nested"), { recursive: true });
    writeFileSync(join(root, "lib", "a.h"), "a\n");
    writeFileSync(join(root, "lib", "nested", "b.krml"), "b");
    writeFileSync(join(root, "Z top"), "");
    const expected = execFileSync("sh", ["-c", "find . -type f -print0 | LC_ALL=C sort -z | xargs -0r sha256sum | sha256sum | cut -d' ' -f1"], { cwd: root, encoding: "utf8" }).trim();
    assert.equal(await sha256Tree(root), expected);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an empty folder's digest is the one find, sort and sha256sum give on Linux, the SHA-256 of no lines", { skip: !posixNames }, async () => {
  const root = temporary("pdd-tree-");
  try {
    const expected = execFileSync("sh", ["-c", "find . -type f -print0 | LC_ALL=C sort -z | xargs -0r sha256sum | sha256sum | cut -d' ' -f1"], { cwd: root, encoding: "utf8" }).trim();
    assert.equal(await sha256Tree(root), expected);
    assert.equal(expected, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the folder digest keeps a name's leading U+FEFF, so it hashes apart from the name without one", { skip: !posixNames }, async () => {
  const root = temporary("pdd-tree-");
  try {
    writeFileSync(join(root, "\uFEFFa"), "with a byte order mark");
    writeFileSync(join(root, "a"), "without");
    const expected = execFileSync("sh", ["-c", "find . -type f -print0 | LC_ALL=C sort -z | xargs -0r sha256sum | sha256sum | cut -d' ' -f1"], { cwd: root, encoding: "utf8" }).trim();
    assert.equal(await sha256Tree(root), expected);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the folder digest refuses a name with an LF, which would read as two entries", { skip: !posixNames }, async () => {
  const root = temporary("pdd-tree-");
  try {
    const folder = join(root, `a\n${sums}  .`);
    mkdirSync(folder);
    writeFileSync(join(folder, "b"), "x");
    await assert.rejects(sha256Tree(root), /holds an LF/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the folder digest refuses an LF in any name it walks, an empty folder's included", { skip: !posixNames }, async () => {
  const root = temporary("pdd-tree-");
  try {
    mkdirSync(join(root, "a\nb"));
    await assert.rejects(sha256Tree(root), /holds an LF/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the folder digest refuses a name that isn't UTF-8, which would read as U+FFFD", { skip: !posixNames }, async () => {
  const root = temporary("pdd-tree-");
  try {
    writeFileSync(Buffer.concat([Buffer.from(`${root}/`), Buffer.from([0xff])]), "AAA");
    writeFileSync(join(root, "\uFFFD"), "BBB");
    await assert.rejects(sha256Tree(root), /isn't UTF-8/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
