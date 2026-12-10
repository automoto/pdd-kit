import assert from "node:assert/strict";
import { test } from "node:test";

import { directoryFits, entryPath, isDotDotAt, isPlainPart, linkFits, readsWhole, zip64Sizes } from "../src/unpack-rules.ts";

/** The rule image-unpack.mjs held before the proved one, kept to check the proved rule against it name by name. */
function earlierRule(name: string): string | undefined {
  const parts = name.split("/");
  if (name.startsWith("/") || name.includes("\\") || parts.some(part => part === "..")) return undefined;
  return parts.filter(part => part && part !== ".").join("/");
}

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

const pieces = ["a", "b", ".", "..", "...", "/", "//", "\\", "😀", "\uD800", "\uDFFF", ":", "C:", "a..b", "", " ", "\u2215", "\uFF0F"];

/** entryPath's contract restated in JavaScript, checked on JavaScript strings, where the proof's are Unicode characters. */
function meetsContract(name: string): void {
  const result = entryPath(name);
  const units = [...Array(name.length).keys()];
  const refused = name.slice(0, 1) === "/" || units.some(k => name.slice(k, k + 1) === "\\") || [...Array(name.length + 1).keys()].some(k => isDotDotAt(name, k));
  assert.equal(result.ok, !refused, JSON.stringify(name));
  if (result.ok) for (const part of result.parts) assert.ok(isPlainPart(part), JSON.stringify({ name, part }));
  else assert.deepEqual(result.parts, [], JSON.stringify(name));
}

test("the entry rule meets its contract in Node, and agrees with the rule it replaced, on named names and thousands drawn", () => {
  const named = ["", "/", "a", "a/", "/a", "..", "../", "a/..", "a/../b", "./..", "a\\b", "\\", "..\\a", "a/./b", ".", "./", "a//b", "...", "a..", "..a", "C:/x", "C:\\x", "😀/..", "\uD800/..", "a/\uDFFF.."];
  const next = seeded(47);
  const drawn = Array.from({ length: 5000 }, () => Array.from({ length: Math.floor(next() * 6) }, () => pieces[Math.floor(next() * pieces.length)]).join(""));
  for (const name of [...named, ...drawn]) {
    meetsContract(name);
    const result = entryPath(name);
    assert.equal(result.ok ? result.parts.join("/") : undefined, earlierRule(name), JSON.stringify(name));
  }
});

// The numbers image-unpack.mjs hands the rules are whole: 16-bit and 32-bit fields, and 64-bit ones as Number reads them,
// which past 2^53 is the nearest double, itself a whole number. The proof reads them as integers; BigInt does the same in
// Node, so each rule is checked against its clause computed on BigInt.
const edges = [0, 1, 65535, 65536, 196651, 196652, 16777216, 16777217, 67108864, 67108865, 4294967294, 4294967295, 4294967296, 2 ** 53 - 1, 2 ** 53, 2 ** 53 + 2, 2 ** 64 - 1];

test("the size rules agree with their clauses computed on BigInt, at the edges and past 2^53", () => {
  for (const a of edges) {
    for (const b of edges) {
      const [x, y] = [BigInt(a), BigInt(b)];
      assert.equal(directoryFits(a, b), x <= 67108864n && x <= y * 196651n, `directoryFits(${a}, ${b})`);
      assert.equal(linkFits(a, b), x <= 65535n && y <= 16777216n, `linkFits(${a}, ${b})`);
      for (const isLink of [true, false]) assert.equal(readsWhole(isLink, a, b), isLink || (x <= 16777216n && y <= 16777216n), `readsWhole(${isLink}, ${a}, ${b})`);
    }
  }
});

test("the ZIP64 rule takes the field's values in the format's order, for every mix of values left to it", () => {
  const big = 4294967295;
  for (const fileSize of [3, big]) {
    for (const compressedSize of [4, big]) {
      for (const offset of [5, big]) {
        const needed = [fileSize, compressedSize, offset].filter(value => value === big).length;
        for (let given = 0; given <= 3; given++) {
          const values = [2 ** 53 + 2, 2 ** 40, 7].slice(0, given);
          const result = zip64Sizes(fileSize, compressedSize, offset, values);
          assert.equal(result.ok, given >= needed);
          if (!result.ok) continue;
          const taken = [...values];
          assert.deepEqual(result, {
            ok: true,
            fileSize: fileSize === big ? taken.shift() : fileSize,
            compressedSize: compressedSize === big ? taken.shift() : compressedSize,
            offset: offset === big ? taken.shift() : offset,
          });
        }
      }
    }
  }
});
