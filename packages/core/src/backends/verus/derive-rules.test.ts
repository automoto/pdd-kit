import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotCommaBeforeBraceDropped,
  spotCommaBeforeParenKept,
  spotDeriveWithoutListOpensNone,
  spotDerivedContext,
  spotEarliestOfEqualEnds,
  spotEmptyIsNoDigit,
  spotEntryPathAndName,
  spotListOpensAfterSpaces,
  spotLocalExpansion,
  spotLongerWordOpensNone,
  spotNoCommentNamesNone,
  spotNoSpan,
  spotOffsetAfterMarks,
  spotOffsetInsideMark,
  spotOtherCrateExpansion,
  spotPlaceAround,
  spotPrefixedWordNamesNone,
  spotSamePlaceNotFound,
  spotSpanFileWithColons,
  spotSpanRead,
  spotTripleColonName,
  spotWordCharBeforeOpensNone,
  type EntryRead,
  type SpanRead,
  type Unmarked,
} from "./derive-rules.ts";

// The spot functions sit in derive-rules.ts, beside the helpers their contracts name: lsc writes an imported function's
// contract into this module with those helpers unqualified and without their module, so it can't build here. Each
// refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: empty_is_digit_zero
//@ skip
//@ ensures \result === 0
export function refuteEmptyIsDigitZero(): number {
  return spotEmptyIsNoDigit();
}

// pdd_refute: list_opens_at_word_end
//@ skip
//@ ensures \result === 10
export function refuteListOpensAtWordEnd(): number {
  return spotListOpensAfterSpaces();
}

// pdd_refute: longer_word_opens_list
//@ skip
//@ ensures \result === 11
export function refuteLongerWordOpensList(): number {
  return spotLongerWordOpensNone();
}

// pdd_refute: word_char_before_opens_list
//@ skip
//@ ensures \result === 7
export function refuteWordCharBeforeOpensList(): number {
  return spotWordCharBeforeOpensNone();
}

// pdd_refute: derive_without_list_opens
//@ skip
//@ ensures \result === 7
export function refuteDeriveWithoutListOpens(): number {
  return spotDeriveWithoutListOpensNone();
}

// pdd_refute: entry_keeps_spaces
//@ skip
//@ ensures \result.path === " core :: cmp :: Eq "
export function refuteEntryKeepsSpaces(): EntryRead {
  return spotEntryPathAndName();
}

// pdd_refute: name_after_last_two_colons
//@ skip
//@ ensures \result.name === "b"
export function refuteNameAfterLastTwoColons(): EntryRead {
  return spotTripleColonName();
}

// pdd_refute: context_is_first_number
//@ skip
//@ ensures \result === "442"
export function refuteContextIsFirstNumber(): string {
  return spotDerivedContext();
}

// pdd_refute: prefixed_word_names_context
//@ skip
//@ ensures \result === "2"
export function refutePrefixedWordNamesContext(): string {
  return spotPrefixedWordNamesNone();
}

// pdd_refute: no_comment_names_context
//@ skip
//@ ensures \result === "0"
export function refuteNoCommentNamesContext(): string {
  return spotNoCommentNamesNone();
}

// pdd_refute: span_file_takes_a_number
//@ skip
//@ ensures \result.file === "src/lib.rs:22"
export function refuteSpanFileTakesANumber(): SpanRead {
  return spotSpanRead();
}

// pdd_refute: span_file_ends_at_first_colon
//@ skip
//@ ensures \result.file === "C"
export function refuteSpanFileEndsAtFirstColon(): SpanRead {
  return spotSpanFileWithColons();
}

// pdd_refute: text_without_numbers_is_a_span
//@ skip
//@ ensures \result.ok
export function refuteTextWithoutNumbersIsASpan(): SpanRead {
  return spotNoSpan();
}

// pdd_refute: local_expansion_unread
//@ skip
//@ ensures \result === ""
export function refuteLocalExpansionUnread(): string {
  return spotLocalExpansion();
}

// pdd_refute: other_crate_expansion_read
//@ skip
//@ ensures \result === "12"
export function refuteOtherCrateExpansionRead(): string {
  return spotOtherCrateExpansion();
}

