import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotBracketedCommaKept,
  spotBuildOnlyPayload,
  spotCharacterClasses,
  spotCfgAttrUsedConditional,
  spotDeriveNames,
  spotEveryBuiltin,
  spotEveryLinkingName,
  spotMacroVariableUnread,
  spotNamedTaken,
  spotPathRefused,
  spotPreludePath,
  spotRawAfterBracket,
  spotRawAfterWordKept,
  spotRawIdentifierPlain,
  spotRawUsedApplied,
  spotRefusedNotTaken,
  spotSplitNamesNotTaken,
  spotTwoAttributesRefused,
  spotUnnamedNotTaken,
  spotUnsafeUsedApplied,
  spotUnusedNone,
} from "./attribute-rules.ts";

// The spot functions sit in attribute-rules.ts, beside the helpers their contracts name: lsc 0.6.6 writes an imported
// function's contract into this module with those helpers unqualified and without their module, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: raw_identifier_kept
//@ skip
//@ ensures \result === "r#cfg(a)"
export function refuteRawIdentifierPlain(): string {
  return spotRawIdentifierPlain();
}

// pdd_refute: raw_inside_word_dropped
//@ skip
//@ ensures \result === "brx"
export function refuteRawAfterWordKept(): string {
  return spotRawAfterWordKept();
}

// pdd_refute: raw_linking_missed
//@ skip
//@ ensures \result === "none"
export function refuteRawUsedApplied(): string {
  return spotRawUsedApplied();
}

// pdd_refute: unsafe_linking_conditional
//@ skip
//@ ensures \result === "conditional"
export function refuteUnsafeUsedApplied(): string {
  return spotUnsafeUsedApplied();
}

// pdd_refute: cfg_attr_linking_missed
//@ skip
//@ ensures \result === "none"
export function refuteCfgAttrUsedConditional(): string {
  return spotCfgAttrUsedConditional();
}

// pdd_refute: macro_variable_read
//@ skip
//@ ensures \result === "none"
export function refuteMacroVariableUnread(): string {
  return spotMacroVariableUnread();
}

// pdd_refute: longer_name_linking
//@ skip
//@ ensures \result === "conditional"
export function refuteUnusedNone(): string {
  return spotUnusedNone();
}

// pdd_refute: payload_untrimmed
//@ skip
//@ ensures \result === "x )"
export function refuteBuildOnlyPayload(): string {
  return spotBuildOnlyPayload();
}

// pdd_refute: prelude_path_kept
//@ skip
//@ ensures \result === "::std::prelude::v1::test"
export function refutePreludePath(): string {
  return spotPreludePath();
}

// pdd_refute: path_trusted
//@ skip
//@ ensures \result === ""
export function refutePathRefused(): string {
  return spotPathRefused();
}

// pdd_refute: two_attributes_trusted
//@ skip
//@ ensures \result === ""
export function refuteTwoAttributesRefused(): string {
  return spotTwoAttributesRefused();
}

// pdd_refute: bracketed_comma_refused
//@ skip
//@ ensures \result === "several"
export function refuteBracketedCommaKept(): string {
  return spotBracketedCommaKept();
}

// pdd_refute: named_not_taken
//@ skip
//@ ensures \result === false
export function refuteNamedTaken(): boolean {
  return spotNamedTaken();
}

// pdd_refute: unnamed_taken
//@ skip
//@ ensures \result === true
export function refuteUnnamedNotTaken(): boolean {
  return spotUnnamedNotTaken();
}

// pdd_refute: refused_taken
//@ skip
//@ ensures \result === true
export function refuteRefusedNotTaken(): boolean {
  return spotRefusedNotTaken();
}

// pdd_refute: split_names_taken
//@ skip
//@ ensures \result === true
export function refuteSplitNamesNotTaken(): boolean {
  return spotSplitNamesNotTaken();
}

// pdd_refute: derive_names_whole_paths
//@ skip
//@ ensures \result.length === 2 && \result[0] === "a::B" && \result[1] === "C"
export function refuteDeriveNames(): string[] {
  return spotDeriveNames();
}

// pdd_refute: a_builtin_trusted
//@ skip
//@ ensures \result === false
export function refuteEveryBuiltin(): boolean {
  return spotEveryBuiltin();
}

// pdd_refute: a_linking_name_missed
//@ skip
//@ ensures \result === false
export function refuteEveryLinkingName(): boolean {
  return spotEveryLinkingName();
}

// pdd_refute: a_character_class_edge_missed
//@ skip
//@ ensures \result === false
export function refuteCharacterClasses(): boolean {
  return spotCharacterClasses();
}

// pdd_refute: raw_after_bracket_kept
//@ skip
//@ ensures \result === "x(r#cfg)"
export function refuteRawAfterBracket(): string {
  return spotRawAfterBracket();
}

test("each spot gives the answer its contract states", () => {
  assert.equal(spotRawIdentifierPlain(), "cfg(a)");
  assert.equal(spotRawAfterWordKept(), "br#x");
  assert.equal(spotRawUsedApplied(), "applied");
  assert.equal(spotUnsafeUsedApplied(), "applied");
  assert.equal(spotCfgAttrUsedConditional(), "conditional");
  assert.equal(spotMacroVariableUnread(), "unread");
  assert.equal(spotUnusedNone(), "none");
  assert.equal(spotBuildOnlyPayload(), "x");
  assert.equal(spotPreludePath(), "test");
  assert.equal(spotPathRefused(), "builtin");
  assert.equal(spotTwoAttributesRefused(), "several");
  assert.equal(spotBracketedCommaKept(), "");
  assert.equal(spotNamedTaken(), true);
  assert.equal(spotUnnamedNotTaken(), false);
  assert.equal(spotRefusedNotTaken(), false);
  assert.equal(spotSplitNamesNotTaken(), false);
  assert.deepEqual(spotDeriveNames(), ["B", "C"]);
  assert.equal(spotEveryBuiltin(), true);
  assert.equal(spotEveryLinkingName(), true);
  assert.equal(spotCharacterClasses(), true);
  assert.equal(spotRawAfterBracket(), "x(cfg)");
});
