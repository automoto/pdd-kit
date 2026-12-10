import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotBasePrefixes,
  spotBlockCommentsNest,
  spotByteAndCRawStrings,
  spotByteAndCStrings,
  spotCharAndByteLiterals,
  spotDecimalDigits,
  spotEscapedCharStopsAtItsLine,
  spotExponents,
  spotFractions,
  spotHexDigits,
  spotLifetime,
  spotLineCommentStopsBeforeItsNewline,
  spotNewlineIsNoChar,
  spotNoDigitNoNumber,
  spotNoLiteralAfterAName,
  spotOpenBlockCommentRunsToTheEnd,
  spotRawLifetime,
  spotRawQuoteWithin260,
  spotRawStringClosesAtItsHashes,
  spotRawStringNeedsAllItsHashes,
  spotSlashOpensNoComment,
  spotStringRunsOverEscapesAndLines,
  spotSuffixes,
  spotWideCharIsOneCharacter,
} from "./rust-lex-rules.ts";

// The spot functions sit in rust-lex-rules.ts, beside the helpers the readers' contracts name: lsc writes an imported
// function's contract into this module without those helpers, so it can't build here. Each refuted spot below claims a
// wrong answer from a spot function's proved contract, and must not prove.

test("spotLineCommentStopsBeforeItsNewline", () => assert.equal(spotLineCommentStopsBeforeItsNewline(), 3));
test("spotBlockCommentsNest", () => assert.equal(spotBlockCommentsNest(), 8));
test("spotOpenBlockCommentRunsToTheEnd", () => assert.equal(spotOpenBlockCommentRunsToTheEnd(), 5));
test("spotSlashOpensNoComment", () => assert.equal(spotSlashOpensNoComment(), 0));
test("spotRawStringClosesAtItsHashes", () => assert.equal(spotRawStringClosesAtItsHashes(), 8));
test("spotRawStringNeedsAllItsHashes", () => assert.equal(spotRawStringNeedsAllItsHashes(), 11));
test("spotByteAndCRawStrings", () => assert.deepEqual(spotByteAndCRawStrings(), [5, 6, 0]));
test("spotStringRunsOverEscapesAndLines", () => assert.equal(spotStringRunsOverEscapesAndLines(), 8));
test("spotByteAndCStrings", () => assert.deepEqual(spotByteAndCStrings(), [4, 4, 3]));
test("spotCharAndByteLiterals", () => assert.deepEqual(spotCharAndByteLiterals(), [3, 4, 0]));
test("spotEscapedCharStopsAtItsLine", () => assert.deepEqual(spotEscapedCharStopsAtItsLine(), [4, 4]));
test("spotWideCharIsOneCharacter", () => assert.deepEqual(spotWideCharIsOneCharacter(), [4, 0]));
test("spotNewlineIsNoChar", () => assert.equal(spotNewlineIsNoChar(), 0));
test("spotNoLiteralAfterAName", () => assert.deepEqual(spotNoLiteralAfterAName(), [1, 2, 5]));
test("spotLifetime", () => assert.equal(spotLifetime(), 3));
test("spotRawQuoteWithin260", () => assert.deepEqual(spotRawQuoteWithin260(), [260, 0]));
test("spotRawLifetime", () => assert.deepEqual(spotRawLifetime(), [4, 2, 0]));
test("spotDecimalDigits", () => assert.equal(spotDecimalDigits(), 11));
test("spotHexDigits", () => assert.equal(spotHexDigits(), 25));
test("spotBasePrefixes", () => assert.deepEqual(spotBasePrefixes(), [4, 3, 3]));
test("spotFractions", () => assert.deepEqual(spotFractions(), [3, 2, 1, 1, 1]));
test("spotExponents", () => assert.deepEqual(spotExponents(), [4, 6, 2]));
test("spotSuffixes", () => assert.deepEqual(spotSuffixes(), [4, 6]));
test("spotNoDigitNoNumber", () => assert.deepEqual(spotNoDigitNoNumber(), [0, 0]));

// pdd_refute: line_comment_takes_its_newline
//@ skip
//@ ensures \result === 4
export function refuteLineCommentTakesItsNewline(): number {
  return spotLineCommentStopsBeforeItsNewline();
}

// pdd_refute: block_comments_do_not_nest
//@ skip
//@ ensures \result === 6
export function refuteBlockCommentsDoNotNest(): number {
  return spotBlockCommentsNest();
}

// pdd_refute: opener_star_closes_the_comment
//@ skip
//@ ensures \result === 3
export function refuteOpenerStarClosesTheComment(): number {
  return spotOpenBlockCommentRunsToTheEnd();
}

