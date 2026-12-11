import assert from "node:assert/strict";
import { test } from "node:test";

import { spotCutShort, spotEmptyEntry, spotEmptyListing, spotLineFeedName, spotTwoEntries } from "./git-list-entries.ts";

// The spot functions sit in git-list-entries.ts, beside the reader their contracts name, with `|` for git's NUL. Each
// refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: cut_short_entry_read
//@ skip
//@ ensures \result === 2
export function refuteCutShortRead(): number {
  const read = spotCutShort();
  return read.records.length;
}

// pdd_refute: cut_short_listing_complete
//@ skip
//@ ensures \result === ""
export function refuteCutShortComplete(): string {
  const read = spotCutShort();
  return read.rest;
}

// pdd_refute: empty_entry_read
//@ skip
//@ ensures \result === 3
export function refuteEmptyEntryRead(): number {
  const read = spotEmptyEntry();
  return read.records.length;
}

// pdd_refute: empty_entry_numbered_from_zero
//@ skip
//@ ensures \result === 1
export function refuteEmptyEntryFromZero(): number {
  const read = spotEmptyEntry();
  if (read.empties.length === 0) return 0;
  return read.empties[0]!;
}

// pdd_refute: line_feed_splits_name
//@ skip
//@ ensures \result === 2
export function refuteLineFeedSplits(): number {
  const read = spotLineFeedName();
  return read.records.length;
}

test("spotTwoEntries", () => assert.deepEqual(spotTwoEntries(), { records: ["a.c", "b c.c"], empties: [], rest: "" }));
test("spotCutShort", () => assert.deepEqual(spotCutShort(), { records: ["a.c"], empties: [], rest: "b" }));
test("spotEmptyEntry", () => assert.deepEqual(spotEmptyEntry(), { records: ["a", "b"], empties: [2], rest: "" }));
test("spotLineFeedName", () => assert.deepEqual(spotLineFeedName(), { records: ["a\nb.c"], empties: [], rest: "" }));
test("spotEmptyListing", () => assert.deepEqual(spotEmptyListing(), { records: [], empties: [], rest: "" }));
