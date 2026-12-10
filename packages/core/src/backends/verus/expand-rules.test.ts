import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotCompiledOutCounts,
  spotConstItem,
  spotGlobImported,
  spotItemHeads,
  spotLongerNameKept,
  spotMatchedInOrder,
  spotNotAtPlace,
  spotQualifiedMacroHead,
  spotRenamed,
  spotRenamedPathKept,
  spotUseTreeEnds,
  spotUseTreePaths,
  spotVerifierSurplusZero,
} from "./expand-rules.ts";

// The spot functions sit in expand-rules.ts, beside the helpers their contracts name: lsc reads an imported function
// as one whose contract is all it knows, so the helpers' answers can't be computed here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: matched_past_the_builds_items
//@ skip
//@ ensures \result[1]
export function refuteMatchedInOrder(): boolean[] {
  return spotMatchedInOrder();
}

// pdd_refute: compiled_out_without_the_verifiers
//@ skip
//@ ensures \result[0] === 2
export function refuteCompiledOutCounts(): number[] {
  return spotCompiledOutCounts();
}

// pdd_refute: verifier_surplus_negative
//@ skip
//@ ensures \result[0] === -1
export function refuteVerifierSurplusZero(): number[] {
  return spotVerifierSurplusZero();
}

// pdd_refute: glob_kept
//@ skip
//@ ensures \result === false
export function refuteGlobImported(): boolean {
  return spotGlobImported();
}

// pdd_refute: rename_kept
//@ skip
//@ ensures \result === false
export function refuteRenamed(): boolean {
  return spotRenamed();
}

// pdd_refute: longer_name_refused
//@ skip
//@ ensures \result === true
export function refuteLongerNameKept(): boolean {
  return spotLongerNameKept();
}

// pdd_refute: path_after_as_refused
//@ skip
//@ ensures \result === true
export function refuteRenamedPathKept(): boolean {
  return spotRenamedPathKept();
}

// pdd_refute: self_kept_as_a_name
//@ skip
//@ ensures \result[2] === "a::c::self"
export function refuteUseTreePaths(): string[] {
  return spotUseTreePaths();
}

// pdd_refute: read_past_the_trees_end
//@ skip
//@ ensures \result.length === 2
export function refuteUseTreeEnds(): string[] {
  return spotUseTreeEnds();
}

// pdd_refute: verus_call_an_item
//@ skip
//@ ensures \result.length === 3
export function refuteItemHeads(): number[] {
  return spotItemHeads();
}

// pdd_refute: qualified_macro_missed
//@ skip
//@ ensures \result.length === 0
export function refuteQualifiedMacroHead(): number[] {
  return spotQualifiedMacroHead();
}

// pdd_refute: const_item_missed
//@ skip
//@ ensures \result.length === 0
export function refuteConstItem(): number[] {
  return spotConstItem();
}

// pdd_refute: keyword_after_a_word_a_head
//@ skip
//@ ensures \result.length === 1
export function refuteNotAtPlace(): number[] {
  return spotNotAtPlace();
}

test("each spot gives the answer its contract states", () => {
  assert.deepEqual(spotMatchedInOrder(), [true, false, true, false, true]);
  assert.deepEqual(spotCompiledOutCounts(), [1, 0, 2, 0, 1]);
  assert.deepEqual(spotVerifierSurplusZero(), [0, 1]);
  assert.equal(spotGlobImported(), true);
  assert.equal(spotRenamed(), true);
  assert.equal(spotLongerNameKept(), false);
  assert.equal(spotRenamedPathKept(), false);
  assert.deepEqual(spotUseTreePaths(), ["a::b", "a::c::d", "a::c"]);
  assert.deepEqual(spotUseTreeEnds(), ["a"]);
  assert.deepEqual(spotItemHeads(), [0, 27]);
  assert.deepEqual(spotQualifiedMacroHead(), [2]);
  assert.deepEqual(spotConstItem(), [2]);
  assert.deepEqual(spotNotAtPlace(), []);
});
