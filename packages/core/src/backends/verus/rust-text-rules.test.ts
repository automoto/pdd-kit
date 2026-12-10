import { test } from "node:test";
import assert from "node:assert/strict";

import {
  attributeOpenRule,
  attributeRanges,
  bracketDepth,
  closesBracket,
  closeRule,
  closingBracket,
  isAsciiWordChar,
  isJsSpace,
  lineOf,
  newlinesBefore,
  newlinesBeforeText,
  rustSpans,
  spanRule,
  spotAttributeOpen,
  spotAttributeRanges,
  spotAsciiWordChars,
  spotEscapedLineBreaks,
  spotHexDigits,
  spotOuterBlockRange,
  spotStringOnSecondLine,
  spotByteChar,
  spotCString,
  spotCRawString,
  spotByteRawString,
  spotByteString,
  spotCharLiteral,
  spotClosingBracket,
  spotEscapedQuote,
  spotHexEscapeChar,
  spotIdentifierEndingInR,
  spotLifetimeIsCode,
  spotLineCommentEnd,
  spotNestedComment,
  spotOuterBlockOnly,
  spotPlainCodeNoSpans,
  spotRawStringHashes,
  spotStringSpanEnd,
  spotThirdLine,
  spotTwoAttributes,
  spotUnclosedBracket,
  spotUnclosedString,
  spotUnicodeEscapeChar,
  spotVerusInsideWord,
  spotVerusOpen,
  spotVerusOpenAcrossSpaces,
  spotWordBefore,
  spotWordWithDigit,
  startsNothing,
  verusBlocks,
  verusOpenRule,
  wordBefore,
} from "./rust-text-rules.ts";
import { attributes, maskRust, wordEndingAt } from "./rusttext.ts";

// Each refuted spot below claims a wrong answer from a spot's proved contract, and must not prove.

// pdd_refute: block_comments_do_not_nest
//@ skip
//@ ensures \result === 12
export function refuteNestedComment(): number {
  return spotNestedComment();
}

// pdd_refute: line_comment_takes_its_newline
//@ skip
//@ ensures \result === 5
export function refuteLineCommentEnd(): number {
  return spotLineCommentEnd();
}

// pdd_refute: raw_string_closes_at_plain_quote
//@ skip
//@ ensures \result === 5
export function refuteRawStringHashes(): number {
  return spotRawStringHashes();
}

// pdd_refute: escaped_quote_closes
//@ skip
//@ ensures \result === 4
export function refuteEscapedQuote(): number {
  return spotEscapedQuote();
}

// pdd_refute: lifetime_is_char_literal
//@ skip
//@ ensures \result === 3
export function refuteLifetimeIsCode(): number {
  return spotLifetimeIsCode();
}

// pdd_refute: identifier_r_opens_raw_string
//@ skip
//@ ensures \result === 5
export function refuteIdentifierEndingInR(): number {
  return spotIdentifierEndingInR();
}

// pdd_refute: plain_code_has_a_literal
//@ skip
//@ ensures \result === 1
export function refutePlainCodeNoSpans(): number {
  return spotPlainCodeNoSpans();
}

// pdd_refute: first_closing_bracket_closes
//@ skip
//@ ensures \result === 5
export function refuteClosingBracket(): number {
  return spotClosingBracket();
}

// pdd_refute: lines_count_from_zero
//@ skip
//@ ensures \result === 2
export function refuteThirdLine(): number {
  return spotThirdLine();
}

// pdd_refute: word_takes_words_before
//@ skip
//@ ensures \result === "let foo"
export function refuteWordBefore(): string {
  return spotWordBefore();
}

// pdd_refute: verus_inside_identifier_opens
//@ skip
//@ ensures \result === 7
export function refuteVerusInsideWord(): number {
  return spotVerusInsideWord();
}

// pdd_refute: inner_verus_block_separate
//@ skip
//@ ensures \result === 2
export function refuteOuterBlockOnly(): number {
  return spotOuterBlockOnly();
}

// pdd_refute: inner_attribute_missed
//@ skip
//@ ensures \result === 1
export function refuteTwoAttributes(): number {
  return spotTwoAttributes();
}

