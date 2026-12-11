import assert from "node:assert/strict";
import { test } from "node:test";

import {
  agreeReadings, commentLines, lineBreaks, lineEndFrom, readCText, readComments, readingOf, readMask, spotAtDelimiterClang, spotAtDelimiterGcc, spotBacktickDelimiterClang,
  spotBacktickDelimiterGcc, spotBareSpliceOnly, spotBlanksToTextEnd, spotBlockBeforeHash, spotCrLfOneCharacter,
  spotDigitAfterLetter, spotDigitSeparator, spotDigraphDirective, spotDollarDelimiterClang, spotDollarDelimiterGcc,
  spotDotDigitNumber, spotExponentSign, spotLfCrSpliceClang, spotLfCrSpliceGcc, spotLoneCarriageReturn,
  spotLRawPrefix, spotMaskedCode, spotMaskedComments, spotMidLineHashNotDirective, spotMultiCharConstant,
  spotNewlineToken, spotNoDigitSeparator, spotNoRawStringInIsoC, spotNoTrigraphDirective, spotNumberStopsAtQuote,
  spotPrefixedRawString, spotRawAfterIdentifier, spotRawStringHidesComment, spotRefusedDelimiter, spotSpaceDelimiter,
  spotSpacedSplice, spotSpliceAtTextEnd, spotSplicedRawPrefix, spotTabVtFfBareOnly, spotTabVtFfSplice,
  spotTildeDelimiter, spotTrigraphDirective, spotTrigraphEscape, spotTrigraphSplice, spotUpperURawPrefix,
  spotURawPrefix,
  spotDollarBeforeRaw, spotNonAsciiBeforeRaw, spotBraceBeforeRaw, spotUcnBeforeRaw, spotPartUcnBeforeRaw, spotNonAsciiInNumber, spotDollarInNumber, spotUcnInNumber, spotUcnBeforeNumber, spotNoStopInC17, spotStopInDirective, spotStopToken, spotGnu17NoDigitSeparator,
  spotDotNumberStops, spotLongUcnBeforeRaw, spotLongUcnInNumber, spotNamedUcnInNumber, spotBackslashBeforeURaw, spotBackslashBeforeUpperURaw, spotStopInDirectiveLiteral, spotNoRawStringInIsoC23, spotUnclosedRawEnd, spotCrLfSplice, spotCommentLineAfterCrLf, spotAgreedRawStringHidesComment, spotAgreedComment, spotAgreedCodeBlanksLiteral,
  spotAgreedUncommentedKeepsLiteral, spotAgreedCommentLine,
} from "./c-rules.ts";

