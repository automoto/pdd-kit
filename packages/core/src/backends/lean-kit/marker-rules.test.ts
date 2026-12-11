import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotCharLiteralHoldsQuote,
  spotCommentKeepsInterpolation,
  spotDigitStartsNoWord,
  spotDotDotThenRawString,
  spotDotNameThenString,
  spotDotRawAfterNameIsNone,
  spotDotRawMarked,
  spotEmptyStringThenCode,
  spotEscapeLiteralThenName,
  spotEscapedBraceIsText,
  spotEscapedQuoteStaysInString,
  spotFieldIndexThenName,
  spotGuillemetNameHoldsQuote,
  spotGuillemetQualifiedThenString,
  spotGuillemetQualifierIsPlain,
  spotHexEscapeLiteral,
  spotHiddenCharacter,
  spotHoleRawStringClosesHole,
  spotInterpolatedBraceUnmarked,
  spotInterpolatedHoleString,
  spotInterpolatingNames,
  spotLetterOrDigitBesideIsNone,
  spotLineCommentBlanked,
  spotLocalInstance,
  spotLocalInstanceAtLineEnd,
  spotLocalInstancesIsNone,
  spotLongerNamesNotReported,
  spotMinusIsCode,
  spotNameLiteralIsPlain,
  spotNameLiteralThenString,
  spotNestedBlockBlanked,
  spotNoHiddenCharacter,
  spotNonlocalIsNone,
  spotNumberThenCharLiteral,
  spotOpenThenSlashStaysOpen,
  spotPlainBraceMarked,
  spotPrimeGoesOnName,
  spotQualifiedNameThenString,
  spotRawStringBackslash,
  spotRawStringHashes,
  spotRawStringThenString,
  spotScopedInstance,
  spotSetOptionAutoImplicit,
  spotSetOptionLinter,
  spotSetOptionMaxRecDepth,
  spotSetOptionNoSpaceIsNone,
  spotSetOptionPp,
  spotSetOptionSkipKernelTC,
  spotSetOptionTraceIsNone,
  spotStringBlanked,
  spotStringGapKeepsLine,
  spotUnusedWordNotReported,
  spotWatchedWordUsed,
  spotWordAtLineStart,
} from "./marker-rules.ts";

// The spot functions sit in marker-rules.ts, beside the helpers the contracts name: lsc 0.6.6 writes an imported
// function's contract into this module without those helpers, so it can't build here. This module imports nothing else
// from it, so the only contracts lsc carries here are the spots', which take no parameters. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove. The Node test of the value domain is
// in test/marker-rules-domain.test.ts.

// pdd_refute: string_gap_drops_line
//@ skip
//@ ensures \result === "\"   \"\nsorry"
export function refuteStringGapDropsLine(): string {
  return spotStringGapKeepsLine();
}

// pdd_refute: line_comment_kept
//@ skip
//@ ensures \result === "x -- sorry\ny"
export function refuteLineCommentKept(): string {
  return spotLineCommentBlanked();
}

// pdd_refute: inner_block_closes_comment
//@ skip
//@ ensures \result === "                  -/x"
export function refuteInnerBlockClosesComment(): string {
  return spotNestedBlockBlanked();
}

// pdd_refute: used_word_missed
//@ skip
//@ ensures \result === false
export function refuteUsedWordMissed(): boolean {
  return spotWatchedWordUsed();
}

// pdd_refute: dotted_name_reported
//@ skip
//@ ensures \result === true
export function refuteDottedNameReported(): boolean {
  return spotLongerNamesNotReported();
}

// pdd_refute: nonlocal_reported
//@ skip
//@ ensures \result === true
export function refuteNonlocalReported(): boolean {
  return spotNonlocalIsNone();
}

// pdd_refute: trace_option_reported
//@ skip
//@ ensures \result === true
export function refuteTraceOptionReported(): boolean {
  return spotSetOptionTraceIsNone();
}

// pdd_refute: hidden_character_missed
//@ skip
//@ ensures \result === false
export function refuteHiddenCharacterMissed(): boolean {
  return spotHiddenCharacter();
}

// pdd_refute: minus_starts_comment
//@ skip
//@ ensures \result === "a        "
export function refuteMinusStartsComment(): string {
  return spotMinusIsCode();
}

