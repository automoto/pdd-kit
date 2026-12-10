import { test } from "node:test";
import assert from "node:assert/strict";

import {
  type ClauseRead,
  type CsharpString,
  boldTexts,
  csharpStrings,
  explained,
  isSpace,
  isWordChar,
  lemmaScriptClause,
  palClauses,
  spotAttributeName,
  spotBoldTexts,
  spotCsharpStrings,
  spotCsharpThroughObject,
  spotCsharpThroughType,
  spotEnsuresClause,
  spotExplainedInCode,
  spotKeywordWholeWord,
  spotLemmaScriptMethodCall,
  spotLongerWordNotExplained,
  spotCsharpBareCallMethod,
  spotCsharpObjectCallMethod,
  spotCsharpTypeCallMethod,
  spotLemmaScriptFreeCall,
  spotOtherNamespace,
  spotOtherNamespaceNoClauses,
  spotPalFreeCallMethod,
  spotPalCapitalName,
  spotPalNoName,
  spotPalTwoCalls,
  spotPalNested,
  spotPalUnclosed,
  spotPalWholeName,
  spotPlainLineEnd,
  spotPrefixInsideNotClause,
  spotTakesClauses,
  spotTermIsName,
  spotTrimEverySpace,
  spotTrimKeepsInside,
  spotTypeNotClause,
  spotUnexplainedOnce,
  spotVerbatimLastPair,
  spotVerbatimText,
  spotVerusFreeCallFree,
  spotVerusFreeCallMethod,
  spotVerusMethodCallFree,
  spotVerusMethodCallMethod,
  trimmed,
  unexplained,
} from "./contract-name-rules.ts";

// The spot functions sit in contract-name-rules.ts, beside the functions their contracts name: lsc 0.6.6 writes an
// imported function's contract into this module with those functions unqualified and without their module, so it
// can't build here. Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not
// prove.

// pdd_refute: inner_whitespace_trimmed
//@ skip
//@ ensures \result === "ab"
export function refuteTrimKeepsInside(): string {
  return spotTrimKeepsInside();
}

// pdd_refute: clause_keeps_keyword
//@ skip
//@ ensures \result.clause === "ensures x > 0"
export function refuteEnsuresClause(): ClauseRead {
  return spotEnsuresClause();
}

// pdd_refute: keyword_prefix_read_as_keyword
//@ skip
//@ ensures \result.read
export function refuteKeywordWholeWord(): ClauseRead {
  return spotKeywordWholeWord();
}

// pdd_refute: macro_after_dot_read
//@ skip
//@ ensures \result === ["a", "c"]
export function refutePalWholeName(): string[] {
  return spotPalWholeName();
}

// pdd_refute: macro_text_ends_at_first_close
//@ skip
//@ ensures \result === ["f(x"]
export function refutePalNested(): string[] {
  return spotPalNested();
}

// pdd_refute: verbatim_without_lone_quote_dropped
//@ skip
//@ ensures \result.length === 0
export function refuteVerbatimLastPair(): string[] {
  return spotVerbatimLastPair();
}

// pdd_refute: namespace_kept
//@ skip
//@ ensures \result === "PalLang.Requires"
export function refuteAttributeName(): string {
  return spotAttributeName();
}

// pdd_refute: static_call_through_object
//@ skip
//@ ensures \result === true
export function refuteCsharpThroughObject(): boolean {
  return spotCsharpThroughObject();
}

// pdd_refute: third_asterisk_hides_term
//@ skip
//@ ensures \result === ["`f`", "g"]
export function refuteBoldTexts(): string[] {
  return spotBoldTexts();
}

// pdd_refute: longer_word_explains
//@ skip
//@ ensures \result === true
export function refuteLongerWordNotExplained(): boolean {
  return spotLongerWordNotExplained();
}

// pdd_refute: name_missed_at_every_call
//@ skip
//@ ensures \result === [0, 2, 3]
export function refuteUnexplainedOnce(): number[] {
  return spotUnexplainedOnce();
}

