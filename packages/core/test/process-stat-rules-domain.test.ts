import assert from "node:assert/strict";
import { test } from "node:test";

import { isStatSpace, statGroupId, statGroupOf } from "../src/process-stat-rules.ts";

// The proofs of process-stat-rules.ts read a string as Unicode characters, and Node reads it as UTF-16 code units, so
// an index means something else in each. Every character the reader looks for is one code unit: `)`, the ASCII digits
// and the 25 white space characters below, and no half of a surrogate pair is one of them. So an astral character, two
// code units in Node and one character in the proof, is in both readings part of a run that isn't all digits, and the
// group both find is the same. No number comes in, and the running value stays at most 21474836479, a safe integer. Lean
// has no character for an unpaired surrogate, so lines that hold one are checked here against the reading
// parseLinuxStatPgrp made before the reader was proved.

/** The reading parseLinuxStatPgrp made before the reader was proved, with 0 for no group. */
function splitReading(stat: string): number {
  const close = stat.lastIndexOf(")");
  if (close < 0) return 0;
  const token = stat.slice(close + 1).trimStart().split(/\s+/, 3)[2];
  if (!token || !/^\d+$/.test(token)) return 0;
  const pgrp = Number(token);
  return Number.isInteger(pgrp) && pgrp >= 1 && pgrp <= 0x7fffffff ? pgrp : 0;
}

const units = Array.from({ length: 0x10000 }, (_, unit) => String.fromCharCode(unit));
const spaces = units.filter(unit => /\s/.test(unit));
const astral = ["\u{1F600}", "\u{10000}", "\u{10FFFF}", "\u{1D7CE}"];
const lone = ["\uD800", "\uDBFF", "\uDC00", "\uDFFF", "\uDC00\uD800"];
const pieces = [")", "(", "0", "1", "9", "00", "007", "2147483647", "2147483648", "4294967296", "99999999999999999999", "-1", "+1", "a", "S", "é", "\u0085", ...astral, ...lone, ...spaces];
const wellFormed = [...pieces.filter(piece => !lone.includes(piece)), ...astral];
const words = ["S", "R", "1", "0", "10", "007", "2147483647", "2147483648", "99", "x", "1)", "(2", "3 4", "", ...astral, ...lone];

/** A deterministic sequence of whole numbers below n, so a failure names a line that reproduces. */
function sequence(seed: number): (n: number) => number {
  let state = seed;
  return n => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
}

/** The line with each astral character written as the one code unit "x", where Node's and the proof's indexes agree. */
const oneUnitEach = (stat: string) => stat.replace(/[\u{10000}-\u{10FFFF}]/gu, "x");

test("the reader's white space is the 25 code units JavaScript's \\s, trimStart and split read as white space", () => {
  assert.equal(spaces.length, 25);
  for (const unit of units) {
    assert.equal(isStatSpace(unit), /\s/.test(unit), `U+${unit.charCodeAt(0).toString(16)}`);
    assert.equal(isStatSpace(unit), `${unit}x`.trimStart() === "x", `U+${unit.charCodeAt(0).toString(16)}`);
  }
  for (let point = 0x10000; point <= 0x10ffff; point++) {
    if (/\s/u.test(String.fromCodePoint(point))) assert.fail(`U+${point.toString(16)} is white space`);
  }
});