// The SPOTs of the C reading, proved with the core, run in Node.
test("spotURawPrefix", () => assert.equal(spotURawPrefix(), 0));
test("spotUpperURawPrefix", () => assert.equal(spotUpperURawPrefix(), 0));
test("spotLRawPrefix", () => assert.equal(spotLRawPrefix(), 0));
test("spotRawAfterIdentifier", () => assert.equal(spotRawAfterIdentifier(), 1));
test("spotSpaceDelimiter", () => assert.equal(spotSpaceDelimiter(), 1));
test("spotAtDelimiterGcc", () => assert.equal(spotAtDelimiterGcc(), 1));
test("spotAtDelimiterClang", () => assert.equal(spotAtDelimiterClang(), 0));
test("spotBacktickDelimiterGcc", () => assert.equal(spotBacktickDelimiterGcc(), 1));
test("spotBacktickDelimiterClang", () => assert.equal(spotBacktickDelimiterClang(), 0));
test("spotTabVtFfSplice", () => assert.equal(spotTabVtFfSplice(), 1));
test("spotTabVtFfBareOnly", () => assert.equal(spotTabVtFfBareOnly(), 2));
test("spotMidLineHashNotDirective", () => assert.equal(spotMidLineHashNotDirective(), 1));
test("spotTrigraphDirective", () => assert.equal(spotTrigraphDirective(), 0));
test("spotNoTrigraphDirective", () => assert.equal(spotNoTrigraphDirective(), 1));
test("spotDigitAfterLetter", () => assert.equal(spotDigitAfterLetter(), 1));
test("spotDotDigitNumber", () => assert.equal(spotDotDigitNumber(), 0));
test("spotExponentSign", () => assert.equal(spotExponentSign(), 0));
test("spotBlanksToTextEnd", () => assert.equal(spotBlanksToTextEnd(), 2));
test("spotNewlineToken", () => assert.equal(spotNewlineToken(), false));
test("spotSpliceAtTextEnd", () => assert.equal(spotSpliceAtTextEnd(), 2));
test("spotCrLfOneCharacter", () => assert.equal(spotCrLfOneCharacter(), 2));
test("spotNumberStopsAtQuote", () => assert.equal(spotNumberStopsAtQuote(), 0));
test("spotTildeDelimiter", () => assert.equal(spotTildeDelimiter(), 0));
test("spotRawStringHidesComment", () => assert.equal(spotRawStringHidesComment(), 0));
test("spotNoRawStringInIsoC", () => assert.equal(spotNoRawStringInIsoC(), 1));
test("spotPrefixedRawString", () => assert.equal(spotPrefixedRawString(), 0));
test("spotSplicedRawPrefix", () => assert.equal(spotSplicedRawPrefix(), 0));
test("spotRefusedDelimiter", () => assert.equal(spotRefusedDelimiter(), 0));
test("spotDollarDelimiterGcc", () => assert.equal(spotDollarDelimiterGcc(), 1));
test("spotDollarDelimiterClang", () => assert.equal(spotDollarDelimiterClang(), 0));
test("spotMultiCharConstant", () => assert.equal(spotMultiCharConstant(), 0));
test("spotDigitSeparator", () => assert.equal(spotDigitSeparator(), 0));
test("spotNoDigitSeparator", () => assert.equal(spotNoDigitSeparator(), 1));
test("spotGnu17NoDigitSeparator", () => assert.equal(spotGnu17NoDigitSeparator(), 1));
test("spotTrigraphEscape", () => assert.equal(spotTrigraphEscape(), 0));
test("spotTrigraphSplice", () => assert.equal(spotTrigraphSplice(), 1));
test("spotSpacedSplice", () => assert.equal(spotSpacedSplice(), 1));
test("spotBareSpliceOnly", () => assert.equal(spotBareSpliceOnly(), 2));
test("spotLfCrSpliceClang", () => assert.equal(spotLfCrSpliceClang(), 1));
test("spotLfCrSpliceGcc", () => assert.equal(spotLfCrSpliceGcc(), 2));
test("spotDigraphDirective", () => assert.equal(spotDigraphDirective(), 0));
test("spotBlockBeforeHash", () => assert.equal(spotBlockBeforeHash(), 0));
test("spotLoneCarriageReturn", () => assert.equal(spotLoneCarriageReturn(), 2));
test("spotMaskedCode", () => assert.equal(spotMaskedCode(), "\"  \"       \n        \nx"));
test("spotMaskedComments", () => assert.equal(spotMaskedComments(), "\"ab\"       \n# define\nx"));
test("spotDollarBeforeRaw", () => assert.equal(spotDollarBeforeRaw(), 0));
test("spotNonAsciiBeforeRaw", () => assert.equal(spotNonAsciiBeforeRaw(), 0));
test("spotBraceBeforeRaw", () => assert.equal(spotBraceBeforeRaw(), 0));
test("spotUcnBeforeRaw", () => assert.equal(spotUcnBeforeRaw(), 0));
test("spotPartUcnBeforeRaw", () => assert.equal(spotPartUcnBeforeRaw(), 1));
test("spotNonAsciiInNumber", () => assert.equal(spotNonAsciiInNumber(), 0));
test("spotDollarInNumber", () => assert.equal(spotDollarInNumber(), 0));
test("spotUcnInNumber", () => assert.equal(spotUcnInNumber(), 0));
test("spotUcnBeforeNumber", () => assert.equal(spotUcnBeforeNumber(), 0));
test("spotNoStopInC17", () => assert.equal(spotNoStopInC17(), 1));
test("spotStopInDirective", () => assert.equal(spotStopInDirective(), "#d $R\"\nx"));
test("spotStopToken", () => assert.equal(spotStopToken(), false));
test("spotCrLfSplice", () => assert.equal(spotCrLfSplice(), 1));
test("spotCommentLineAfterCrLf", () => assert.equal(spotCommentLineAfterCrLf(), 3));
test("spotAgreedRawStringHidesComment", () => assert.equal(spotAgreedRawStringHidesComment(), 0));
test("spotAgreedComment", () => assert.equal(spotAgreedComment(), 2));
test("spotAgreedCodeBlanksLiteral", () => assert.equal(spotAgreedCodeBlanksLiteral(), " "));
test("spotAgreedUncommentedKeepsLiteral", () => assert.equal(spotAgreedUncommentedKeepsLiteral(), "a"));
test("spotAgreedCommentLine", () => assert.equal(spotAgreedCommentLine(), 2));
test("spotNoRawStringInIsoC23", () => assert.equal(spotNoRawStringInIsoC23(), 1));
test("spotUnclosedRawEnd", () => assert.equal(spotUnclosedRawEnd(), 6));
test("spotStopInDirectiveLiteral", () => assert.equal(spotStopInDirectiveLiteral(), "#d \"ab\" $R\"\nx"));
test("spotDotNumberStops", () => assert.equal(spotDotNumberStops(), 0));
test("spotLongUcnBeforeRaw", () => assert.equal(spotLongUcnBeforeRaw(), 0));
test("spotLongUcnInNumber", () => assert.equal(spotLongUcnInNumber(), 0));
test("spotNamedUcnInNumber", () => assert.equal(spotNamedUcnInNumber(), 0));
test("spotBackslashBeforeURaw", () => assert.equal(spotBackslashBeforeURaw(), 0));
test("spotBackslashBeforeUpperURaw", () => assert.equal(spotBackslashBeforeUpperURaw(), 0));

