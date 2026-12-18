import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { committedUnits } from "../.github/scripts/unit-backends.ts";
import { backendWeights, changesOf, coverageProblem, declaresGlobally, gateTargets, leanHeaderImports, provesEverything, readUnitTimes, runnerParts, runnerPlace, runnerPlan, runnerUnits, touchedUnits, unitGroups, unitSeconds, type Repository, type Targets } from "../.github/scripts/unit-shards.ts";
import { lemmascriptRunners } from "../.github/scripts/pr-legs.ts";
import { lscPin } from "../packages/core/src/backends/lemmascript/lsc.ts";
import { lscTypeScript } from "../packages/core/src/backends/lemmascript/trust.ts";
import { pinnedTools } from "../packages/core/test/support/hermetic.ts";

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

/** A stand-in for the gate's resolution in these trees: each relative import of a tracked file by its own path. */
const relativeTargets = (repository: Repository): Targets => file => [...repository.read(file).matchAll(/from "(\.[^"]+)"/g)]
  .map(match => join(file, "..", match[1]!).split("\\").join("/"))
  .filter(path => repository.files.includes(path));

test("a unit shares a group with each unit it imports from, and theirs in turn, but not with one it reaches through another module or names", () => {
  const groups = unitGroups(units, relativeTargets(repository)).map(group => [...group].sort()).sort((left, right) => left[0]!.localeCompare(right[0]!));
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

test("runners share the groups by their units' measured seconds: the longest group first, each to the runner with the least time so far", () => {
  const measured: Record<string, number> = { a: 300, b: 40, c: 40, d: 40, e: 40, f: 100 };
  const seconds = (unit: string) => measured[unit]!;
  const parts = runnerParts([["a"], ["b", "c"], ["d"], ["e"], ["f"]], 2, seconds);
  assert.deepEqual(parts, [["a"], ["f", "b", "c", "d", "e"]], "one slow unit has a runner to itself, however few units it holds");
  assert.deepEqual(parts.map(part => part.reduce((sum, unit) => sum + seconds(unit), 0)), [300, 260]);
});

test("a unit with no measured time counts as the mean of the measured ones; the timings file is an object of positive seconds by unit", () => {
  const seconds = unitSeconds(readUnitTimes(JSON.stringify({ "packages/core/src/a.ts": 100, "packages/core/src/b.ts": 300 })));
  assert.equal(seconds("packages/core/src/a.ts"), 100);
  assert.equal(seconds("packages/core/src/new.ts"), 200, "a new unit");
  assert.equal(unitSeconds(new Map())("packages/core/src/a.ts"), 1, "with nothing measured, every unit counts alike");
  for (const text of ["[]", "null", "1", "{", '{"a": 0}', '{"a": -1}', '{"a": "1"}', '{"a": null}', '{"a": 1e999}']) assert.throws(() => readUnitTimes(text), Error, text);
});

test("the runners' parts must hold each chosen unit exactly once: a missing, doubled or unchosen unit is named", () => {
  assert.equal(coverageProblem([["a", "b"], ["c"], []], ["a", "b", "c"]), undefined);
  assert.match(coverageProblem([["a"], ["c"]], ["a", "b", "c"])!, /no runner proves b\b/);
  assert.match(coverageProblem([["a", "b"], ["b", "c"]], ["a", "b", "c"])!, /b is on runners 1 and 2/);
  assert.match(coverageProblem([["a", "b", "x"], ["c"]], ["a", "b", "c"])!, /runner 1 holds x, which isn't a unit to prove/);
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
    const parts = Array.from({ length: total }, (_, index) => [...runnerUnits(repository, index + 1, total, relativeTargets(repository)).mine]);
    assert.deepEqual(parts.flat().sort(), Object.keys(generated).filter(file => file.endsWith(".def.lean")).sort(), `${total} runners`);
  }
});

test("a runner's place is two whole numbers from 1, its own at most the total", () => {
  assert.deepEqual(runnerPlace("2/5"), { shard: 2, total: 5 });
  for (const text of ["-1/5", "0/5", "6/5", "1/0", "1.5/5", "2", "", "2/5/1"]) assert.equal(runnerPlace(text), undefined, text);
});

test("test.yml starts one LemmaScript runner for each place unit-shards.ts is given, as many as the plan names", () => {
  const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as {
    jobs: Record<string, { name?: string; strategy?: { matrix?: { shard?: unknown } }; steps: { run?: string }[] }>;
  };
  const job = workflow.jobs["proofs-lemmascript"]!;
  const steps = job.steps.filter(entry => entry.run?.includes("node .github/scripts/unit-shards.ts "));
  assert.equal(steps.length, 2);
  for (const step of steps) assert.match(step.run!, /node \.github\/scripts\/unit-shards\.ts \$\{\{ matrix\.shard \}\}\/\$\{\{ needs\.plan\.outputs\.lemmascript-runners \}\}/);
  assert.equal(job.strategy?.matrix?.shard, "${{ fromJSON(needs.plan.outputs.lemmascript-shards) }}");
  assert.equal(job.name, "proofs (LemmaScript, ${{ matrix.shard }}/${{ needs.plan.outputs.lemmascript-runners }})");
});

/** The TypeScript compiler the pinned lsc carries, where pdd-kit installed it in the tools folder. */
const ts = lscTypeScript({ PDD_KIT_TOOLS_HOME: pinnedTools });
/**
 * Why a test that needs the pinned lsc skips, or false when it runs. CI's Linux runners install it, so there a missing
 * lsc fails the test instead of skipping it.
 */
const needsLsc = ts !== undefined || (process.env.CI === "true" && process.platform === "linux") ? false : `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`;

test("with the committed timings, test.yml's LemmaScript runners hold each of this tree's generated files exactly once", { skip: needsLsc }, () => {
  assert.ok(ts, `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`);
  const top = join(import.meta.dirname, "..");
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: top, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const repository = { files, read: (path: string) => readFileSync(join(top, path), "utf8") };
  const workflow = readFileSync(join(top, ".github", "workflows", "test.yml"), "utf8");
  assert.match(workflow, /node \.github\/scripts\/unit-shards\.ts \$\{\{ matrix\.shard \}\}\/\$\{\{ needs\.plan\.outputs\.lemmascript-runners \}\}\n/);
  const total = lemmascriptRunners.full;
  const seconds = unitSeconds(readUnitTimes(readFileSync(join(top, ".github", "scripts", "lemmascript-unit-times.json"), "utf8")));
  const plan = runnerPlan(repository, total, gateTargets(ts!, repository, top), undefined, seconds);
  assert.equal(plan.parts.length, total);
  const generated = plan.parts.flatMap(part => part.generated);
  assert.deepEqual([...generated].sort(), files.filter(file => file.endsWith(".def.lean")).sort());
  assert.equal(new Set(generated).size, generated.length, "no generated file is on two runners");
});

test("units group by their imports as the trust gate resolves them, with the pinned lsc's own TypeScript: a ./unit.js names unit.ts", { skip: needsLsc }, () => {
  assert.ok(ts, `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`);
  const tree: Record<string, string> = {
    "tsconfig.json": JSON.stringify({ compilerOptions: { module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true } }),
    "packages/core/src/folder-rules.ts": `export const inside = 1;\n`,
    "packages/core/src/path-rules.ts": `import { inside } from "./folder-rules.js";\nexport const path = inside;\n`,
    "packages/core/src/slug-rules.ts": `export const slug = 1;\n`,
    "packages/core/src/slug-rules.test.ts": `import { slug } from "./slug-rules.ts";\n`,
    "packages/core/src/loose.ts": `import { inside } from "../elsewhere/folder-rules.js";\nexport const loose = inside;\n`,
    "packages/lib/package.json": JSON.stringify({ name: "@example/lib", exports: { "./shared.ts": "./src/shared.ts" } }),
    "packages/lib/src/shared.ts": `export const shared = 1;\n`,
    "packages/deep/package.json": JSON.stringify({ name: "@example/deep", exports: { "./sub": { node: { import: "./src/sub.ts" }, types: "./src/sub.d.ts" } } }),
    "packages/deep/src/sub.ts": `export const sub = 1;\n`,
    "packages/core/src/uses-lib.ts": `import { shared } from "@example/lib/shared.ts";\nimport { sub } from "@example/deep/sub";\nimport { readFileSync } from "node:fs";\nimport { gone } from "./computed-elsewhere.ts";\nexport const both = [shared, sub, readFileSync, gone];\n`,
  };
  const repository = { files: Object.keys(tree), read: (path: string) => tree[path] ?? "" };
  const units = ["packages/core/src/folder-rules.ts", "packages/core/src/path-rules.ts", "packages/core/src/slug-rules.ts", "packages/core/src/slug-rules.test.ts", "packages/core/src/loose.ts"];
  const targets = gateTargets(ts!, repository, "/repository");
  assert.deepEqual(targets("packages/core/src/uses-lib.ts"), ["packages/lib/src/shared.ts", "packages/deep/src/sub.ts"], "a workspace package's name leads to each tracked file its package.json exports under that subpath, under any condition however nested");

  const groups = unitGroups(units, targets).map(group => [...group].sort()).sort((left, right) => left[0]!.localeCompare(right[0]!));
  assert.deepEqual(groups, [
    ["packages/core/src/folder-rules.ts", "packages/core/src/path-rules.ts"],
    ["packages/core/src/loose.ts"],
    ["packages/core/src/slug-rules.test.ts", "packages/core/src/slug-rules.ts"],
  ]);
});

test("a pull request proves every unit when it changes CI, the trust gate, the trust ledger, the proof backends, a Lake package, the dependencies or tsconfig, or deletes a TypeScript or Lean file", () => {
  const change = (path: string, deleted = false) => [{ path, deleted }];
  for (const path of [".github/workflows/native-prebuilds.yml", ".github/pdd-kit/trust-gate.mjs", "packages/core/src/backends/trust-kit/body.mjs", "packages/core/src/backends/lemmascript/trust.ts", "packages/core/src/backends/lean/pins.ts", "packages/core/src/backends/lean-kit/audit.ts", "packages/core/src/backends/lemmascript/lsc.ts", "packages/core/src/backends/lemmascript/faithful.mjs", "packages/core/src/backends/lemmascript/support.ts", "packages/core/src/trust/ledger.ts", "packages/core/src/trust/ledger-rules.ts", "lakefile.lean", "verified/lemmascript/lakefile.toml", "lean-toolchain", "lake-manifest.json", "package.json", "package-lock.json", "tsconfig.json", "tsconfig.build.json"]) {
    assert.notEqual(provesEverything(change(path)), undefined, path);
  }
  assert.match(provesEverything(change("packages/core/src/old-rules.ts", true))!, /deletes packages\/core\/src\/old-rules\.ts/);
  assert.match(provesEverything(change("packages/core/src/old-rules.def.lean", true))!, /deletes/);
  for (const path of ["packages/core/src/slug-rules.ts", "packages/core/src/slug-rules.proof.lean", "README.md", "docs/guide.md", "packages/core/src/cli.ts"]) assert.equal(provesEverything(change(path)), undefined, path);
  assert.equal(provesEverything(change("docs/old.md", true)), undefined, "a deleted file no unit can import");
  for (const path of ["packages/core/src/old.js", "packages/core/src/old.mjs", "packages/core/src/old.cjs", "packages/core/src/view.tsx", "packages/core/src/view.jsx", "packages/core/src/old.cts"]) assert.match(provesEverything(change(path, true))!, /deletes/, path);
});

test("a change touches a unit through its own TypeScript or Lean files, or a module its imports reach, however deep; a Lean file named after no unit, such as a //@ lean-module's, touches every unit", () => {
  const tree: Record<string, string> = {
    ...files,
    "packages/core/src/helper.ts": `export const helper = 1;\n`,
    "packages/core/src/deep.ts": `import { helper } from "./helper.ts";\nexport const deep = helper;\n`,
    "packages/core/src/slug-rules.ts": `import { deep } from "./deep.ts";\nexport const slug = deep;\n`,
    "packages/core/src/slug-rules.def.lean": "", "packages/core/src/slug-rules.test.def.lean": "", "packages/core/src/slug-rules.test.proof.lean": "",
    "packages/core/src/name-rules.def.lean": "",
    "packages/core/src/folder-rules.test.ts": `//@ lean-module folderspots\nimport { inside } from "./folder-rules.ts";\n`,
    "packages/core/src/folderspots.proof.lean": "",
    "packages/core/src/stray.lean": "",
  };
  const repository = { files: Object.keys(tree), read: (path: string) => tree[path] ?? "" };
  const touched = (...changed: string[]) => { const result = touchedUnits(repository, units, changed, relativeTargets(repository)); return typeof result === "string" ? result : [...result].sort(); };
  assert.deepEqual(touched("packages/core/src/name-rules.ts"), ["packages/core/src/name-rules.ts"]);
  assert.deepEqual(touched("packages/core/src/name-rules.def.lean"), ["packages/core/src/name-rules.ts"]);
  assert.deepEqual(touched("packages/core/src/slug-rules.test.proof.lean"), ["packages/core/src/slug-rules.test.ts"], "a test's Lean file is the test unit's, not its code unit's");
  assert.match(touched("packages/core/src/folderspots.proof.lean") as string, /packages\/core\/src\/folderspots\.proof\.lean is a Lean file named after no unit/, "a //@ lean-module's files name no unit the steps below check by");
  assert.deepEqual(touched("packages/core/src/helper.ts"), ["packages/core/src/name-rules.ts", "packages/core/src/slug-rules.test.ts", "packages/core/src/slug-rules.ts"], "lsc reads what a unit imports, however deep: name-rules reaches it through plain.ts");
  assert.deepEqual(touched("README.md"), []);
  assert.match(touched("packages/core/src/stray.lean") as string, /src\/stray\.lean is a Lean file named after no unit/);
});

test("a runner plan resolves only the imports it follows, once per file and afresh for each plan", () => {
  const tree: Record<string, string> = {
    "src/a.ts": 'import { helper } from "./helper.ts";', "src/a.def.lean": "",
    "src/b.ts": "export const b = 1;", "src/b.def.lean": "",
    "src/helper.ts": 'import settings from "./settings.json";',
    "src/settings.json": "{}",
    "src/caller.ts": 'import { b } from "./b.ts";',
    "src/unrelated.ts": "export const other = 1;",
  };
  const repository = { files: Object.keys(tree), read: (path: string) => tree[path]! };
  const resolve = relativeTargets(repository);
  const reads: string[] = [];
  const targets = (path: string) => { reads.push(path); return resolve(path); };

  runnerPlan(repository, 2, targets);
  assert.deepEqual(reads.sort(), ["src/a.ts", "src/b.ts"]);

  reads.length = 0;
  const changed = ["src/settings.json", "src/caller.ts"].map(path => ({ path, deleted: false }));
  const { parts } = runnerPlan(repository, 2, targets, changed);
  assert.deepEqual(parts.flatMap(part => part.generated).sort(), ["src/a.def.lean", "src/b.def.lean"]);
  assert.deepEqual(reads.sort(), ["src/a.ts", "src/b.ts", "src/caller.ts", "src/helper.ts"]);
});

test("a pull request's runners share only the groups its change touches, each chosen generated file on one runner; one that needs every unit proves them all", () => {
  const generated = {
    ...files,
    "packages/core/src/folder-rules.def.lean": "",
    "packages/core/src/path-rules.def.lean": "",
    "packages/core/src/slug-rules.def.lean": "",
    "packages/core/src/slug-rules.test.def.lean": "",
    "packages/core/src/name-rules.def.lean": "",
  };
  const repository = { files: Object.keys(generated), read: (path: string) => generated[path as keyof typeof generated] ?? "" };
  const proved = (changed?: { path: string; deleted: boolean }[]) => Array.from({ length: 5 }, (_, index) => [...runnerUnits(repository, index + 1, 5, relativeTargets(repository), changed).mine]).flat().sort();
  const all = Object.keys(generated).filter(file => file.endsWith(".def.lean")).sort();
  assert.deepEqual(proved(), all, "a push proves every unit");
  assert.deepEqual(proved([{ path: "packages/core/src/path-rules.ts", deleted: false }]), ["packages/core/src/folder-rules.def.lean", "packages/core/src/path-rules.def.lean"], "the touched unit's whole group: path-rules imports folder-rules");
  assert.deepEqual(proved([{ path: "README.md", deleted: false }]), [], "a change no unit reads proves none");
  assert.deepEqual(proved([{ path: "packages/core/src/path-rules.ts", deleted: false }, { path: "lakefile.lean", deleted: false }]), all);
  assert.match(runnerUnits(repository, 1, 5, relativeTargets(repository), [{ path: "tsconfig.json", deleted: false }]).why, /^every unit: tsconfig\.json changes how TypeScript/);
  for (const path of ["packages/core/src/trust/ledger.ts", "packages/core/src/backends/lemmascript/accessors.mjs"]) {
    assert.deepEqual(proved([{ path, deleted: false }]), all, `${path}, which no unit imports, proves every unit`);
    assert.match(runnerUnits(repository, 1, 5, relativeTargets(repository), [{ path, deleted: false }]).why, /^every unit: /, path);
  }
});

test("a generated file with no TypeScript file beside it, such as one a //@ lean-module names, stands alone, and on a pull request proves every unit", () => {
  const tree: Record<string, string> = {
    "packages/core/src/clamp.ts": `export const clamp = 1;\n`, "packages/core/src/clamp.def.lean": "",
    "packages/core/src/clamp.test.ts": `//@ lean-module clampspots\nimport { clamp } from "./clamp.ts";\n`, "packages/core/src/clampspots.def.lean": "",
    "packages/core/src/name-rules.ts": `export const named = 1;\n`, "packages/core/src/name-rules.def.lean": "",
  };
  const repository = { files: Object.keys(tree), read: (path: string) => tree[path] ?? "" };
  const proved = (path?: string) => Array.from({ length: 2 }, (_, index) => [...runnerUnits(repository, index + 1, 2, relativeTargets(repository), path === undefined ? undefined : [{ path, deleted: false }]).mine]).flat().sort();
  const all = ["packages/core/src/clamp.def.lean", "packages/core/src/clampspots.def.lean", "packages/core/src/name-rules.def.lean"];
  assert.deepEqual(proved(), all);
  assert.deepEqual(proved("packages/core/src/name-rules.ts"), all, "the steps below find a unit's source beside its generated file, so a change can't be read against clampspots");
  assert.match(runnerUnits(repository, 1, 2, relativeTargets(repository), [{ path: "README.md", deleted: false }]).why, /clampspots\.def\.lean has no TypeScript file beside it/);
});

test("a change touches a unit a changed file imports, as the trust gate checks who imports a refuted test, and every unit whose Lean files import a touched unit's Lean modules, however deep", () => {
  const tree: Record<string, string> = {
    "packages/core/src/clamp.ts": `export const clamp = 1;\n`, "packages/core/src/clamp.def.lean": "",
    "packages/core/src/clamp.test.ts": `import { clamp } from "./clamp.ts";\n`, "packages/core/src/clamp.test.def.lean": "",
    "packages/core/src/cli.ts": `import { clamp } from "./clamp.test.ts";\n`,
    "packages/core/src/name-rules.ts": `export const named = 1;\n`, "packages/core/src/name-rules.def.lean": "",
    "packages/core/src/name-rules.proof.lean": "import «name-rules.def»\nimport «slug-rules.def»\n",
    "packages/core/src/slug-rules.ts": `export const slug = 1;\n`, "packages/core/src/slug-rules.def.lean": "",
    "packages/core/src/path-rules.ts": `export const path = 1;\n`, "packages/core/src/path-rules.def.lean": "",
    "packages/core/src/path-rules.proof.lean": "import «name-rules.proof»\n",
  };
  const repository = { files: Object.keys(tree), read: (path: string) => tree[path] ?? "" };
  const units = ["packages/core/src/clamp.ts", "packages/core/src/clamp.test.ts", "packages/core/src/name-rules.ts", "packages/core/src/slug-rules.ts", "packages/core/src/path-rules.ts"];
  const touched = (path: string) => [...touchedUnits(repository, units, [path], relativeTargets(repository)) as Set<string>].sort();
  assert.deepEqual(touched("packages/core/src/cli.ts"), ["packages/core/src/clamp.test.ts"], "cli.ts imports the test file, which the gate checks");
  assert.deepEqual(touched("packages/core/src/slug-rules.ts"), ["packages/core/src/name-rules.ts", "packages/core/src/path-rules.ts", "packages/core/src/slug-rules.ts"], "name-rules' proof imports slug-rules' def, and path-rules' proof imports name-rules' proof");
  assert.deepEqual(touched("packages/core/src/name-rules.def.lean"), ["packages/core/src/name-rules.ts", "packages/core/src/path-rules.ts"]);
});

test("a Lean file's header imports are read as the pinned Lean reads them: past -- and nested /- -/ comments, a /- in a -- comment included, module and prelude, public then meta before import and all after it, «escaped» parts whole; what it can't account for can't be told", () => {
  assert.deepEqual(leanHeaderImports("module\n\n/- a comment\n  /- nested -/ still -/\n-- a /- in a line comment\nimport «a.def»\n  public import «b c.spec»\nmeta import c.proof\npublic meta import all d\n\ntheorem t : True := trivial\n"), [["a.def"], ["b c.spec"], ["c", "proof"], ["d"]]);
  assert.deepEqual(leanHeaderImports("-- /-\nimport A\ntheorem b_ok : val = 1 := rfl\n"), [["A"]]);
  assert.deepEqual(leanHeaderImports("def tab := \"\t\"\n"), [], "a tab past the header is Lean's to read");
  for (const unreadable of ["import a\ntheorem t : True := trivial\n  public import b\n", "/-! doc -/\nimport A\n", "import\tA\n", "/- never ends\nimport A\n", "import «a\n", "import α\n"]) assert.equal(leanHeaderImports(unreadable), undefined, unreadable);
});

test("a changed TypeScript or JavaScript file that declares globally before or after the change, or doesn't parse, proves every unit: lsc reads what it declares with every unit, import or not", { skip: needsLsc }, () => {
  assert.ok(ts, `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`);
  const cases: [string, boolean][] = [
    ["export const x = 1;\n", false],
    ["export {};\ndeclare namespace N { const a: 1; }\n", false],
    ["const x = 1;\n", true],
    ["export {};\ndeclare global { interface X { a: 1 } }\n", true],
    ["export {};\ndeclare module \"y\" { export const z: 1; }\n", true],
    ["/// <reference types=\"node\" />\nexport {};\n", true],
    ["/// <reference no-default-lib=\"true\"/>\nexport const x = 1;\n", true],
    ["/// <amd-dependency path=\"x\" />\nexport const x = 1;\n", true],
    ["\uFEFF/// <reference types=\"node\" />\nexport const x = 1;\n", true],
    ["/* first */\n/// <reference lib=\"dom\" />\nexport const x = 1;\n", true],
    ["/// <amd-module name=\"m\" />\nexport const x = 1;\n", true],
    ["// a comment\nexport const x = 1;\n", false],
    ["export as namespace Lib;\nexport const a = 1;\n", true],
    ["export const = ;\n", true],
  ];
  for (const [text, global] of cases) assert.equal(declaresGlobally(ts!, "a.ts", text), global, text);
  const plain = "export const x = 1;\n";
  const ambient = "export {};\ndeclare global { interface X { a: 1 } }\n";
  const sides: Record<string, [string, string]> = { "src/removed.ts": [plain, ambient], "src/added.ts": [ambient, plain], "src/plain.ts": [plain, plain], "src/new.ts": [plain, ambient], "README.md": ["", ""] };
  const changes = changesOf(ts!, ["M", "src/removed.ts", "M", "src/added.ts", "M", "src/plain.ts", "A", "src/new.ts", "M", "README.md", "D", "src/gone.ts"], path => sides[path]![0], path => sides[path]![1]);
  assert.deepEqual(changes.map(change => [change.path, change.global]), [["src/removed.ts", true], ["src/added.ts", true], ["src/plain.ts", false], ["src/new.ts", false], ["README.md", false], ["src/gone.ts", false]], "the base counts unless the change added the file");
  assert.match(provesEverything([changes[0]!])!, /src\/removed\.ts declares globally/);
});

test("a change to a file a unit names only in an import type, in its code or its JSDoc, or in a JSDoc @import tag, touches the unit, as lsc reads that type", { skip: needsLsc }, () => {
  assert.ok(ts, `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`);
  const tree: Record<string, string> = {
    "tsconfig.json": JSON.stringify({ compilerOptions: { module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true } }),
    "packages/core/src/shape.ts": `export type Shape = { width: number };\n`,
    "packages/core/src/area-rules.ts": `export function area(shape: import("./shape.ts").Shape): number { return shape.width; }\n`, "packages/core/src/area-rules.def.lean": "",
    "packages/core/src/kind.ts": `export type Kind = "a" | "b";\n`,
    "packages/core/src/kind-rules.js": `/** @param {import("./kind.ts").Kind} kind */\nexport function isA(kind) { return kind === "a"; }\n`,
    "packages/core/src/other-rules.ts": `export const other = 1;\n`, "packages/core/src/other-rules.def.lean": "",
    "packages/core/src/size.ts": `export type Size = number;\n`,
    "packages/core/src/size-rules.js": `/** @import { Size } from "./size.ts" */\n/** @param {Size} size */\nexport function big(size) { return size > 9; }\n`,
    "packages/core/package.json": JSON.stringify({ name: "@example/core", type: "module", imports: { "#shape": { import: "./src/shape-esm.ts", require: "./src/shape-cjs.ts" } } }),
    "packages/core/src/shape-esm.ts": `export type Shape = { width: number };\n`,
    "packages/core/src/shape-cjs.ts": `export type Shape = { width: number };\n`,
    "packages/core/src/mode-rules.ts": `export type Wide = import("#shape", { with: { "resolution-mode": "require" } }).Shape;\nexport type Tall = import("#shape").Shape;\n`,
  };
  const repository = { files: Object.keys(tree), read: (path: string) => tree[path] ?? "" };
  const targets = gateTargets(ts!, repository, "/repository");
  assert.deepEqual(targets("packages/core/src/area-rules.ts"), ["packages/core/src/shape.ts"]);
  assert.deepEqual(targets("packages/core/src/kind-rules.js"), ["packages/core/src/kind.ts"], "an import type in JSDoc counts too");
  assert.deepEqual(targets("packages/core/src/size-rules.js"), ["packages/core/src/size.ts"], "and so does a JSDoc @import tag");
  assert.deepEqual([...new Set(targets("packages/core/src/mode-rules.ts"))].sort(), ["packages/core/src/shape-cjs.ts", "packages/core/src/shape-esm.ts"], "a package's #imports lead to the file under each mode, import and require, as a resolution-mode attribute or the file's own format may pick either");
  const proved = (path: string) => Array.from({ length: 2 }, (_, index) => [...runnerUnits(repository, index + 1, 2, targets, [{ path, deleted: false }]).mine]).flat().sort();
  assert.deepEqual(proved("packages/core/src/shape.ts"), ["packages/core/src/area-rules.def.lean"], "a change confined to the imported type's file proves the unit that names it");
});

test("with either weighting, Lean seconds or the files the backend check reads, every N runners hold each unit once, runner 1 holds the lightest Lean part and the heaviest backend part, and the backend check's runners read every unit with all its files", { skip: needsLsc }, () => {
  assert.ok(ts, `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`);
  const top = join(import.meta.dirname, "..");
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: top, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const repository: Repository = { files, read: (path: string) => readFileSync(join(top, path), "utf8") };
  const targets = gateTargets(ts!, repository, top);
  const generated = files.filter(file => file.endsWith(".def.lean")).sort();
  const whole = committedUnits(repository).units.map(unit => `${unit.files[0]} ${[...unit.files].sort().join(" ")}`).sort();
  const weightings = { "Lean seconds": unitSeconds(readUnitTimes(readFileSync(join(top, ".github", "scripts", "lemmascript-unit-times.json"), "utf8"))), "backend files": backendWeights(repository) };
  for (const [weighting, seconds] of Object.entries(weightings)) {
    for (const total of [...Array.from({ length: 36 }, (_, index) => index + 1), 48]) {
      const backend = weighting === "backend files";
      const { parts } = runnerPlan(repository, total, targets, undefined, seconds, backend);
      const held = parts.flatMap(part => part.generated);
      assert.deepEqual([...held].sort(), generated, `${weighting}, ${total} runners: each generated file once`);
      const loads = parts.map(part => part.seconds);
      assert.deepEqual(loads, [...loads].sort((left, right) => (backend ? right - left : left - right)), `${weighting}, ${total} runners: runner 1 holds the ${backend ? "heaviest" : "lightest"} part, and so on`);
      if (weighting !== "backend files") continue;
      // Each runner's backend check reads the units of the generated files its index keeps, as unit-backends.ts does.
      const read = parts.flatMap(part => {
        const kept = new Set(part.generated);
        return committedUnits({ files: files.filter(file => !file.endsWith(".def.lean") || kept.has(file)), read: repository.read }).units.map(unit => `${unit.files[0]} ${[...unit.files].sort().join(" ")}`);
      });
      assert.deepEqual(read.sort(), whole, `${total} runners: the backend check reads every unit once, with every file it reads on the whole tree`);
    }
  }
});

test("the backend check's weight of a unit is the number of files it reads for it, its test weighing nothing of its own", () => {
  const tree: Record<string, string> = {
    "src/a-rules.ts": "export const a = 1;\n",
    "src/a-rules.def.lean": "",
    "src/a-rules.test.ts": "import { a } from \"./a-rules.ts\";\n",
    "src/a-rules.test.def.lean": "",
    "src/b-rules.ts": "import { a } from \"./a-rules.ts\";\nexport const b = a;\n",
    "src/b-rules.def.lean": "",
  };
  const weight = backendWeights({ files: Object.keys(tree), read: path => tree[path] ?? "" });
  assert.equal(weight("src/a-rules.ts"), 2, "its source and its test");
  assert.equal(weight("src/b-rules.ts"), 2, "its source and the unit it imports");
  assert.equal(weight("src/a-rules.test.ts"), 0);
});