// pdd_refute: empty_string_runs_on
//@ skip
//@ ensures \result === "\"\"      "
export function refuteEmptyStringRunsOn(): string {
  return spotEmptyStringThenCode();
}

// pdd_refute: escaped_quote_ends_string
//@ skip
//@ ensures \result === "\"   sorry\" x"
export function refuteEscapedQuoteEndsString(): string {
  return spotEscapedQuoteStaysInString();
}

// pdd_refute: letter_or_digit_beside_reported
//@ skip
//@ ensures \result === true
export function refuteLetterOrDigitBesideReported(): boolean {
  return spotLetterOrDigitBesideIsNone();
}

// pdd_refute: pp_option_missed
//@ skip
//@ ensures \result === false
export function refutePpOptionMissed(): boolean {
  return spotSetOptionPp();
}

// pdd_refute: char_literal_opens_string
//@ skip
//@ ensures \result === "c := '\"       "
export function refuteCharLiteralOpensString(): string {
  return spotCharLiteralHoldsQuote();
}

// pdd_refute: raw_backslash_escapes
//@ skip
//@ ensures \result === "r\"        "
export function refuteRawBackslashEscapes(): string {
  return spotRawStringBackslash();
}

// pdd_refute: closing_quote_kept
//@ skip
//@ ensures \result === "f '  'sorry"
export function refuteClosingQuoteKept(): string {
  return spotEscapeLiteralThenName();
}

// pdd_refute: qualified_r_opens_raw_string
//@ skip
//@ ensures \result === "Foo.r\" \"\"      "
export function refuteQualifiedROpensRawString(): string {
  return spotQualifiedNameThenString();
}

// pdd_refute: dot_raw_after_name_marked
//@ skip
//@ ensures \result === "   .                     "
export function refuteDotRawAfterNameMarked(): string {
  return spotDotRawAfterNameIsNone();
}

// pdd_refute: hole_string_closes_outer
//@ skip
//@ ensures \result === "s!\"{\" \"\"}\" x"
export function refuteHoleStringClosesOuter(): string {
  return spotInterpolatedHoleString();
}

