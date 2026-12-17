import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { changedLines, clausePlan, clauseUnits, lemmascriptRunnerCount, lemmascriptRunners, markGlobal, windowsTests } from "../.github/scripts/pr-legs.ts";
import { lscPin } from "../packages/core/src/backends/lemmascript/lsc.ts";
import { lscTypeScript } from "../packages/core/src/backends/lemmascript/trust.ts";
import { imports, type Repository } from "../.github/scripts/test-plan.ts";
import { runnerPlan } from "../.github/scripts/unit-shards.ts";
import { pinnedTools, temporary } from "../packages/core/test/support/hermetic.ts";

const root = join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
const tree: Repository = { files, read: path => readFileSync(join(root, path), "utf8") };
const edit = (...paths: string[]) => paths.map(path => ({ path, deleted: false }));
/** The TypeScript compiler the pinned lsc carries, as the plan job and the proof runners load it. */
const ts = lscTypeScript({ PDD_KIT_TOOLS_HOME: pinnedTools });
/** Why a test that needs the pinned lsc skips; CI's Linux runners install it, so there it never skips. */
const needsLsc = ts !== undefined || (process.env.CI === "true" && process.platform === "linux") ? false : `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`;
const workflow = load(readFileSync(join(root, ".github", "workflows", "test.yml"), "utf8")) as { env: Record<string, string> };
const diffOf = (path: string, line: string) => `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n${line}\n`;

test("a pull request runs the Windows test legs only for a change to setup, an installer, a plugin, bin/, CI or the dependencies, or a line that names a platform; anything the plan can't read runs them", () => {
  assert.equal(windowsTests(edit("packages/core/src/slug-rules.ts"), diffOf("packages/core/src/slug-rules.ts", "+  return x + 1;")), undefined);
  for (const line of ["+  if (process.platform === \"win32\") return;", "-const sep = path.sep;", "+  run(\"cygpath\", [\"-w\", path]);", "+// Windows names it in 8.3 form", "+  spawn(\"install.cmd\")"]) {
    assert.match(windowsTests(edit("packages/core/src/x.ts"), diffOf("packages/core/src/x.ts", line)) ?? "", /names a platform/, line);
  }
  assert.equal(windowsTests(edit("packages/core/src/slug.ts"), `diff --git a/packages/core/src/slug.ts b/packages/core/src/slug.ts\n--- a/packages/core/src/slug.ts\n+++ b/packages/core/src/slug.ts\n@@ -1 +1 @@\n+  return 1;\n`), undefined, "the diff's file header lines aren't lines it changes");
  for (const path of ["packages/core/src/windows.ts", "src/WindowsPaths.model/WindowsPaths.tla", "scripts/start.ps1", "packages/core/test/fixtures/run.cmd", "packages/core/src/win32-paths.ts"]) {
    assert.match(windowsTests(edit(path), diffOf(path, "+  return 1;")) ?? "", /names a platform/, path);
  }
  assert.deepEqual(changedLines("diff --git a/x.lean b/x.lean\n--- a/x.lean\n+++ b/x.lean\n@@ -1,2 +1 @@\n--- windows only\n+++ kept\n diff --git context\n"), ["--- windows only", "+++ kept"], "a removed line that starts with -- is a changed line, inside its hunk");
  assert.match(windowsTests(edit("x.lean"), "diff --git a/x.lean b/x.lean\n--- a/x.lean\n+++ b/x.lean\n@@ -1 +0,0 @@\n--- runs on Windows\n") ?? "", /names a platform/);
  for (const path of ["packages/setup/src/index.ts", "apps/pi-extension/index.ts", "bin/pdd-kit.mjs", "scripts/install.sh", ".github/workflows/test.yml", ".github/scripts/pr-legs.ts", "package.json", "packages/core/package.json", "package-lock.json"]) {
    assert.notEqual(windowsTests(edit(path), diffOf(path, "+x")), undefined, path);
  }
  assert.notEqual(windowsTests(undefined, ""), undefined, "a change git can't list");
  assert.notEqual(windowsTests([], ""), undefined, "a change that lists no file");
  assert.notEqual(windowsTests([{ path: "packages/core/src/x.ts", deleted: true }], ""), undefined, "a deleted file");
  assert.notEqual(windowsTests(edit("packages/core/src/x.ts"), undefined), undefined, "a diff git can't give");
});

