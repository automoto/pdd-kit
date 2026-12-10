import { test } from "node:test";
import assert from "node:assert/strict";

import {
  type FunctionResult,
  spotAllSucceeded,
  spotBlockComment,
  spotBraceInString,
  spotEscapedQuote,
  spotFailedOnceFails,
  spotJsonLines,
  spotNoFunctions,
  spotNoJsonLines,
  spotNothingChecked,
  spotOpeningItems,
  spotOuterDocStops,
  spotReportLines,
  spotStrayClose,
  spotTwoObjects,
  spotUnclosed,
  spotUnclosedAttribute,
} from "./verus-result-rules.ts";

// The spot functions sit in verus-result-rules.ts, beside the readers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those readers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: brace_in_string_closes_object
//@ skip
//@ ensures \result === ["{\"x\":\"}"]
export function refuteBraceInString(): string[] {
  return spotBraceInString();
}

// pdd_refute: escaped_quote_ends_string
//@ skip
//@ ensures \result.length === 0
export function refuteEscapedQuote(): string[] {
  return spotEscapedQuote();
}

// pdd_refute: unclosed_object_taken
//@ skip
//@ ensures \result.length === 1
export function refuteUnclosed(): string[] {
  return spotUnclosed();
}

// pdd_refute: function_failed_once_verified
//@ skip
//@ ensures \result[0].verified === true
export function refuteFailedOnceFails(): FunctionResult[] {
  return spotFailedOnceFails();
}

// pdd_refute: function_never_listed_verified
//@ skip
//@ ensures \result.length === 1
export function refuteNoFunctions(): FunctionResult[] {
  return spotNoFunctions();
}

// pdd_refute: no_results_reported_as_success
//@ skip
//@ ensures \result.length === 0
export function refuteNothingChecked(): string[] {
  return spotNothingChecked();
}

// pdd_refute: failed_function_printed_verified
//@ skip
//@ ensures \result === ["result 1: h", "  verified f", "  verified g"]
export function refuteReportLines(): string[] {
  return spotReportLines();
}

// pdd_refute: indented_line_read_as_diagnostic
//@ skip
//@ ensures \result === ["{x}", " {y}", "{z}"]
export function refuteJsonLines(): string[] {
  return spotJsonLines();
}

// pdd_refute: code_line_ends_nothing
//@ skip
//@ ensures \result === [true, false, false, true, true, false, true]
export function refuteOpeningItems(): boolean[] {
  return spotOpeningItems();
}

// pdd_refute: outer_doc_comment_moved
//@ skip
//@ ensures \result.length === 2
export function refuteOuterDocStops(): boolean[] {
  return spotOuterDocStops();
}

test("spotTwoObjects", () => assert.deepEqual(spotTwoObjects(), ["{\"x\":1}", "{\"y\":{}}"]));
test("spotBraceInString", () => assert.deepEqual(spotBraceInString(), ["{\"x\":\"}\"}"]));
test("spotEscapedQuote", () => assert.deepEqual(spotEscapedQuote(), ["{\"x\":\"\\\"}\"}"]));
test("spotUnclosed", () => assert.deepEqual(spotUnclosed(), []));
test("spotStrayClose", () => assert.deepEqual(spotStrayClose(), ["{}"]));
test("spotFailedOnceFails", () => assert.deepEqual(spotFailedOnceFails(), [{ name: "f", verified: false }]));
test("spotAllSucceeded", () => assert.deepEqual(spotAllSucceeded(), [{ name: "g", verified: true }]));
test("spotNoFunctions", () => assert.deepEqual(spotNoFunctions(), []));
test("spotNothingChecked", () => assert.equal(spotNothingChecked().length, 1));
test("spotReportLines", () => assert.deepEqual(spotReportLines(), ["result 1: h", "  FAILED   f", "  verified g"]));
test("spotJsonLines", () => assert.deepEqual(spotJsonLines(), ["{x}", "{z}"]));
test("spotNoJsonLines", () => assert.deepEqual(spotNoJsonLines(), []));
test("spotOpeningItems", () => assert.deepEqual(spotOpeningItems(), [true, false, false, true, true]));
test("spotBlockComment", () => assert.deepEqual(spotBlockComment(), [true, true]));
test("spotOuterDocStops", () => assert.deepEqual(spotOuterDocStops(), []));
test("spotUnclosedAttribute", () => assert.deepEqual(spotUnclosedAttribute(), [true, true]));
