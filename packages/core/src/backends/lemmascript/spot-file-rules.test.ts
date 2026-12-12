import { test } from "node:test";
import assert from "node:assert/strict";

import { spotBesideListed, spotRefutesOnly, spotSharedBeside, spotUnitMissing, spotUnitThere, spotUnmarked } from "./spot-file-rules.ts";

test("spotRefutesOnly", () => assert.deepEqual(spotRefutesOnly(), ["a.ts", "a.test.ts"]));
test("spotUnmarked", () => assert.deepEqual(spotUnmarked(), ["a.ts"]));
test("spotUnitThere", () => assert.deepEqual(spotUnitThere(), ["a.ts"]));
test("spotUnitMissing", () => assert.deepEqual(spotUnitMissing(), []));
test("spotBesideListed", () => assert.deepEqual(spotBesideListed(), ["a.ts"]));
test("spotSharedBeside", () => assert.deepEqual(spotSharedBeside(), ["a.ts", "a.mts", "a.test.ts"]));

// pdd_refute: refutes_only_file_skipped
//@ skip
//@ ensures forall(k: nat, k < \result.length ==> \result[k] !== "a.test.ts")
export function refuteRefutesOnly(): string[] {
  return spotRefutesOnly();
}

// pdd_refute: unmarked_file_read
//@ skip
//@ ensures exists(k: nat, k < \result.length && \result[k] === "a.test.ts")
export function refuteUnmarked(): string[] {
  return spotUnmarked();
}

// pdd_refute: missing_unit_file_read
//@ skip
//@ ensures exists(k: nat, k < \result.length && \result[k] === "a.ts")
export function refuteUnitMissing(): string[] {
  return spotUnitMissing();
}

// pdd_refute: missing_listed_beside_file_read
//@ skip
//@ ensures exists(k: nat, k < \result.length && \result[k] === "a.test.ts")
export function refuteBesideListed(): string[] {
  return spotBesideListed();
}

// pdd_refute: shared_beside_read_twice
//@ skip
//@ ensures exists(a: nat, exists(b: nat, a < b && b < \result.length && \result[a] === \result[b]))
export function refuteSharedBeside(): string[] {
  return spotSharedBeside();
}