test("a changed TypeScript or JavaScript file is marked global as the proof runners' compiler reads it, at the head or the base, and every one is global with no compiler", { skip: needsLsc }, () => {
  assert.ok(ts, `the pinned lsc ${lscPin.version} isn't installed in ${pinnedTools}`);
  const module = "export const a = 1;\n";
  // Each is global as TypeScript reads it, though a reading of the text alone could take it for a module.
  const globals = [
    "const a = 1;\n", "const m = await import(\"./x.ts\");\n", "const t = `\nimport x from \"y\";\n`;\n", "/*\nexport const x = 1;\n*/\n",
    "export {};\ndeclare module \"foo\";\n", "declare namespace G {\n  export interface Bar { a: number; }\n}\n", "interface G {\n  export(): void;\n}\n",
    "export {};\ndeclare/**/global {\n  interface Foo {}\n}\n", "const s = \"\\\nexport const x = 1;\\\n\";\n", "const r = /`/;\nconst s = `\nexport const fake = 1;\n`;\n",
    "export as namespace X;\nexport const a = 1;\n", "/// <reference types=\"node\" />\nexport const a = 1;\n", "export const a: = 1;\n",
  ];
  const marked = (text: string, path = "src/a.ts") => markGlobal(edit(path), () => text, () => undefined, ts)[0]!.global;
  for (const text of globals) assert.equal(marked(text), true, text);
  for (const text of [module, "import x from \"./x.ts\";\nexport default x;\n", "import type { T } from \"./t.ts\";\nexport type U = T;\n"]) assert.equal(marked(text), false, text);
  const both = markGlobal([...edit("src/now.ts", "src/was.ts", "README.md"), { path: "src/gone.ts", deleted: true }], path => (path === "src/now.ts" ? "const a = 1;\n" : module), path => (path === "src/was.ts" || path === "src/gone.ts" ? "declare global {}\n" : undefined), ts);
  assert.deepEqual(both.map(change => [change.path, change.global]), [["src/now.ts", true], ["src/was.ts", true], ["README.md", undefined], ["src/gone.ts", true]]);
  assert.deepEqual(markGlobal(edit("src/a.ts", "src/b.mjs", "README.md"), () => module, () => undefined, undefined).map(change => change.global), [true, true, undefined], "with no compiler, every TypeScript and JavaScript file is global");
  const global = [{ path: "packages/core/src/types.d.ts", deleted: false, global: true }];
  assert.equal(clausePlan(tree, global).units, undefined, "a global declaration reaches every unit's clauses");
  assert.equal(lemmascriptRunnerCount(tree, global).count, lemmascriptRunners.full, "and every unit is proved");
});

test("a pull request that proves only some LemmaScript units uses enough runners for their seconds, at least six, and every runner still checks its part of every unit; anything else uses 36", () => {
  const readme = lemmascriptRunnerCount(tree, edit("README.md"));
  assert.equal(readme.count, lemmascriptRunners.fewest, readme.why);
  const unit = lemmascriptRunnerCount(tree, edit("packages/core/src/workflows/lib/mutant-rules.ts"));
  assert.ok(unit.count >= lemmascriptRunners.fewest && unit.count < lemmascriptRunners.full, unit.why);
  for (const changes of [undefined, [], edit(".github/workflows/test.yml"), edit("packages/core/src/backends/lemmascript/accessors.mjs"), edit("lakefile.lean"), [{ path: "packages/core/src/old-rules.ts", deleted: true }]]) {
    assert.equal(lemmascriptRunnerCount(tree, changes).count, lemmascriptRunners.full, JSON.stringify(changes));
  }
  // The backend check runs `unit-shards.ts k/N` with no change: the N parts hold every committed unit, once.
  const edges = imports(tree);
  const generated = files.filter(file => file.endsWith(".def.lean")).sort();
  for (const count of [lemmascriptRunners.fewest, unit.count, lemmascriptRunners.full]) {
    const { parts } = runnerPlan(tree, count, file => [...edges.get(file) ?? []]);
    assert.equal(parts.length, count);
    assert.deepEqual(parts.flatMap(part => part.generated).sort(), generated, `${count} runners`);
  }
});

