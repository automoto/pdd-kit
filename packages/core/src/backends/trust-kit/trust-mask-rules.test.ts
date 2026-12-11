import assert from "node:assert/strict";
import { test } from "node:test";

import {
  attributeLineFlags, attributeLinesRule, isWhite, lineCommentsRule, lineEndRule, maskText, newlinesBefore,
  spotAttributeLine, spotBlockBlankedInBoth, spotBracketAfterCode, spotCommentAfterBlock, spotCommentEndsAtLine,
  spotCommentOnSecondLine, spotDirectiveContinued, spotDirectiveEndsAtNewline, spotEscapedCharLiteral,
  spotEscapedQuoteInC, spotFourOctalDigits, spotFourQuoteRaw, spotHashInTypeScript, spotHashMidLine,
  spotHexEscapeLiteral, spotIndentedDirective, spotInterpolatedVerbatim, spotListAfterNoBreakSpace, spotLoneQuoteInC,
  spotMaskKeepsLength, spotMixedLine, spotNestedListSpansNewline, spotNewlineKept, spotNewlineKeptUncommented, spotLineSeparatorEndsComment, spotParagraphSeparatorLine, spotLineSeparatorInString, spotLineSeparatorInC, spotLineSeparatorKept, spotSingleHexEscape, spotUnicodeEscape, spotSimpleEscape,
  spotNoRawStringInC, spotOctalEscapeLiteral, spotQuoteInCharLiteral, spotSecondAttributeList, spotSingleQuotedString,
  spotSlashesInBlock, spotSlashesInDirective, spotSlashesInRawString, spotSlashesInString, spotSlashesInTemplate,
  spotSpaceBeforeSecondList, spotStringEndsAtNewline, spotUncommentedKeepsLength, spotVerbatimBackslash,
  spotVerbatimDoubledQuote, spotWhiteAfterList, uncommentedRule,
} from "./trust-mask-rules.ts";

// The SPOTs of the masking, proved with the core.
test("spotMaskKeepsLength", () => assert.equal(spotMaskKeepsLength(), 11));
test("spotUncommentedKeepsLength", () => assert.equal(spotUncommentedKeepsLength(), 9));
test("spotNewlineKept", () => assert.equal(spotNewlineKept(), "\n"));
test("spotNewlineKeptUncommented", () => assert.equal(spotNewlineKeptUncommented(), "\n"));
test("spotLineSeparatorEndsComment", () => assert.equal(spotLineSeparatorEndsComment(), true));
test("spotParagraphSeparatorLine", () => assert.equal(spotParagraphSeparatorLine(), true));
test("spotLineSeparatorInString", () => assert.equal(spotLineSeparatorInString(), 0));
test("spotLineSeparatorInC", () => assert.equal(spotLineSeparatorInC(), true));
test("spotLineSeparatorKept", () => assert.equal(spotLineSeparatorKept(), true));
test("spotSingleHexEscape", () => assert.equal(spotSingleHexEscape(), 5));
test("spotUnicodeEscape", () => assert.equal(spotUnicodeEscape(), 8));
test("spotSimpleEscape", () => assert.equal(spotSimpleEscape(), 4));
test("spotCommentEndsAtLine", () => assert.equal(spotCommentEndsAtLine(), true));
test("spotCommentOnSecondLine", () => assert.equal(spotCommentOnSecondLine(), true));
test("spotSlashesInString", () => assert.equal(spotSlashesInString(), 0));
test("spotSlashesInTemplate", () => assert.equal(spotSlashesInTemplate(), 0));
test("spotQuoteInCharLiteral", () => assert.equal(spotQuoteInCharLiteral(), true));
test("spotIndentedDirective", () => assert.equal(spotIndentedDirective(), 0));
test("spotHashMidLine", () => assert.equal(spotHashMidLine(), true));
test("spotDirectiveEndsAtNewline", () => assert.equal(spotDirectiveEndsAtNewline(), true));
test("spotDirectiveContinued", () => assert.equal(spotDirectiveContinued(), 0));
test("spotSingleQuotedString", () => assert.equal(spotSingleQuotedString(), 0));
test("spotEscapedCharLiteral", () => assert.equal(spotEscapedCharLiteral(), true));
test("spotLoneQuoteInC", () => assert.equal(spotLoneQuoteInC(), true));
test("spotInterpolatedVerbatim", () => assert.equal(spotInterpolatedVerbatim(), true));
test("spotFourQuoteRaw", () => assert.equal(spotFourQuoteRaw(), 0));
test("spotStringEndsAtNewline", () => assert.equal(spotStringEndsAtNewline(), true));
test("spotBlockBlankedInBoth", () => assert.equal(spotBlockBlankedInBoth(), true));
test("spotSlashesInBlock", () => assert.equal(spotSlashesInBlock(), 0));
test("spotCommentAfterBlock", () => assert.equal(spotCommentAfterBlock(), true));
test("spotSlashesInDirective", () => assert.equal(spotSlashesInDirective(), 0));
test("spotHashInTypeScript", () => assert.equal(spotHashInTypeScript(), true));
test("spotVerbatimBackslash", () => assert.equal(spotVerbatimBackslash(), true));
test("spotEscapedQuoteInC", () => assert.equal(spotEscapedQuoteInC(), 0));
test("spotVerbatimDoubledQuote", () => assert.equal(spotVerbatimDoubledQuote(), 0));
test("spotSlashesInRawString", () => assert.equal(spotSlashesInRawString(), 0));
test("spotNoRawStringInC", () => assert.equal(spotNoRawStringInC(), true));
test("spotHexEscapeLiteral", () => assert.equal(spotHexEscapeLiteral(), 6));
test("spotOctalEscapeLiteral", () => assert.equal(spotOctalEscapeLiteral(), 6));
test("spotFourOctalDigits", () => assert.equal(spotFourOctalDigits(), 0));
test("spotBracketAfterCode", () => assert.equal(spotBracketAfterCode(), true));
test("spotSecondAttributeList", () => assert.equal(spotSecondAttributeList(), true));
test("spotAttributeLine", () => assert.equal(spotAttributeLine(), true));
test("spotSpaceBeforeSecondList", () => assert.equal(spotSpaceBeforeSecondList(), true));
test("spotNestedListSpansNewline", () => assert.equal(spotNestedListSpansNewline(), true));
test("spotMixedLine", () => assert.equal(spotMixedLine(), true));
test("spotListAfterNoBreakSpace", () => assert.equal(spotListAfterNoBreakSpace(), true));
test("spotWhiteAfterList", () => assert.equal(spotWhiteAfterList(), true));

