import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAccentedOption,
  spotAsciiLetters,
  spotChoicesTakeValue,
  spotDigitCharacters,
  spotDoubleDashRefused,
  spotFlagValueRefused,
  spotHelpFlags,
  spotKinds,
  spotLastListingWins,
  spotNameCharacters,
  spotNamesBeforeValue,
  spotNamesOfHelp,
  spotNamesThreeDashes,
  spotNamesWithDigitsAndDashes,
  spotNegativeValue,
  spotOptionWords,
  spotPlainWordsPass,
  spotSpaceCharacters,
  spotTermsTakeValue,
  spotUnknownForwarded,
  spotUnknownRefused,
  spotValueEmpty,
  spotValueMissing,
  spotValueNotAnOption,
  spotValueStarts,
  spotValuesRead,
} from "./option-rules.ts";

// The spot functions sit in option-rules.ts, beside the helpers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those helpers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: unknown_option_taken_as_word
//@ skip
//@ ensures \result === true
export function refuteUnknownRefused(): boolean {
  return spotUnknownRefused().ok;
}

// pdd_refute: forwarded_option_split_at_equals
//@ skip
//@ ensures \result.length === 4
export function refuteUnknownForwarded(): string[] {
  return spotUnknownForwarded().words;
}

// pdd_refute: double_dash_passed_without_forwarding
//@ skip
//@ ensures \result === true
export function refuteDoubleDashRefused(): boolean {
  return spotDoubleDashRefused().ok;
}

// pdd_refute: flag_value_dropped
//@ skip
//@ ensures \result === true
export function refuteFlagValueRefused(): boolean {
  return spotFlagValueRefused().ok;
}

// pdd_refute: option_taken_as_value
//@ skip
//@ ensures \result === true
export function refuteValueNotAnOption(): boolean {
  return spotValueNotAnOption().ok;
}

// pdd_refute: empty_value_accepted
//@ skip
//@ ensures \result === true
export function refuteValueEmpty(): boolean {
  return spotValueEmpty().ok;
}

// pdd_refute: missing_value_accepted
//@ skip
//@ ensures \result === true
export function refuteValueMissing(): boolean {
  return spotValueMissing().ok;
}

// pdd_refute: negative_number_read_as_option
//@ skip
//@ ensures \result === false
export function refuteNegativeValue(): boolean {
  return spotNegativeValue().ok;
}

// pdd_refute: first_listing_wins
//@ skip
//@ ensures \result === 1
export function refuteLastListingWins(): number {
  return spotLastListingWins();
}

// pdd_refute: value_part_read_as_name
//@ skip
//@ ensures \result.length === 2
export function refuteNamesBeforeValue(): string[] {
  return spotNamesBeforeValue();
}

// pdd_refute: accented_option_read_as_word
//@ skip
//@ ensures \result === false
export function refuteAccentedOption(): boolean {
  return spotAccentedOption();
}

// pdd_refute: digit_after_dash_read_as_option
//@ skip
//@ ensures \result === true
export function refuteOptionWords(): boolean {
  return spotOptionWords()[4] === true;
}

// pdd_refute: no_break_space_missed
//@ skip
//@ ensures \result === false
export function refuteSpaceCharacters(): boolean {
  return spotSpaceCharacters()[6] === true;
}

// pdd_refute: letter_range_bound_excluded
//@ skip
//@ ensures \result === false
export function refuteAsciiLetters(): boolean {
  return spotAsciiLetters()[0] === true;
}

// pdd_refute: later_angle_wins_over_first_brace
//@ skip
//@ ensures \result === 3
export function refuteValueStarts(): number {
  const starts = spotValueStarts();
  return starts.length > 2 ? starts[2]! : -1;
}

// pdd_refute: digit_missed
//@ skip
//@ ensures \result === false
export function refuteDigitCharacters(): boolean {
  return spotDigitCharacters()[2] === true;
}

// pdd_refute: dash_ends_a_name
//@ skip
//@ ensures \result === false
export function refuteNameCharacters(): boolean {
  return spotNameCharacters()[5] === true;
}

// pdd_refute: name_cut_at_inner_dash
//@ skip
//@ ensures \result === "--dry"
export function refuteNamesWithDigitsAndDashes(): string {
  const names = spotNamesWithDigitsAndDashes();
  return names.length > 1 ? names[1]! : "";
}

