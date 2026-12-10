import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAnnotationAfterCode,
  spotAnnotationDigitStart,
  spotAnnotationHyphen,
  spotAnnotationSkip,
  spotEscapeBraces,
  spotEscapeEmptyBraces,
  spotEscapeFour,
  spotEscapeShort,
  spotHidden,
  spotHiddenNone,
  spotImportEffect,
  spotImportGlued,
  spotImportNamed,
  spotMutableArray,
  spotMutableIndented,
  spotMutableNewer,
  spotMutableNumber,
  spotMutableTyped,
  spotMutableVarObject,
  spotNegativeAt,
  spotNegativeBracket,
  spotNegativeNone,
  spotNegativeSlice,
  spotNegativeSplice,
  spotPatchCompare,
  spotPatchFloor,
  spotPatchPrototype,
  spotShadowAfterCapital,
  spotShadowGlued,
  spotShadowLonger,
  spotShadowMath,
  spotShadowNoSpace,
} from "./ts-marker-rules.ts";

// Each spot function is proved in ts-marker-rules.proof.lean; these run the same calls in Node, so both readings agree.

test("spotAnnotationSkip", () => assert.equal(spotAnnotationSkip(), "skip"));
test("spotAnnotationHyphen", () => assert.equal(spotAnnotationHyphen(), "done_with-x"));
test("spotAnnotationDigitStart", () => assert.equal(spotAnnotationDigitStart(), ""));
test("spotAnnotationAfterCode", () => assert.equal(spotAnnotationAfterCode(), ""));
test("spotShadowMath", () => assert.equal(spotShadowMath(), true));
test("spotShadowLonger", () => assert.equal(spotShadowLonger(), false));
test("spotShadowAfterCapital", () => assert.equal(spotShadowAfterCapital(), false));
test("spotShadowGlued", () => assert.equal(spotShadowGlued(), false));
test("spotShadowNoSpace", () => assert.equal(spotShadowNoSpace(), false));
test("spotPatchFloor", () => assert.equal(spotPatchFloor(), true));
test("spotPatchCompare", () => assert.equal(spotPatchCompare(), false));
test("spotPatchPrototype", () => assert.equal(spotPatchPrototype(), true));
test("spotImportEffect", () => assert.equal(spotImportEffect(), true));
test("spotImportNamed", () => assert.equal(spotImportNamed(), false));
test("spotImportGlued", () => assert.equal(spotImportGlued(), false));
test("spotMutableArray", () => assert.equal(spotMutableArray(), true));
test("spotMutableTyped", () => assert.equal(spotMutableTyped(), true));
test("spotMutableVarObject", () => assert.equal(spotMutableVarObject(), true));
test("spotMutableNumber", () => assert.equal(spotMutableNumber(), false));
test("spotMutableIndented", () => assert.equal(spotMutableIndented(), false));
test("spotMutableNewer", () => assert.equal(spotMutableNewer(), false));
test("spotNegativeSlice", () => assert.equal(spotNegativeSlice(), true));
test("spotNegativeBracket", () => assert.equal(spotNegativeBracket(), true));
test("spotNegativeSplice", () => assert.equal(spotNegativeSplice(), true));
test("spotNegativeAt", () => assert.equal(spotNegativeAt(), true));
test("spotNegativeNone", () => assert.equal(spotNegativeNone(), false));
test("spotEscapeFour", () => assert.equal(spotEscapeFour(), true));
test("spotEscapeBraces", () => assert.equal(spotEscapeBraces(), true));
test("spotEscapeShort", () => assert.equal(spotEscapeShort(), false));
test("spotEscapeEmptyBraces", () => assert.equal(spotEscapeEmptyBraces(), false));
test("spotHidden", () => assert.equal(spotHidden(), true));
test("spotHiddenNone", () => assert.equal(spotHiddenNone(), false));

// The refuted spots: each claims the wrong answer to a spot above and must not prove once its //@ skip is removed.

// pdd_refute: annotation_after_code_read
//@ skip
//@ ensures \result === "skip"
export function refuteAnnotationAfterCode(): string {
  return spotAnnotationAfterCode();
}

// pdd_refute: longer_name_shadows
//@ skip
//@ ensures \result === true
export function refuteShadowLonger(): boolean {
  return spotShadowLonger();
}

// pdd_refute: comparison_patches
//@ skip
//@ ensures \result === true
export function refutePatchCompare(): boolean {
  return spotPatchCompare();
}

// pdd_refute: glued_import_counted
//@ skip
//@ ensures \result === true
export function refuteImportGlued(): boolean {
  return spotImportGlued();
}

// pdd_refute: indented_declaration_counted
//@ skip
//@ ensures \result === true
export function refuteMutableIndented(): boolean {
  return spotMutableIndented();
}

// pdd_refute: positive_index_counted
//@ skip
//@ ensures \result === true
export function refuteNegativeNone(): boolean {
  return spotNegativeNone();
}

// pdd_refute: short_escape_counted
//@ skip
//@ ensures \result === true
export function refuteEscapeShort(): boolean {
  return spotEscapeShort();
}

// pdd_refute: hidden_character_missed
//@ skip
//@ ensures \result === false
export function refuteHidden(): boolean {
  return spotHidden();
}

// pdd_refute: capital_glued_keyword_shadows
//@ skip
//@ ensures \result === true
export function refuteShadowAfterCapital(): boolean {
  return spotShadowAfterCapital();
}