// The loops are proved to read as the rules do; Node runs them on seeded texts too, so its strings are the proofs'. For
// each of the twelve readings the loop records the rules' comments and blanks their characters, one UTF-16 code unit at
// a time, and the agreement blanks a character exactly where all twelve do and counts a comment exactly where all twelve
// record it from the same slash to the same newline, on the line lineBreaks counts.
test("in Node, the C reading's loops read as its rules do, and agree the twelve readings as the rules say", () => {
  const pieces = ["//", "/*", "*/", "\"", "'", "\\", "\n", "\\\n", "??/", "??/\n", "\\ \n", "\\\t\n", "??/ \n", "\r", "\r\n", "\\\r",
    "\\\r\n", "R\"x(", ")x\"", "u8R\"(", ")\"", "1'0", "'ab'", " ", "x", "0", "u8", "L", ".", "e+", "\\\n\r", "\\ \n\r", "R\"0123456789abcdef0(",
    "R\"a b(", "R\"$(", ")$\"", "R\"a\\\n(", "#", "%:", "??=", "#define X \\\n", "// c", "\t", "\v", "\f", "??)", "u", "8", "R", "p-", "_",
    "\uD800", "\u{1F600}", "$", "é", "}", "\\u00A9", "\\u00e9", "\\U0001F600", "\\N{X}", "\\u00", "\\u", "\\U", "1", "a", "'a", ".1", "©",
    "# \"foo\" 1©\n", "# \"foo\" $R\"(\n"];
  let seed = 20261210;
  const next = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 65536) % n;
  };
  for (let round = 0; round < 1500; round++) {
    let text = "";
    for (let count = 1 + next(10); count > 0; count--) text += pieces[next(pieces.length) % pieces.length];
    const readings = Array.from({ length: 12 }, (_, n) => readingOf(n));
    for (const [n, r] of readings.entries()) {
      const where = JSON.stringify([text, n]);
      const loop = readCText(text, r);
      assert.deepEqual(loop.starts, readComments(text, r), where);
      assert.deepEqual(loop.ends, loop.starts.map(start => lineEndFrom(text, r, start, start)), where);
      assert.equal(loop.code, readMask(text, r, false), where);
      assert.equal(loop.uncommented, readMask(text, r, true), where);
    }
    const agreed = agreeReadings(text);
    const blanked = (commentsOnly: boolean) => text.split("").map((unit, index) => readings.every(r => readMask(text, r, commentsOnly).slice(index, index + 1) === " ") ? " " : unit).join("");
    assert.equal(agreed.code, blanked(false), text);
    assert.equal(agreed.uncommented, blanked(true), text);
    const recorded = readComments(text, readings[0]!).filter(start => readings.every(r => readComments(text, r).includes(start) && lineEndFrom(text, r, start, start) === lineEndFrom(text, readings[0]!, start, start)));
    assert.deepEqual(agreed.starts, recorded, text);
    assert.deepEqual(agreed.ends, recorded.map(start => lineEndFrom(text, readings[0]!, start, start)), text);
    assert.deepEqual(commentLines(text, agreed.starts), agreed.starts.map(start => 1 + lineBreaks(text, start)), text);
  }
});

