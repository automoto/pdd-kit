import assert from "node:assert/strict";
import { test } from "node:test";

import { entryBefore, linkKept, nameFlags, nameKept, readBack, relativeTarget } from "../src/pack-zip-rules.ts";

// The pack-zip rules' proof reads a string as Lean's, a list of Unicode characters, which holds every well-formed string
// and no lone surrogate, and a name's bytes as integers. Node reads strings in UTF-16 code units. These check the rules
// in Node against the code they stand for, on strings the proof can't hold (lone and reversed surrogates) as well as
// astral characters, both spellings of é, and every mix of `/`, `.`, `..`, backslashes and drives.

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

const pieces = ["", "/", ".", "..", "...", "..cache", "a", "b/c", "\\", "C:", "z:", "1:", ":", "\uD83D", "\uDE00", "\uDE00\uD83D", "😀", "e\u0301", "\u00E9", "\u0000", " "];
const random = seeded(79);
const strings = (count: number, longest: number) => Array.from({ length: count }, () => {
  let text = "";
  const parts = Math.floor(random() * longest);
  for (let i = 0; i < parts; i++) text += pieces[Math.floor(random() * pieces.length)];
  return text;
});

/** image-unpack.mjs's own test of a link target's spelling. */
const posixRelative = (target: string) => target !== "" && !target.startsWith("/") && !target.includes("\\") && !/^[A-Za-z]:/.test(target);

/** image-unpack.mjs's walk of a target from a folder `depth` deep, without the files: a `..` above the top leaves it. */
function walkStaysInside(depth: number, target: string): boolean {
  let at = depth;
  for (const part of target.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (at === 0) return false;
      at -= 1;
      continue;
    }
    at += 1;
  }
  return true;
}

test("the link rules are image-unpack.mjs's on every target, lone surrogates included", () => {
  for (const target of strings(20000, 7)) {
    assert.equal(relativeTarget(target), posixRelative(target), JSON.stringify(target));
    for (const depth of [0, 1, 2, 3]) {
      assert.equal(linkKept(depth, target), posixRelative(target) && walkStaysInside(depth, target), JSON.stringify([depth, target]));
    }
  }
});

test("a name is kept exactly when it holds no backslash, lone surrogates included", () => {
  for (const name of strings(5000, 5)) assert.equal(nameKept(name), !name.includes("\\"), JSON.stringify(name));
});

test("entries sort as Buffer.compare orders their UTF-8 bytes, folders and files before links, and a name's flag is its UTF-8 mark", () => {
  const names = strings(400, 4);
  for (const a of names) {
    const aBytes = [...Buffer.from(a)];
    assert.equal(nameFlags(aBytes), /[^\x00-\x7f]/.test(a) ? 0x0800 : 0, JSON.stringify(a));
    for (const b of names.slice(0, 60)) {
      const bBytes = [...Buffer.from(b)];
      const order = Buffer.compare(Buffer.from(a), Buffer.from(b));
      for (const [aLink, bLink] of [[false, false], [true, true], [false, true], [true, false]] as [boolean, boolean][]) {
        const expected = aLink === bLink ? order < 0 : !aLink;
        assert.equal(entryBefore(aLink, aBytes, bLink, bBytes), expected, JSON.stringify([aLink, a, bLink, b]));
      }
    }
  }
});

test("every directory record pack-zip writes reads back as it was, at and around each 4 GiB boundary", () => {
  const edges = [0, 1, 4294967294, 4294967295, 4294967296, 2 ** 53 - 1];
  for (const size of edges) {
    for (const compressed of edges) {
      for (const offset of edges) assert.deepEqual(readBack(size, compressed, offset), { ok: true, fileSize: size, compressedSize: compressed, offset });
    }
  }
});
