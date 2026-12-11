import { test } from "node:test";
import assert from "node:assert/strict";

import { entryAt, spotLiteralKept, spotLongerIdentifierKept, spotPartEndAtPastEnd, spotPartOfLongerKept, spotReadBack, spotRoundTrip, spotStandInReplaces, spotTwoEntries, spotTwoEntriesRoundTrip } from "./ascii-rules.ts";
import { asciiStandIns, fromStandIns, toStandIns } from "./ascii.ts";

// Each refuted spot below claims a wrong answer from a spot's proved contract, and must not prove.

// pdd_refute: identifier_kept
//@ skip
//@ ensures \result === ["l", "e", "t", " ", "é", ";"]
export function refuteStandInReplaces(): string[] {
  return spotStandInReplaces();
}

// pdd_refute: literal_word_replaced
//@ skip
//@ ensures \result === ["\"", "p", "0", "\""]
export function refuteLiteralKept(): string[] {
  return spotLiteralKept();
}

// pdd_refute: prefix_of_identifier_replaced
//@ skip
//@ ensures \result === ["p", "0", "x"]
export function refuteLongerIdentifierKept(): string[] {
  return spotLongerIdentifierKept();
}

// pdd_refute: stand_in_inside_word_read_back
//@ skip
//@ ensures \result === ["é", "x"]
export function refutePartOfLongerKept(): string[] {
  return spotPartOfLongerKept();
}

// pdd_refute: past_end_start_kept
//@ skip
//@ ensures \result === 2
export function refutePartEndAtPastEnd(): number {
  return spotPartEndAtPastEnd();
}

test("spots", () => {
  assert.deepEqual(spotStandInReplaces(), ["l", "e", "t", " ", "p", "0", ";"]);
  assert.deepEqual(spotLiteralKept(), ["\"", "é", "\""]);
  assert.deepEqual(spotLongerIdentifierKept(), ["é", "x"]);
  assert.deepEqual(spotReadBack(), ["é", " ", "x"]);
  assert.deepEqual(spotPartOfLongerKept(), ["p", "0", "x"]);
  assert.deepEqual(spotRoundTrip(), ["f", "n", " ", "é", "(", ")"]);
  assert.deepEqual(spotTwoEntries(), ["p", "0", " ", "p", "1"]);
  assert.deepEqual(spotTwoEntriesRoundTrip(), ["é", " ", "未"]);
  assert.equal(spotPartEndAtPastEnd(), 1);
});

test("the stand-ins of a crate read back as its identifiers, astral and combining ones included, and its literals stay", () => {
  const source = "fn 未验证(𝑥: u8) -> u8 { let é\u0301 = 'é'; 𝑥 } // café\nconst S: &str = \"未验证\";";
  const standIns = asciiStandIns([source]);
  assert.deepEqual([...standIns], [["é\u0301", "pdd_kit_ident_0"], ["未验证", "pdd_kit_ident_1"], ["𝑥", "pdd_kit_ident_2"]]);
  const renamed = toStandIns(source, standIns);
  assert.equal(renamed, "fn pdd_kit_ident_1(pdd_kit_ident_2: u8) -> u8 { let pdd_kit_ident_0 = 'é'; pdd_kit_ident_2 } // café\nconst S: &str = \"未验证\";");
  assert.equal(fromStandIns(renamed, standIns), source);
  assert.equal(fromStandIns("pdd_kit_ident_1x pdd_kit_ident_1 \uD800pdd_kit_ident_2", standIns), "pdd_kit_ident_1x 未验证 \uD800𝑥");
});

// Lean reads every number as whole, so only Node can pin this: a place in the map that isn't a whole number, here for a
// name that isn't one of the names, is no place, and entryAt says the name isn't there.
test("a name the map gives a place that isn't a whole number is no entry", () => {
  for (const place of [0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(entryAt(new Map([["a", 0], ["b", place]]), [["a"]], ["b"]), 1, String(place));
  }
});
