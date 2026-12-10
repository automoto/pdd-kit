import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotCamelDigit,
  spotCamelDoneWith,
  spotCamelDoubleUnderscore,
  spotCamelPlain,
  spotCamelTrailing,
  spotCamelUnderscoreDash,
  spotExprAfterCapital,
  spotExprAlone,
  spotExprArray,
  spotExprGeneric,
  spotExprLonger,
  spotExprSuffix,
  spotKeptContract,
  spotKeptDoneWith,
  spotKeptPlural,
} from "./annotation-rules.ts";

// Each spot function is proved in annotation-rules.proof.lean; these run the same calls in Node, so both readings agree.

test("spotCamelDoneWith", () => assert.equal(spotCamelDoneWith(), "doneWith"));
test("spotCamelPlain", () => assert.equal(spotCamelPlain(), "requires"));
test("spotCamelTrailing", () => assert.equal(spotCamelTrailing(), "a_"));
test("spotCamelDoubleUnderscore", () => assert.equal(spotCamelDoubleUnderscore(), "a_b"));
test("spotCamelUnderscoreDash", () => assert.equal(spotCamelUnderscoreDash(), "a_-b"));
test("spotCamelDigit", () => assert.equal(spotCamelDigit(), "x1"));
test("spotExprAlone", () => assert.equal(spotExprAlone(), true));
test("spotExprArray", () => assert.equal(spotExprArray(), true));
test("spotExprGeneric", () => assert.equal(spotExprGeneric(), true));
test("spotExprLonger", () => assert.equal(spotExprLonger(), false));
test("spotExprSuffix", () => assert.equal(spotExprSuffix(), false));
test("spotExprAfterCapital", () => assert.equal(spotExprAfterCapital(), false));
test("spotKeptDoneWith", () => assert.equal(spotKeptDoneWith(), true));
test("spotKeptPlural", () => assert.equal(spotKeptPlural(), true));
test("spotKeptContract", () => assert.equal(spotKeptContract(), false));

// The refuted spots: each claims the wrong answer to a spot above and must not prove once its //@ skip is removed.

// pdd_refute: underscore_kept
//@ skip
//@ ensures \result === "done_with"
export function refuteCamelDoneWith(): string {
  return spotCamelDoneWith();
}

// pdd_refute: longer_type_counted
//@ skip
//@ ensures \result === true
export function refuteExprLonger(): boolean {
  return spotExprLonger();
}

// pdd_refute: prose_read_as_code
//@ skip
//@ ensures \result === true
export function refuteKeptContract(): boolean {
  return spotKeptContract();
}

// pdd_refute: plural_missed
//@ skip
//@ ensures \result === false
export function refuteKeptPlural(): boolean {
  return spotKeptPlural();
}

// pdd_refute: underscore_before_dash_dropped
//@ skip
//@ ensures \result === "a-b"
export function refuteCamelUnderscoreDash(): string {
  return spotCamelUnderscoreDash();
}

// pdd_refute: generic_expr_missed
//@ skip
//@ ensures \result === false
export function refuteExprGeneric(): boolean {
  return spotExprGeneric();
}

// pdd_refute: capital_glued_expr_counted
//@ skip
//@ ensures \result === true
export function refuteExprAfterCapital(): boolean {
  return spotExprAfterCapital();
}
