import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotBlank, spotBraceIsIssue, spotDischarged, spotErrorWithoutNumber, spotFifteenDigits, spotIndentedBrace, spotLeadingZero, spotNoSpaceNoCount,
  spotOneError, spotOneInPluralForm, spotReport, spotReportAllRead, spotSixteenDigits, spotSplitEmpty, spotSplitTwoReturns, spotSplitWindows,
  spotThreeErrors, spotUnnumberedWarning, spotVerifiedInterface, spotVerifiedModule, spotVerifiedWithoutName, spotVerifiedWithTiming,
  spotZeroInPluralForm,
} from "./fstar-rules.ts";

// The spot functions sit in fstar-rules.ts, beside the rules their contracts name. Each refuted spot below claims a wrong
// answer from a spot function's proved contract, and must not prove.

// pdd_refute: last_return_dropped
//@ skip
//@ ensures \result === ["a", "b", "", "c"]
export function refuteLastReturnDropped(): string[] {
  return spotSplitWindows();
}

// pdd_refute: every_return_dropped
//@ skip
//@ ensures \result === ["x", "y"]
export function refuteEveryReturnDropped(): string[] {
  return spotSplitTwoReturns();
}

// pdd_refute: name_cut_at_space
//@ skip
//@ ensures \result === "verified"
export function refuteNameCutAtSpace(): string {
  return spotVerifiedWithTiming();
}

// pdd_refute: one_in_plural_form_read
//@ skip
//@ ensures \result === "errors"
export function refuteOneInPluralForm(): string {
  return spotOneInPluralForm();
}

// pdd_refute: sixteen_digits_read
//@ skip
//@ ensures \result === "errors"
export function refuteSixteenDigits(): string {
  return spotSixteenDigits();
}

// pdd_refute: indented_brace_checked
//@ skip
//@ ensures \result === "issue"
export function refuteIndentedBrace(): string {
  return spotIndentedBrace();
}

// pdd_refute: unnumbered_warning_written
//@ skip
//@ ensures \result === "ASSUMPTION reported (335) M.fst:3: x"
export function refuteUnnumberedWarning(): string {
  return spotUnnumberedWarning();
}

test("spotSplitWindows", () => assert.deepEqual(spotSplitWindows(), ["a", "b", "", "c\r"]));
test("spotSplitTwoReturns", () => assert.deepEqual(spotSplitTwoReturns(), ["x\r", "y"]));
test("spotSplitEmpty", () => assert.deepEqual(spotSplitEmpty(), [""]));
test("spotVerifiedModule", () => assert.deepEqual(spotVerifiedModule(), { kind: "verified", name: "Func_pay", iface: false, count: 0 }));
test("spotVerifiedInterface", () => assert.deepEqual(spotVerifiedInterface(), { kind: "verified", name: "Func_pay", iface: true, count: 0 }));
test("spotVerifiedWithoutName", () => assert.equal(spotVerifiedWithoutName(), "unread"));
test("spotVerifiedWithTiming", () => assert.equal(spotVerifiedWithTiming(), "unread"));
test("spotOneError", () => assert.deepEqual(spotOneError(), { kind: "errors", name: "", iface: false, count: 1 }));
test("spotThreeErrors", () => assert.deepEqual(spotThreeErrors(), { kind: "errors", name: "", iface: false, count: 3 }));
test("spotFifteenDigits", () => assert.deepEqual(spotFifteenDigits(), { kind: "errors", name: "", iface: false, count: 123456789012345 }));
test("spotSixteenDigits", () => assert.equal(spotSixteenDigits(), "unread"));
test("spotLeadingZero", () => assert.equal(spotLeadingZero(), "unread"));
test("spotOneInPluralForm", () => assert.equal(spotOneInPluralForm(), "unread"));
test("spotZeroInPluralForm", () => assert.equal(spotZeroInPluralForm(), "unread"));
test("spotNoSpaceNoCount", () => assert.equal(spotNoSpaceNoCount(), false));
test("spotDischarged", () => assert.deepEqual(spotDischarged(), { kind: "errors", name: "", iface: false, count: 0 }));
test("spotBraceIsIssue", () => assert.equal(spotBraceIsIssue(), "issue"));
test("spotIndentedBrace", () => assert.equal(spotIndentedBrace(), "unread"));
test("spotBlank", () => assert.equal(spotBlank(), "blank"));
test("spotErrorWithoutNumber", () => assert.equal(spotErrorWithoutNumber(), "ERROR -1 ?:0: Assertion failed"));
test("spotUnnumberedWarning", () => assert.equal(spotUnnumberedWarning(), ""));
test("spotReport", () => assert.deepEqual(spotReport(), [
  "F* says: Verified module: M",
  "ERROR 19 M.fst:5: Assertion failed",
  "ASSUMPTION reported (335) M.fst:3: assume",
  "ADMITTED GOAL reported (296) M.fst:7: tadmit",
  "2 line(s) F* printed that pdd-kit can't read; read the raw output",
]));
test("spotReportAllRead", () => assert.deepEqual(spotReportAllRead(), ["F* says: Verified i'face (or impl+i'face): M"]));
