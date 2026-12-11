import assert from "node:assert/strict";
import { test } from "node:test";

import {
  placeLines, spotBlankLeftOut, spotCommandAfterCountUnread, spotFirstErrorKept, spotHeaderAfterCommandUnread, spotStrangeLinesUnread,
  spotWholeReading,
} from "./lean-commands-rules.ts";

// The spot functions sit in lean-commands-rules.ts. Each refuted spot below claims a wrong placement of placeLines's
// proved contract, and must not prove.

// pdd_refute: header_after_command_read
//@ skip
//@ ensures \result === 0
export function refuteHeaderAfterCommandRead(): number {
  return placeLines([3, 2]).unread.length;
}

// pdd_refute: command_after_count_read
//@ skip
//@ ensures \result === 2
export function refuteCommandAfterCountRead(): number {
  return placeLines([3, 4, 3]).records.length;
}

// pdd_refute: later_error_kept
//@ skip
//@ ensures \result === 1
export function refuteLaterErrorKept(): number {
  return placeLines([5, 5]).error;
}

// pdd_refute: strange_line_dropped
//@ skip
//@ ensures \result === 0
export function refuteStrangeLineDropped(): number {
  return placeLines([6]).unread.length;
}

// pdd_refute: second_count_read
//@ skip
//@ ensures \result === 1
export function refuteSecondCountRead(): number {
  return placeLines([4, 4]).count;
}

test("spotWholeReading", () => assert.equal(spotWholeReading(), true));
test("spotBlankLeftOut", () => assert.equal(spotBlankLeftOut(), true));
test("spotHeaderAfterCommandUnread", () => assert.equal(spotHeaderAfterCommandUnread(), true));
test("spotCommandAfterCountUnread", () => assert.equal(spotCommandAfterCountUnread(), true));
test("spotFirstErrorKept", () => assert.equal(spotFirstErrorKept(), true));
test("spotStrangeLinesUnread", () => assert.equal(spotStrangeLinesUnread(), true));
test("each refuted spot's claim is false", () => {
  assert.notEqual(refuteHeaderAfterCommandRead(), 0);
  assert.notEqual(refuteCommandAfterCountRead(), 2);
  assert.notEqual(refuteLaterErrorKept(), 1);
  assert.notEqual(refuteStrangeLineDropped(), 0);
  assert.notEqual(refuteSecondCountRead(), 1);
});
