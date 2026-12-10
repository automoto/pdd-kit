import assert from "node:assert/strict";
import { test } from "node:test";

import { applied, keyOrder, operatorFirsts, restByInsertion, restByKey, sampledIndices, sortedByKey } from "../src/workflows/lib/mutant-rules.ts";

// The proofs of mutant-rules.ts read strings as Unicode characters and numbers as integers. Node reads strings as UTF-16
// code units, and a mutant's start and end are UTF-16 offsets. applied's contract speaks only of lengths and slices, so
// it holds in either reading. These tests run it as JavaScript on astral characters, lone surrogates and spans that
// split a surrogate pair. The operators are compared only for equality, and the keys mutantOrder draws are whole numbers
// below 2^32, which JavaScript compares exactly. A sample's max can be any number: a fraction takes the whole number
// below it, as order.slice(0, max) does, and NaN, a negative max or -Infinity takes none.

const texts = ["", "a", "x < 3", "😀", "a😀b", "\uD83D", "\uDE00", "x\uD800y", "\uDC00z\uD83D", "😀\uD800", "é", "e\u0301"];
const replacements = ["", ">", "😀", "\uD800", "\uDE00b"];

test("applied keeps its contract on astral characters, lone surrogates and spans that split a surrogate pair", () => {
  for (const text of texts) {
    for (let start = 0; start <= text.length; start++) {
      for (let end = start; end <= text.length; end++) {
        for (const replacement of replacements) {
          const result = applied(text, start, end, replacement);
          const at = JSON.stringify([text, start, end, replacement]);
          assert.equal(result.length, text.length - (end - start) + replacement.length, at);
          assert.equal(result.slice(0, start), text.slice(0, start), at);
          assert.equal(result.slice(start, start + replacement.length), replacement, at);
          assert.equal(result.slice(start + replacement.length, result.length), text.slice(end, text.length), at);
        }
      }
    }
  }
});

/** A seeded run of small whole numbers, so every case is the same on each run. */
function numbers(seed: number): (below: number) => number {
  let state = seed;
  return below => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % below;
  };
}

const operatorNames = ["a", "b", "😀", "\uD800", "\uDE00", "é", "e\u0301"];
const keyValues = [0, 1, 7, 2 ** 31, 4294967295];

/** Operators and keys for one case: up to 8 mutants, with repeated operators and tied keys. */
function mutants(next: (below: number) => number): { operators: string[]; keys: number[] } {
  const count = next(9);
  const kinds = 1 + next(operatorNames.length);
  const operators = Array.from({ length: count }, () => operatorNames[next(kinds)]!);
  const keys = Array.from({ length: count }, () => keyValues[next(keyValues.length)]!);
  return { operators, keys };
}

const indices = (count: number) => Array.from({ length: count }, (_, index) => index);

/** The indices sorted by key and, among equal keys, by index, as mutantOrder sorts them. */
const sortedIndices = (keys: number[]) => indices(keys.length).sort((left, right) => keys[left]! - keys[right]! || left - right);

/** Orders a sort could have got wrong: two entries swapped, one dropped, one repeated, one out of range, one fractional. */
function spoiled(order: number[], next: (below: number) => number): number[][] {
  const at = next(Math.max(1, order.length));
  const swapped = [...order];
  if (order.length > 1) [swapped[at], swapped[(at + 1) % order.length]] = [swapped[(at + 1) % order.length]!, swapped[at]!];
  return [
    swapped,
    order.filter((_, index) => index !== at),
    [...order, order[at] ?? 0],
    order.map((value, index) => (index === at ? order.length : value)),
    order.map((value, index) => (index === at ? -1 : value)),
    order.map((value, index) => (index === at ? value + 0.5 : value)),
    [...order].reverse(),
  ];
}