// The proof reads a text one character at a time, and Node one UTF-16 code unit at a time. Both read the rules alike, so
// in Node too the masking must answer as its rules do, surrogates and all.
test("in Node, the masking records the line comments and blanks the comments its rules read, one UTF-16 code unit at a time", () => {
  const pieces = ["/", "*", "\n", "\r", "\\", "\"", "'", "`", "#", "@", "$", " ", "\t", "x", "0", "//", "/*", "*/", "\"\"\"", "@\"", "$@\"",
    "'\\x41'", "'\\u0041'", "'\\0'", "'a'", "\\\n", "\uD800", "\uDC00", "\u{1F600}", "'\u{1F600}'", "\u2028", "\u2029", "\u0085"];
  let seed = 20261210;
  const next = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 65536) % n;
  };
  for (let round = 0; round < 3000; round++) {
    let text = "";
    // `% pieces.length` makes the index a number by how it is built, as the trust gate's accessor check asks of a key.
    for (let count = next(16); count > 0; count--) text += pieces[next(pieces.length) % pieces.length];
    for (const [cLike, csharp] of [[false, false], [true, false], [true, true]] as const) {
      const masked = maskText(text, cLike, csharp);
      const comments = lineCommentsRule(text, cLike, csharp, 0, 0, true);
      const where = JSON.stringify([text, cLike, csharp]);
      assert.equal(masked.uncommented, uncommentedRule(text, cLike, csharp, 0, 0, true, false), where);
      assert.deepEqual(masked.starts, comments, where);
      assert.deepEqual(masked.ends, comments.map(start => lineEndRule(text, cLike, start)), where);
      assert.deepEqual(masked.lines, comments.map(start => 1 + newlinesBefore(text, cLike, start)), where);
    }
  }
});

// The attribute scan's contract read as JavaScript: Node's attribute lines are the ones the rule gives, one UTF-16 code
// unit at a time, and its white space is JavaScript's own.
test("in Node, the attribute scan flags the lines its rule flags, one UTF-16 code unit at a time, with JavaScript's white space", () => {
  const pieces = ["[", "]", "\n", " ", "\t", "x", "[A]", "[B(\"  \")]", "    [", "]\n", "\u00a0", "\u2028", "\uD800", "\u{1F600}"];
  let seed = 20261211;
  const next = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 65536) % n;
  };
  for (let round = 0; round < 3000; round++) {
    let code = "";
    for (let count = next(14); count > 0; count--) code += pieces[next(pieces.length) % pieces.length];
    assert.deepEqual(attributeLineFlags(code), attributeLinesRule(code, 0, 0, 0, false, true), JSON.stringify(code));
  }
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isWhite(c), /^\s$/.test(c), `U+${unit.toString(16)}`);
  }
  assert.equal(isWhite("\u{1F600}"), false);
});

