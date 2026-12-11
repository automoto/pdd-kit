import assert from "node:assert/strict";
import { test } from "node:test";

import { seeded } from "./support/seeded.ts";

test("seeded draws the same numbers for the same seed, and other numbers for another seed", () => {
  const draw = (seed: number) => {
    const next = seeded(seed);
    return Array.from({ length: 64 }, () => next(1000));
  };
  assert.deepEqual(draw(11), draw(11));
  assert.notDeepEqual(draw(11), draw(12));
});

test("two draws in a row below 4 come up as every one of the 16 pairs, as a power-of-two LCG's low bits never do", () => {
  for (const seed of [7, 11, 0x6e75, 20261209]) {
    const next = seeded(seed);
    const pairs = new Set<string>();
    for (let k = 0; k < 4096; k++) pairs.add(`${next(4)},${next(4)}`);
    assert.equal(pairs.size, 16, `seed ${seed}`);
  }
});

test("every draw is a whole number below its bound, and draws below 1 are 0", () => {
  const next = seeded(29);
  for (const below of [1, 2, 3, 7, 126, 2 ** 31, 2 ** 32]) {
    for (let k = 0; k < 2000; k++) {
      const drawn = next(below);
      assert.ok(Number.isInteger(drawn) && drawn >= 0 && drawn < below, `${drawn} below ${below}`);
    }
  }
});
