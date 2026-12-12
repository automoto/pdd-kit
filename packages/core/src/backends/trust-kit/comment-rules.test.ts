import { test } from "node:test";
import assert from "node:assert/strict";

import { spotCodeSpanFits, spotCodeSpanWhole, spotFits, spotFromStart, spotLongWord, spotNextWordWouldNotFit } from "./comment-rules.ts";

test("spotFits", () => assert.equal(spotFits(), 5));
test("spotNextWordWouldNotFit", () => assert.equal(spotNextWordWouldNotFit(), 100));
test("spotLongWord", () => assert.equal(spotLongWord(), 130));
test("spotCodeSpanWhole", () => assert.equal(spotCodeSpanWhole(), 112));
test("spotCodeSpanFits", () => assert.equal(spotCodeSpanFits(), 116));
test("spotFromStart", () => assert.equal(spotFromStart(), 3));

// pdd_refute: fitting_line_broken
//@ skip
//@ ensures \result === 3
export function refuteFits(): number {
  return spotFits();
}

// pdd_refute: line_runs_past_120
//@ skip
//@ ensures \result === 123
export function refuteNextWordWouldNotFit(): number {
  return spotNextWordWouldNotFit();
}

// pdd_refute: long_word_split
//@ skip
//@ ensures \result === 117
export function refuteLongWord(): number {
  return spotLongWord();
}

// pdd_refute: code_span_split
//@ skip
//@ ensures \result === 115
export function refuteCodeSpanWhole(): number {
  return spotCodeSpanWhole();
}
