import assert from "node:assert/strict";
import { test } from "node:test";

import { checkApart, checkShape, checkTogether, committedUnits } from "../.github/scripts/unit-backends.ts";
import { clampDefinition, clampReport, fakeTools, lemmascriptProject } from "../packages/core/test/support/lemmascript-project.ts";
import { needsNativeAddon } from "../packages/core/test/support/native-addon.ts";

test("each committed unit is checked apart: its source, its test, and the units it imports in turn, never an unrelated unit", () => {
  const files: Record<string, string> = {
    "packages/core/src/folder-rules.ts": `export const inside = 1;\n`,
    "packages/core/src/folder-rules.def.lean": "",
    "packages/core/src/folder-rules.test.ts": `import { inside } from "./folder-rules.ts";\n`,
    "packages/core/src/folder-rules.test.def.lean": "",
    "packages/core/src/path-rules.ts": `import { inside } from "./folder-rules.ts";\nexport const path = inside;\n`,
    "packages/core/src/path-rules.def.lean": "",
    "packages/core/src/path-rules.test.ts": `import { path } from "./path-rules.ts";\n`,
    "packages/core/src/path-rules.test.def.lean": "",
    "packages/core/src/slug-rules.ts": `export const slug = 1;\n`,
    "packages/core/src/slug-rules.def.lean": "",
    // A unit whose test isn't proved, a module that is no unit, and generated Lean with no TypeScript beside it.
    "packages/core/src/name-rules.ts": `import { plain } from "./plain.ts";\nexport const named = plain;\n`,
    "packages/core/src/name-rules.def.lean": "",
    "packages/core/src/name-rules.test.ts": `import { named } from "./name-rules.ts";\n`,
    "packages/core/src/plain.ts": `import { slug } from "./slug-rules.ts";\nexport const plain = slug;\n`,
    "models/orphan.def.lean": "",
  };
  const units = committedUnits({ files: Object.keys(files), read: path => files[path] ?? "" });
  assert.deepEqual(units.map(unit => ({ name: unit.name, files: [...unit.files].sort() })), [
    { name: "folder-rules", files: ["packages/core/src/folder-rules.test.ts", "packages/core/src/folder-rules.ts"] },
    { name: "path-rules", files: ["packages/core/src/folder-rules.ts", "packages/core/src/path-rules.test.ts", "packages/core/src/path-rules.ts"] },
    { name: "slug-rules", files: ["packages/core/src/slug-rules.ts"] },
    { name: "name-rules", files: ["packages/core/src/name-rules.ts"] },
  ]);
  assert.deepEqual(committedUnits({ files: [], read: () => "" }), [], "an index with no units checks none");
});

test("the check processes keep every core but one busy, about one process for each four", () => {
  assert.deepEqual(checkShape(1), { processes: 1, each: 1 });
  assert.deepEqual(checkShape(2), { processes: 1, each: 1 });
  assert.deepEqual(checkShape(4), { processes: 1, each: 3 }, "a hosted runner's four cores");
  assert.deepEqual(checkShape(16), { processes: 4, each: 4 });
  assert.deepEqual(checkShape(80), { processes: 20, each: 4 });
});

const pickSource = "export function pick(xs: number[], i: number): number {\n  return xs[Math.trunc(i)]!;\n}\n";
const pickReport = { functions: [{ name: "pick", line: 1, params: [{ name: "xs", tsType: "number[]" }, { name: "i", tsType: "number" }], returnType: "number", requires: [], ensures: [], contract: [] }], externs: [] };
/** A file no unit imports that may hand Math on: a Proxy whose trap reads any key of its target. */
const viewSource = "export const view = new Proxy<number[]>([], { get: (target, key, receiver) => Reflect.get(target, key, receiver) });\n";

test("units checked in one process that shares lsc's program get the verdict and output each gets in a process of its own, a file no unit imports that keeps Math calls from counting as numbers included", { skip: process.platform === "win32" ? "the fake lsc and lake are shell scripts" : needsNativeAddon }, async () => {
  const restore = await fakeTools();
  try {
    for (const proxy of [false, true]) {
      const cwd = await lemmascriptProject({
        files: {
          "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts"] }),
          "src/pick.ts": pickSource,
          ...(proxy ? { "src/view.ts": viewSource } : {}),
        },
        units: { "src/clamp.ts": { report: clampReport, gen: { "src/clamp.def.lean": clampDefinition } }, "src/pick.ts": { report: pickReport } },
      });
      const units = [{ name: "clamp", files: ["src/clamp.ts"] }, { name: "pick", files: ["src/pick.ts"] }];
      const shown = (checked: { ok: boolean; output: Buffer }[]) => checked.map(({ ok, output }) => ({ ok, lines: output.toString().split("\n").filter(Boolean).sort() }));
      const apart = shown(await Promise.all(checkApart(units, cwd, 2)));
      const together = shown(await Promise.all(checkTogether(units, cwd, { processes: 1, each: 2 })));
      assert.deepEqual(together, apart, proxy ? "with the Proxy" : "without it");
      assert.deepEqual(apart.map(({ ok }) => ok), [true, !proxy], "the Proxy in a file no unit imports refuses pick, and only pick");
      if (proxy) assert.ok(together[1]!.lines.some(line => line.includes("`src/view.ts:1`")), together[1]!.lines.join("\n"));
    }
  } finally {
    restore();
  }
});

test("a unit no check process is left to check is refused, with why", { skip: needsNativeAddon }, async () => {
  const restore = await fakeTools();
  try {
    const cwd = await lemmascriptProject({ files: { "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts"] }) } });
    const checked = await Promise.all(checkTogether([{ name: "clamp", files: ["src/clamp.ts"] }], cwd, { processes: 0, each: 1 }));
    assert.deepEqual(checked.map(({ ok }) => ok), [false]);
    assert.match(checked[0]!.output.toString(), /No process was left to check it/);
  } finally {
    restore();
  }
});
