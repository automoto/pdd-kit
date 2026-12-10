import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAttributeClosingQuoteHiddenAlone,
  spotAttributeStringIsSpec,
  spotBlockCommentClosesAtItsFirstClose,
  spotEscapedQuoteStaysInTheString,
  spotLineCommentStopsAtLineEnd,
  spotNestedCommentClosesAtItsMatch,
  spotOpenAttributeStringHidesItsLineBreak,
  spotOrdinaryCSharpStringIsNoSpec,
  spotSingleQuotedStringRunsToItsQuote,
  spotSpecLineHidesItsMarker,
  spotSpecLineIsSpecToItsEnd,
  spotTripleQuotedStringClosesAtItsFirstTriple,
} from "./mask-rules.ts";

// The spot functions sit in mask-rules.ts, beside the helpers maskSpans' contract names: lsc writes an imported
// function's contract into this module without those helpers, so it can't build here. Each refuted spot below claims a
// wrong answer from a spot function's proved contract, and must not prove.

test("spotLineCommentStopsAtLineEnd", () => assert.equal(spotLineCommentStopsAtLineEnd(), 4));
test("spotSpecLineHidesItsMarker", () => assert.equal(spotSpecLineHidesItsMarker(), 3));
test("spotSpecLineIsSpecToItsEnd", () => assert.equal(spotSpecLineIsSpecToItsEnd(), 4));
test("spotSingleQuotedStringRunsToItsQuote", () => assert.equal(spotSingleQuotedStringRunsToItsQuote(), 5));
test("spotEscapedQuoteStaysInTheString", () => assert.equal(spotEscapedQuoteStaysInTheString(), 4));
test("spotBlockCommentClosesAtItsFirstClose", () => assert.equal(spotBlockCommentClosesAtItsFirstClose(), 6));
test("spotNestedCommentClosesAtItsMatch", () => assert.equal(spotNestedCommentClosesAtItsMatch(), 8));
test("spotTripleQuotedStringClosesAtItsFirstTriple", () => assert.equal(spotTripleQuotedStringClosesAtItsFirstTriple(), 7));
test("spotOrdinaryCSharpStringIsNoSpec", () => assert.equal(spotOrdinaryCSharpStringIsNoSpec(), 0));
test("spotAttributeStringIsSpec", () => assert.equal(spotAttributeStringIsSpec(), 1));
test("spotAttributeClosingQuoteHiddenAlone", () => assert.equal(spotAttributeClosingQuoteHiddenAlone(), 13));
test("spotOpenAttributeStringHidesItsLineBreak", () => assert.equal(spotOpenAttributeStringHidesItsLineBreak(), 13));

// pdd_refute: line_comment_runs_to_the_end
//@ skip
//@ ensures \result === 6
export function refuteLineCommentRunsToTheEnd(): number {
  return spotLineCommentStopsAtLineEnd();
}

// pdd_refute: spec_line_hidden_whole
//@ skip
//@ ensures \result === 4
export function refuteSpecLineHiddenWhole(): number {
  return spotSpecLineHidesItsMarker();
}

// pdd_refute: spec_line_spec_past_its_end
//@ skip
//@ ensures \result === 6
export function refuteSpecLineSpecPastItsEnd(): number {
  return spotSpecLineIsSpecToItsEnd();
}

// pdd_refute: double_quote_closes_a_single_quoted_string
//@ skip
//@ ensures \result === 2
export function refuteDoubleQuoteClosesASingleQuotedString(): number {
  return spotSingleQuotedStringRunsToItsQuote();
}

// pdd_refute: escaped_quote_closes_the_string
//@ skip
//@ ensures \result === 3
export function refuteEscapedQuoteClosesTheString(): number {
  return spotEscapedQuoteStaysInTheString();
}

// pdd_refute: c_like_block_comments_nest
//@ skip
//@ ensures \result === 8
export function refuteCLikeBlockCommentsNest(): number {
  return spotBlockCommentClosesAtItsFirstClose();
}

// pdd_refute: lean_comment_closes_at_the_inner_close
//@ skip
//@ ensures \result === 6
export function refuteLeanCommentClosesAtTheInnerClose(): number {
  return spotNestedCommentClosesAtItsMatch();
}

// pdd_refute: triple_quoted_string_runs_to_the_last_triple
//@ skip
//@ ensures \result === 11
export function refuteTripleQuotedStringRunsToTheLastTriple(): number {
  return spotTripleQuotedStringClosesAtItsFirstTriple();
}

// pdd_refute: ordinary_csharp_string_is_spec
//@ skip
//@ ensures \result === 1
export function refuteOrdinaryCSharpStringIsSpec(): number {
  return spotOrdinaryCSharpStringIsNoSpec();
}

// pdd_refute: attribute_string_is_no_spec
//@ skip
//@ ensures \result === 0
export function refuteAttributeStringIsNoSpec(): number {
  return spotAttributeStringIsSpec();
}

// pdd_refute: closing_quote_mask_runs_on
//@ skip
//@ ensures \result === 15
export function refuteClosingQuoteMaskRunsOn(): number {
  return spotAttributeClosingQuoteHiddenAlone();
}

// pdd_refute: open_attribute_string_hides_the_next_line
//@ skip
//@ ensures \result === 14
export function refuteOpenAttributeStringHidesTheNextLine(): number {
  return spotOpenAttributeStringHidesItsLineBreak();
}
