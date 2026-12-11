import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotBraceParameter,
  spotContinuationInDouble,
  spotContinuationInSingle,
  spotDashAfterLiteral,
  spotDashAfterOptionsEnd,
  spotDashAsRedirectionOperand,
  spotDashPath,
  spotDashStartsWord,
  spotDollarExpands,
  spotDollarNotPlain,
  spotDoubleDashEnds,
  spotEmptyQuoted,
  spotHashInWord,
  spotHashStartsComment,
  spotHereDocument,
  spotLoneDollar,
  spotNameParameter,
  spotOptionsStayEnded,
  spotPlainPath,
  spotPlainWordStays,
  spotPositionalParameter,
  spotQuoteReadsBack,
  spotQuotedDoubleDash,
  spotRedirection,
  spotRedirectionDoubleDash,
  spotRedirectionPair,
  spotSemicolonEndsCommand,
  spotSingleQuote,
  spotSpaceQuoted,
  spotTildeGlob,
  spotTildeNotPlain,
  spotValueAfterLoneDollar,
  spotValueInQuotes,
  spotValueInWord,
} from "./shell-line-rules.ts";

// The spot functions sit in shell-line-rules.ts, beside the helpers the contracts name: lsc writes an imported
// function's contract into this module without those helpers, so it can't build here. This module imports nothing else
// from it, so the only contracts lsc carries here are the spots', which take no parameters. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove. The Node test of the value domain is
// in test/shell-line-rules-domain.test.ts.

// pdd_refute: dollar_plain
//@ skip
//@ ensures \result === true
export function refuteDollarPlain(): boolean {
  return spotDollarNotPlain();
}

// pdd_refute: empty_unquoted
//@ skip
//@ ensures \result === ""
export function refuteEmptyUnquoted(): string {
  return spotEmptyQuoted();
}

// pdd_refute: hash_in_word_comment
//@ skip
//@ ensures \result === "comment"
export function refuteHashInWordComment(): string {
  return spotHashInWord();
}

// pdd_refute: tilde_literal
//@ skip
//@ ensures \result === "literal"
export function refuteTildeLiteral(): string {
  return spotTildeGlob();
}

// pdd_refute: continuation_in_double_quotes_kept
//@ skip
//@ ensures \result === false
export function refuteContinuationInDoubleKept(): boolean {
  return spotContinuationInDouble();
}

// pdd_refute: dash_starts_word
//@ skip
//@ ensures \result === "word"
export function refuteDashStartsWord(): string {
  return spotDashStartsWord();
}

// pdd_refute: redirection_operand_ends_options
//@ skip
//@ ensures \result === true
export function refuteRedirectionDoubleDashEnds(): boolean {
  return spotRedirectionDoubleDash();
}

// pdd_refute: positional_takes_two
//@ skip
//@ ensures \result === 3
export function refutePositionalTakesTwo(): number {
  return spotPositionalParameter();
}

// pdd_refute: dash_path_kept
//@ skip
//@ ensures \result === "-rf"
export function refuteDashPathKept(): string {
  return spotDashPath();
}

test("spotPlainWordStays", () => assert.equal(spotPlainWordStays(), "Z_9@%+=:,./-"));
test("spotSpaceQuoted", () => assert.equal(spotSpaceQuoted(), "'a b'"));
test("spotEmptyQuoted", () => assert.equal(spotEmptyQuoted(), "''"));
test("spotQuoteReadsBack", () => assert.equal(spotQuoteReadsBack(), "it's"));
test("spotDollarNotPlain", () => assert.equal(spotDollarNotPlain(), false));
test("spotDollarExpands", () => assert.equal(spotDollarExpands(), false));
test("spotTildeNotPlain", () => assert.equal(spotTildeNotPlain(), false));
test("spotSingleQuote", () => assert.equal(spotSingleQuote(), "single-quote"));
test("spotHashStartsComment", () => assert.equal(spotHashStartsComment(), "comment"));
test("spotHashInWord", () => assert.equal(spotHashInWord(), "literal"));
test("spotSemicolonEndsCommand", () => assert.equal(spotSemicolonEndsCommand(), "command-end"));
test("spotHereDocument", () => assert.equal(spotHereDocument(), "here-document"));
test("spotRedirectionPair", () => assert.equal(spotRedirectionPair(), "redirection-pair"));
test("spotRedirection", () => assert.equal(spotRedirection(), "redirection"));
test("spotTildeGlob", () => assert.equal(spotTildeGlob(), "glob"));
test("spotContinuationInDouble", () => assert.equal(spotContinuationInDouble(), true));
test("spotContinuationInSingle", () => assert.equal(spotContinuationInSingle(), false));
test("spotValueInWord", () => assert.equal(spotValueInWord(), "word"));
test("spotValueInQuotes", () => assert.equal(spotValueInQuotes(), "not-a-word"));
test("spotValueAfterLoneDollar", () => assert.equal(spotValueAfterLoneDollar(), "not-a-word"));
test("spotDashStartsWord", () => assert.equal(spotDashStartsWord(), "option"));
test("spotDashAfterOptionsEnd", () => assert.equal(spotDashAfterOptionsEnd(), "word"));
test("spotDashAsRedirectionOperand", () => assert.equal(spotDashAsRedirectionOperand(), "option"));
test("spotDashAfterLiteral", () => assert.equal(spotDashAfterLiteral(), "word"));
test("spotDoubleDashEnds", () => assert.equal(spotDoubleDashEnds(), true));
test("spotQuotedDoubleDash", () => assert.equal(spotQuotedDoubleDash(), false));
test("spotRedirectionDoubleDash", () => assert.equal(spotRedirectionDoubleDash(), false));
test("spotOptionsStayEnded", () => assert.equal(spotOptionsStayEnded(), true));
test("spotNameParameter", () => assert.equal(spotNameParameter(), 5));
test("spotPositionalParameter", () => assert.equal(spotPositionalParameter(), 2));
test("spotLoneDollar", () => assert.equal(spotLoneDollar(), 1));
test("spotBraceParameter", () => assert.equal(spotBraceParameter(), 1));
test("spotDashPath", () => assert.equal(spotDashPath(), "./-rf"));
test("spotPlainPath", () => assert.equal(spotPlainPath(), "/a b"));