test("spotLineCommentBlanked", () => assert.equal(spotLineCommentBlanked(), "x         \ny"));
test("spotNestedBlockBlanked", () => assert.equal(spotNestedBlockBlanked(), " ".repeat(21) + "x"));
test("spotStringBlanked", () => assert.equal(spotStringBlanked(), "s := \"     \""));
test("spotStringGapKeepsLine", () => assert.equal(spotStringGapKeepsLine(), "\"  \n \"\nsorry"));
test("spotOpenThenSlashStaysOpen", () => assert.equal(spotOpenThenSlashStaysOpen(), " ".repeat(9)));
test("spotWatchedWordUsed", () => assert.equal(spotWatchedWordUsed(), true));
test("spotUnusedWordNotReported", () => assert.equal(spotUnusedWordNotReported(), false));
test("spotLongerNamesNotReported", () => assert.equal(spotLongerNamesNotReported(), false));
test("spotLocalInstance", () => assert.equal(spotLocalInstance(), true));
test("spotScopedInstance", () => assert.equal(spotScopedInstance(), true));
test("spotLocalInstancesIsNone", () => assert.equal(spotLocalInstancesIsNone(), false));
test("spotNonlocalIsNone", () => assert.equal(spotNonlocalIsNone(), false));
test("spotSetOptionMaxRecDepth", () => assert.equal(spotSetOptionMaxRecDepth(), true));
test("spotSetOptionTraceIsNone", () => assert.equal(spotSetOptionTraceIsNone(), false));
test("spotSetOptionNoSpaceIsNone", () => assert.equal(spotSetOptionNoSpaceIsNone(), false));
test("spotHiddenCharacter", () => assert.equal(spotHiddenCharacter(), true));
test("spotNoHiddenCharacter", () => assert.equal(spotNoHiddenCharacter(), false));
test("spotMinusIsCode", () => assert.equal(spotMinusIsCode(), "a-b sorry"));
test("spotEmptyStringThenCode", () => assert.equal(spotEmptyStringThenCode(), "\"\" sorry"));
test("spotEscapedQuoteStaysInString", () => assert.equal(spotEscapedQuoteStaysInString(), "\"" + " ".repeat(8) + "\" x"));
test("spotWordAtLineStart", () => assert.equal(spotWordAtLineStart(), true));
test("spotLetterOrDigitBesideIsNone", () => assert.equal(spotLetterOrDigitBesideIsNone(), false));
test("spotDigitStartsNoWord", () => assert.equal(spotDigitStartsNoWord(), false));
test("spotLocalInstanceAtLineEnd", () => assert.equal(spotLocalInstanceAtLineEnd(), true));
test("spotSetOptionSkipKernelTC", () => assert.equal(spotSetOptionSkipKernelTC(), true));
test("spotSetOptionAutoImplicit", () => assert.equal(spotSetOptionAutoImplicit(), true));
test("spotSetOptionPp", () => assert.equal(spotSetOptionPp(), true));
test("spotSetOptionLinter", () => assert.equal(spotSetOptionLinter(), true));
test("spotCharLiteralHoldsQuote", () => assert.equal(spotCharLiteralHoldsQuote(), "c :=     sorry"));
test("spotRawStringBackslash", () => assert.equal(spotRawStringBackslash(), "r\" \" sorry"));
test("spotRawStringHashes", () => assert.equal(spotRawStringHashes(), "r#\" \" \"# sorry"));
test("spotPrimeGoesOnName", () => assert.equal(spotPrimeGoesOnName(), "x'\" \" sorry"));
test("spotEscapeLiteralThenName", () => assert.equal(spotEscapeLiteralThenName(), "f     sorry"));
test("spotNumberThenCharLiteral", () => assert.equal(spotNumberThenCharLiteral(), "1    sorry"));
test("spotGuillemetNameHoldsQuote", () => assert.equal(spotGuillemetNameHoldsQuote(), "«   » sorry"));
test("spotHexEscapeLiteral", () => assert.equal(spotHexEscapeLiteral(), "      sorry"));
test("spotQualifiedNameThenString", () => assert.equal(spotQualifiedNameThenString(), "Foo.r\"  \" sorry"));
test("spotGuillemetQualifiedThenString", () => assert.equal(spotGuillemetQualifiedThenString(), "« ».r\"  \" sorry"));
test("spotNameLiteralThenString", () => assert.equal(spotNameLiteralThenString(), "`r\"  \" sorry"));
test("spotDotNameThenString", () => assert.equal(spotDotNameThenString(), "(x).r\"  \" sorry"));
test("spotDotRawMarked", () => assert.equal(spotDotRawMarked(), "     .       .     .     "));
test("spotDotRawAfterNameIsNone", () => assert.equal(spotDotRawAfterNameIsNone(), " ".repeat(25)));
test("spotFieldIndexThenName", () => assert.equal(spotFieldIndexThenName(), "s.1.r\"  \" x"));
test("spotDotDotThenRawString", () => assert.equal(spotDotDotThenRawString(), "..r#\" \"# x"));
test("spotRawStringThenString", () => assert.equal(spotRawStringThenString(), "r#\" \"#\" \" sorry"));
test("spotInterpolatedHoleString", () => assert.equal(spotInterpolatedHoleString(), "s!\" \"  \"}\" x"));
test("spotInterpolatingNames", () => assert.equal(spotInterpolatingNames(), true));
test("spotEscapedBraceIsText", () => assert.equal(spotEscapedBraceIsText(), "s!\"  \" x"));
test("spotPlainBraceMarked", () => assert.equal(spotPlainBraceMarked(), "   {   "));
test("spotInterpolatedBraceUnmarked", () => assert.equal(spotInterpolatedBraceUnmarked(), "       "));
test("spotCommentKeepsInterpolation", () => assert.equal(spotCommentKeepsInterpolation(), "s!  \n\" \"  \"}\"x"));
test("spotNameLiteralIsPlain", () => assert.equal(spotNameLiteralIsPlain(), "`s! \" \" x"));
test("spotGuillemetQualifierIsPlain", () => assert.equal(spotGuillemetQualifierIsPlain(), "« ».s! \" \" x"));
test("spotHoleRawStringClosesHole", () => assert.equal(spotHoleRawStringClosesHole(), "s!\" r#\" \"#}\" x"));
