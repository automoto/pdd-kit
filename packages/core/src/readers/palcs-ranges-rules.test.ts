import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotEmpty,
  spotNegativeCharacter,
  spotNegativeEndUnread,
  spotOriginRead,
  spotRecordCharacter,
  spotRecordConstruct,
  spotRecordStart,
  spotUnshapedUnread,
} from "./palcs-ranges-rules.ts";

// The spot functions sit in palcs-ranges-rules.ts, beside the helpers the contracts name: lsc writes an imported
// function's contract into this module without those helpers, so it can't build here. This module imports nothing else
// from it, so the only contracts lsc carries here are the spots', which take no parameters. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove. The Node test of the value domain is
// in test/palcs-ranges-rules-domain.test.ts.

// pdd_refute: record_at_range_end
//@ skip
//@ ensures \result === 9
export function refuteRecordAtRangeEnd(): number {
  return spotRecordStart();
}

// pdd_refute: record_at_end_character
//@ skip
//@ ensures \result === 1
export function refuteRecordAtEndCharacter(): number {
  return spotRecordCharacter();
}

// pdd_refute: unshaped_entry_recorded
//@ skip
//@ ensures \result === 3
export function refuteUnshapedRecorded(): number {
  return spotUnshapedUnread();
}

// pdd_refute: negative_end_recorded
//@ skip
//@ ensures \result === 3
export function refuteNegativeEndRecorded(): number {
  return spotNegativeEndUnread();
}

// pdd_refute: negative_character_read
//@ skip
//@ ensures \result === true
export function refuteNegativeCharacterRead(): boolean {
  return spotNegativeCharacter();
}

// pdd_refute: origin_unread
//@ skip
//@ ensures \result === false
export function refuteOriginUnread(): boolean {
  return spotOriginRead();
}

// pdd_refute: entry_dropped_or_doubled
//@ skip
//@ ensures \result === 1
export function refuteEmptyNotEmpty(): number {
  return spotEmpty();
}

test("spotRecordStart", () => assert.equal(spotRecordStart(), 5));
test("spotRecordCharacter", () => assert.equal(spotRecordCharacter(), 4));
test("spotRecordConstruct", () => assert.equal(spotRecordConstruct(), "Pay"));
test("spotUnshapedUnread", () => assert.equal(spotUnshapedUnread(), 1));
test("spotNegativeEndUnread", () => assert.equal(spotNegativeEndUnread(), 2));
test("spotOriginRead", () => assert.equal(spotOriginRead(), true));
test("spotNegativeCharacter", () => assert.equal(spotNegativeCharacter(), false));
test("spotEmpty", () => assert.equal(spotEmpty(), 0));
