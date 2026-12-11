import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotEmptyFileFitsAFullPart,
  spotExactFitSharesAPart,
  spotFileAtTheBudgetFits,
  spotLargeLicenseNotTooLarge,
  spotLicenseOutsideTheBudget,
  spotNextPartFillsFromTheFile,
  spotNoFiles,
  spotOnlyTheLicensesFolderRides,
  spotRidersOnly,
  spotThirdFileStartsAPart,
  spotTooLargeFileFound,
} from "./part-rules.ts";

// Each refuted spot below claims that a spot function's check fails, against its proved contract, and must not prove:
// the parts, the budget or the refusal its name says is the wrong answer.

// pdd_refute: exact_fit_opens_a_part
//@ skip
//@ ensures \result === false
export function refuteExactFitOpensAPart(): boolean {
  return spotExactFitSharesAPart();
}

// pdd_refute: third_file_stays
//@ skip
//@ ensures \result === false
export function refuteThirdFileStays(): boolean {
  return spotThirdFileStartsAPart();
}

// pdd_refute: next_part_starts_empty
//@ skip
//@ ensures \result === false
export function refuteNextPartStartsEmpty(): boolean {
  return spotNextPartFillsFromTheFile();
}

// pdd_refute: license_counted
//@ skip
//@ ensures \result === false
export function refuteLicenseCounted(): boolean {
  return spotLicenseOutsideTheBudget();
}

// pdd_refute: large_license_too_large
//@ skip
//@ ensures \result === false
export function refuteLargeLicenseTooLarge(): boolean {
  return spotLargeLicenseNotTooLarge();
}

// pdd_refute: file_at_the_budget_too_large
//@ skip
//@ ensures \result === false
export function refuteFileAtTheBudgetTooLarge(): boolean {
  return spotFileAtTheBudgetFits();
}

// pdd_refute: riders_own_part
//@ skip
//@ ensures \result === false
export function refuteRidersOwnPart(): boolean {
  return spotRidersOnly();
}

test("spotThirdFileStartsAPart", () => assert.equal(spotThirdFileStartsAPart(), true));
test("spotExactFitSharesAPart", () => assert.equal(spotExactFitSharesAPart(), true));
test("spotNextPartFillsFromTheFile", () => assert.equal(spotNextPartFillsFromTheFile(), true));
test("spotLicenseOutsideTheBudget", () => assert.equal(spotLicenseOutsideTheBudget(), true));
test("spotRidersOnly", () => assert.equal(spotRidersOnly(), true));
test("spotNoFiles", () => assert.equal(spotNoFiles(), true));
test("spotEmptyFileFitsAFullPart", () => assert.equal(spotEmptyFileFitsAFullPart(), true));
test("spotOnlyTheLicensesFolderRides", () => assert.equal(spotOnlyTheLicensesFolderRides(), true));
test("spotTooLargeFileFound", () => assert.equal(spotTooLargeFileFound(), true));
test("spotFileAtTheBudgetFits", () => assert.equal(spotFileAtTheBudgetFits(), true));
test("spotLargeLicenseNotTooLarge", () => assert.equal(spotLargeLicenseNotTooLarge(), true));
