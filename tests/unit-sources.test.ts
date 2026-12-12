import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { hasClause, uncheckedSources } from "../.github/scripts/unit-sources.ts";
import { lscPin } from "../packages/core/src/backends/lemmascript/lsc.ts";
import { lscTypeScript } from "../packages/core/src/backends/lemmascript/trust.ts";
import { pinnedTools } from "../packages/core/test/support/hermetic.ts";

/** The TypeScript compiler the pinned lsc carries, where pdd-kit installed it in the tools folder. */
const ts = lscTypeScript({ PDD_KIT_TOOLS_HOME: pinnedTools });
/** Why a test that needs the pinned lsc skips, or false when it runs. CI's Linux runners install it, so there it never skips. */
const needsLsc = ts !== undefined || (process.env.CI === "true" && process.platform === "linux") ? false : `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`;

const unit = `//@ ensures \\result >= 0\nexport function size(n: number): number {\n  return n < 0 ? 0 : n;\n}\n`;
const tree = (files: Record<string, string>) => ({ files: Object.keys(files), read: (path: string) => files[path] ?? "" });
const unchecked = (files: Record<string, string>) => uncheckedSources(ts!, tree(files)).map(({ file, generated }) => [file, generated]);

test("a committed unit's test file that holds only a refuted SPOT, or a SPOT, fails until its .test.def.lean is committed", { skip: needsLsc }, () => {
  const refuteOnly = { "src/size-rules.ts": unit, "src/size-rules.def.lean": "", "src/size-rules.test.ts": `import { size } from "./size-rules.ts";\n// pdd_refute: a negative size\nexport function negative(): boolean { return size(-1) < 0; }\n` };
  assert.deepEqual(unchecked(refuteOnly), [["src/size-rules.test.ts", "src/size-rules.test.def.lean"]]);
  assert.deepEqual(unchecked({ ...refuteOnly, "src/size-rules.test.def.lean": "" }), [], "committed, CI checks it");
  const spot = { "src/size-rules.mts": unit, "src/size-rules.mts.def.lean": "", "src/size-rules.test.mts": `// pdd_spot: zero\nexport const zero = 0;\n` };
  assert.deepEqual(unchecked(spot), [["src/size-rules.test.mts", "src/size-rules.test.mts.def.lean"]], "a .mts unit's test file with a SPOT too");
  assert.deepEqual(unchecked({ "src/size-rules.ts": unit, "src/size-rules.def.lean": "", "src/size-rules.test.ts": `import { size } from "./size-rules.ts";\nexport const one = size(1);\n` }), [], "a test file with no SPOT is no part of the unit");
  assert.deepEqual(unchecked({ "src/plain.ts": "export const plain = 1;\n", "src/plain.test.ts": "// pdd_spot: one\n" }), [], "beside a file that is no unit, a test file is read only for its own clauses");
});

test("a TypeScript file with a LemmaScript clause fails until its .def.lean is committed, as lsc names it, outside the fixture folders", { skip: needsLsc }, () => {
  assert.deepEqual(unchecked({ "src/size-rules.ts": unit }), [["src/size-rules.ts", "src/size-rules.def.lean"]]);
  assert.deepEqual(unchecked({ "src/size-rules.ts": unit, "src/size-rules.def.lean": "" }), []);
  assert.deepEqual(unchecked({ "src/size-rules.ts": `//@ lean-module SizeRules\n${unit}` }), [["src/size-rules.ts", "src/SizeRules.def.lean"]], "a //@ lean-module names the generated file");
  assert.deepEqual(unchecked({ "src/size-rules.test.ts": `//@ skip\nexport function negative(): boolean { return false; }\n` }), [["src/size-rules.test.ts", "src/size-rules.test.def.lean"]], "a test file's own clause too");
  for (const folder of ["packages/core/test/fixtures/formal", "scripts/tools/lean/smoke"]) assert.deepEqual(unchecked({ [`${folder}/clamp.ts`]: unit }), [], folder);
  assert.deepEqual(unchecked({ "packages/core/test/fixture-rules.ts": unit }).map(([file]) => file), ["packages/core/test/fixture-rules.ts"], "only the fixture folders named");
});

test("a //@ counts only as a line comment: in a string, a template, a block comment or a JSDoc it's no clause", { skip: needsLsc }, () => {
  for (const text of [
    `export const a = "//@ ensures x";\n`,
    "export const b = `\n//@ ensures \\\\result >= 0\n`;\n",
    "export const c = `${1}\n//@ requires n > 0\n${2}`;\n",
    `/* //@ ensures x */\nexport const d = 1;\n`,
    `/**\n * A \`//@ verify\` method.\n */\nexport const e = 1;\n`,
    `// a //@ inside\nexport const f = 1;\n`,
  ]) assert.equal(hasClause(ts!, "src/a.ts", text), false, text);
  for (const text of [unit, `export function g(n: number): number {\n  //@ assert n === n\n  return n;\n}\n`, `export const h = 1; //@ type h\n`, `export const i = 1;\n//@ verify`, `export function j(n: number): number {\n  return n;\n  //@ assert n === n\n}\n`]) assert.equal(hasClause(ts!, "src/a.ts", text), true, text);
});

test("on this tree, every TypeScript file with a LemmaScript clause and every committed unit's test file with a SPOT has its generated file committed", { skip: needsLsc }, () => {
  const top = join(import.meta.dirname, "..");
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: top, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  assert.deepEqual(uncheckedSources(ts!, { files, read: path => readFileSync(join(top, path), "utf8") }), []);
});

test("every LemmaScript runner checks the whole tree's sources before it keeps its part of the units", () => {
  const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as { jobs: Record<string, { steps: { name?: string; run?: string; if?: string }[] }> };
  const steps = workflow.jobs["proofs-lemmascript"]!.steps;
  const check = steps.findIndex(step => step.run?.trim() === "node .github/scripts/unit-sources.ts");
  const part = steps.findIndex(step => step.run?.includes("node .github/scripts/unit-shards.ts"));
  assert.ok(check >= 0, "test.yml's LemmaScript runners run unit-sources.ts");
  assert.ok(part > check, "before any runner leaves other runners' generated files out of its index");
  assert.equal(steps[check]!.if, undefined, "on every runner and every event");
});