// pdd_refute: last_lowercase_letter_missed
//@ skip
//@ ensures \result === false
export function refuteAsciiWordChars(): boolean {
  return spotAsciiWordChars()[3]!;
}

// pdd_refute: first_uppercase_hex_digit_missed
//@ skip
//@ ensures \result === false
export function refuteHexDigits(): boolean {
  return spotHexDigits()[4]!;
}

// pdd_refute: escaped_line_separator_is_a_char
//@ skip
//@ ensures \result === 4
export function refuteEscapedLineBreaks(): number {
  return spotEscapedLineBreaks()[0]!;
}

test("spots", () => {
  assert.equal(spotNestedComment(), 17);
  assert.equal(spotLineCommentEnd(), 4);
  assert.equal(spotRawStringHashes(), 8);
  assert.equal(spotEscapedQuote(), 6);
  assert.equal(spotCharLiteral(), 3);
  assert.equal(spotLifetimeIsCode(), 0);
  assert.equal(spotUnicodeEscapeChar(), 11);
  assert.equal(spotHexEscapeChar(), 6);
  assert.equal(spotIdentifierEndingInR(), 1);
  assert.equal(spotByteString(), 4);
  assert.equal(spotUnclosedString(), 4);
  assert.equal(spotPlainCodeNoSpans(), 0);
  assert.equal(spotStringSpanEnd(), 3);
  assert.equal(spotClosingBracket(), 6);
  assert.equal(spotUnclosedBracket(), 2);
  assert.equal(spotThirdLine(), 3);
  assert.equal(spotWordBefore(), "foo");
  assert.equal(spotWordWithDigit(), "a9");
  assert.equal(spotVerusOpen(), 7);
  assert.equal(spotVerusOpenAcrossSpaces(), 8);
  assert.equal(spotVerusInsideWord(), 0);
  assert.equal(spotAttributeOpen(), 4);
  assert.equal(spotOuterBlockOnly(), 1);
  assert.equal(spotTwoAttributes(), 2);
  assert.equal(spotByteRawString(), 7);
  assert.equal(spotCRawString(), 7);
  assert.equal(spotCString(), 4);
  assert.equal(spotByteChar(), 4);
  assert.equal(spotStringOnSecondLine(), 2);
  assert.deepEqual(spotOuterBlockRange(), [6, 18]);
  assert.deepEqual(spotAttributeRanges(), [0, 1, 4, 5, 7, 10]);
  assert.deepEqual(spotAsciiWordChars(), [true, true, true, true, true, true, true, false, false, false, false, false, false, false, false, false]);
  assert.deepEqual(spotHexDigits(), [true, true, true, true, true, true, false, false, false, false, false, false]);
  assert.deepEqual(spotEscapedLineBreaks(), [0, 0, 0, 0, 4]);
});

test("the space rule is JavaScript's \\s on every UTF-16 unit", () => {
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isJsSpace(c), /\s/.test(c), `U+${unit.toString(16)}`);
  }
});