// Each refuted spot claims a wrong answer to a SPOT the core proves, and must not prove.

// pdd_refute: raw_string_comment_counts
//@ skip
//@ ensures \result === 1
export function refuteRawStringHidesComment(): number {
  return spotRawStringHidesComment();
}

// pdd_refute: iso_c_reads_raw_strings
//@ skip
//@ ensures \result === 0
export function refuteNoRawStringInIsoC(): number {
  return spotNoRawStringInIsoC();
}

// pdd_refute: refused_delimiter_ends_at_its_line
//@ skip
//@ ensures \result === 1
export function refuteRefusedDelimiter(): number {
  return spotRefusedDelimiter();
}

// pdd_refute: gcc_takes_a_dollar_delimiter
//@ skip
//@ ensures \result === 0
export function refuteDollarDelimiterGcc(): number {
  return spotDollarDelimiterGcc();
}

// pdd_refute: multi_character_constant_ends_early
//@ skip
//@ ensures \result === 1
export function refuteMultiCharConstant(): number {
  return spotMultiCharConstant();
}

// pdd_refute: c23_quote_opens_a_constant
//@ skip
//@ ensures \result === 1
export function refuteDigitSeparator(): number {
  return spotDigitSeparator();
}

// pdd_refute: trigraph_backslash_escapes_nothing
//@ skip
//@ ensures \result === 1
export function refuteTrigraphEscape(): number {
  return spotTrigraphEscape();
}

// pdd_refute: spaced_splice_ignored_by_gcc
//@ skip
//@ ensures \result === 2
export function refuteSpacedSplice(): number {
  return spotSpacedSplice();
}

// pdd_refute: clang_splits_lf_cr
//@ skip
//@ ensures \result === 2
export function refuteLfCrSpliceClang(): number {
  return spotLfCrSpliceClang();
}

// pdd_refute: digraph_opens_no_directive
//@ skip
//@ ensures \result === 1
export function refuteDigraphDirective(): number {
  return spotDigraphDirective();
}

// pdd_refute: block_comment_ends_the_line_start
//@ skip
//@ ensures \result === 1
export function refuteBlockBeforeHash(): number {
  return spotBlockBeforeHash();
}