test("statGroupId reads named lines as the earlier reading did: U+0085, white space beyond ASCII, astral characters in each field, and the decimal boundaries", () => {
  assert.equal(isStatSpace("\u0085"), false);
  const lines: [string, number][] = [
    ["4 (x) S 1\u00855 0", 0],
    ["4 (x) S\u0085 1 5 0", 5],
    ["4 (x)\u00a0S\u20281\u30005\ufeff0", 5],
    ["4 (\u{1F600}) S 1 5 0", 5],
    ["4 (x) \u{1F600} 1 5 0", 5],
    ["4 (x) S\u{1F600} 1 5 0", 5],
    ["4 (x) S 1\u{1F600} 5 0", 5],
    ["4 (x) S 1 5\u{1F600} 0", 0],
    ["4 (x) S 1 \u{1F600}5 0", 0],
    ["4 (x) S 1 1 0", 1],
    ["4 (x) S 1 0 0", 0],
    ["4 (x) S 1 2147483647 0", 2147483647],
    ["4 (x) S 1 2147483648 0", 0],
    ["4 (x) S 1 02147483647 0", 2147483647],
    ["4 (x) S 1 00000000000000000000001 0", 1],
    ["4 (x) S 1 4294967295 0", 0],
    ["4 (x) S 1 4294967296 0", 0],
    ["4 (x) S 1 9007199254740993 0", 0],
    ["4 (x) S 1 1e3 0", 0],
    ["4 (x) S 1 0x10 0", 0],
    ["4 (x) S 1 +1 0", 0],
    ["4 (x) S 1 1.0 0", 0],
    ["4 (x) S 1 5x 0", 0],
    ["4 (x) S 1 \uff15 0", 0],
    ["4 (x) S 1 \u0663 0", 0],
  ];
  for (const [stat, group] of lines) {
    assert.equal(statGroupId(stat), group, JSON.stringify(stat));
    assert.equal(splitReading(stat), group, JSON.stringify(stat));
    assert.equal(statGroupOf(stat), group, JSON.stringify(stat));
  }
});

test("statGroupId reads the group as the earlier reading did, on random lines with astral characters, lone surrogates and every white space", () => {
  const next = sequence(7);
  for (let at = 0; at < 100_000; at++) {
    let stat = "";
    for (let length = next(12); length > 0; length--) stat += pieces[next(pieces.length)];
    const group = statGroupId(stat);
    assert.equal(group, splitReading(stat), JSON.stringify(stat));
    assert.equal(statGroupOf(stat), group, JSON.stringify(stat));
  }
});

test("statGroupId reads the group as the earlier reading did, on stat-shaped lines", () => {
  const next = sequence(11);
  const gap = () => {
    let text = "";
    for (let count = 1 + next(3); count > 0; count--) text += spaces[next(spaces.length)];
    return text;
  };
  let found = 0;
  for (let at = 0; at < 100_000; at++) {
    let name = "";
    for (let count = next(4); count > 0; count--) name += pieces[next(pieces.length)];
    const pick = () => words[next(words.length)];
    const stat = `${next(100)} (${name})${next(2) ? gap() : ""}${pick()}${gap()}${pick()}${gap()}${pick()}${next(2) ? gap() + pick() : ""}`;
    const group = statGroupId(stat);
    assert.equal(group, splitReading(stat), JSON.stringify(stat));
    assert.equal(statGroupOf(stat), group, JSON.stringify(stat));
    if (group !== 0) found++;
  }
  assert.ok(found > 1000);
});

test("an astral character counts as one character other than white space, as it does in the proof", () => {
  const next = sequence(13);
  for (let at = 0; at < 20_000; at++) {
    let stat = "";
    for (let length = next(12); length > 0; length--) stat += wellFormed[next(wellFormed.length)];
    assert.equal(statGroupId(stat), statGroupId(oneUnitEach(stat)), JSON.stringify(stat));
  }
  assert.equal(statGroupId("42 (\u{1F600}) S 10 99 0"), 99);
  assert.equal(statGroupId("42 (n) S 10 99\u{1F600} 0"), 0);
});

test("statGroupId reads million-character lines in a loop, not by recursion", () => {
  assert.equal(statGroupId(`1 (x) S 2 3 ${"x".repeat(1_000_000)}`), 3);
  assert.equal(statGroupId(`1 (x)${" ".repeat(1_000_000)}S 2 3`), 3);
  assert.equal(statGroupId(")".repeat(1_000_000)), 0);
  assert.equal(statGroupId(`1 (x) S 2 ${"0".repeat(1_000_000)}7 0`), 7);
  assert.equal(statGroupId(`1 (x) S 2 ${"9".repeat(1_000_000)} 0`), 0);
});