test("a pull request's clause check reads the units the change reaches, on a runner for each ten and none for none; a change to what the check reads besides the units, CI, the dependencies or a deletion reads every unit", () => {
  const units = clauseUnits(tree);
  assert.ok(units.length >= 10 && units.every(unit => unit.startsWith("packages/") && unit.endsWith(".ts")));
  assert.deepEqual(clausePlan(tree, edit("README.md")), { units: [], runners: 0, why: "the 0 units the change reaches" });
  const own = clausePlan(tree, edit("packages/core/src/workflows/lib/mutant-rules.ts"));
  assert.ok(own.units?.includes("packages/core/src/workflows/lib/mutant-rules.ts"), JSON.stringify(own));
  assert.equal(own.runners, Math.ceil(own.units!.length / 10));
  // A file no unit is but a unit imports reaches that unit, however deep.
  const edges = imports(tree);
  const helper = units.flatMap(unit => [...edges.get(unit) ?? []]).find(file => !units.includes(file) && file.startsWith("packages/"));
  assert.ok(helper, "some unit imports a file that is no unit");
  assert.ok(clausePlan(tree, edit(helper!)).units!.length > 0, helper);
  for (const path of ["packages/core/src/backends/lemmascript/faithful.mjs", "packages/core/src/backends/lemmascript/faithful-subset.json", "packages/core/test/lemmascript-faithful.test.ts", "packages/core/test/faithful-pending/slug-rules.ts.json", "packages/core/test/support/hermetic.ts", "packages/core/src/backends/lemmascript/lsc.ts", "packages/core/src/backends/lemmascript/lsc-package.ts", "packages/core/src/backends/lemmascript/lsc-package-rules.ts", "packages/core/src/backends/lemmascript/pins.ts", "tsconfig.json", "package-lock.json", ".github/workflows/test.yml", ".github/scripts/pr-legs.ts"]) {
    const plan = clausePlan(tree, edit(path));
    assert.equal(plan.units, undefined, path);
    assert.equal(plan.runners, 6, path);
  }
  assert.equal(clausePlan(tree, [{ path: "packages/core/src/old.ts", deleted: true }]).units, undefined);
  assert.equal(clausePlan(tree, undefined).units, undefined);
});

test("every run but a pull request's plans every leg: the Windows test runners, 36 LemmaScript runners and every unit's clauses", () => {
  const scratch = temporary("pr-legs-");
  for (const event of ["push", "merge_group", "schedule", "workflow_dispatch"]) {
    const output = join(scratch, `${event}.txt`);
    execFileSync(process.execPath, [join(root, ".github", "scripts", "test-plan.ts")], { cwd: root, env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: output, WINDOWS_INSTALL_TESTS: workflow.env.WINDOWS_INSTALL_TESTS }, stdio: "ignore" });
    const outputs = Object.fromEntries(readFileSync(output, "utf8").trim().split("\n").map(line => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
    assert.ok((JSON.parse(outputs.more!) as { os: string }[]).some(leg => leg.os === "windows-latest"), event);
    assert.equal(outputs["lemmascript-runners"], "36", event);
    assert.equal(outputs["lemmascript-shards"], JSON.stringify(Array.from({ length: 36 }, (_, index) => index + 1)), event);
    assert.equal(outputs["clause-units"], "", event);
    assert.equal(outputs["clause-runners"], "6", event);
  }
});