test("spotTrimEverySpace", () => assert.equal(spotTrimEverySpace(), "x"));
test("spotTrimKeepsInside", () => assert.equal(spotTrimKeepsInside(), "a b"));
test("spotEnsuresClause", () => assert.deepEqual(spotEnsuresClause(), { read: true, clause: " x > 0" }));
test("spotKeywordWholeWord", () => assert.deepEqual(spotKeywordWholeWord(), { read: false, clause: "" }));
test("spotPrefixInsideNotClause", () => assert.equal(spotPrefixInsideNotClause().read, false));
test("spotTypeNotClause", () => assert.equal(spotTypeNotClause().read, false));
test("spotPalNested", () => assert.deepEqual(spotPalNested(), ["f(x) && (y)"]));
test("spotPalWholeName", () => assert.deepEqual(spotPalWholeName(), ["c"]));
test("spotPalUnclosed", () => assert.deepEqual(spotPalUnclosed(), ["a(b"]));
test("spotPalTwoCalls", () => assert.deepEqual(spotPalTwoCalls(), ["a", "b"]));
test("spotPalCapitalName", () => assert.deepEqual(spotPalCapitalName(), ["x"]));
test("spotPalNoName", () => assert.deepEqual(spotPalNoName(), []));
test("spotCsharpStrings", () => assert.deepEqual(spotCsharpStrings(), ["@a\"\"b", "c\\\"d"]));
test("spotVerbatimLastPair", () => assert.deepEqual(spotVerbatimLastPair(), ["@a"]));
test("spotPlainLineEnd", () => assert.deepEqual(spotPlainLineEnd(), []));
test("spotVerbatimText", () => assert.equal(spotVerbatimText(), "a\"\"b"));
test("spotAttributeName", () => assert.equal(spotAttributeName(), "Requires"));
test("spotOtherNamespace", () => assert.equal(spotOtherNamespace(), "Other.Requires"));
test("spotTakesClauses", () => assert.equal(spotTakesClauses(), true));
test("spotOtherNamespaceNoClauses", () => assert.equal(spotOtherNamespaceNoClauses(), false));
test("spotCsharpThroughType", () => assert.equal(spotCsharpThroughType(), true));
test("spotCsharpThroughObject", () => assert.equal(spotCsharpThroughObject(), false));
test("spotVerusFreeCallMethod", () => assert.equal(spotVerusFreeCallMethod(), false));
test("spotLemmaScriptMethodCall", () => assert.equal(spotLemmaScriptMethodCall(), false));
test("spotVerusMethodCallMethod", () => assert.equal(spotVerusMethodCallMethod(), true));
test("spotVerusFreeCallFree", () => assert.equal(spotVerusFreeCallFree(), true));
test("spotVerusMethodCallFree", () => assert.equal(spotVerusMethodCallFree(), false));
test("spotCsharpBareCallMethod", () => assert.equal(spotCsharpBareCallMethod(), true));
test("spotCsharpObjectCallMethod", () => assert.equal(spotCsharpObjectCallMethod(), true));
test("spotCsharpTypeCallMethod", () => assert.equal(spotCsharpTypeCallMethod(), false));
test("spotLemmaScriptFreeCall", () => assert.equal(spotLemmaScriptFreeCall(), true));
test("spotPalFreeCallMethod", () => assert.equal(spotPalFreeCallMethod(), false));
test("spotBoldTexts", () => assert.deepEqual(spotBoldTexts(), ["`f`", "g", "h"]));
test("spotExplainedInCode", () => assert.equal(spotExplainedInCode(), true));
test("spotLongerWordNotExplained", () => assert.equal(spotLongerWordNotExplained(), false));
test("spotTermIsName", () => assert.equal(spotTermIsName(), true));
test("spotUnexplainedOnce", () => assert.deepEqual(spotUnexplainedOnce(), [0, 3]));

// The value domain. JavaScript reads a text as UTF-16 code units and the proof reads it as code points, which agree on
// well-formed text with no character outside the Basic Multilingual Plane. These pin what the core answers on the
// rest: the whitespace class on every code unit, characters outside the plane, and a lone surrogate, which the proof
// can't hold.
test("the whitespace and word classes are \\s and \\w on every UTF-16 code unit, and trimmed is trim", () => {
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isSpace(c), /\s/.test(c), `U+${unit.toString(16)}`);
    assert.equal(isWordChar(c), /\w/.test(c), `U+${unit.toString(16)}`);
    assert.equal(trimmed(`${c}x${c}`), `${c}x${c}`.trim(), `U+${unit.toString(16)}`);
  }
});

test("a character outside the plane, or a lone surrogate, is neither whitespace nor a word character, so it cuts nothing", () => {
  assert.equal(trimmed(" \u{1f600}\ud800 "), "\u{1f600}\ud800");
  assert.deepEqual(lemmaScriptClause("//@ ensures\u{1f600} x", "//@ ", ["ensures"]), { read: false, clause: "" });
  assert.deepEqual(lemmaScriptClause("//@ ensures \ud800", "//@ ", ["ensures"]), { read: true, clause: " \ud800" });
  assert.deepEqual(palClauses("\u{1f600}_requires(\udc00)", ["_requires"]), ["\udc00"]);
  assert.deepEqual(csharpStrings("@\"\u{1f600}\" \"\ud800\""), [{ verbatim: true, raw: "\u{1f600}" }, { verbatim: false, raw: "\ud800" }]);
  assert.deepEqual(boldTexts("**\u{1f600}** **\udc00**"), ["\u{1f600}", "\udc00"]);
  assert.equal(explained(["`\u{1f600}f\ud800`"], "f"), true);
  assert.deepEqual(unexplained(["\ud800", "\ud800", "f"], ["`f`"]), [0]);
});

test("a long text needs no stack, and a name called many times costs one look per call", () => {
  const spaces = " ".repeat(1_000_000);
  assert.equal(trimmed(`${spaces}a${spaces}`), "a");
  assert.equal(palClauses(`_requires(${"(".repeat(200_000)}${")".repeat(200_000)})`, ["_requires"]).length, 1);
  assert.equal(boldTexts(`**${"a".repeat(1_000_000)}**`)[0]!.length, 1_000_000);
  assert.equal(explained([`\`${"a ".repeat(300_000)}f\``], "f"), true);
  assert.deepEqual(unexplained(Array.from({ length: 400_000 }, (_, at) => ["f", "g", "h", "k"][at % 4]!), ["`g`"]), [0, 2, 3]);
});
