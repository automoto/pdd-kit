import assert from "node:assert/strict";
import { test } from "node:test";

import { selectSpotFiles, type Found } from "../src/backends/lemmascript/spot-file-rules.ts";
import { seeded } from "./support/seeded.ts";

// lemmascript/spot-file-rules.ts says which test files LemmaScript's check step reads the refuted SPOTs of, where
// lemmascript/index.ts chose them inline. This test holds the rule to that choice, kept whole below with the marker it
// was handed, on lists of unit files from a fixed seed: repeated files, a unit file that is another's beside file, and
// files that aren't there.

/** refutedSpotsStep's choice before spot-file-rules.ts, given what it found: each unit file that is there, then each marked beside file that isn't a unit file, each once. */
function oldChoice(found: readonly Found[]): string[] {
  const listed = found.map(unit => unit.file);
  const beside = found.filter(unit => !listed.includes(unit.beside) && unit.marked).map(unit => unit.beside);
  return [...new Set([...found.filter(unit => unit.present).map(unit => unit.file), ...beside])];
}

test("selectSpotFiles reads the files the step read before, in the same order, on lists from a fixed seed", () => {
  const draw = seeded(109);
  const names = ["src/a.ts", "src/a.test.ts", "src/b.ts", "src/b.mts", "src/b.test.ts", "lib/c.ts", "c", "src/a.test.test.ts", "é.ts", "😀.ts"];
  let besides = 0;
  for (let k = 0; k < 100_000; k++) {
    const found = Array.from({ length: draw(6) }, () => {
      const file = names[draw(names.length)]!;
      return { file, present: draw(4) !== 0, beside: file.replace(/\.[^./\\]*$/, ".test.ts"), marked: draw(2) === 0 };
    });
    const read = selectSpotFiles(found);
    assert.deepEqual(read, oldChoice(found), JSON.stringify(found));
    if (read.some(file => found.some(unit => unit.beside === file && !found.some(other => other.file === file)))) besides++;
  }
  assert.ok(besides > 10_000, `only ${besides} lists read a beside file`);
});
