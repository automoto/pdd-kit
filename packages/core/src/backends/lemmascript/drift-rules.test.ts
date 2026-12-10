import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotDrifted,
  spotEmptyWarning,
  spotErrorsJoined,
  spotKeptCharacters,
  spotNotDrifted,
  spotNotWarnings,
  spotOneError,
  spotReasonFallback,
  spotTrimmedBlank,
  spotTrimmedCharacters,
  spotTrimmedLine,
  spotWarningsInOrder,
  spotWarningsReported,
} from "./drift-rules.ts";

// Each spot function is proved in drift-rules.proof.lean; these run the same calls in Node, so both readings agree.

test("spotTrimmedCharacters", () => assert.equal(spotTrimmedCharacters(), "x"));
test("spotKeptCharacters", () => assert.equal(spotKeptCharacters(), 9));
test("spotTrimmedLine", () => assert.equal(spotTrimmedLine(), "WARNING: x y"));
test("spotTrimmedBlank", () => assert.equal(spotTrimmedBlank(), ""));
test("spotWarningsReported", () => assert.deepEqual(spotWarningsReported(), ["=== on objects", "x"]));
test("spotWarningsInOrder", () => assert.deepEqual(spotWarningsInOrder(), ["a", "b", "a"]));
test("spotNotWarnings", () => assert.deepEqual(spotNotWarnings(), []));
test("spotEmptyWarning", () => assert.deepEqual(spotEmptyWarning(), [""]));
test("spotErrorsJoined", () => assert.equal(spotErrorsJoined(), "a; b"));
test("spotOneError", () => assert.equal(spotOneError(), "a"));
test("spotReasonFallback", () => assert.equal(spotReasonFallback(), "exited 1"));
test("spotDrifted", () => assert.deepEqual(spotDrifted(), ["a.def.lean", "a.types.lean", "a.def.lean"]));
test("spotNotDrifted", () => assert.deepEqual(spotNotDrifted(), []));

// The refuted spots: each claims a wrong answer to a spot above and must not prove once its //@ skip is removed.

// pdd_refute: a_trim_character_kept
//@ skip
//@ ensures \result === " x"
export function refuteTrimmedCharacters(): string {
  return spotTrimmedCharacters();
}

// pdd_refute: a_kept_character_trimmed
//@ skip
//@ ensures \result === 1
export function refuteKeptCharacters(): number {
  return spotKeptCharacters();
}

// pdd_refute: leading_space_kept
//@ skip
//@ ensures \result === " WARNING: x y"
export function refuteTrimmedLine(): string {
  return spotTrimmedLine();
}

// pdd_refute: blank_line_kept
//@ skip
//@ ensures \result.length > 0
export function refuteTrimmedBlank(): string {
  return spotTrimmedBlank();
}

// pdd_refute: warnings_reordered
//@ skip
//@ ensures \result[0] === "x"
export function refuteWarningsReported(): string[] {
  return spotWarningsReported();
}

// pdd_refute: repeated_warning_collapsed
//@ skip
//@ ensures \result.length === 2
export function refuteWarningsInOrder(): string[] {
  return spotWarningsInOrder();
}

// pdd_refute: warnings_sorted
//@ skip
//@ ensures \result[1] === "a"
export function refuteWarningsInOrderWarningsSorted(): string[] {
  return spotWarningsInOrder();
}

// pdd_refute: marker_inside_line_read
//@ skip
//@ ensures \result.length > 0
export function refuteNotWarnings(): string[] {
  return spotNotWarnings();
}

// pdd_refute: empty_warning_dropped
//@ skip
//@ ensures \result.length === 0
export function refuteEmptyWarning(): string[] {
  return spotEmptyWarning();
}

// pdd_refute: errors_joined_without_space
//@ skip
//@ ensures \result === "a;b"
export function refuteErrorsJoined(): string {
  return spotErrorsJoined();
}

// pdd_refute: one_error_falls_back
//@ skip
//@ ensures \result === "exited 1"
export function refuteOneError(): string {
  return spotOneError();
}

// pdd_refute: fallback_ignored
//@ skip
//@ ensures \result === ""
export function refuteReasonFallback(): string {
  return spotReasonFallback();
}

// pdd_refute: same_name_reported_once
//@ skip
//@ ensures \result.length === 2
export function refuteDrifted(): string[] {
  return spotDrifted();
}

// pdd_refute: missing_file_with_generated_text_not_drift
//@ skip
//@ ensures \result[0] === "a.types.lean"
export function refuteDriftedMissingFile(): string[] {
  return spotDrifted();
}

// pdd_refute: same_text_drifts
//@ skip
//@ ensures \result.length > 0
export function refuteNotDrifted(): string[] {
  return spotNotDrifted();
}
