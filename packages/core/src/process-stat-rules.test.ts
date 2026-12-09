import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotDigitsThenLetter,
  spotEmptyGroup,
  spotLargestGroup,
  spotLeadingZeros,
  spotNameWithParenthesis,
  spotNoParenthesis,
  spotPlainLine,
  spotShortLine,
  spotSignedGroup,
  spotTabSeparator,
  spotWrappingGroup,
  spotZeroGroup,
} from "./process-stat-rules.ts";

// The spot functions sit in process-stat-rules.ts, beside the helper statGroupId's contract names: lsc 0.6.6 writes an
// imported function's contract into this module with that helper unqualified and without its module, so it can't build
// here. Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: group_counted_after_first_parenthesis
//@ skip
//@ ensures \result === 10
export function refuteNameWithParenthesis(): number {
  return spotNameWithParenthesis();
}

// pdd_refute: tab_not_a_separator
//@ skip
//@ ensures \result === 0
export function refuteTabSeparator(): number {
  return spotTabSeparator();
}

// pdd_refute: wrapping_group_accepted
//@ skip
//@ ensures \result === 2147483648
export function refuteWrappingGroup(): number {
  return spotWrappingGroup();
}

// pdd_refute: parent_taken_as_group
//@ skip
//@ ensures \result === 1
export function refuteShortLine(): number {
  return spotShortLine();
}

// pdd_refute: signed_group_read_as_its_digits
//@ skip
//@ ensures \result === 5
export function refuteSignedGroup(): number {
  return spotSignedGroup();
}

// pdd_refute: digits_then_letter_read_as_its_digits
//@ skip
//@ ensures \result === 5
export function refuteDigitsThenLetter(): number {
  return spotDigitsThenLetter();
}

// pdd_refute: largest_group_refused
//@ skip
//@ ensures \result === 0
export function refuteLargestGroup(): number {
  return spotLargestGroup();
}

test("spotPlainLine", () => assert.equal(spotPlainLine(), 5));
test("spotNameWithParenthesis", () => assert.equal(spotNameWithParenthesis(), 99));
test("spotTabSeparator", () => assert.equal(spotTabSeparator(), 6));
test("spotLeadingZeros", () => assert.equal(spotLeadingZeros(), 7));
test("spotDigitsThenLetter", () => assert.equal(spotDigitsThenLetter(), 0));
test("spotLargestGroup", () => assert.equal(spotLargestGroup(), 2147483647));
test("spotWrappingGroup", () => assert.equal(spotWrappingGroup(), 0));
test("spotZeroGroup", () => assert.equal(spotZeroGroup(), 0));
test("spotSignedGroup", () => assert.equal(spotSignedGroup(), 0));
test("spotShortLine", () => assert.equal(spotShortLine(), 0));
test("spotEmptyGroup", () => assert.equal(spotEmptyGroup(), 0));
test("spotNoParenthesis", () => assert.equal(spotNoParenthesis(), 0));
