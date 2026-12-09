import { test } from "node:test";
import assert from "node:assert/strict";
import { nextPageSkip, validSkip } from "./ast-grep-paging.ts";

// pdd_spot: the largest u32 is a skip the rule takes.
//@ ensures \result === true
export function spotTakesLargestSkip(): boolean {
  return validSkip(4294967295);
}
test("spotTakesLargestSkip", () => assert.equal(spotTakesLargestSkip(), true));

// pdd_spot: zero, the first page, is a skip the rule takes.
//@ ensures \result === true
export function spotTakesZeroSkip(): boolean {
  return validSkip(0);
}
test("spotTakesZeroSkip", () => assert.equal(spotTakesZeroSkip(), true));

// pdd_spot: one past the largest u32, which the native offset would wrap to 0, is refused.
//@ ensures \result === false
export function spotRefusesWrappingSkip(): boolean {
  return validSkip(4294967296);
}
test("spotRefusesWrappingSkip", () => assert.equal(spotRefusesWrappingSkip(), false));

// pdd_spot: a negative skip is refused.
//@ ensures \result === false
export function spotRefusesNegativeSkip(): boolean {
  return validSkip(0 - 1);
}
test("spotRefusesNegativeSkip", () => assert.equal(spotRefusesNegativeSkip(), false));

// pdd_spot: the first page of 50 matches names skip 50 for the second.
//@ ensures \result === 50
export function spotFirstPageNamesSecond(): number {
  return nextPageSkip(0, 50, 155);
}
test("spotFirstPageNamesSecond", () => assert.equal(spotFirstPageNamesSecond(), 50));

// pdd_spot: the second page of 50 matches names skip 100 for the third.
//@ ensures \result === 100
export function spotSecondPageNamesThird(): number {
  return nextPageSkip(50, 50, 155);
}
test("spotSecondPageNamesThird", () => assert.equal(spotSecondPageNamesThird(), 100));

// pdd_refute: wrapping_skip_is_taken
//@ skip
//@ ensures \result === true
export function refuteWrappingSkipIsTaken(): boolean {
  return validSkip(4294967296);
}

// pdd_refute: zero_skip_is_refused
//@ skip
//@ ensures \result === false
export function refuteZeroSkipIsRefused(): boolean {
  return validSkip(0);
}

// pdd_refute: next_skip_is_the_matches_shown_alone
//@ skip
//@ ensures \result === 50
export function refuteNextSkipIsTheMatchesShownAlone(): number {
  return nextPageSkip(50, 50, 155);
}

// pdd_refute: next_skip_passes_one_match
//@ skip
//@ ensures \result === 101
export function refuteNextSkipPassesOneMatch(): number {
  return nextPageSkip(50, 50, 155);
}

// pdd_refute: next_skip_repeats_the_last_match
//@ skip
//@ ensures \result === 99
export function refuteNextSkipRepeatsTheLastMatch(): number {
  return nextPageSkip(50, 50, 155);
}