// pdd_refute: choices_read_as_a_flag
//@ skip
//@ ensures \result === false
export function refuteChoicesTakeValue(): boolean {
  return spotChoicesTakeValue().ok;
}

// pdd_refute: choices_term_read_as_a_flag
//@ skip
//@ ensures \result === 1
export function refuteKinds(): number {
  const kinds = spotKinds();
  return kinds.length > 0 ? kinds[0]! : -1;
}

// pdd_refute: choices_term_takes_no_value
//@ skip
//@ ensures \result === false
export function refuteTermsTakeValue(): boolean {
  return spotTermsTakeValue()[0] === true;
}

test("spotPlainWordsPass", () => assert.deepEqual(spotPlainWordsPass(), { ok: true, words: ["spec.tla", "-", "-1", "--"], problem: "", name: "" }));
test("spotUnknownRefused", () => assert.deepEqual(spotUnknownRefused(), { ok: false, words: [], problem: "unknown", name: "--workers" }));
test("spotUnknownForwarded", () => assert.deepEqual(spotUnknownForwarded(), { ok: true, words: ["--workers=4", "--config", "a.cfg"], problem: "", name: "" }));
test("spotDoubleDashRefused", () => assert.deepEqual(spotDoubleDashRefused(), { ok: false, words: [], problem: "unknown", name: "--" }));
test("spotFlagValueRefused", () => assert.deepEqual(spotFlagValueRefused(), { ok: false, words: [], problem: "takes-no-value", name: "--quiet" }));
test("spotValuesRead", () => assert.deepEqual(spotValuesRead(), { ok: true, words: ["--crate", "a", "--crate", "b", "c", "--workers"], problem: "", name: "" }));
test("spotValueNotAnOption", () => assert.deepEqual(spotValueNotAnOption(), { ok: false, words: [], problem: "needs-value", name: "--crate" }));
test("spotValueMissing", () => assert.deepEqual(spotValueMissing(), { ok: false, words: [], problem: "needs-value", name: "--crate" }));
test("spotValueEmpty", () => assert.deepEqual(spotValueEmpty(), { ok: false, words: [], problem: "needs-value", name: "--crate" }));
test("spotNegativeValue", () => assert.deepEqual(spotNegativeValue(), { ok: true, words: ["--workers", "--count", "-3"], problem: "", name: "" }));
test("spotHelpFlags", () => assert.deepEqual(spotHelpFlags(), { ok: true, words: ["-h", "--help", "--workers"], problem: "", name: "" }));
test("spotLastListingWins", () => assert.equal(spotLastListingWins(), 2));
test("spotNamesOfHelp", () => assert.deepEqual(spotNamesOfHelp(), ["-h", "--help"]));
test("spotNamesBeforeValue", () => assert.deepEqual(spotNamesBeforeValue(), ["--kind"]));
test("spotNamesThreeDashes", () => assert.deepEqual(spotNamesThreeDashes(), ["--x"]));
test("spotAccentedOption", () => assert.equal(spotAccentedOption(), true));
test("spotOptionWords", () => assert.deepEqual(spotOptionWords(), [true, true, true, true, false, false, false, false, false, false, false, false]));
test("spotSpaceCharacters", () => assert.deepEqual(spotSpaceCharacters(), [...Array(25).fill(true), false, false]));
test("spotAsciiLetters", () => assert.deepEqual(spotAsciiLetters(), [true, true, true, true, false, false, false, false, false, false, false]));
test("spotValueStarts", () => assert.deepEqual(spotValueStarts(), [4, 4, 0, 0, -1]));
test("spotDigitCharacters", () => assert.deepEqual(spotDigitCharacters(), [...Array(10).fill(true), false, false, false]));
test("spotNameCharacters", () => assert.deepEqual(spotNameCharacters(), [true, true, true, true, true, true, false, false, false, false, false]));
test("spotNamesWithDigitsAndDashes", () => assert.deepEqual(spotNamesWithDigitsAndDashes(), ["-v2", "--dry-run", "--foo_bar"]));
test("spotChoicesTakeValue", () => assert.deepEqual(spotChoicesTakeValue(), { ok: true, words: ["--kind", "spec", "--kind", "code", "--workers"], problem: "", name: "" }));
test("spotKinds", () => assert.deepEqual(spotKinds(), [2, 2, 1, 0, 1]));
test("spotTermsTakeValue", () => assert.deepEqual(spotTermsTakeValue(), [true, true, false]));
