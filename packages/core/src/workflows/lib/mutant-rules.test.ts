import { test } from "node:test";
import assert from "node:assert/strict";
import { applied, keyOrder, operatorFirsts, restByKey, sampledIndices, sortedByKey } from "./mutant-rules.ts";

// pdd_spot: swapping the < in "x < 3" for > gives "x > 3".
//@ ensures \result === "x > 3"
export function spotSwapReplacesSpan(): string {
  return applied("x < 3", 2, 3, ">");
}
test("spotSwapReplacesSpan", () => assert.equal(spotSwapReplacesSpan(), "x > 3"));

// pdd_refute: swap_inserts_beside_span
//@ skip
//@ ensures \result === "x >< 3"
export function refuteSwapInsertsBesideSpan(): string {
  return applied("x < 3", 2, 3, ">");
}

// pdd_spot: dropping the conjunct " && b" from "a && b" leaves "a".
//@ ensures \result === "a"
export function spotDropRemovesSpan(): string {
  return applied("a && b", 1, 6, "");
}
test("spotDropRemovesSpan", () => assert.equal(spotDropRemovesSpan(), "a"));

// pdd_refute: drop_keeps_text_after_span
//@ skip
//@ ensures \result === "a b"
export function refuteDropKeepsTextAfterSpan(): string {
  return applied("a && b", 1, 6, "");
}

// pdd_spot: an order with equal keys out of index order isn't sorted.
//@ ensures \result === false
export function spotTieOutOfOrderUnsorted(): boolean {
  return sortedByKey([1, 0], [4, 4]);
}
test("spotTieOutOfOrderUnsorted", () => assert.equal(spotTieOutOfOrderUnsorted(), false));

// pdd_refute: tie_out_of_order_sorted
//@ skip
//@ ensures \result === true
export function refuteTieOutOfOrderSorted(): boolean {
  return sortedByKey([1, 0], [4, 4]);
}

// pdd_spot: an order that leaves an index out isn't sorted.
//@ ensures \result === false
export function spotMissingIndexUnsorted(): boolean {
  return sortedByKey([0], [1, 2]);
}
test("spotMissingIndexUnsorted", () => assert.equal(spotMissingIndexUnsorted(), false));

// pdd_refute: missing_index_sorted
//@ skip
//@ ensures \result === true
export function refuteMissingIndexSorted(): boolean {
  return sortedByKey([0], [1, 2]);
}

// pdd_spot: operator a's mutant with the smaller key, at index 2, comes first.
//@ ensures \result === 2
export function spotFirstHasSmallestKey(): number {
  return operatorFirsts(["a", "b", "a"], [5, 7, 3])[0]!;
}
test("spotFirstHasSmallestKey", () => assert.equal(spotFirstHasSmallestKey(), 2));

// pdd_refute: first_is_earliest_in_file
//@ skip
//@ ensures \result === 0
export function refuteFirstIsEarliestInFile(): number {
  const firsts = operatorFirsts(["a", "b", "a"], [5, 7, 3]);
  return firsts.length > 0 ? firsts[0]! : -1;
}

// pdd_spot: with equal keys, the earlier mutant of operator a comes first.
//@ ensures \result === 0
export function spotEqualKeysTakeEarlier(): number {
  const firsts = operatorFirsts(["a", "a"], [4, 4]);
  return firsts.length > 0 ? firsts[0]! : -1;
}
test("spotEqualKeysTakeEarlier", () => assert.equal(spotEqualKeysTakeEarlier(), 0));

// pdd_refute: equal_keys_take_later
//@ skip
//@ ensures \result === 1
export function refuteEqualKeysTakeLater(): number {
  const firsts = operatorFirsts(["a", "a"], [4, 4]);
  return firsts.length > 0 ? firsts[0]! : -1;
}

// pdd_spot: the rest leaves out the first, index 0, and lists index 2's smaller key before index 1's, from the sorted order.
//@ ensures \result === 2
export function spotRestBySmallerKey(): number {
  return restByKey([0], [1, 9, 5], [0, 2, 1])[0]!;
}
test("spotRestBySmallerKey", () => assert.equal(spotRestBySmallerKey(), 2));

// pdd_refute: rest_in_file_order
//@ skip
//@ ensures \result === 1
export function refuteRestInFileOrder(): number {
  const rest = restByKey([0], [1, 9, 5], [0, 2, 1]);
  return rest.length > 0 ? rest[0]! : -1;
}

// pdd_spot: with equal keys, the rest lists the earlier index first, even when the order it is handed doesn't.
//@ ensures \result === 0
export function spotRestEqualKeysInFileOrder(): number {
  const rest = restByKey([], [4, 4], [1, 0]);
  return rest.length > 0 ? rest[0]! : -1;
}
test("spotRestEqualKeysInFileOrder", () => assert.equal(spotRestEqualKeysInFileOrder(), 0));

// pdd_refute: rest_equal_keys_reversed
//@ skip
//@ ensures \result === 1
export function refuteRestEqualKeysReversed(): number {
  const rest = restByKey([], [4, 4], [1, 0]);
  return rest.length > 0 ? rest[0]! : -1;
}

// pdd_spot: of operators x, x and y, the order's first two mutants are one of each.
//@ ensures \result === true
export function spotFirstTwoDiffer(): boolean {
  const operators = ["x", "x", "y"];
  const order = keyOrder(operators, [1, 2, 3], [0, 1, 2]);
  if (order.length < 2) return false;
  // The keys are built with -, so they are numbers by how they are built, as the backend's check of element reads asks.
  const p = order[0]! - 0;
  const q = order[1]! - 0;
  return p >= 0 && p < operators.length && q >= 0 && q < operators.length && operators[p] !== operators[q];
}
test("spotFirstTwoDiffer", () => assert.equal(spotFirstTwoDiffer(), true));

// pdd_refute: first_two_share_operator
//@ skip
//@ ensures \result === false
export function refuteFirstTwoShareOperator(): boolean {
  const operators = ["x", "x", "y"];
  const order = keyOrder(operators, [1, 2, 3], [0, 1, 2]);
  if (order.length < 2) return false;
  // The keys are built with -, so they are numbers by how they are built, as the backend's check of element reads asks.
  const p = order[0]! - 0;
  const q = order[1]! - 0;
  return p >= 0 && p < operators.length && q >= 0 && q < operators.length && operators[p] !== operators[q];
}

// pdd_spot: a sample of at most 2 of 3 mutants whose order is 2, 0, 1 is 0 and 2, in file order.
//@ ensures \result === 2
export function spotSampleTakesOrderHead(): number {
  return sampledIndices([2, 0, 1], 2)[1]!;
}
test("spotSampleTakesOrderHead", () => assert.equal(spotSampleTakesOrderHead(), 2));

// pdd_refute: sample_takes_file_head
//@ skip
//@ ensures \result === 1
export function refuteSampleTakesFileHead(): number {
  const sample = sampledIndices([2, 0, 1], 2);
  return sample.length > 1 ? sample[1]! : -1;
}

// pdd_spot: a sample of at most 5 of 2 mutants is both of them.
//@ ensures \result === 2
export function spotSampleTakesAll(): number {
  return sampledIndices([1, 0], 5).length;
}
test("spotSampleTakesAll", () => assert.equal(spotSampleTakesAll(), 2));

// pdd_refute: sample_is_empty
//@ skip
//@ ensures \result === 0
export function refuteSampleIsEmpty(): number {
  return sampledIndices([1, 0], 5).length;
}
