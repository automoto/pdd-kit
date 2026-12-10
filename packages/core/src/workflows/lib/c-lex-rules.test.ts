import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotArrowIsOneToken,
  spotBackslashBeforeSpliceKept,
  spotBlockCommentClosesAtFirstClose,
  spotCrLfSpliceLeftOut,
  spotEscapedQuoteStaysInString,
  spotLineCommentEndsBeforeNewline,
  spotLongestPunctuation,
  spotMixedTextKinds,
  spotMixedTextSegments,
  spotOnlyWhiteSpaceHasNoSegment,
  spotOpenCharTakesItsNewline,
  spotRawNameIsOneWord,
  spotSpliceLeftOut,
  spotWhiteSpaceIsSkipped,
  spotWideNameCharacterTakesTwoUnits,
} from "./c-lex-rules.ts";

// The spot functions sit in c-lex-rules.ts, beside the helpers the contracts name: lsc writes an imported function's
// contract into this module without those helpers, so it can't build here. Each refuted spot below claims a wrong
// answer from a spot function's proved contract, and must not prove.

test("spotSpliceLeftOut", () => assert.equal(spotSpliceLeftOut(), 3));
test("spotCrLfSpliceLeftOut", () => assert.equal(spotCrLfSpliceLeftOut(), 0));
test("spotBackslashBeforeSpliceKept", () => assert.equal(spotBackslashBeforeSpliceKept(), 1));
test("spotWhiteSpaceIsSkipped", () => assert.equal(spotWhiteSpaceIsSkipped(), 2));
test("spotOnlyWhiteSpaceHasNoSegment", () => assert.equal(spotOnlyWhiteSpaceHasNoSegment(), 0));
test("spotLineCommentEndsBeforeNewline", () => assert.equal(spotLineCommentEndsBeforeNewline(), 3));
test("spotBlockCommentClosesAtFirstClose", () => assert.equal(spotBlockCommentClosesAtFirstClose(), 4));
test("spotEscapedQuoteStaysInString", () => assert.equal(spotEscapedQuoteStaysInString(), 4));
test("spotOpenCharTakesItsNewline", () => assert.equal(spotOpenCharTakesItsNewline(), 3));
test("spotLongestPunctuation", () => assert.equal(spotLongestPunctuation(), 4));
test("spotWideNameCharacterTakesTwoUnits", () => assert.equal(spotWideNameCharacterTakesTwoUnits(), 3));
test("spotRawNameIsOneWord", () => assert.equal(spotRawNameIsOneWord(), 3));
test("spotArrowIsOneToken", () => assert.equal(spotArrowIsOneToken(), 3));
test("spotMixedTextSegments", () => assert.equal(spotMixedTextSegments(), true));
test("spotMixedTextKinds", () => assert.equal(spotMixedTextKinds(), "word comment literal punct word"));

// pdd_refute: splice_read_as_text
//@ skip
//@ ensures \result === 1
export function refuteSpliceReadAsText(): number {
  return spotSpliceLeftOut();
}

// pdd_refute: crlf_splice_read_as_text
//@ skip
//@ ensures \result === 1
export function refuteCrLfSpliceReadAsText(): number {
  return spotCrLfSpliceLeftOut();
}

// pdd_refute: double_backslash_drops_both
//@ skip
//@ ensures \result === 0
export function refuteDoubleBackslashDropsBoth(): number {
  return spotBackslashBeforeSpliceKept();
}

// pdd_refute: white_space_is_a_segment
//@ skip
//@ ensures \result === 0
export function refuteWhiteSpaceIsASegment(): number {
  return spotWhiteSpaceIsSkipped();
}

// pdd_refute: white_space_alone_is_one_segment
//@ skip
//@ ensures \result === 1
export function refuteWhiteSpaceAloneIsOneSegment(): number {
  return spotOnlyWhiteSpaceHasNoSegment();
}

// pdd_refute: line_comment_takes_its_newline
//@ skip
//@ ensures \result === 4
export function refuteLineCommentTakesItsNewline(): number {
  return spotLineCommentEndsBeforeNewline();
}

// pdd_refute: block_comment_runs_to_last_close
//@ skip
//@ ensures \result === 6
export function refuteBlockCommentRunsToLastClose(): number {
  return spotBlockCommentClosesAtFirstClose();
}

// pdd_refute: escaped_quote_closes_string
//@ skip
//@ ensures \result === 3
export function refuteEscapedQuoteClosesString(): number {
  return spotEscapedQuoteStaysInString();
}

// pdd_refute: open_char_stops_before_newline
//@ skip
//@ ensures \result === 2
export function refuteOpenCharStopsBeforeNewline(): number {
  return spotOpenCharTakesItsNewline();
}

// pdd_refute: shortest_punctuation
//@ skip
//@ ensures \result === 2
export function refuteShortestPunctuation(): number {
  return spotLongestPunctuation();
}

// pdd_refute: wide_character_takes_one_unit
//@ skip
//@ ensures \result === 1
export function refuteWideCharacterTakesOneUnit(): number {
  return spotWideNameCharacterTakesTwoUnits();
}

// pdd_refute: raw_name_splits_at_hash
//@ skip
//@ ensures \result === 1
export function refuteRawNameSplitsAtHash(): number {
  return spotRawNameIsOneWord();
}

// pdd_refute: arrow_splits_in_two
//@ skip
//@ ensures \result === 2
export function refuteArrowSplitsInTwo(): number {
  return spotArrowIsOneToken();
}

// pdd_refute: mixed_text_ends_on_punctuation
//@ skip
//@ ensures \result === "word comment literal punct punct"
export function refuteMixedTextEndsOnPunctuation(): string {
  return spotMixedTextKinds();
}

// pdd_refute: mixed_text_comment_is_punctuation
//@ skip
//@ ensures \result === "word punct literal punct word"
export function refuteMixedTextCommentIsPunctuation(): string {
  return spotMixedTextKinds();
}