test("operatorFirsts, sortedByKey, restByKey and keyOrder keep their contracts on astral and lone-surrogate operators and keys up to 2^32 - 1, and a wrong order changes nothing", () => {
  const next = numbers(29);
  for (let run = 0; run < 3000; run++) {
    const { operators, keys } = mutants(next);
    const at = JSON.stringify([operators, keys]);
    const op = (index: number) => operators[index]!;
    const key = (index: number) => keys[index]!;

    const firsts = operatorFirsts(operators, keys);
    assert.ok(firsts.every(index => Number.isInteger(index) && 0 <= index && index < operators.length), at);
    assert.ok(indices(operators.length).every(i => firsts.some(index => op(index) === op(i))), at);
    assert.equal(new Set(firsts.map(op)).size, firsts.length, at);
    for (const index of firsts) {
      for (const j of indices(operators.length)) {
        if (op(j) === op(index)) assert.ok(key(index) < key(j) || (key(index) === key(j) && index <= j), at);
      }
    }
    const firstSeen = (index: number) => operators.indexOf(op(index));
    for (let k = 1; k < firsts.length; k++) assert.ok(firstSeen(firsts[k - 1]!) < firstSeen(firsts[k]!), at);

    const byKey = sortedIndices(keys);
    assert.equal(sortedByKey(byKey, keys), true, `${at}: a sort's own order passes the check`);
    const rest = restByKey(firsts, keys, byKey);
    assert.deepEqual(rest, restByInsertion(firsts, keys), `${at}: the sorted order and the insertion agree`);
    for (const wrong of spoiled(byKey, next)) {
      const accepted = sortedByKey(wrong, keys);
      if (accepted) assert.deepEqual(wrong, byKey, `${at}: only the sorted order passes the check, not ${JSON.stringify(wrong)}`);
      assert.deepEqual(restByKey(firsts, keys, wrong), rest, `${at}: a wrong order changes nothing: ${JSON.stringify(wrong)}`);
    }
    assert.ok(rest.every(index => Number.isInteger(index) && 0 <= index && index < keys.length && !firsts.includes(index)), at);
    assert.ok(indices(keys.length).every(i => firsts.includes(i) || rest.includes(i)), at);
    for (let k = 1; k < rest.length; k++) {
      const [left, right] = [rest[k - 1]!, rest[k]!];
      assert.ok(key(left) < key(right) || (key(left) === key(right) && left < right), at);
    }
    assert.ok(rest.length <= keys.length, at);

    const order = keyOrder(operators, keys, byKey);
    assert.deepEqual([...order].sort((left, right) => left - right), indices(operators.length), at);
    const seen = new Set<string>();
    for (const index of order) {
      if (seen.has(op(index))) assert.equal(seen.size, new Set(operators).size, `${at}: a second before every first`);
      seen.add(op(index));
    }
  }
});

test("restByKey and restByInsertion keep their contract when firsts holds indices out of range, repeats or -0", () => {
  const next = numbers(31);
  for (let run = 0; run < 2000; run++) {
    const { keys } = mutants(next);
    const firsts = Array.from({ length: next(4) }, () => [0, 1, 2, 5, 9, -1, -0, 2][next(8)]!);
    const rest = restByKey(firsts, keys, sortedIndices(keys));
    const at = JSON.stringify([firsts, keys]);
    assert.deepEqual(restByInsertion(firsts, keys), rest, at);
    assert.ok(rest.every(index => 0 <= index && index < keys.length && !firsts.includes(index)), at);
    assert.ok(indices(keys.length).every(i => firsts.includes(i) || rest.includes(i)), at);
    assert.ok(rest.length <= keys.length, at);
  }
});

/** sampledIndices' contract for a whole-number max, as its //@ ensures states it. */
function holdsContract(order: number[], max: number, sample: number[]): boolean {
  const increasing = sample.every((index, k) => k === 0 || sample[k - 1]! < index);
  const inRange = sample.every(index => 0 <= index && index < order.length);
  if (order.length <= max) return increasing && inRange && indices(order.length).every(i => sample.includes(i));
  const head = order.slice(0, Math.max(0, max));
  return increasing && inRange && sample.every(index => head.includes(index)) && head.every(index => !(0 <= index && index < order.length) || sample.includes(index));
}

test("sampledIndices keeps its contract for whole-number max, and a fraction, NaN or an infinite max acts as slice does", () => {
  const next = numbers(37);
  for (let run = 0; run < 3000; run++) {
    const count = next(8);
    const keys = Array.from({ length: count }, () => next(5));
    const order = run % 2 === 0 ? keyOrder(Array.from({ length: count }, () => "op"), keys, sortedIndices(keys)) : Array.from({ length: count }, () => next(count + 3) - 1);
    const at = JSON.stringify(order);
    for (const max of [-3, -1, 0, 1, 2, 3, count - 1, count, count + 1, 2 ** 53 - 1, 2 ** 53, 2 ** 53 + 1, 2 ** 53 + 2, -(2 ** 53) - 1]) {
      assert.ok(holdsContract(order, max, sampledIndices(order, max)), `${at} ${max}`);
    }
    for (const max of [0.5, 1.5, count - 0.5, count + 0.5, -0.5, Number.MIN_VALUE, 1 - Number.EPSILON]) {
      assert.deepEqual(sampledIndices(order, max), sampledIndices(order, Math.floor(max)), `${at} ${max}`);
    }
    const fractional = order.map((value, index) => (index % 2 === 0 ? value + 0.5 : value));
    const outOfRange = order.map((value, index) => (index % 2 === 0 ? -1 : value));
    for (const max of [0, 1, count - 1]) {
      assert.deepEqual(sampledIndices(fractional, max), sampledIndices(outOfRange, max), `${at} ${max}: a fraction in the order is no index`);
    }
    assert.deepEqual(sampledIndices(order, Number.NaN), [], at);
    assert.deepEqual(sampledIndices(order, -Infinity), [], at);
    assert.deepEqual(sampledIndices(order, Infinity), indices(order.length), at);
  }
});
