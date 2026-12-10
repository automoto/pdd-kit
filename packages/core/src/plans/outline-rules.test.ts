import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotDecodeNamed,
  spotDecodeNoReference,
  spotTagAfterText,
  spotTagNoValue,
  spotTagQuotedValue,
  spotTagSelfClosing,
  spotTagUnclosedQuote,
} from "./outline-rules.ts";

// The spot functions sit in outline-rules.ts, beside the readers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those readers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: named_reference_decoded_twice
//@ skip
//@ ensures \result === "<b> & &copy; &constructor;"
export function refuteDecodeNamed(): string {
  return spotDecodeNamed();
}

// pdd_refute: lone_ampersand_reference_dropped
//@ skip
//@ ensures \result === "& ; &#x; &#12a; &a1; "
export function refuteDecodeNoReference(): string {
  return spotDecodeNoReference();
}

// pdd_refute: attribute_without_value_dropped
//@ skip
//@ ensures \result === "details|||rest"
export function refuteTagNoValue(): string {
  return spotTagNoValue();
}

// pdd_refute: quoted_value_kept_undecoded
//@ skip
//@ ensures \result === "a|title,x|b > &amp;lt;,c|t"
export function refuteTagQuotedValue(): string {
  return spotTagQuotedValue();
}

// pdd_refute: self_closing_tag_read_as_open
//@ skip
//@ ensures \result === "br|false|x"
export function refuteTagSelfClosing(): string {
  return spotTagSelfClosing();
}

// pdd_refute: unclosed_quote_ends_at_line_end
//@ skip
//@ ensures \result === true
export function refuteTagUnclosedQuote(): boolean {
  return spotTagUnclosedQuote();
}

// pdd_refute: tag_found_after_text
//@ skip
//@ ensures \result === true
export function refuteTagAfterText(): boolean {
  return spotTagAfterText();
}

test("spotDecodeNamed", () => assert.equal(spotDecodeNamed(), "<b> &amp; &copy; &constructor;"));
test("spotDecodeNoReference", () => assert.equal(spotDecodeNoReference(), "& ; &#x; &#12a; &a1; &;"));
test("spotTagNoValue", () => assert.equal(spotTagNoValue(), "details|open||rest"));
test("spotTagQuotedValue", () => assert.equal(spotTagQuotedValue(), "a|title,x|b > &lt;,c|t"));
test("spotTagSelfClosing", () => assert.equal(spotTagSelfClosing(), "br|true|x"));
test("spotTagUnclosedQuote", () => assert.equal(spotTagUnclosedQuote(), false));
test("spotTagAfterText", () => assert.equal(spotTagAfterText(), false));