// pdd_refute: lone_carriage_return_continues_the_comment
//@ skip
//@ ensures \result === 1
export function refuteLoneCarriageReturn(): number {
  return spotLoneCarriageReturn();
}

// pdd_refute: number_takes_a_quote_and_sign
//@ skip
//@ ensures \result === 1
export function refuteNumberStopsAtQuote(): number {
  return spotNumberStopsAtQuote();
}

// pdd_refute: tilde_refused_in_a_delimiter
//@ skip
//@ ensures \result === 1
export function refuteTildeDelimiter(): number {
  return spotTildeDelimiter();
}

// pdd_refute: raw_string_after_an_identifier
//@ skip
//@ ensures \result === 0
export function refuteRawAfterIdentifier(): number {
  return spotRawAfterIdentifier();
}

// pdd_refute: space_taken_in_a_delimiter
//@ skip
//@ ensures \result === 0
export function refuteSpaceDelimiter(): number {
  return spotSpaceDelimiter();
}

// pdd_refute: gcc_takes_an_at_sign_delimiter
//@ skip
//@ ensures \result === 0
export function refuteAtDelimiterGcc(): number {
  return spotAtDelimiterGcc();
}

// pdd_refute: hash_mid_line_opens_a_directive
//@ skip
//@ ensures \result === 0
export function refuteMidLineHashNotDirective(): number {
  return spotMidLineHashNotDirective();
}

// pdd_refute: c17_reads_no_trigraph_directive
//@ skip
//@ ensures \result === 1
export function refuteTrigraphDirective(): number {
  return spotTrigraphDirective();
}

// pdd_refute: digit_after_a_letter_opens_a_number
//@ skip
//@ ensures \result === 0
export function refuteDigitAfterLetter(): number {
  return spotDigitAfterLetter();
}

// pdd_refute: dollar_before_raw_string_counts_its_comment
//@ skip
//@ ensures \result === 1
export function refuteDollarBeforeRaw(): number {
  return spotDollarBeforeRaw();
}

// pdd_refute: letter_past_ascii_before_raw_string_counts_its_comment
//@ skip
//@ ensures \result === 1
export function refuteNonAsciiBeforeRaw(): number {
  return spotNonAsciiBeforeRaw();
}

// pdd_refute: brace_before_raw_string_counts_its_comment
//@ skip
//@ ensures \result === 1
export function refuteBraceBeforeRaw(): number {
  return spotBraceBeforeRaw();
}

// pdd_refute: ucn_before_raw_string_counts_its_comment
//@ skip
//@ ensures \result === 1
export function refuteUcnBeforeRaw(): number {
  return spotUcnBeforeRaw();
}

// pdd_refute: part_ucn_before_raw_string_stops_the_reading
//@ skip
//@ ensures \result === 0
export function refutePartUcnBeforeRaw(): number {
  return spotPartUcnBeforeRaw();
}

// pdd_refute: letter_past_ascii_ends_a_c23_number
//@ skip
//@ ensures \result === 1
export function refuteNonAsciiInNumber(): number {
  return spotNonAsciiInNumber();
}

// pdd_refute: dollar_ends_a_c23_number
//@ skip
//@ ensures \result === 1
export function refuteDollarInNumber(): number {
  return spotDollarInNumber();
}

// pdd_refute: ucn_ends_a_c23_number
//@ skip
//@ ensures \result === 1
export function refuteUcnInNumber(): number {
  return spotUcnInNumber();
}

// pdd_refute: digit_after_ucn_continues_an_identifier
//@ skip
//@ ensures \result === 1
export function refuteUcnBeforeNumber(): number {
  return spotUcnBeforeNumber();
}

// pdd_refute: c17_reading_stops_in_a_number
//@ skip
//@ ensures \result === 0
export function refuteNoStopInC17(): number {
  return spotNoStopInC17();
}

// pdd_refute: a_stopped_directive_is_blanked
//@ skip
//@ ensures \result === "      \nx"
export function refuteStopInDirective(): string {
  return spotStopInDirective();
}

