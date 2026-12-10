import assert from "node:assert/strict";
import { test } from "node:test";

import {
  configGaps,
  spotDeadlockOff,
  spotDeadlockWithoutValue,
  spotExpressionIsNoName,
  spotInvariantRead,
  spotKeywordEndsList,
  spotKeywordIsNoValue,
  spotLineEndsAtOnce,
  spotLastDeadlockWins,
  spotNames,
  spotPropertyAndSymmetry,
  type ConfigReading,
} from "./tlc-config-rules.ts";

// pdd_spot: a configuration with no invariant, no property and deadlock checking off checks nothing, and has no symmetry gap.
//@ ensures \result.includes("checks-nothing") && !\result.includes("liveness-under-symmetry")
export function spotChecksNothing(): string[] {
  return configGaps(false, false, false, false);
}
test("spotChecksNothing", () => assert.deepEqual(spotChecksNothing(), ["checks-nothing"]));

// pdd_spot: a property checked under symmetry is a gap, and the configuration checks something.
//@ ensures \result.includes("liveness-under-symmetry") && !\result.includes("checks-nothing")
export function spotPropertyUnderSymmetry(): string[] {
  return configGaps(false, true, true, true);
}
test("spotPropertyUnderSymmetry", () => assert.deepEqual(spotPropertyUnderSymmetry(), ["liveness-under-symmetry"]));

// pdd_spot: symmetry with invariants and no property is no gap.
//@ ensures \result.length === 0
export function spotSymmetryWithoutProperty(): string[] {
  return configGaps(true, false, true, false);
}
test("spotSymmetryWithoutProperty", () => assert.deepEqual(spotSymmetryWithoutProperty(), []));

// pdd_spot: invariants, properties and deadlock checking with no symmetry is no gap, and no other gap is named.
//@ ensures \result.length === 0
export function spotNoStrayGap(): string[] {
  return configGaps(true, true, false, true);
}
test("spotNoStrayGap", () => assert.deepEqual(spotNoStrayGap(), []));

test("spotLineEndsAtOnce", () => assert.equal(spotLineEndsAtOnce(), true));

// The reader's examples sit in tlc-config-rules.ts, beside the helpers its contracts name; node runs them here.
test("spotInvariantRead", () => assert.deepEqual(spotInvariantRead(), { constraints: [], invariants: ["Safe"], properties: [], hasSymmetry: false, symmetry: "", checkDeadlock: true }));
test("spotPropertyAndSymmetry", () => assert.deepEqual(spotPropertyAndSymmetry(), { constraints: [], invariants: [], properties: ["Live"], hasSymmetry: true, symmetry: "Perms", checkDeadlock: true }));
test("spotDeadlockOff", () => assert.deepEqual(spotDeadlockOff(), { constraints: [], invariants: [], properties: [], hasSymmetry: false, symmetry: "", checkDeadlock: false }));
test("spotLastDeadlockWins", () => assert.equal(spotLastDeadlockWins().checkDeadlock, true));
test("spotDeadlockWithoutValue", () => assert.equal(spotDeadlockWithoutValue().checkDeadlock, false));
test("spotKeywordEndsList", () => assert.deepEqual(spotKeywordEndsList(), { constraints: [], invariants: [], properties: ["Live"], hasSymmetry: false, symmetry: "", checkDeadlock: true }));
test("spotKeywordIsNoValue", () => assert.deepEqual(spotKeywordIsNoValue(), { constraints: [], invariants: [], properties: ["Live"], hasSymmetry: false, symmetry: "", checkDeadlock: true }));
test("spotNames", () => assert.equal(spotNames(), true));
test("spotExpressionIsNoName", () => assert.equal(spotExpressionIsNoName(), false));

// Each refuted example claims a wrong answer and must not prove. Those on the reader claim it from an example's proved
// contract, since the reader's own contract can't be written into this module.

// pdd_refute: symmetry_without_property_is_a_gap
//@ skip
//@ ensures \result.includes("liveness-under-symmetry")
export function refuteSymmetryAloneIsGap(): string[] {
  return configGaps(true, false, true, true);
}

// pdd_refute: a_gap_outside_the_two_is_named
//@ skip
//@ ensures \result.includes("stray")
export function refuteStrayGap(): string[] {
  return configGaps(false, true, true, false);
}

// pdd_refute: a_line_ends_at_its_second_line_feed
//@ skip
//@ ensures \result === false
export function refuteLineEndsLater(): boolean {
  return spotLineEndsAtOnce();
}

// pdd_refute: checking_deadlock_checks_nothing
//@ skip
//@ ensures \result.includes("checks-nothing")
export function refuteDeadlockChecksNothing(): string[] {
  return configGaps(false, false, false, true);
}

// pdd_refute: a_keyword_is_symmetrys_value
//@ skip
//@ ensures \result.hasSymmetry
export function refuteKeywordAsSymmetry(): ConfigReading {
  return spotKeywordIsNoValue();
}

// pdd_refute: the_first_check_deadlock_wins
//@ skip
//@ ensures !\result.checkDeadlock
export function refuteFirstDeadlockWins(): ConfigReading {
  return spotLastDeadlockWins();
}

// pdd_refute: an_invariant_list_runs_past_a_keyword
//@ skip
//@ ensures \result.invariants.length > 0
export function refuteListPastKeyword(): ConfigReading {
  return spotKeywordEndsList();
}

// pdd_refute: an_expression_is_an_operator_name
//@ skip
//@ ensures \result === true
export function refuteExpressionIsName(): boolean {
  return spotExpressionIsNoName();
}
