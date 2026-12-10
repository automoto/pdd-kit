import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../../../../", import.meta.url);

/**
 * The `lean_lib` blocks a lakefile has out of name order, each with the place it goes. The blocks that stay are the
 * longest run already in order, so a block added at the end is the only one reported. Kept in name order, two new units'
 * blocks conflict only when their names sort next to each other.
 */
export function outOfOrder(lakefile: string): string[] {
  const names = [...lakefile.matchAll(/^lean_lib\s+(\S+)/gm)].map(match => match[1]!);
  const run = names.map(() => 1);
  const previous = names.map(() => -1);
  names.forEach((name, index) => {
    for (let earlier = 0; earlier < index; earlier++) {
      if (names[earlier]! < name && run[earlier]! + 1 > run[index]!) [run[index], previous[index]] = [run[earlier]! + 1, earlier];
    }
  });
  const kept = new Set<number>();
  for (let index = run.indexOf(Math.max(0, ...run)); index >= 0; index = previous[index]!) kept.add(index);
  const sorted = [...names].sort();
  return names.flatMap((name, index) => {
    if (kept.has(index)) return [];
    const place = sorted.indexOf(name);
    const before = sorted[place - 1];
    const after = sorted[place + 1];
    const where = before === undefined ? `to the top, before lean_lib ${after}` : after === undefined ? `to the end, after lean_lib ${before}` : `between lean_lib ${before} and lean_lib ${after}`;
    return [`lean_lib ${name} is out of name order: move its block, with the comment above it, ${where}`];
  });
}

test("each lean_lib block out of name order is reported with the place it goes, and the blocks already in order aren't", () => {
  assert.deepEqual(outOfOrder("lean_lib Beta where\nlean_lib Delta where\nlean_lib Gamma where\nlean_lib Alpha where\nlean_lib Charlie where\n"), [
    "lean_lib Alpha is out of name order: move its block, with the comment above it, to the top, before lean_lib Beta",
    "lean_lib Charlie is out of name order: move its block, with the comment above it, between lean_lib Beta and lean_lib Delta",
  ]);
  assert.deepEqual(outOfOrder("lean_lib Alpha where\nlean_lib Gamma where\nlean_lib Beta where\n"), [
    "lean_lib Beta is out of name order: move its block, with the comment above it, between lean_lib Alpha and lean_lib Gamma",
  ]);
  assert.deepEqual(outOfOrder("lean_lib Beta where\nlean_lib Alpha where\n"), [
    "lean_lib Alpha is out of name order: move its block, with the comment above it, to the top, before lean_lib Beta",
  ]);
  assert.deepEqual(outOfOrder("lean_lib Alpha where\nlean_lib Beta where\n"), []);
});

for (const lakefile of ["packages/core/lakefile.lean", "packages/setup/lakefile.lean"]) {
  test(`${lakefile} keeps its lean_lib blocks in name order`, () => {
    assert.deepEqual(outOfOrder(readFileSync(new URL(lakefile, root), "utf8")), []);
  });
}
