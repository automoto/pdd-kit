import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAtomEnd,
  spotBareCtor,
  spotBlankStep,
  spotClosure,
  spotControlInAtom,
  spotDisambiguated,
  spotEscapedQuote,
  spotEscapes,
  spotForeignBlock,
  spotImplWithoutNumber,
  spotLeadingZero,
  spotNoBackslash,
  spotNoCrate,
  spotOnlyBlanks,
  spotOwnMarkName,
  spotPathSegments,
  spotRawNewlineInString,
  spotRootModule,
  spotStrayClose,
  spotStrayCloseProblem,
  spotStrayCloseStep,
  spotSurrogateEscape,
  spotTabAfterAtom,
  spotTopAtom,
  spotTripleColon,
  spotTypeMarkAlone,
  spotTypeName,
  spotUnclosedForm,
  spotUppercaseDigit,
  spotUnclosedString,
  spotVerticalTab,
  spotVerticalTabProblem,
  type VirEscapes,
  type VirPathParts,
  type VirSegmentRead,
  type VirStringScan,
} from "./vir-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: stray_close_read
//@ skip
//@ ensures \result === ""
export function refuteStrayCloseRead(): string {
  return spotStrayCloseProblem();
}

// pdd_refute: vertical_tab_blank
//@ skip
//@ ensures \result === ""
export function refuteVerticalTabBlank(): string {
  return spotVerticalTabProblem();
}

// pdd_refute: escaped_quote_closes
//@ skip
//@ ensures \result.close === 3
export function refuteEscapedQuoteCloses(): VirStringScan {
  return spotEscapedQuote();
}

// pdd_refute: surrogate_escape_read
//@ skip
//@ ensures \result.ok === true
export function refuteSurrogateEscapeRead(): VirEscapes {
  return spotSurrogateEscape();
}

// pdd_refute: type_name_in_value_namespace
//@ skip
//@ ensures \result.type === false
export function refuteTypeNameInValueNamespace(): VirSegmentRead {
  return spotTypeName();
}

// pdd_refute: leading_zero_read
//@ skip
//@ ensures \result.kind === "name"
export function refuteLeadingZeroRead(): VirSegmentRead {
  return spotLeadingZero();
}

// pdd_refute: triple_colon_cut_late
//@ skip
//@ ensures \result.krate === "a:"
export function refuteTripleColonCutLate(): VirPathParts {
  return spotTripleColon();
}

test("spotTopAtom", () => assert.deepEqual([spotTopAtom().problem, spotTopAtom().next, spotTopAtom().kinds, spotTopAtom().at, spotTopAtom().bad], ["", 1, ["atom"], 0, 0]));
test("spotAtomEnd", () => assert.equal(spotAtomEnd().at, 1));
test("spotOnlyBlanks", () => assert.deepEqual([spotOnlyBlanks().problem, spotOnlyBlanks().kinds.length, spotOnlyBlanks().next], ["", 0, 2]));
test("spotStrayCloseProblem", () => assert.equal(spotStrayCloseProblem(), "unbalanced"));
test("spotBlankStep", () => assert.deepEqual(spotBlankStep(), { kind: "blank", end: 1, depth: 1, problem: "", bad: 0 }));
test("spotStrayCloseStep", () => assert.deepEqual(spotStrayCloseStep(), { kind: "", end: 1, depth: 0, problem: "unbalanced", bad: 0 }));
test("spotVerticalTabProblem", () => assert.equal(spotVerticalTabProblem(), "atom-char"));
test("spotStrayClose", () => assert.deepEqual([spotStrayClose().problem, spotStrayClose().at, spotStrayClose().bad], ["unbalanced", 1, 0]));
test("spotUnclosedForm", () => assert.deepEqual([spotUnclosedForm().problem, spotUnclosedForm().next, spotUnclosedForm().at, spotUnclosedForm().bad], ["unclosed", 1, 0, 0]));
test("spotUnclosedString", () => assert.deepEqual([spotUnclosedString().problem, spotUnclosedString().at, spotUnclosedString().bad], ["string-end", 0, 0]));
test("spotRawNewlineInString", () => assert.deepEqual([spotRawNewlineInString().problem, spotRawNewlineInString().at, spotRawNewlineInString().bad], ["string-char", 0, 2]));
test("spotVerticalTab", () => assert.deepEqual([spotVerticalTab().problem, spotVerticalTab().at, spotVerticalTab().bad], ["atom-char", 0, 0]));
test("spotTabAfterAtom", () => assert.deepEqual([spotTabAfterAtom().problem, spotTabAfterAtom().kinds, spotTabAfterAtom().next], ["", ["atom"], 1]));
test("spotControlInAtom", () => assert.deepEqual([spotControlInAtom().problem, spotControlInAtom().at, spotControlInAtom().bad], ["atom-char", 0, 1]));
test("spotEscapedQuote", () => assert.deepEqual([spotEscapedQuote().close, spotEscapedQuote().closed], [6, true]));
test("spotNoBackslash", () => assert.deepEqual(spotNoBackslash(), { ok: true, texts: ["a b"], codes: [] }));
test("spotEscapes", () => assert.deepEqual(spotEscapes(), { ok: true, texts: ["a\\b\nc", "d", ""], codes: [74, 128512] }));
test("spotSurrogateEscape", () => assert.deepEqual(spotSurrogateEscape(), { ok: false, texts: [], codes: [] }));
test("spotUppercaseDigit", () => assert.equal(spotUppercaseDigit(), 11));
test("spotTypeName", () => assert.deepEqual(spotTypeName(), { kind: "name", type: true, digits: "", name: "io", foreign: false }));
test("spotTypeMarkAlone", () => assert.deepEqual(spotTypeMarkAlone(), { kind: "bad", type: false, digits: "", name: "t%", foreign: false }));
test("spotDisambiguated", () => assert.deepEqual(spotDisambiguated(), { kind: "name", type: false, digits: "10", name: "helper", foreign: false }));
test("spotLeadingZero", () => assert.equal(spotLeadingZero().kind, "bad"));
test("spotBareCtor", () => assert.deepEqual([spotBareCtor().kind, spotBareCtor().name, spotBareCtor().foreign], ["unnamed", "ctor%", false]));
test("spotImplWithoutNumber", () => assert.equal(spotImplWithoutNumber().kind, "bad"));
test("spotClosure", () => assert.deepEqual([spotClosure().kind, spotClosure().name, spotClosure().foreign], ["unnamed", "closure%2", false]));
test("spotForeignBlock", () => assert.deepEqual([spotForeignBlock().kind, spotForeignBlock().name, spotForeignBlock().foreign], ["unnamed", "foreign_mod%3", true]));
test("spotOwnMarkName", () => assert.deepEqual(spotOwnMarkName(), { kind: "name", type: false, digits: "", name: "clone_clause_autoderived%", foreign: false }));
test("spotRootModule", () => assert.deepEqual(spotRootModule(), { crate: true, krate: "increment", segments: [] }));
test("spotPathSegments", () => assert.deepEqual(spotPathSegments(), { crate: true, krate: "app", segments: ["t%io", "read_input"] }));
test("spotTripleColon", () => assert.deepEqual(spotTripleColon(), { crate: true, krate: "a", segments: [":b"] }));
test("spotNoCrate", () => assert.deepEqual(spotNoCrate(), { crate: false, krate: "", segments: [] }));
