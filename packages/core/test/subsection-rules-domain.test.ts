import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { entrypointSubsections } from "../src/plans/plan-shape.ts";
import { foldKind, numberIs, numberedTitle, subsectionOrder } from "../src/plans/subsection-rules.ts";

// The subsection rules as Node runs them, on values the proofs read another way. Node counts a heading in UTF-16 code
// units, so an astral character takes two and a lone surrogate is one; the digits, the name and the kind the rules read
// must still be the ones the regular expressions they replaced gave. An entrypoint's place counts from 1.

/** A generator of the same values on every run. */
function generator(seed: number) {
  return (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * below);
  };
}

test("a heading's number and name are the ones ^(\\d+)\\.\\s+(.*)$ read, astral characters and lone surrogates included", () => {
  const pieces = ["1", "2", "0", "12", ".", " ", "\t", "\u00a0", "\u2028", "\u2029", "\n", "\r", "\ufeff", "x", "Pay", "😀", "\uD83D",
    "\uDE00", "é", "١"];
  const next = generator(41);
  for (let round = 0; round < 20000; round++) {
    const title = Array.from({ length: next(7) }, () => pieces[next(pieces.length)]!).join("");
    const match = /^(\d+)\.\s+(.*)$/.exec(title);
    assert.deepEqual(numberedTitle(title), { digits: match?.[1] ?? "", name: match ? match[2]! : title }, JSON.stringify(title));
  }
});

test("digits number a place exactly when Number reads them as it, long and zero-padded ones included", () => {
  const next = generator(7);
  for (let round = 0; round < 20000; round++) {
    const digits = Array.from({ length: next(6) }, () => "0123456789"[next(10)]!).join("");
    const place = 1 + next(120);
    assert.equal(numberIs(digits, place), Number(digits) === place, JSON.stringify({ digits, place }));
  }
  // Digits past 2^53 never come back down to a place, nor do 400 of them, which Number reads as Infinity.
  assert.equal(numberIs("9007199254740993", 1), false);
  assert.equal(numberIs("9".repeat(400), 3), false);
  assert.equal(numberIs("0".repeat(400) + "3", 3), true);
  assert.equal(numberIs("2a", 2), false);
});

test("a fold's kind is the one ^Formal (spec|model)s?(?:\\s+of\\s+\\S.*)?$ read, astral characters and lone surrogates included", () => {
  const openings = ["Formal spec", "Formal model", "Formal Spec", "Formal specs", "Formal models", "Formal", "formal spec", ""];
  const pieces = [" ", "of", "s", "\u00a0", "\u2028", "\n", "x", "Cart", "😀", "\uD83D", "\uDE00", "\t"];
  const next = generator(13);
  for (let round = 0; round < 20000; round++) {
    const title = openings[next(openings.length)]! + Array.from({ length: next(6) }, () => pieces[next(pieces.length)]!).join("");
    const match = /^Formal (spec|model)s?(?:\s+of\s+\S.*)?$/.exec(title);
    assert.equal(foldKind(title), match?.[1] ?? "", JSON.stringify(title));
  }
});

test("each subsection's place is its place in the plan's order", () => {
  entrypointSubsections.forEach((title, place) => assert.equal(subsectionOrder(title), place));
});
