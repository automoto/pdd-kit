import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { checkApart, checkShape, checkTogether, committedUnits } from "../.github/scripts/unit-backends.ts";
import { clampDefinition, clampReport, fakeTools, lemmascriptProject } from "../packages/core/test/support/lemmascript-project.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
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
    // A unit whose test isn't proved, and a module that is no unit.
    "packages/core/src/name-rules.ts": `import { plain } from "./plain.ts";\nexport const named = plain;\n`,
    "packages/core/src/name-rules.def.lean": "",
    "packages/core/src/name-rules.test.ts": `import { named } from "./name-rules.ts";\n`,
    "packages/core/src/plain.ts": `import { slug } from "./slug-rules.ts";\nexport const plain = slug;\n`,
    // lsc gen names a source's modules by its //@ lean-module name, else by its file name with a final .ts taken off,
    // so an .mts source's are module.mts.def.lean, and its test's module.test.mts.def.lean.
    "packages/core/src/renamed.ts": `//@ lean-module chosen\nimport { slug } from "./slug-rules.ts";\nexport const renamed = slug;\n`,
    "packages/core/src/chosen.def.lean": "",
    "packages/core/src/module.mts": `export const moduled = 1;\n`,
    "packages/core/src/module.mts.def.lean": "",
    "packages/core/src/module.test.mts": `import { moduled } from "./module.mts";\n`,
    "packages/core/src/module.test.mts.def.lean": "",
    // A name of dots is a file name once .def.lean is on it: lsc writes src/...def.lean, not a file in another folder.
    "packages/core/src/dots.ts": `//@ lean-module ..\nexport const dots = 1;\n`,
    "packages/core/src/...def.lean": "",
    // The backend reads a declaration file as TypeScript, as the CI steps' lean_unit lists it, so lsc's name pairs it.
    "packages/core/src/shapes.d.ts": `export type Shape = number;\n`,
    "packages/core/src/shapes.d.def.lean": "",
  };
  const found = committedUnits({ files: Object.keys(files), read: path => files[path] ?? "" });
  assert.deepEqual(found.units.map(unit => ({ name: unit.name, files: [...unit.files].sort() })).sort((a, b) => a.name.localeCompare(b.name)), [
    { name: "dots", files: ["packages/core/src/dots.ts"] },
    { name: "folder-rules", files: ["packages/core/src/folder-rules.test.ts", "packages/core/src/folder-rules.ts"] },
    { name: "module", files: ["packages/core/src/module.mts", "packages/core/src/module.test.mts"] },
    { name: "name-rules", files: ["packages/core/src/name-rules.ts"] },
    { name: "path-rules", files: ["packages/core/src/folder-rules.ts", "packages/core/src/path-rules.test.ts", "packages/core/src/path-rules.ts"] },
    { name: "renamed", files: ["packages/core/src/renamed.ts", "packages/core/src/slug-rules.ts"] },
    { name: "shapes.d", files: ["packages/core/src/shapes.d.ts"] },
    { name: "slug-rules", files: ["packages/core/src/slug-rules.ts"] },
  ]);
  assert.deepEqual(found.unmatched, []);
  assert.deepEqual(committedUnits({ files: [], read: () => "" }), { units: [], unmatched: [] }, "an index with no units checks none");
});

test("a generated file no one tracked source is named by is unmatched, so the check fails rather than leaving its unit out", () => {
  const files: Record<string, string> = {
    // Generated Lean with no source, one whose source names its modules otherwise, and two sources that name the same.
    "models/orphan.def.lean": "",
    "packages/core/src/moved.ts": `//@ lean-module elsewhere\nexport const moved = 1;\n`,
    "packages/core/src/moved.def.lean": "",
    "packages/core/src/twice.ts": `export const one = 1;\n`,
    "packages/core/src/other.ts": `//@ lean-module twice\nexport const two = 2;\n`,
    "packages/core/src/twice.def.lean": "",
    // TSX, which the backend refuses and the CI steps never list, is no unit's source.
    "packages/core/src/view.tsx": `export const view = 1;\n`,
    "packages/core/src/view.tsx.def.lean": "",
  };
  const found = committedUnits({ files: Object.keys(files), read: path => files[path] ?? "" });
  assert.deepEqual(found.unmatched.sort(), ["models/orphan.def.lean", "packages/core/src/moved.def.lean", "packages/core/src/twice.def.lean", "packages/core/src/view.tsx.def.lean"]);
  assert.deepEqual(found.units, []);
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

test("a check process that can't start leaves its units refused, with why, rather than an error nobody hears", async () => {
  // In a folder that doesn't exist the process can't start: it reports an error, and never exits.
  const cwd = join(temporary("pdd-kit-unit-backends-"), "missing");
  const checked = await Promise.all(checkTogether([{ name: "clamp", files: ["src/clamp.ts"] }, { name: "other", files: ["src/other.ts"] }], cwd, { processes: 1, each: 1 }));
  assert.deepEqual(checked.map(({ output, ok }) => [output.toString(), ok]), [
    ["clamp: src/clamp.ts\nNo process was left to check it.\n", false],
    ["other: src/other.ts\nNo process was left to check it.\n", false],
  ]);
});
