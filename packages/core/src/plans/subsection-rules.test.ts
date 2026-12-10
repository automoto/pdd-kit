import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotCapitalSpecFold,
  spotLeadingZero,
  spotLetterInDigits,
  spotModelsOfFold,
  spotNameOnTwoLines,
  spotNoDigits,
  spotNoPeriodAfterNumber,
  spotNoSpaceAfterPeriod,
  spotNumberedHeading,
  spotOfWithoutName,
  spotOtherHeading,
  spotSpecAfterModel,
  spotSpecAtName,
  spotSpecFold,
  spotSpecOfFold,
  spotSpecOfTwoLines,
  spotSpecOtherWord,
  spotSubsectionBackwards,
  spotSubsectionPlaces,
  spotSubsectionRepeated,
  spotSubsectionsInOrder,
  spotUnnumberedHeading,
  spotWrongNumber,
} from "./subsection-rules.ts";

// The spot functions sit in subsection-rules.ts, beside the readers their contracts name. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: number_keeps_its_period
//@ skip
//@ ensures \result === "2.|Pay"
export function refuteNumberKeepsPeriod(): string {
  return spotNumberedHeading();
}

// pdd_refute: number_read_without_space
//@ skip
//@ ensures \result === "2|Pay"
export function refuteNumberReadWithoutSpace(): string {
  return spotNoSpaceAfterPeriod();
}

// pdd_refute: leading_zero_refused
//@ skip
//@ ensures \result === false
export function refuteLeadingZeroRefused(): boolean {
  return spotLeadingZero();
}

// pdd_refute: subsection_backwards_accepted
//@ skip
//@ ensures \result === false
export function refuteSubsectionBackwardsAccepted(): boolean {
  return spotSubsectionBackwards();
}

// pdd_refute: subsection_repeated_accepted
//@ skip
//@ ensures \result === false
export function refuteSubsectionRepeatedAccepted(): boolean {
  return spotSubsectionRepeated();
}

// pdd_refute: models_of_fold_read_as_invariant
//@ skip
//@ ensures \result === "|2"
export function refuteModelsOfFoldInvariant(): string {
  return spotModelsOfFold();
}

// pdd_refute: of_without_name_read_as_spec
//@ skip
//@ ensures \result === "spec|0"
export function refuteOfWithoutNameSpec(): string {
  return spotOfWithoutName();
}

// pdd_refute: capital_spec_read_as_spec
//@ skip
//@ ensures \result === "spec"
export function refuteCapitalSpecFold(): string {
  return spotCapitalSpecFold();
}

test("spotNumberedHeading", () => assert.equal(spotNumberedHeading(), "2|Pay"));
test("spotUnnumberedHeading", () => assert.equal(spotUnnumberedHeading(), "|Pay"));
test("spotNoSpaceAfterPeriod", () => assert.equal(spotNoSpaceAfterPeriod(), "|2.Pay"));
test("spotLeadingZero", () => assert.equal(spotLeadingZero(), true));
test("spotWrongNumber", () => assert.equal(spotWrongNumber(), false));
test("spotNoDigits", () => assert.equal(spotNoDigits(), false));
test("spotSubsectionsInOrder", () => assert.equal(spotSubsectionsInOrder(), false));
test("spotSubsectionBackwards", () => assert.equal(spotSubsectionBackwards(), true));
test("spotSubsectionRepeated", () => assert.equal(spotSubsectionRepeated(), true));
test("spotOtherHeading", () => assert.equal(spotOtherHeading(), -1));
test("spotSpecFold", () => assert.equal(spotSpecFold(), "spec|0"));
test("spotModelsOfFold", () => assert.equal(spotModelsOfFold(), "model|1"));
test("spotOfWithoutName", () => assert.equal(spotOfWithoutName(), "|2"));
test("spotCapitalSpecFold", () => assert.equal(spotCapitalSpecFold(), ""));
test("spotNameOnTwoLines", () => assert.equal(spotNameOnTwoLines(), "|2. Pay\nnext"));
test("spotLetterInDigits", () => assert.equal(spotLetterInDigits(), false));
test("spotSubsectionPlaces", () => assert.equal(spotSubsectionPlaces(), "0,1,2"));
test("spotSpecAfterModel", () => assert.equal(spotSpecAfterModel(), true));
test("spotSpecOfFold", () => assert.equal(spotSpecOfFold(), "spec|0"));
test("spotSpecOtherWord", () => assert.equal(spotSpecOtherWord(), ""));
test("spotNoPeriodAfterNumber", () => assert.equal(spotNoPeriodAfterNumber(), "|1  Cart"));
test("spotSpecAtName", () => assert.equal(spotSpecAtName(), ""));
test("spotSpecOfTwoLines", () => assert.equal(spotSpecOfTwoLines(), ""));