// pdd_refute: comma_before_brace_kept
//@ skip
//@ ensures \result === true
export function refuteCommaBeforeBraceKept(): boolean {
  return spotCommaBeforeBraceDropped();
}

// pdd_refute: comma_before_paren_dropped
//@ skip
//@ ensures \result === false
export function refuteCommaBeforeParenDropped(): boolean {
  return spotCommaBeforeParenKept();
}

// pdd_refute: later_of_equal_ends_kept
//@ skip
//@ ensures \result === 1
export function refuteLaterOfEqualEndsKept(): number {
  return spotEarliestOfEqualEnds();
}

// pdd_refute: place_that_doesnt_differ_found
//@ skip
//@ ensures \result === 0
export function refutePlaceThatDoesntDifferFound(): number {
  return spotPlaceAround();
}

// pdd_refute: short_place_found
//@ skip
//@ ensures \result === 1
export function refuteShortPlaceFound(): number {
  return spotSamePlaceNotFound();
}

// pdd_refute: offset_after_marks_kept
//@ skip
//@ ensures \result.offset === 9
export function refuteOffsetAfterMarksKept(): Unmarked {
  return spotOffsetAfterMarks();
}

// pdd_refute: offset_inside_mark_read
//@ skip
//@ ensures !\result.inside
export function refuteOffsetInsideMarkRead(): Unmarked {
  return spotOffsetInsideMark();
}

test("spotEmptyIsNoDigit", () => assert.equal(spotEmptyIsNoDigit(), -1));
test("spotListOpensAfterSpaces", () => assert.equal(spotListOpensAfterSpaces(), 9));
test("spotLongerWordOpensNone", () => assert.equal(spotLongerWordOpensNone(), -1));
test("spotWordCharBeforeOpensNone", () => assert.equal(spotWordCharBeforeOpensNone(), -1));
test("spotDeriveWithoutListOpensNone", () => assert.equal(spotDeriveWithoutListOpensNone(), -1));
test("spotEntryPathAndName", () => assert.deepEqual(spotEntryPathAndName(), { path: "core::cmp::Eq", name: "Eq", start: 1, end: 18 }));
test("spotTripleColonName", () => assert.deepEqual(spotTripleColonName(), { path: "a:::b", name: ":b", start: 0, end: 5 }));
test("spotDerivedContext", () => assert.equal(spotDerivedContext(), "4"));
test("spotPrefixedWordNamesNone", () => assert.equal(spotPrefixedWordNamesNone(), ""));
test("spotNoCommentNamesNone", () => assert.equal(spotNoCommentNamesNone(), ""));
test("spotSpanRead", () => assert.deepEqual(spotSpanRead(), { ok: true, file: "src/lib.rs", fromLine: "22", fromColumn: "42", toLine: "22", toColumn: "47", context: "9" }));
test("spotSpanFileWithColons", () => assert.deepEqual(spotSpanFileWithColons(), { ok: true, file: "C:/w/a:b.rs", fromLine: "3", fromColumn: "14", toLine: "3", toColumn: "19", context: "0" }));
test("spotNoSpan", () => assert.deepEqual(spotNoSpan(), { ok: false, file: "", fromLine: "", fromColumn: "", toLine: "", toColumn: "", context: "" }));
test("spotLocalExpansion", () => assert.equal(spotLocalExpansion(), "12"));
test("spotOtherCrateExpansion", () => assert.equal(spotOtherCrateExpansion(), ""));
test("spotCommaBeforeBraceDropped", () => assert.equal(spotCommaBeforeBraceDropped(), false));
test("spotCommaBeforeParenKept", () => assert.equal(spotCommaBeforeParenKept(), true));
test("spotEarliestOfEqualEnds", () => assert.equal(spotEarliestOfEqualEnds(), 0));
test("spotPlaceAround", () => assert.equal(spotPlaceAround(), 1));
test("spotSamePlaceNotFound", () => assert.equal(spotSamePlaceNotFound(), -1));
test("spotOffsetAfterMarks", () => assert.deepEqual(spotOffsetAfterMarks(), { inside: false, offset: 3 }));
test("spotOffsetInsideMark", () => assert.deepEqual(spotOffsetInsideMark(), { inside: true, offset: 0 }));
