import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotCapitalHexUnknown,
  spotEmptyNamesNone,
  spotLargestSessionRead,
  spotLeadingZeroUnknown,
  spotNoJobGoesOn,
  spotNoNewlineUnknown,
  spotNoVolumeUnknown,
  spotOtherGoneSessionGoesOn,
  spotOtherLiveSessionStops,
  spotOtherLockStops,
  spotPastLargestSessionUnknown,
  spotSameSessionEnds,
  spotShortNameUnknown,
  spotUnknownStops,
  spotWrittenRecordRead,
} from "./install-lock-rules.ts";

// The spot functions sit in install-lock-rules.ts, beside the helpers the contracts name: lsc writes an imported
// function's contract into this module without those helpers, so it can't build here. This module imports nothing else
// from it, so the only contracts lsc carries here are the spots', which take no parameters. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove. The Node test of the value domain is
// in test/install-lock-rules-domain.test.ts.

// pdd_refute: leading_zero_read
//@ skip
//@ ensures \result === 2
export function refuteLeadingZeroRead(): number {
  return spotLeadingZeroUnknown();
}

// pdd_refute: past_largest_session_read
//@ skip
//@ ensures \result === 2
export function refutePastLargestSessionRead(): number {
  return spotPastLargestSessionUnknown();
}

// pdd_refute: unknown_goes_on
//@ skip
//@ ensures \result === 0
export function refuteUnknownGoesOn(): number {
  return spotUnknownStops();
}

// pdd_refute: same_session_goes_on_at_once
//@ skip
//@ ensures \result === 0
export function refuteSameSessionGoesOnAtOnce(): number {
  return spotSameSessionEnds();
}

// pdd_refute: other_live_session_goes_on
//@ skip
//@ ensures \result === 0
export function refuteOtherLiveSessionGoesOn(): number {
  return spotOtherLiveSessionStops();
}

// pdd_refute: other_lock_ends
//@ skip
//@ ensures \result === 1
export function refuteOtherLockEnds(): number {
  return spotOtherLockStops();
}

test("spotEmptyNamesNone", () => assert.equal(spotEmptyNamesNone(), 0));
test("spotWrittenRecordRead", () => assert.equal(spotWrittenRecordRead(), 7));
test("spotLargestSessionRead", () => assert.equal(spotLargestSessionRead(), 2));
test("spotPastLargestSessionUnknown", () => assert.equal(spotPastLargestSessionUnknown(), 1));
test("spotLeadingZeroUnknown", () => assert.equal(spotLeadingZeroUnknown(), 1));
test("spotNoNewlineUnknown", () => assert.equal(spotNoNewlineUnknown(), 1));
test("spotShortNameUnknown", () => assert.equal(spotShortNameUnknown(), 1));
test("spotCapitalHexUnknown", () => assert.equal(spotCapitalHexUnknown(), 1));
test("spotNoVolumeUnknown", () => assert.equal(spotNoVolumeUnknown(), 1));
test("spotNoJobGoesOn", () => assert.equal(spotNoJobGoesOn(), 0));
test("spotUnknownStops", () => assert.equal(spotUnknownStops(), 2));
test("spotOtherLockStops", () => assert.equal(spotOtherLockStops(), 2));
test("spotSameSessionEnds", () => assert.equal(spotSameSessionEnds(), 1));
test("spotOtherLiveSessionStops", () => assert.equal(spotOtherLiveSessionStops(), 3));
test("spotOtherGoneSessionGoesOn", () => assert.equal(spotOtherGoneSessionGoesOn(), 0));
