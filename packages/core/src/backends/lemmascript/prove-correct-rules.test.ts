import { test } from "node:test";
import assert from "node:assert/strict";

import { spotDollarAfter, spotDotLiteral, spotInsideWord, spotLineEndSpace, spotLongerName, spotMarksInName, spotNoSpace, spotStated } from "./prove-correct-rules.ts";

test("spotStated", () => assert.equal(spotStated(), true));
test("spotLongerName", () => assert.equal(spotLongerName(), false));
test("spotDotLiteral", () => assert.equal(spotDotLiteral(), false));
test("spotDollarAfter", () => assert.equal(spotDollarAfter(), false));
test("spotMarksInName", () => assert.equal(spotMarksInName(), true));
test("spotLineEndSpace", () => assert.equal(spotLineEndSpace(), true));
test("spotNoSpace", () => assert.equal(spotNoSpace(), false));
test("spotInsideWord", () => assert.equal(spotInsideWord(), true));

// pdd_refute: stated_name_missed
//@ skip
//@ ensures \result === false
export function refuteStated(): boolean {
  return spotStated();
}

// pdd_refute: longer_name_taken
//@ skip
//@ ensures \result === true
export function refuteLongerName(): boolean {
  return spotLongerName();
}

// pdd_refute: dot_read_as_any_character
//@ skip
//@ ensures \result === true
export function refuteDotLiteral(): boolean {
  return spotDotLiteral();
}

// pdd_refute: dollar_ends_a_name
//@ skip
//@ ensures \result === true
export function refuteDollarAfter(): boolean {
  return spotDollarAfter();
}

// pdd_refute: no_space_needed
//@ skip
//@ ensures \result === true
export function refuteNoSpace(): boolean {
  return spotNoSpace();
}
