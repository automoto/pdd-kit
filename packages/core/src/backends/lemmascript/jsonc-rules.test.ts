import { test } from "node:test";
import assert from "node:assert/strict";
import {
  spotBlockComment,
  spotBlockNotClosedByItsOwnStar,
  spotBlockThenLine,
  spotClosesAfterSpaces,
  spotCommaAfterEscapedQuote,
  spotCommaBeforeValue,
  spotCommaInString,
  spotDoubleComma,
  spotEscapedBackslash,
  spotEscapedQuote,
  spotLineComment,
  spotLineCommentAtEnd,
  spotNotClosedAtEnd,
  spotNotClosedByOther,
  spotOpenersInString,
  spotTrailingCommaArray,
  spotTrailingCommaObject,
  spotUnclosedBlock,
  spotUnclosedString,
} from "./jsonc-rules.ts";

// Each refuted SPOT below claims the opposite of a proved SPOT's answer, and must not prove.

// pdd_refute: unclosed_block_readable
//@ skip
//@ ensures \result === true
export function refuteUnclosedBlockReadable(): boolean {
  return spotUnclosedBlock();
}

// pdd_refute: comment_in_string_dropped
//@ skip
//@ ensures \result === false
export function refuteCommentInString(): boolean {
  return spotOpenersInString();
}

// pdd_refute: comma_in_string_dropped
//@ skip
//@ ensures \result === false
export function refuteCommaInStringDropped(): boolean {
  return spotCommaInString();
}

// pdd_refute: comma_before_value_dropped
//@ skip
//@ ensures \result === false
export function refuteCommaBeforeValueDropped(): boolean {
  return spotCommaBeforeValue();
}

test("spotLineComment", () => assert.equal(spotLineComment(), true));
test("spotLineCommentAtEnd", () => assert.equal(spotLineCommentAtEnd(), true));
test("spotBlockComment", () => assert.equal(spotBlockComment(), true));
test("spotBlockThenLine", () => assert.equal(spotBlockThenLine(), true));
test("spotUnclosedBlock", () => assert.equal(spotUnclosedBlock(), false));
test("spotBlockNotClosedByItsOwnStar", () => assert.equal(spotBlockNotClosedByItsOwnStar(), false));
test("spotOpenersInString", () => assert.equal(spotOpenersInString(), true));
test("spotEscapedQuote", () => assert.equal(spotEscapedQuote(), true));
test("spotEscapedBackslash", () => assert.equal(spotEscapedBackslash(), true));
test("spotUnclosedString", () => assert.equal(spotUnclosedString(), true));
test("spotClosesAfterSpaces", () => assert.equal(spotClosesAfterSpaces(), true));
test("spotNotClosedByOther", () => assert.equal(spotNotClosedByOther(), false));
test("spotNotClosedAtEnd", () => assert.equal(spotNotClosedAtEnd(), false));
test("spotTrailingCommaArray", () => assert.equal(spotTrailingCommaArray(), true));
test("spotTrailingCommaObject", () => assert.equal(spotTrailingCommaObject(), true));
test("spotCommaInString", () => assert.equal(spotCommaInString(), true));
test("spotCommaBeforeValue", () => assert.equal(spotCommaBeforeValue(), true));
test("spotDoubleComma", () => assert.equal(spotDoubleComma(), true));
test("spotCommaAfterEscapedQuote", () => assert.equal(spotCommaAfterEscapedQuote(), true));
