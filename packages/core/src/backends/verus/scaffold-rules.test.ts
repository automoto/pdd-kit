import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAfterAttribute,
  spotBlankLineKept,
  spotFreshManifest,
  spotHeaderOnly,
  spotLastTableEnd,
  spotMentionsRefute,
  spotNoHeader,
  spotNoTable,
  spotRustLintsWithoutCfgs,
  spotSetUpManifest,
  spotTableEnd,
  spotTableStart,
  spotTrimmedBlank,
  spotTrimmedHeader,
  spotUnexpectedCfgsNoted,
  spotVerifyFalseNoted,
  spotVerifyTrue,
  spotVstdInTable,
  spotVstdNotSet,
  spotVstdSet,
  spotWorkspaceLintsNoted,
  spotWorkspaceTrue,
  spotFirstOfTwoHeaders,
  spotLineAtEndNotRead,
  spotRefuteMentionedKept,
  spotWorkspaceLintsFirst,
} from "./scaffold-rules.ts";

// The spot functions sit in scaffold-rules.ts, beside the pure functions their contracts name. Each runs here, and each
// refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

test("spotAfterAttribute", () => assert.deepEqual(spotAfterAttribute(), "//! Shop.\n#![allow(dead_code)]\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"));
test("spotBlankLineKept", () => assert.deepEqual(spotBlankLineKept(), "//! Shop.\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"));
test("spotFreshManifest", () => assert.deepEqual(spotFreshManifest(), true));
test("spotHeaderOnly", () => assert.deepEqual(spotHeaderOnly(), "#![no_std]\n#[cfg(verus_only)]\nmod verus_specs;\n\n"));
test("spotLastTableEnd", () => assert.deepEqual(spotLastTableEnd(), 2));
test("spotMentionsRefute", () => assert.deepEqual(spotMentionsRefute(), true));
test("spotNoHeader", () => assert.deepEqual(spotNoHeader(), "#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"));
test("spotNoTable", () => assert.deepEqual(spotNoTable(), -1));
test("spotRustLintsWithoutCfgs", () => assert.deepEqual(spotRustLintsWithoutCfgs(), true));
test("spotSetUpManifest", () => assert.deepEqual(spotSetUpManifest(), true));
test("spotTableEnd", () => assert.deepEqual(spotTableEnd(), 2));
test("spotTableStart", () => assert.deepEqual(spotTableStart(), 2));
test("spotTrimmedBlank", () => assert.deepEqual(spotTrimmedBlank(), ""));
test("spotTrimmedHeader", () => assert.deepEqual(spotTrimmedHeader(), "[lints]"));
test("spotUnexpectedCfgsNoted", () => assert.deepEqual(spotUnexpectedCfgsNoted(), true));
test("spotVerifyFalseNoted", () => assert.deepEqual(spotVerifyFalseNoted(), true));
test("spotVerifyTrue", () => assert.deepEqual(spotVerifyTrue(), true));
test("spotVstdInTable", () => assert.deepEqual(spotVstdInTable(), true));
test("spotVstdNotSet", () => assert.deepEqual(spotVstdNotSet(), false));
test("spotVstdSet", () => assert.deepEqual(spotVstdSet(), true));
test("spotWorkspaceLintsNoted", () => assert.deepEqual(spotWorkspaceLintsNoted(), true));
test("spotWorkspaceTrue", () => assert.deepEqual(spotWorkspaceTrue(), true));
test("spotFirstOfTwoHeaders", () => assert.deepEqual(spotFirstOfTwoHeaders(), 0));
test("spotLineAtEndNotRead", () => assert.deepEqual(spotLineAtEndNotRead(), false));
test("spotRefuteMentionedKept", () => assert.deepEqual(spotRefuteMentionedKept(), true));
test("spotWorkspaceLintsFirst", () => assert.deepEqual(spotWorkspaceLintsFirst(), true));

// pdd_refute: indented_header_not_found
//@ skip
//@ ensures \result === 0 - 1
export function refuteIndentedHeaderNotFound(): number {
  return spotTableStart();
}

// pdd_refute: trailing_space_kept
//@ skip
//@ ensures \result === "[lints] "
export function refuteTrailingSpaceKept(): string {
  return spotTrimmedHeader();
}

// pdd_refute: table_ends_at_manifest_end
//@ skip
//@ ensures \result === 4
export function refuteTableEndsAtManifestEnd(): number {
  return spotTableEnd();
}

// pdd_refute: longer_key_sets_vstd
//@ skip
//@ ensures \result === true
export function refuteLongerKeySetsVstd(): boolean {
  return spotVstdNotSet();
}

// pdd_refute: commented_verify_true_counts
//@ skip
//@ ensures \result === false
export function refuteCommentedVerifyTrue(): boolean {
  return spotVerifyTrue();
}

// pdd_refute: verify_false_overwritten
//@ skip
//@ ensures \result === false
export function refuteVerifyFalseOverwritten(): boolean {
  return spotVerifyFalseNoted();
}

// pdd_refute: workspace_lints_get_a_table
//@ skip
//@ ensures \result === false
export function refuteWorkspaceLintsGetTable(): boolean {
  return spotWorkspaceLintsNoted();
}

// pdd_refute: set_up_manifest_changed
//@ skip
//@ ensures \result === false
export function refuteSetUpManifestChanged(): boolean {
  return spotSetUpManifest();
}

// pdd_refute: declaration_before_attribute
//@ skip
//@ ensures \result === "#[cfg(verus_only)]\nmod verus_specs;\n\n//! Shop.\n#![allow(dead_code)]\npub mod handlers;\n"
export function refuteDeclarationBeforeAttribute(): string {
  return spotAfterAttribute();
}

// pdd_refute: blank_line_doubled
//@ skip
//@ ensures \result === "//! Shop.\n\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n"
export function refuteBlankLineDoubled(): string {
  return spotBlankLineKept();
}
// pdd_refute: second_header_taken
//@ skip
//@ ensures \result === 2
export function refuteSecondHeaderTaken(): number {
  return spotFirstOfTwoHeaders();
}

// pdd_refute: line_at_end_read
//@ skip
//@ ensures \result === true
export function refuteLineAtEndRead(): boolean {
  return spotLineAtEndNotRead();
}

// pdd_refute: mentioned_refute_noted
//@ skip
//@ ensures \result === false
export function refuteMentionedRefuteNoted(): boolean {
  return spotRefuteMentionedKept();
}

// pdd_refute: rust_lints_noted_over_workspace
//@ skip
//@ ensures \result === false
export function refuteRustLintsNotedOverWorkspace(): boolean {
  return spotWorkspaceLintsFirst();
}