// pdd_refute: a_stop_token_is_a_comment
//@ skip
//@ ensures \result === true
export function refuteStopToken(): boolean {
  return spotStopToken();
}

// pdd_refute: gnu17_reads_a_digit_separator
//@ skip
//@ ensures \result === 0
export function refuteGnu17NoDigitSeparator(): number {
  return spotGnu17NoDigitSeparator();
}

// pdd_refute: dot_number_runs_past_a_dollar
//@ skip
//@ ensures \result === 1
export function refuteDotNumberStops(): number {
  return spotDotNumberStops();
}

// pdd_refute: long_ucn_before_raw_string_counts_its_comment
//@ skip
//@ ensures \result === 1
export function refuteLongUcnBeforeRaw(): number {
  return spotLongUcnBeforeRaw();
}

// pdd_refute: long_ucn_ends_a_c23_number
//@ skip
//@ ensures \result === 1
export function refuteLongUcnInNumber(): number {
  return spotLongUcnInNumber();
}

// pdd_refute: named_ucn_ends_a_c23_number
//@ skip
//@ ensures \result === 1
export function refuteNamedUcnInNumber(): number {
  return spotNamedUcnInNumber();
}

// pdd_refute: backslash_before_ur_opens_a_raw_string
//@ skip
//@ ensures \result === 1
export function refuteBackslashBeforeURaw(): number {
  return spotBackslashBeforeURaw();
}

// pdd_refute: backslash_before_upper_ur_opens_a_raw_string
//@ skip
//@ ensures \result === 1
export function refuteBackslashBeforeUpperURaw(): number {
  return spotBackslashBeforeUpperURaw();
}

// pdd_refute: a_stopped_directive_blanks_its_literal
//@ skip
//@ ensures \result === "#d \"  \" $R\"\nx"
export function refuteStopInDirectiveLiteral(): string {
  return spotStopInDirectiveLiteral();
}

// pdd_refute: iso_c23_reads_raw_strings
//@ skip
//@ ensures \result === 0
export function refuteNoRawStringInIsoC23(): number {
  return spotNoRawStringInIsoC23();
}

// pdd_refute: an_unclosed_raw_string_ends_past_the_text
//@ skip
//@ ensures \result === 10
export function refuteUnclosedRawEnd(): number {
  return spotUnclosedRawEnd();
}

// pdd_refute: crlf_ends_a_spliced_comment
//@ skip
//@ ensures \result === 2
export function refuteCrLfSplice(): number {
  return spotCrLfSplice();
}

// pdd_refute: a_lone_carriage_return_ends_no_line
//@ skip
//@ ensures \result === 2
export function refuteCommentLineAfterCrLf(): number {
  return spotCommentLineAfterCrLf();
}

// pdd_refute: one_reading_counts_a_raw_string_comment
//@ skip
//@ ensures \result === 1
export function refuteAgreedRawStringHidesComment(): number {
  return spotAgreedRawStringHidesComment();
}

// pdd_refute: an_agreed_comment_starts_at_its_line
//@ skip
//@ ensures \result === 0
export function refuteAgreedComment(): number {
  return spotAgreedComment();
}

// pdd_refute: agreed_code_keeps_a_literal
//@ skip
//@ ensures \result === "a"
export function refuteAgreedCodeBlanksLiteral(): string {
  return spotAgreedCodeBlanksLiteral();
}

// pdd_refute: agreed_uncommented_text_blanks_a_literal
//@ skip
//@ ensures \result === " "
export function refuteAgreedUncommentedKeepsLiteral(): string {
  return spotAgreedUncommentedKeepsLiteral();
}

// pdd_refute: an_agreed_comment_after_crlf_is_on_line_3
//@ skip
//@ ensures \result === 3
export function refuteAgreedCommentLine(): number {
  return spotAgreedCommentLine();
}
