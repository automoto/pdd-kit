import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotPowershellPathLineOneFolder,
  spotPowershellPathLineOrder,
  spotPowershellPathLineReaderRefusesOtherLine,
  spotPowershellQuoteRoundTrip,
  spotPowershellQuoteSmartQuote,
  spotShPathLineOneFolder,
  spotShPathLineOrder,
  spotShPathLineReaderRefusesOtherLine,
  spotShQuoteApostrophe,
  spotShQuoteEmpty,
  spotShQuoteRoundTrip,
  spotShReaderPath,
  spotShReaderRefusesSpace,
} from "./shell-words.ts";

// The spot functions sit in shell-words.ts, beside the helpers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those helpers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: sh_quote_leaves_apostrophe_inside
//@ skip
//@ ensures \result === "'it's'"
export function refuteShQuoteApostrophe(): string {
  return spotShQuoteApostrophe();
}

// pdd_refute: powershell_quote_leaves_smart_quote_single
//@ skip
//@ ensures \result === "'a’b'"
export function refutePowershellQuoteSmartQuote(): string {
  return spotPowershellQuoteSmartQuote();
}

// pdd_refute: sh_path_line_keeps_old_path_first
//@ skip
//@ ensures \result === "/usr/bin:/a b:/c"
export function refuteShPathLineOrder(): string {
  return spotShPathLineOrder();
}

test("spotShQuoteApostrophe", () => assert.equal(spotShQuoteApostrophe(), "'it'\\''s'"));
test("spotShQuoteEmpty", () => assert.equal(spotShQuoteEmpty(), "''"));
test("spotPowershellQuoteSmartQuote", () => assert.equal(spotPowershellQuoteSmartQuote(), "'a\u2019\u2019b'"));
test("spotShPathLineOrder", () => assert.equal(spotShPathLineOrder(), "/a b:/c:/usr/bin"));
test("spotPowershellPathLineOrder", () => assert.equal(spotPowershellPathLineOrder(), "C:/a;D:/b;C:/Windows"));
test("spotShQuoteRoundTrip", () => assert.equal(spotShQuoteRoundTrip(), "a'b c"));
test("spotPowershellQuoteRoundTrip", () => assert.equal(spotPowershellQuoteRoundTrip(), "O\u2018Neil\u2019s"));
test("spotShPathLineOneFolder", () => assert.equal(spotShPathLineOneFolder(), "/x:/usr/bin"));
test("spotPowershellPathLineOneFolder", () => assert.equal(spotPowershellPathLineOneFolder(), "C:/x;C:/Windows"));
test("spotShPathLineReaderRefusesOtherLine", () => assert.equal(spotShPathLineReaderRefusesOtherLine(), false));
test("spotPowershellPathLineReaderRefusesOtherLine", () => assert.equal(spotPowershellPathLineReaderRefusesOtherLine(), false));
test("spotShReaderRefusesSpace", () => assert.equal(spotShReaderRefusesSpace(), false));
test("spotShReaderPath", () => assert.equal(spotShReaderPath(), "x:/p"));
