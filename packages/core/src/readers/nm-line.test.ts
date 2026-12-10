import assert from "node:assert/strict";
import { test } from "node:test";

import {
  readPosixLine, spotDefinedLine, spotDefinitionWithoutValue, spotIndirectUnknown, spotLeadingSpaces, spotLocalT, spotNameWithSpaces, spotStrongT,
  spotTextAfterValue, spotTwoLettersUnknown, spotUndefinedPadded, spotUndefinedWeakReference, spotUndefinedZeros, spotUndocumentedLetter,
  spotUniqueUnknown, spotWeakW, spotWholeValue,
} from "./nm-line.ts";

// The spot functions sit in nm-line.ts, beside the helpers their contracts name. Each refuted spot below claims a wrong
// answer from a spot function's proved contract, and must not prove.

// pdd_refute: indirect_function_strong
//@ skip
//@ ensures \result === "strong"
export function refuteIndirectStrong(): string {
  return spotIndirectUnknown();
}

// pdd_refute: value_cut_short
//@ skip
//@ ensures \result === "1"
export function refuteValueCutShort(): string {
  const read = spotWholeValue();
  return read.value;
}

// pdd_refute: defined_line_refused
//@ skip
//@ ensures \result === false
export function refuteDefinedLineRefused(): boolean {
  const read = spotDefinedLine();
  return read.ok;
}

// pdd_refute: definition_without_value_read
//@ skip
//@ ensures \result === true
export function refuteDefinitionWithoutValue(): boolean {
  return spotDefinitionWithoutValue();
}

// pdd_refute: name_with_spaces_read
//@ skip
//@ ensures \result === true
export function refuteNameWithSpaces(): boolean {
  return spotNameWithSpaces();
}

test("spotStrongT", () => assert.equal(spotStrongT(), "strong"));
test("spotWeakW", () => assert.equal(spotWeakW(), "weak"));
test("spotUndefinedWeakReference", () => assert.equal(spotUndefinedWeakReference(), "undefined"));
test("spotLocalT", () => assert.equal(spotLocalT(), "local"));
test("spotIndirectUnknown", () => assert.equal(spotIndirectUnknown(), "unknown"));
test("spotUniqueUnknown", () => assert.equal(spotUniqueUnknown(), "unknown"));
test("spotTwoLettersUnknown", () => assert.equal(spotTwoLettersUnknown(), "unknown"));
test("spotDefinedLine", () => assert.deepEqual(spotDefinedLine(), { ok: true, at: 0, name: "strong_fn", letter: "T", value: "0", size: "f" }));
test("spotWholeValue", () => assert.deepEqual(spotWholeValue(), { ok: true, at: 0, name: "weak_fn", letter: "W", value: "1e", size: "f" }));
test("spotUndefinedPadded", () => assert.deepEqual(spotUndefinedPadded(), { ok: true, at: 0, name: "undef_fn", letter: "U", value: "", size: "" }));
test("spotUndefinedZeros", () => assert.deepEqual(spotUndefinedZeros(), { ok: true, at: 0, name: "undef_fn", letter: "U", value: "0", size: "0" }));
test("spotLeadingSpaces", () => assert.deepEqual(spotLeadingSpaces(), { ok: true, at: 2, name: "f", letter: "T", value: "10", size: "" }));
test("spotDefinitionWithoutValue", () => assert.equal(spotDefinitionWithoutValue(), false));
test("spotUndocumentedLetter", () => assert.equal(spotUndocumentedLetter(), false));
test("spotNameWithSpaces", () => assert.equal(spotNameWithSpaces(), false));
test("spotTextAfterValue", () => assert.equal(spotTextAfterValue(), false));

test("the line grammar reads names in astral characters, a lone surrogate or a tab in a name as written, and a lone surrogate is never a letter", () => {
  assert.deepEqual(readPosixLine("\ud800f T 0 0"), { ok: true, at: 0, name: "\ud800f", letter: "T", value: "0", size: "0" });
  assert.deepEqual(readPosixLine("a\tb T 0 0"), { ok: true, at: 0, name: "a\tb", letter: "T", value: "0", size: "0" });
  // Only a space separates nm's fields: a tab where the space after the name belongs leaves no letter to read.
  assert.equal(readPosixLine("f\tT 0 0").ok, false);
  assert.deepEqual(readPosixLine("😀f T 0 0"), { ok: true, at: 0, name: "😀f", letter: "T", value: "0", size: "0" });
  assert.equal(readPosixLine("f \ud800 0 0").ok, false);
  assert.equal(readPosixLine("f 😀 0 0").ok, false);
});
