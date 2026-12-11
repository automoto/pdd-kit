import assert from "node:assert/strict";
import { test } from "node:test";

import { firstTooLarge, partBytes, partsOf, ridesFirst } from "../src/part-rules.ts";

// scripts/tools/lean/split.mjs chose each file's part with the code below before its rules moved into part-rules.ts.
// The rules are compared with it on generated folders, so the script splits the same files into the same parts, and
// refuses the same file; and at the edges of the rules' value domain: a budget of 2^52, and names outside the BMP.

/** A generator of the same values for the same seed (mulberry32), each below `n`. */
function generator(seed: number) {
  let state = seed >>> 0;
  return (n: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** The split as split.mjs made it before: the parts, each a list of the files that split by size, or the file refused. */
function oldSplit(files: string[], size: (file: string) => number, budget: number): { parts: string[][] } | { tooLarge: string } {
  const first = (file: string) => file === "pdd-kit-build.json" || file.startsWith("licenses/");
  const parts: string[][] = [[]];
  let used = 0;
  for (const file of files.filter(file => !first(file))) {
    const bytes = size(file);
    if (bytes > budget) return { tooLarge: file };
    if (used + bytes > budget && parts.at(-1)!.length > 0) {
      parts.push([]);
      used = 0;
    }
    parts.at(-1)!.push(file);
    used += bytes;
  }
  return { parts };
}

/** The split as split.mjs makes it now, from the rules. */
function newSplit(files: string[], size: (file: string) => number, budget: number): { parts: string[][] } | { tooLarge: string } {
  const sizes = files.map(file => (ridesFirst(file) ? 0 : size(file)));
  const tooLarge = firstTooLarge(files, sizes, budget);
  if (tooLarge < files.length) return { tooLarge: files[tooLarge]! };
  const parts: string[][] = [[]];
  for (const [index, part] of partsOf(files, sizes, budget).entries()) {
    if (ridesFirst(files[index]!)) continue;
    while (parts.length <= part) parts.push([]);
    parts[part]!.push(files[index]!);
  }
  return { parts };
}

const names = ["a", "b/c", "b/d", "licenses", "licenses-x/LICENSE", "licenses/LICENSE", "licenses/a/NOTICE", "pdd-kit-build.json", "pdd-kit-build.part2.json", "x/licenses/LICENSE", "z"];

test("the rules split 20,000 generated folders into the parts the old loop did, and refuse the file it did", () => {
  const next = generator(20261211);
  for (let run = 0; run < 20_000; run++) {
    const budget = 1 + next(12);
    const files = [...new Set(Array.from({ length: next(9) }, () => `${names[next(names.length)]}${next(4) === 0 ? next(3) : ""}`))]
      .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
    const sizes = new Map(files.map(file => [file, next(5) === 0 ? budget + 1 + next(3) : next(budget + 1)]));
    const size = (file: string) => sizes.get(file)!;
    assert.deepEqual(newSplit(files, size, budget), oldSplit(files, size, budget), JSON.stringify({ files, sizes: [...sizes], budget }));
  }
});

test("at a budget of 2^52 the sums stay exact: no part's files that split by size pass it, and the split is the old one", () => {
  const budget = 2 ** 52;
  const files = ["a", "b", "c", "d", "e", "licenses/LICENSE"];
  const bytes = [2 ** 52, 1, 2 ** 52 - 1, 2 ** 52 - 1, 1, 2 ** 53 - 1];
  const sizes = files.map((file, index) => (ridesFirst(file) ? 0 : bytes[index]!));
  const parts = partsOf(files, sizes, budget);
  assert.deepEqual(parts, [0, 1, 1, 2, 2, 0]);
  for (let p = 0; p <= 2; p++) {
    const exact = files.reduce((sum, file, index) => (!ridesFirst(file) && parts[index] === p ? sum + BigInt(sizes[index]!) : sum), 0n);
    assert.ok(exact <= BigInt(budget), `part ${p}: ${exact}`);
    assert.equal(BigInt(partBytes(files, sizes, parts, p, 0)), exact);
  }
  const size = (file: string) => bytes[files.indexOf(file)]!;
  assert.deepEqual(newSplit(files, size, budget), oldSplit(files, size, budget));
});

test("a name rides first exactly when it is the manifest or starts with licenses/, outside the BMP and with lone surrogates too", () => {
  const pieces = ["licenses/", "licenses", "pdd-kit-build.json", "/", "a", "\u{1F600}", "\uD800", "\uDC00", "l", "s/", ""];
  const next = generator(52);
  for (let run = 0; run < 100_000; run++) {
    const name = Array.from({ length: next(4) }, () => pieces[next(pieces.length)]).join("");
    assert.equal(ridesFirst(name), name === "pdd-kit-build.json" || name.startsWith("licenses/"), JSON.stringify(name));
  }
  assert.equal(ridesFirst("licenses/\u{1F600}"), true);
  assert.equal(ridesFirst("\u{1F600}licenses/"), false);
  assert.equal(ridesFirst("licenses\uD800/"), false);
});