test("the contracts hold in Node on astral characters and lone surrogates", () => {
  // Rust text with what the proofs' strings can't hold or count as Node does: astral characters and lone surrogates.
  const samples = [
    "let s = \"😀\"; // é\n'😀' x",
    "a\uD800 /* \uDC00 /* 😀 */ */ 'b' '\uD800' '\\u{1F600}'",
    "r#\"😀\"# c\"é\" b'\\'' br##\"x\"#\"##",
    "#[cfg(x)] 😀 #\u3000!\u2028[y] verus\u00a0!{ fn f() { verus!{} } } xverus!{}",
    "fn 未验证() -> u8 { (1 + [2][0]) } \"open",
  ];
  for (const text of samples) {
    const chars = Array.from(text);
    const spans = rustSpans(chars);
    const covered = (i: number) => spans.some(span => span.start <= i && i < span.end);
    spans.forEach((span, k) => {
      assert.ok(span.start < span.end && span.end <= chars.length);
      if (k + 1 < spans.length) assert.ok(span.end <= spans[k + 1]!.start);
      const rule = spanRule(chars, span.start);
      assert.deepEqual([rule.end, rule.comment, rule.lineComment], [span.end, span.comment, span.lineComment]);
      assert.equal(span.line, 1 + newlinesBefore(chars, span.start));
    });
    for (let i = 0; i < chars.length; i++) if (!covered(i)) {
      assert.ok(startsNothing(chars, i));
      assert.equal(spanRule(chars, i).end, i);
    }
    for (const code of [text, maskRust(text).code]) {
      for (let open = 0; open <= code.length; open++) {
        const end = closingBracket(code, open);
        assert.ok(end === code.length || open < end && closesBracket(code.slice(end - 1, end)) && bracketDepth(code, open, end) === 0);
        for (let m = open + 1; m < end; m++) if (closesBracket(code.slice(m - 1, m))) assert.notEqual(bracketDepth(code, open, m), 0);
        assert.equal(end, closeRule(code, open, open));
        assert.equal(lineOf(code, open), 1 + newlinesBeforeText(code, open));
        const word = wordBefore(code, open);
        const s = open - word.length;
        assert.equal(code.slice(s, open), word);
        for (let j = s; j < open; j++) assert.ok(isAsciiWordChar(code.slice(j, j + 1)));
        assert.ok(s === 0 || !isAsciiWordChar(code.slice(s - 1, s)));
      }
      const blocks = verusBlocks(code);
      const opens = [...code].map((_, n) => verusOpenRule(code, n)).filter(brace => brace > 0);
      blocks.forEach((block, k) => {
        assert.ok(opens.includes(block.start) && block.end === closeRule(code, block.start, block.start));
        if (k + 1 < blocks.length) assert.ok(block.start < blocks[k + 1]!.start);
        for (let j = 0; j < k; j++) assert.ok(!(blocks[j]!.start <= block.start && block.start < blocks[j]!.end));
      });
      for (const brace of opens) assert.ok(blocks.some(block => block.start <= brace && brace < block.end));
      const found = attributeRanges(code);
      found.forEach((attribute, k) => {
        assert.ok(attribute.open > 0 && attribute.open === attributeOpenRule(code, attribute.start) && attribute.end === closeRule(code, attribute.open, attribute.open));
        if (k + 1 < found.length) assert.ok(attribute.start < found[k + 1]!.start);
      });
      for (let n = 0; n < code.length; n++) if (attributeOpenRule(code, n) > 0) assert.ok(found.some(attribute => attribute.start === n));
    }
  }
});

test("the mask turns code points back into the text's offsets", () => {
  assert.deepEqual(maskRust("let s = \"😀\"; // é\n'😀' x"), {
    code: "let s =     ;     \n     x",
    comments: [{ start: 14, end: 18, line: 1, lineComment: true, text: "// é" }],
    literals: [{ start: 8, end: 12 }, { start: 19, end: 23 }],
  });
  assert.deepEqual(maskRust("a\uD800 /* \uDC00 */ 'b'"), {
    code: "a\uD800            ",
    comments: [{ start: 3, end: 10, line: 1, lineComment: false, text: "/* \uDC00 */" }],
    literals: [{ start: 11, end: 14 }],
  });
  assert.deepEqual(maskRust("r#\"😀\"# c\"é\" b'\\''").literals, [{ start: 0, end: 7 }, { start: 8, end: 12 }, { start: 13, end: 18 }]);
  assert.deepEqual(attributes("#[cfg(x)] 😀 verus!{ fn f() {} }"), [{ start: 0, end: 9, inner: "cfg(x)" }]);
  assert.deepEqual([wordEndingAt("ab cd", 4), wordEndingAt("ab cd", 6), wordEndingAt("ab", -1), wordEndingAt("é_x", 2)], ["cd", "cd", "", "_x"]);
});

// The runner's timeout is the limit: the scan takes about a tenth of a second, and seconds when it checks the #s after
// every code point of the body.
test("a raw string with a wide delimiter and a long body is read in one pass, its #s checked only after a quote", { timeout: 2000 }, () => {
  const source = "let s = r" + "#".repeat(250) + "\"" + "a".repeat(1_000_000) + "\"" + "#".repeat(250) + ";";
  assert.deepEqual(maskRust(source).literals, [{ start: 8, end: 1_000_511 }]);
});