// pdd_refute: slash_opens_a_line_comment
//@ skip
//@ ensures \result === 4
export function refuteSlashOpensALineComment(): number {
  return spotSlashOpensNoComment();
}

// pdd_refute: raw_string_closes_at_a_plain_quote
//@ skip
//@ ensures \result === 5
export function refuteRawStringClosesAtAPlainQuote(): number {
  return spotRawStringClosesAtItsHashes();
}

// pdd_refute: raw_string_closes_at_one_hash
//@ skip
//@ ensures \result === 7
export function refuteRawStringClosesAtOneHash(): number {
  return spotRawStringNeedsAllItsHashes();
}

// pdd_refute: rb_is_a_raw_prefix
//@ skip
//@ ensures \result === [5, 6, 5]
export function refuteRbIsARawPrefix(): number[] {
  return spotByteAndCRawStrings();
}

// pdd_refute: escaped_quote_closes_the_string
//@ skip
//@ ensures \result === 4
export function refuteEscapedQuoteClosesTheString(): number {
  return spotStringRunsOverEscapesAndLines();
}

// pdd_refute: open_string_is_no_literal
//@ skip
//@ ensures \result === [4, 4, 0]
export function refuteOpenStringIsNoLiteral(): number[] {
  return spotByteAndCStrings();
}

// pdd_refute: c_quote_opens_a_char
//@ skip
//@ ensures \result === [3, 4, 4]
export function refuteCQuoteOpensAChar(): number[] {
  return spotCharAndByteLiterals();
}

// pdd_refute: escaped_char_runs_over_its_line
//@ skip
//@ ensures \result === [4, 6]
export function refuteEscapedCharRunsOverItsLine(): number[] {
  return spotEscapedCharStopsAtItsLine();
}

// pdd_refute: wide_char_is_two_characters
//@ skip
//@ ensures \result === [0, 0]
export function refuteWideCharIsTwoCharacters(): number[] {
  return spotWideCharIsOneCharacter();
}

// pdd_refute: newline_is_a_char
//@ skip
//@ ensures \result === 3
export function refuteNewlineIsAChar(): number {
  return spotNewlineIsNoChar();
}

// pdd_refute: literal_after_an_astral_name_character
//@ skip
//@ ensures \result === [1, 5, 5]
export function refuteLiteralAfterAnAstralNameCharacter(): number[] {
  return spotNoLiteralAfterAName();
}

// pdd_refute: lifetime_is_one_character
//@ skip
//@ ensures \result === 2
export function refuteLifetimeIsOneCharacter(): number {
  return spotLifetime();
}

// pdd_refute: raw_prefix_without_a_name_is_taken
//@ skip
//@ ensures \result === [4, 3, 0]
export function refuteRawPrefixWithoutANameIsTaken(): number[] {
  return spotRawLifetime();
}

// pdd_refute: underscore_ends_a_number
//@ skip
//@ ensures \result === 10
export function refuteUnderscoreEndsANumber(): number {
  return spotDecimalDigits();
}

// pdd_refute: hex_number_stops_at_a_letter
//@ skip
//@ ensures \result === 12
export function refuteHexNumberStopsAtALetter(): number {
  return spotHexDigits();
}

// pdd_refute: decimal_number_takes_hex_letters
//@ skip
//@ ensures \result === [4, 3, 5]
export function refuteDecimalNumberTakesHexLetters(): number[] {
  return spotBasePrefixes();
}

// pdd_refute: range_dots_are_a_fraction
//@ skip
//@ ensures \result === [3, 2, 2, 1, 1]
export function refuteRangeDotsAreAFraction(): number[] {
  return spotFractions();
}

// pdd_refute: exponent_sign_ends_the_number
//@ skip
//@ ensures \result === [2, 6, 2]
export function refuteExponentSignEndsTheNumber(): number[] {
  return spotExponents();
}

// pdd_refute: suffix_is_a_separate_token
//@ skip
//@ ensures \result === [1, 6]
export function refuteSuffixIsASeparateToken(): number[] {
  return spotSuffixes();
}

// pdd_refute: dot_starts_a_number
//@ skip
//@ ensures \result === [0, 2]
export function refuteDotStartsANumber(): number[] {
  return spotNoDigitNoNumber();
}

// pdd_refute: raw_quote_window_takes_260
//@ skip
//@ ensures \result === [260, 261]
export function refuteRawQuoteWindowTakes260(): number[] {
  return spotRawQuoteWithin260();
}

// pdd_refute: raw_quote_window_stops_at_259
//@ skip
//@ ensures \result === [0, 0]
export function refuteRawQuoteWindowStopsAt259(): number[] {
  return spotRawQuoteWithin260();
}
