import assert from "node:assert/strict";
import { test } from "node:test";

import { limitLine, maxSkip, nextPageSkip, validSkip } from "../src/tools/ast-grep-paging.ts";

test("the exported maximum is the largest skip the rule takes", () => {
  assert.equal(validSkip(maxSkip), true);
  assert.equal(validSkip(maxSkip + 1), false);
});

test("JavaScript numbers the proof treats as integers agree with it", () => {
  assert.equal(validSkip(4294967295.5), false, "a fraction above the maximum is above it");
  assert.equal(validSkip(-0.5), false);
  assert.equal(validSkip(0.5), true);
  assert.equal(validSkip(-0), true);
  assert.equal(validSkip(Number.NaN), false);
  assert.equal(validSkip(Number.POSITIVE_INFINITY), false);
  assert.equal(validSkip(Number.NEGATIVE_INFINITY), false);
  assert.equal(validSkip(1e300), false);
  assert.equal(validSkip(2 ** 53 + 1), false, "2^53 + 1 is 2^53 as a double, far above the maximum");
  assert.equal(validSkip(Number.MAX_SAFE_INTEGER), false);
  assert.equal(nextPageSkip(-0, 50, 55), 50);
  assert.equal(nextPageSkip(4294967195, 50, 4294967295), 4294967245);
  assert.equal(limitLine(-0, 50, 55), "Result limit reached: matches 1-50 of 55 shown. Page with skip: 50, or narrow paths.");
  assert.equal(limitLine(4294967195, 50, 4294967295), "Result limit reached: matches 4294967196-4294967245 of 4294967295 shown. Page with skip: 4294967245, or narrow paths.");
});

/** `count` seeded sample doubles, of each kind a caller can pass: whole and fractional, negative, at the maximum and past it, past 2^53, and NaN and ±Infinity. */
function doubles(count: number): number[] {
  let state = 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const edges = [0, -0, 0.5, -0.5, 1, maxSkip, maxSkip - 0.5, maxSkip + 0.5, maxSkip + 1, 2 ** 53 - 1, 2 ** 53, 2 ** 53 + 1, 1e300, -1e300, Number.MIN_VALUE, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const kinds = [
    () => Math.floor(next() * (maxSkip + 1)),
    () => next() * maxSkip,
    () => maxSkip + Math.floor(next() * 1000) - 500 + (next() < 0.5 ? 0 : 0.5),
    () => -Math.floor(next() * 1e6) - next(),
    () => 2 ** 53 * (1 + next()),
    () => 10 ** Math.floor(next() * 309),
  ];
  return [...edges, ...Array.from({ length: count - edges.length }, () => kinds[Math.floor(next() * kinds.length)]!())];
}

test("the skip rule's clauses hold on 3,000 sampled doubles: whole, fractional, negative, at and past the maximum, past 2^53, NaN and ±Infinity", () => {
  for (const value of doubles(3000)) {
    const result = validSkip(value);
    if (value > 4294967295) assert.equal(result, false, `${value} is above the maximum`);
    if (value < 0) assert.equal(result, false, `${value} is negative`);
    if (value >= 0 && value <= 4294967295) assert.equal(result, true, `${value} is in range`);
    if (Number.isNaN(value)) assert.equal(result, false, "NaN is no skip");
  }
});

test("on the sampled skips the boundary accepts, floored, the next skip and the limit line say what their clauses say, with plain-digit numbers", () => {
  const skips = doubles(3000).filter(value => Number.isFinite(value) && validSkip(value)).map(Math.floor);
  assert.ok(skips.length > 1000, "the run reaches many skips the boundary takes");
  for (const [index, skip] of skips.entries()) {
    // Made-up inputs to the helpers within u32 bounds, not pages the native search could return: up to 50 shown.
    const shown = index % 51;
    const total = Math.min(4294967295, skip + shown + (index % 7) * 1000);
    const next = nextPageSkip(skip, shown, total);
    assert.equal(next, skip + shown);
    const line = limitLine(skip, shown, total);
    assert.equal(line, `Result limit reached: matches ${skip + 1}-${skip + shown} of ${total} shown. Page with skip: ${skip + shown}, or narrow paths.`);
    // On these non-negative inputs, every number the line names is plain digits, as Lean writes a whole number.
    for (const number of line.match(/\d[\d.e+]*/g) ?? []) assert.match(number, /^\d+$/, line);
    assert.match(line, /^[\x20-\x7e]*$/, "the limit line is ASCII, the same in Lean's characters and Node's UTF-16 units");
  }
});