// Each refuted spot claims a wrong answer to a SPOT the core proves, and must not prove.

// pdd_refute: masking_drops_a_character
//@ skip
//@ ensures \result === 10
export function refuteLengthChanges(): number {
  return spotMaskKeepsLength();
}

// pdd_refute: newline_blanked
//@ skip
//@ ensures \result === " "
export function refuteNewlineBlanked(): string {
  return spotNewlineKept();
}

// pdd_refute: quote_in_a_character_literal_opens_a_string
//@ skip
//@ ensures \result === false
export function refuteQuoteOpensString(): boolean {
  return spotQuoteInCharLiteral();
}

// pdd_refute: comment_runs_past_its_line
//@ skip
//@ ensures \result === false
export function refuteCommentCrossesLine(): boolean {
  return spotCommentEndsAtLine();
}

// pdd_refute: comment_recorded_inside_a_string
//@ skip
//@ ensures \result === 1
export function refuteSlashesInString(): number {
  return spotSlashesInString();
}

// pdd_refute: comment_recorded_on_a_preprocessor_line
//@ skip
//@ ensures \result === 1
export function refuteSlashesInDirective(): number {
  return spotSlashesInDirective();
}

// pdd_refute: comment_recorded_inside_a_raw_string
//@ skip
//@ ensures \result === 1
export function refuteSlashesInRawString(): number {
  return spotSlashesInRawString();
}

// pdd_refute: block_comment_kept_in_the_uncommented_text
//@ skip
//@ ensures \result === false
export function refuteBlockKept(): boolean {
  return spotBlockBlankedInBoth();
}

// pdd_refute: hexadecimal_escape_ends_at_its_first_digit
//@ skip
//@ ensures \result === 5
export function refuteHexEscapeShort(): number {
  return spotHexEscapeLiteral();
}

// pdd_refute: octal_escape_takes_four_digits
//@ skip
//@ ensures \result === 7
export function refuteFourOctalDigits(): number {
  return spotFourOctalDigits();
}

// pdd_refute: bracket_after_code_opens_an_attribute_list
//@ skip
//@ ensures \result === false
export function refuteBracketAfterCode(): boolean {
  return spotBracketAfterCode();
}

// pdd_refute: attribute_line_not_flagged
//@ skip
//@ ensures \result === false
export function refuteAttributeLine(): boolean {
  return spotAttributeLine();
}

// pdd_refute: code_after_a_list_leaves_an_attribute_line
//@ skip
//@ ensures \result === false
export function refuteMixedLine(): boolean {
  return spotMixedLine();
}

// pdd_refute: line_separator_continues_a_comment
//@ skip
//@ ensures \result === false
export function refuteLineSeparatorEndsComment(): boolean {
  return spotLineSeparatorEndsComment();
}

// pdd_refute: paragraph_separator_ends_no_line
//@ skip
//@ ensures \result === false
export function refuteParagraphSeparatorLine(): boolean {
  return spotParagraphSeparatorLine();
}

// pdd_refute: line_separator_ends_a_string
//@ skip
//@ ensures \result === 1
export function refuteLineSeparatorInString(): number {
  return spotLineSeparatorInString();
}

// pdd_refute: c_ends_a_comment_at_a_line_separator
//@ skip
//@ ensures \result === false
export function refuteLineSeparatorInC(): boolean {
  return spotLineSeparatorInC();
}

// pdd_refute: line_separator_blanked
//@ skip
//@ ensures \result === false
export function refuteLineSeparatorKept(): boolean {
  return spotLineSeparatorKept();
}

// pdd_refute: one_hex_digit_ends_no_literal
//@ skip
//@ ensures \result === 0
export function refuteSingleHexEscape(): number {
  return spotSingleHexEscape();
}

// pdd_refute: four_hex_digits_end_no_literal
//@ skip
//@ ensures \result === 0
export function refuteUnicodeEscape(): number {
  return spotUnicodeEscape();
}

// pdd_refute: simple_escape_ends_no_literal
//@ skip
//@ ensures \result === 0
export function refuteSimpleEscape(): number {
  return spotSimpleEscape();
}
