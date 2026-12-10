import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { runnerParts, runnerPlace, runnerUnits, unitGroups } from "../.github/scripts/unit-shards.ts";

const files: Record<string, string> = {
  "packages/core/src/folder-rules.ts": `export const inside = 1;\n`,
  "packages/core/src/folder-rules.test.ts": `import { inside } from "./folder-rules.ts";\n`,
  "packages/core/src/path-rules.ts": `import { inside } from "./folder-rules.ts";\nexport const path = inside;\n`,
  "packages/core/src/path-rules.test.ts": `import { path } from "./path-rules.ts";\n`,
  "packages/core/src/slug-rules.ts": `export const slug = 1;\n`,
  "packages/core/src/slug-rules.test.ts": `import { slug } from "./slug-rules.ts";\n`,
  "packages/core/src/plain.ts": `import { slug } from "./slug-rules.ts";\nexport const plain = slug;\n`,
  "packages/core/src/name-rules.ts": `import { plain } from "./plain.ts";\nexport const named = "slug-rules.ts";\n`,
};
const repository = { files: Object.keys(files), read: (path: string) => files[path] ?? "" };
const units = Object.keys(files).filter(path => path !== "packages/core/src/plain.ts");

test("a unit shares a group with each unit it imports from, and theirs in turn, but not with one it reaches through another module or names", () => {
  const groups = unitGroups(repository, units).map(group => [...group].sort()).sort((left, right) => left[0]!.localeCompare(right[0]!));
  assert.deepEqual(groups, [
    ["packages/core/src/folder-rules.test.ts", "packages/core/src/folder-rules.ts", "packages/core/src/path-rules.test.ts", "packages/core/src/path-rules.ts"],
    ["packages/core/src/name-rules.ts"],
    ["packages/core/src/slug-rules.test.ts", "packages/core/src/slug-rules.ts"],
  ]);
});

test("runners share the groups, every unit on exactly one runner, the largest group first to the runner with the fewest", () => {
  const groups = [["a", "b", "c"], ["d"], ["e", "f"], ["g"]];
  const parts = runnerParts(groups, 3);
  assert.deepEqual(parts, [["a", "b", "c"], ["e", "f"], ["d", "g"]]);
  assert.deepEqual(parts.flat().sort(), ["a", "b", "c", "d", "e", "f", "g"]);
  assert.deepEqual(runnerParts(groups, 6).filter(part => part.length === 0).length, 2);
});

test("the runners' parts hold every tracked .def.lean exactly once, one with no TypeScript file beside it included", () => {
  const generated = {
    ...files,
    "packages/core/src/folder-rules.def.lean": "",
    "packages/core/src/path-rules.def.lean": "",
    "packages/core/src/slug-rules.def.lean": "",
    "packages/core/src/orphan.def.lean": "",
  };
  const repository = { files: Object.keys(generated), read: (path: string) => generated[path as keyof typeof generated] ?? "" };
  for (const total of [1, 2, 3, 5]) {
    const parts = Array.from({ length: total }, (_, index) => [...runnerUnits(repository, index + 1, total).mine]);
    assert.deepEqual(parts.flat().sort(), Object.keys(generated).filter(file => file.endsWith(".def.lean")).sort(), `${total} runners`);
  }
});

test("a runner's place is two whole numbers from 1, its own at most the total", () => {
  assert.deepEqual(runnerPlace("2/5"), { shard: 2, total: 5 });
  for (const text of ["-1/5", "0/5", "6/5", "1/0", "1.5/5", "2", "", "2/5/1"]) assert.equal(runnerPlace(text), undefined, text);
});

test("test.yml starts one LemmaScript runner for each place unit-shards.ts is given", () => {
  const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as {
    jobs: Record<string, { strategy?: { matrix?: { shard?: number[] } }; steps: { run?: string }[] }>;
  };
  const job = workflow.jobs["proofs-lemmascript"]!;
  const step = job.steps.find(entry => entry.run?.startsWith("node .github/scripts/unit-shards.ts "));
  const total = Number(/\/(\d+)$/.exec(step?.run ?? "")?.[1]);
  assert.ok(total >= 1, "the unit-shards step names its total");
  assert.deepEqual(job.strategy?.matrix?.shard, Array.from({ length: total }, (_, index) => index + 1));
});
