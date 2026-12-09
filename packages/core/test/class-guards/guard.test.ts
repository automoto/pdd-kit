import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";

import { callsTo, checkAllowlist, guardRule, hit, plantedProject, sourceProject, testProject, type Hit } from "./support/guard.ts";

const at = (symbol: string, line: number, file = "src/a.ts"): Hit => ({ file, symbol, line, text: "spawn(\"git\")" });

async function allowlist(t: { after: (done: () => Promise<void>) => void }, entries: unknown): Promise<URL> {
  const folder = await mkdtemp(join(tmpdir(), "pdd-kit-class-guard-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = join(folder, "rule.allow.json");
  await writeFile(file, JSON.stringify(entries));
  return pathToFileURL(file);
}

test("an allowlist holds exactly the hits it counts: one more is NEW, one fewer is STALE, so the list only shrinks", async t => {
  const list = await allowlist(t, [
    { rule: "R-1", file: "src/a.ts", symbol: "runGit", count: 2, reason: "moves to the door" },
    { rule: "R-1", file: "src/a.ts", symbol: "attach", count: 1, reason: "moves to the door" },
    { rule: "R-2", file: "src/a.ts", symbol: "other", count: 1, reason: "another rule's entry" },
  ]);
  assert.deepEqual(checkAllowlist("R-1", [at("runGit", 3), at("runGit", 9), at("attach", 20)], list), { problems: [], allowed: 3 });

  const more = checkAllowlist("R-1", [at("runGit", 3), at("runGit", 9), at("runGit", 12), at("attach", 20)], list);
  assert.deepEqual(more.problems, ["NEW    R-1  src/a.ts:12 in runGit: spawn(\"git\")"]);

  const fewer = checkAllowlist("R-1", [at("runGit", 3)], list);
  assert.deepEqual(fewer.problems, [
    "STALE  R-1  src/a.ts in runGit: 1 hit(s) remain where 2 are allowed, so lower its count to 1",
    "STALE  R-1  src/a.ts in attach: no hit remains, so remove its entry",
  ]);

  assert.deepEqual(checkAllowlist("R-1", [at("fresh", 1, "src/b.ts")], await allowlist(t, [])).problems, ["NEW    R-1  src/b.ts:1 in fresh: spawn(\"git\")"]);
});

// A rule over both the shipped code and the tests, with one allowlist holding a hit in each: the test guardRule
// registers passes only if it checks the hits of both projects against the whole list at once.
const bothFolder = mkdtempSync(join(tmpdir(), "pdd-kit-class-guard-"));
after(() => rmSync(bothFolder, { recursive: true, force: true }));
writeFileSync(join(bothFolder, "both.allow.json"), JSON.stringify([
  { rule: "R-BOTH", file: "src/a.ts", symbol: "runGit", count: 1, reason: "moves to the door" },
  { rule: "R-BOTH", file: "tests/a.test.ts", symbol: "<module>", count: 2, reason: "the test plants it" },
]));
guardRule({
  id: "R-BOTH",
  why: "one allowlist holds a rule's hits in both the shipped code and the tests",
  fix: "none: this rule only tests guardRule",
  find: project => project === testProject() ? [at("<module>", 4, "tests/a.test.ts"), at("<module>", 8, "tests/a.test.ts")] : [at("runGit", 3)],
}, pathToFileURL(join(bothFolder, "both.allow.json")), [sourceProject, testProject]);

test("an allowlist entry names its rule, file and symbol, allows a whole number of hits from 1, and says why", async t => {
  for (const entry of [
    { rule: "R-1", file: "src/a.ts", symbol: "f", count: 0, reason: "zero" },
    { rule: "R-1", file: "src/a.ts", symbol: "f", count: 1, reason: " " },
    { rule: "R-1", file: "src/a.ts", count: 1, reason: "no symbol" },
  ]) {
    await assert.rejects(async () => checkAllowlist("R-1", [], await allowlist(t, [entry])));
  }
  await assert.rejects(async () => checkAllowlist("R-1", [], await allowlist(t, [
    { rule: "R-1", file: "src/a.ts", symbol: "f", count: 1, reason: "one" },
    { rule: "R-1", file: "src/a.ts", symbol: "f", count: 1, reason: "the same place twice" },
  ])));
});

test("a hit names its file from the root and the declarations it sits in, outermost first", () => {
  const project = plantedProject({
    "src/places.ts": [
      "export function runGit() { spawn(); }",
      "export class Planner { attach() { spawn(); } }",
      "export const keep = () => { const inner = () => spawn(); return inner; };",
      "spawn();",
      "declare function spawn(): void;",
    ].join("\n"),
  });
  // plantedProject puts its files under the folder "/repository" names on this system: on Windows, on the current drive.
  const calls = project.getSourceFileOrThrow(join(resolve("/repository"), "src", "places.ts")).getDescendants().filter(node => node.getKindName() === "CallExpression");
  assert.deepEqual(calls.map(node => [hit(node).file, hit(node).symbol, hit(node).line]), [
    ["src/places.ts", "runGit", 1],
    ["src/places.ts", "Planner.attach", 2],
    ["src/places.ts", "keep.inner", 3],
    ["src/places.ts", "<module>", 4],
  ]);
});

test("callsTo finds a module's functions however they were imported, required or loaded, and never a local name that only shares the spelling", () => {
  const project = plantedProject({
    "src/named.ts": 'import { spawn, execFile as run } from "node:child_process";\nspawn("git");\nrun("ssh");\n',
    "src/namespace.ts": 'import * as cp from "node:child_process";\ncp.spawnSync("sh");\n',
    "src/default.ts": 'import cp from "child_process";\ncp.execFileSync("tar");\n',
    "src/required.mjs": 'const cp = require("child_process");\nconst { spawn } = require("node:child_process");\ncp.spawn("git");\nspawn("git");\nrequire("child_process").execSync("ls");\n',
    "src/loaded.ts": 'export async function load() {\n  const cp = await import("node:child_process");\n  const { execFile } = await import("node:child_process");\n  cp.spawn("git");\n  execFile("git");\n  (await import("node:child_process")).spawnSync("sh");\n}\n',
    "src/local.ts": 'const spawn = (name: string) => name;\nspawn("git");\n',
    "src/shadowed.ts": [
      'import { spawn } from "node:child_process";',
      'import * as cp from "node:child_process";',
      "export function useLocal(spawn: (name: string) => void) { spawn(\"git\"); }",
      "export function label() { const spawn = (name: string) => name; return spawn(\"git\"); }",
      "export function other(cp: { spawn(name: string): void }) { cp.spawn(\"git\"); }",
      'spawn("git");',
      "export function loader(require: (name: string) => { spawn(name: string): void }) { require(\"node:child_process\").spawn(\"git\"); }",
    ].join("\n"),
  });
  const found = callsTo(project, ["child_process", "node:child_process"], ["spawn", "spawnSync", "execFile", "execFileSync", "execSync"]);
  assert.deepEqual(found.map(node => `${hit(node).file}:${hit(node).line}`).sort(), [
    "src/default.ts:2",
    "src/loaded.ts:4",
    "src/loaded.ts:5",
    "src/loaded.ts:6",
    "src/named.ts:2",
    "src/named.ts:3",
    "src/namespace.ts:2",
    "src/required.mjs:3",
    "src/required.mjs:4",
    "src/required.mjs:5",
    "src/shadowed.ts:6",
  ]);
});

test("callsTo reaches fs/promises through node:fs's promises, however it was named", () => {
  const project = plantedProject({
    "src/namespace.ts": 'import * as fs from "node:fs";\nfs.promises.writeFile("a", "b");\n',
    "src/named.ts": 'import { promises as fsp } from "node:fs";\nimport { promises } from "fs";\nfsp.writeFile("a", "b");\npromises.rm("a");\n',
    "src/direct.ts": 'import { writeFile } from "node:fs/promises";\nwriteFile("a", "b");\n',
    "src/loaded.ts": 'export async function save() {\n  const { writeFile } = await import("node:fs/promises");\n  const fs = await import("node:fs");\n  await writeFile("a", "b");\n  await fs.promises.writeFile("a", "b");\n}\n',
    "src/sync.ts": 'import { writeFileSync } from "node:fs";\nwriteFileSync("a", "b");\n',
  });
  const found = callsTo(project, ["fs/promises", "node:fs/promises"], ["writeFile", "rm"]);
  assert.deepEqual(found.map(node => `${hit(node).file}:${hit(node).line}`).sort(), [
    "src/direct.ts:2",
    "src/loaded.ts:4",
    "src/loaded.ts:5",
    "src/named.ts:3",
    "src/named.ts:4",
    "src/namespace.ts:2",
  ]);
});

test("the shipped sources are what the packages publish plus the production code they don't, with tests, declarations and generated gate bodies left out", () => {
  const files = new Set(sourceProject().getSourceFiles().map(file => hit(file).file));
  const roots = ["bin/pdd-kit.mjs", "packages/core/bin/pdd-kit.mjs", "packages/core/node.mjs", "packages/core/register-typescript.mjs", "packages/natives/binding.mjs", "packages/natives/ensure.mjs", "packages/natives/index.js", "packages/setup/src/index.ts", "apps/claude-code-plugin/.plugin-root/scripts/pdd-kit.mjs"];
  for (const root of roots) assert.ok(files.has(root), `the guards read ${root}`);
  const wrong = [...files].filter(file => /\.test\.[cm]?[jt]s$/.test(file) || /(^|\/)tests?\//.test(file) || /\.d\.[cm]?ts$/.test(file) || file.endsWith("trust-gate-body.mjs") || file.endsWith("trust-kit/body.mjs"));
  assert.deepEqual(wrong, []);
});

test("the test sources are the suites and the tests beside the code, and nothing shipped", () => {
  const files = [...new Set(testProject().getSourceFiles().map(file => hit(file).file))];
  assert.ok(files.some(file => file.endsWith("class-guards/guard.test.ts")), "the test sources hold this file");
  assert.ok(files.every(file => /\.test\.[cm]?[jt]s$/.test(file) || /(^|\/)tests?\//.test(file)), files.filter(file => !/(^|\/)tests?\//.test(file)).join(", "));
});
