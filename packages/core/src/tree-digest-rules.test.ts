import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotFileAccepted,
  spotFileLine,
  spotInOrder,
  spotLineBreak,
  spotOtherLine,
  spotOtherWithDigest,
  spotSameTextSameList,
  spotShortDigest,
  spotUpperHex,
  type TreeText,
} from "./tree-digest-rules.ts";

// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: file_line_one_space
//@ skip
//@ ensures \result === "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef ./a\n"
export function refuteFileLineOneSpace(): string {
  return spotFileLine();
}

// pdd_refute: order_sorted_again
//@ skip
//@ ensures \result.text === "not a file  ./a\nnot a file  ./b\n"
export function refuteOrderSortedAgain(): TreeText {
  return spotInOrder();
}

// pdd_refute: line_break_accepted
//@ skip
//@ ensures \result.ok
export function refuteLineBreakAccepted(): TreeText {
  return spotLineBreak();
}

// pdd_refute: upper_hex_accepted
//@ skip
//@ ensures \result.ok
export function refuteUpperHexAccepted(): TreeText {
  return spotUpperHex();
}

// pdd_refute: short_digest_accepted
//@ skip
//@ ensures \result.ok
export function refuteShortDigestAccepted(): TreeText {
  return spotShortDigest();
}

// pdd_refute: file_refused
//@ skip
//@ ensures !\result.ok
export function refuteFileRefused(): TreeText {
  return spotFileAccepted();
}

// pdd_refute: other_with_digest_accepted
//@ skip
//@ ensures \result.ok
export function refuteOtherWithDigestAccepted(): TreeText {
  return spotOtherWithDigest();
}

// pdd_refute: other_line_has_digest
//@ skip
//@ ensures \result === "  ./l\n"
export function refuteOtherLineHasDigest(): string {
  return spotOtherLine();
}

test("spotFileLine", () => assert.equal(spotFileLine(), "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\n"));
test("spotOtherLine", () => assert.equal(spotOtherLine(), "not a file  ./l\n"));
test("spotInOrder", () => assert.deepEqual(spotInOrder(), { ok: true, text: "not a file  ./b\nnot a file  ./a\n" }));
test("spotFileAccepted", () => assert.deepEqual(spotFileAccepted(), { ok: true, text: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\n" }));
test("spotLineBreak", () => assert.deepEqual(spotLineBreak(), { ok: false, text: "" }));
test("spotUpperHex", () => assert.equal(spotUpperHex().ok, false));
test("spotShortDigest", () => assert.equal(spotShortDigest().ok, false));
test("spotOtherWithDigest", () => assert.equal(spotOtherWithDigest().ok, false));
test("spotSameTextSameList", () =>
  assert.deepEqual(
    spotSameTextSameList({ entries: [{ path: "./a", isFile: true, digest: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" }, { path: "./b", isFile: false, digest: "" }] }),
    { ok: true, text: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\nnot a file  ./b\n" },
  ));
