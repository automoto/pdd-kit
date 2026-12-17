import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { temporary } from "../support/hermetic.ts";
import { callsTo, checkAllowlist, guardRule, hit, plantedProject, repositoryRoot, sourceProject, testProject, type Hit } from "./support/guard.ts";

const at = (symbol: string, line: number, file = "src/a.ts"): Hit => ({ file, symbol, line, text: "spawn(\"git\")" });

async function allowlist(t: { after: (done: () => Promise<void>) => void }, entries: unknown): Promise<URL> {
  const folder = temporary("pdd-kit-class-guard-");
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
  assert.deepEqual(checkAllowlist("R-1", [at("runGit", 3), at("runGit", 9), at("attach", 20)], list), { problems: [], allowed: 3, fromBase: 0 });

  const more = checkAllowlist("R-1", [at("runGit", 3), at("runGit", 9), at("runGit", 12), at("attach", 20)], list);
  assert.deepEqual(more.problems, ["NEW    R-1  src/a.ts:12 in runGit: spawn(\"git\")"]);

  const fewer = checkAllowlist("R-1", [at("runGit", 3)], list);
  assert.deepEqual(fewer.problems, [
    "STALE  R-1  src/a.ts in runGit: 1 hit(s) remain where 2 are allowed, so lower its count to 1",
    "STALE  R-1  src/a.ts in attach: no hit remains, so remove its entry",
  ]);

  assert.deepEqual(checkAllowlist("R-1", [at("fresh", 1, "src/b.ts")], await allowlist(t, [])).problems, ["NEW    R-1  src/b.ts:1 in fresh: spawn(\"git\")"]);
});

test("hits the base commit already had are allowed too, up to its count in each file and declaration, and only those", async t => {
  const list = await allowlist(t, [{ rule: "R-1", file: "src/a.ts", symbol: "runGit", count: 1, reason: "moves to the door" }]);
  const base = [at("runGit", 3), at("attach", 20), at("attach", 21)];
  assert.deepEqual(checkAllowlist("R-1", [at("runGit", 3), at("attach", 20), at("attach", 24)], list, base), { problems: [], allowed: 1, fromBase: 2 });
  assert.deepEqual(checkAllowlist("R-1", [at("runGit", 3), at("runGit", 9), at("attach", 20), at("attach", 21), at("attach", 30), at("fresh", 1, "src/b.ts")], list, base).problems, [
    "NEW    R-1  src/a.ts:30 in attach: spawn(\"git\")",
    "NEW    R-1  src/a.ts:9 in runGit: spawn(\"git\")",
    "NEW    R-1  src/b.ts:1 in fresh: spawn(\"git\")",
  ]);
  assert.deepEqual(checkAllowlist("R-1", [], list, base).problems, ["STALE  R-1  src/a.ts in runGit: no hit remains, so remove its entry"]);
});

test("a base hit allows only the same hit: the same code in the same declaration, wherever its line moved, and not a different one in its place", async t => {
  const empty = await allowlist(t, []);
  const list = await allowlist(t, [{ rule: "R-1", file: "src/a.ts", symbol: "run", count: 1, reason: "moves to the door" }]);
  const code = (text: string, line: number, symbol = "fn"): Hit => ({ file: "src/a.ts", symbol, line, text });
  assert.deepEqual(checkAllowlist("R-1", [code("eval('new')", 3)], empty, [code("eval('old')", 3)]).problems, ["NEW    R-1  src/a.ts:3 in fn: eval('new')"]);
  assert.deepEqual(checkAllowlist("R-1", [code("eval('old')", 9)], empty, [code("eval('old')", 3)]), { problems: [], allowed: 0, fromBase: 1 });
  assert.deepEqual(checkAllowlist("R-1", [code("eval('old')", 3, "run"), code("eval('new')", 4, "run")], list, [code("eval('old')", 3, "run")]).problems, ["NEW    R-1  src/a.ts:4 in run: eval('new')"]);
  assert.deepEqual(checkAllowlist("R-1", [code("eval('new')", 4, "run")], list, []), { problems: [], allowed: 1, fromBase: 0 });
});

/**
 * A repository holding a copy of the helper, one rule (no eval in src/) with no allowlist, and src/a.ts with one eval on
 * main, which origin/main also names. Branch work adds a second eval.
 */
function scratchRepository(): { root: string; git: (...args: string[]) => string; guard: (environment: Record<string, string>, file?: string) => { status: number | null; output: string } } {
  const root = temporary("pdd-kit-class-guard-base-");
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=pdd-kit tests", "-c", "user.email=tests@example.com", "-c", "init.defaultBranch=main", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" });
  const guards = join(root, "tests", "class-guards");
  mkdirSync(join(guards, "support"), { recursive: true });
  mkdirSync(join(root, "src"));
  copyFileSync(fileURLToPath(new URL("./support/guard.ts", import.meta.url)), join(guards, "support", "guard.ts"));
  writeFileSync(join(guards, "evals.test.ts"), [
    'import { Node } from "ts-morph";',
    'import { guardRule, hit } from "./support/guard.ts";',
    'guardRule({ id: "EV-1", why: "no eval", fix: "parse it", find: project => project.getSourceFiles().flatMap(file => file.getDescendants()',
    '  .filter(node => Node.isCallExpression(node) && node.getExpression().getText() === "eval").map(node => hit(node))) }, new URL("./evals.allow.json", import.meta.url));',
    // A rule that reads types: a write through a key on a value typed any.
    'guardRule({ id: "AK-1", why: "no write through a key on any", fix: "type it", find: project => project.getSourceFiles().flatMap(file => file.getDescendants()',
    '  .filter(node => Node.isBinaryExpression(node) && Node.isElementAccessExpression(node.getLeft()) && node.getLeft().getExpression().getType().isAny()).map(node => hit(node))) },',
    '  new URL("./keys.allow.json", import.meta.url));',
    "",
  ].join("\n"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "scratch", private: true, type: "module", files: ["src/"] }));
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ESNext", module: "NodeNext", moduleResolution: "NodeNext", allowImportingTsExtensions: true, noEmit: true, strict: true } }));
  writeFileSync(join(root, ".gitignore"), "node_modules\n");
  symlinkSync(join(repositoryRoot, "node_modules"), join(root, "node_modules"), "junction");
  writeFileSync(join(root, "src", "a.ts"), 'export const one = () => eval("1");\n');
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  git("remote", "add", "origin", root);
  git("fetch", "-q", "origin");
  git("checkout", "-q", "-b", "work");
  writeFileSync(join(root, "src", "a.ts"), 'export const one = () => eval("1");\nexport const two = () => eval("2");\n');
  git("commit", "-q", "-am", "work");
  const guard = (environment: Record<string, string>, file = "tests/class-guards/evals.test.ts") => {
    // The run is a test run of its own, not one nested in this file's, and it isn't on GitHub Actions unless `environment` says so.
    const cleared = { GITHUB_ACTIONS: undefined, GITHUB_EVENT_NAME: undefined, NODE_TEST_CONTEXT: undefined };
    const run = spawnSync(process.execPath, ["--test", file], { cwd: root, encoding: "utf8", env: { ...process.env, ...cleared, ...environment } });
    return { status: run.status, output: `${run.stdout}${run.stderr}` };
  };
  return { root, git, guard };
}

test("a run compares its hits with its base commit: where a branch left origin/main, or a pull request's or merge group's first parent; a push's run uses the allowlist alone", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  const newOnly = (run: { status: number | null; output: string }) => {
    assert.equal(run.status, 1, run.output);
    assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:2 in two: eval\("2"\)/);
    assert.doesNotMatch(run.output, /src\/a\.ts:1 /);
  };
  newOnly(guard({}));
  git("checkout", "-q", "main");
  git("merge", "-q", "--no-ff", "-m", "merge work", "work");
  newOnly(guard({ GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request" }));
  newOnly(guard({ GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "merge_group" }));
  // After the merge, main holds both hits and the list neither, so its own run fails on each until someone lists or fixes it.
  for (const event of ["push", "schedule"]) {
    const main = guard({ GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: event });
    assert.equal(main.status, 1, main.output);
    assert.match(main.output, /NEW {4}EV-1 {2}src\/a\.ts:1 in one: eval\("1"\)/);
    assert.match(main.output, /NEW {4}EV-1 {2}src\/a\.ts:2 in two: eval\("2"\)/);
  }
});

test("a change that adds a class guard, or changes one or its allowlist, runs the guards with their allowlists alone, as main's own run does: a hit the base already had fails", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  // The branch adds a guard whose class src/a.ts:1 already has on main, and changes nothing else that main had.
  git("checkout", "-q", "-b", "new-guard", "main");
  writeFileSync(join(root, "tests", "class-guards", "calls.test.ts"), [
    'import { Node } from "ts-morph";',
    'import { guardRule, hit } from "./support/guard.ts";',
    'guardRule({ id: "EV-5", why: "no eval", fix: "parse it", find: project => project.getSourceFiles().flatMap(file => file.getDescendants()',
    '  .filter(node => Node.isCallExpression(node) && node.getExpression().getText() === "eval").map(node => hit(node))) }, new URL("./calls.allow.json", import.meta.url));',
    "",
  ].join("\n"));
  git("add", "-A");
  git("commit", "-q", "-m", "a new guard");
  for (const environment of [{}, { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request" }] as Record<string, string>[]) {
    if ("GITHUB_EVENT_NAME" in environment) {
      git("checkout", "-q", "main");
      git("merge", "-q", "--no-ff", "-m", "merge new-guard", "new-guard");
    }
    const run = guard(environment, "tests/class-guards/calls.test.ts");
    assert.equal(run.status, 1, run.output);
    assert.match(run.output, /NEW {4}EV-5 {2}src\/a\.ts:1 in one: eval\("1"\)/);
    assert.match(run.output, /tests\/class-guards\/calls\.test\.ts, a class guard's own file, changed since/);
  }
  // On the work branch, an allowlist entry that main's guard had no use for: the list changed, so the base allows nothing.
  git("checkout", "-q", "work");
  writeFileSync(join(root, "tests", "class-guards", "evals.allow.json"), JSON.stringify([{ rule: "EV-1", file: "src/a.ts", symbol: "two", count: 1, reason: "a test" }]));
  git("add", "-A");
  git("commit", "-q", "-m", "allow two");
  const listed = guard({});
  assert.equal(listed.status, 1, listed.output);
  assert.match(listed.output, /NEW {4}EV-1 {2}src\/a\.ts:1 in one: eval\("1"\)/);
  assert.doesNotMatch(listed.output, /src\/a\.ts:2 /);
});

test("a rule that holds everywhere is decided by its allowlist alone in every run, so a hit the base commit already had fails a branch's and a pull request's run too", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  // main gains the rule, so the branch changes no guard: only `everywhere` takes the base's allowance away.
  git("checkout", "-q", "main");
  writeFileSync(join(root, "tests", "class-guards", "everywhere.test.ts"), [
    'import { Node } from "ts-morph";',
    'import { guardRule, hit } from "./support/guard.ts";',
    'guardRule({ id: "EV-9", why: "no eval", fix: "parse it", everywhere: true, find: project => project.getSourceFiles().flatMap(file => file.getDescendants()',
    '  .filter(node => Node.isCallExpression(node) && node.getExpression().getText() === "eval").map(node => hit(node))) }, new URL("./everywhere.allow.json", import.meta.url));',
    "",
  ].join("\n"));
  git("add", "-A");
  git("commit", "-q", "-m", "a rule that holds everywhere");
  git("fetch", "-q", "origin");
  git("checkout", "-q", "work");
  git("merge", "-q", "--no-edit", "main");
  const both = (run: { status: number | null; output: string }) => {
    assert.equal(run.status, 1, run.output);
    assert.match(run.output, /NEW {4}EV-9 {2}src\/a\.ts:1 in one: eval\("1"\)/);
    assert.match(run.output, /NEW {4}EV-9 {2}src\/a\.ts:2 in two: eval\("2"\)/);
  };
  both(guard({}, "tests/class-guards/everywhere.test.ts"));
  git("checkout", "-q", "main");
  git("merge", "-q", "--no-ff", "-m", "merge work", "work");
  both(guard({ GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request" }, "tests/class-guards/everywhere.test.ts"));
});

test("the base reads each file it imports as it stood there, even one outside the guards' files, so a change to a type can't pass as the base's hit", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  // main gains lib/value.ts, outside what the package publishes, and src/b.ts, which writes through a key on its type.
  git("checkout", "-q", "main");
  mkdirSync(join(root, "lib"));
  writeFileSync(join(root, "lib", "value.ts"), "export type Value = Record<string, number>;\n");
  writeFileSync(join(root, "src", "b.ts"), 'import type { Value } from "../lib/value.ts";\nexport function set(value: Value, key: string) { value[key] = 1; }\n');
  git("add", "-A");
  git("commit", "-q", "-m", "typed");
  git("fetch", "-q", "origin");
  git("checkout", "-q", "work");
  git("merge", "-q", "--no-edit", "main");
  // The branch leaves src/b.ts alone and makes the type any, so the write there becomes a hit the base never had.
  writeFileSync(join(root, "lib", "value.ts"), "export type Value = any;\n");
  git("commit", "-q", "-am", "untyped");
  const run = guard({});
  assert.equal(run.status, 1, run.output);
  assert.match(run.output, /NEW {4}AK-1 {2}src\/b\.ts:2 in set: value\[key\] = 1/);
});

test("each project a rule reads is compared with that project at the base, however many projects the rules read, and whatever link names their files", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  // pkgA's reader names its files through a link to the checkout, as a Windows junction or macOS's /var does.
  const alias = `${root}-alias`;
  symlinkSync(root, alias, "junction");
  t.after(() => rm(alias, { force: true }));
  git("checkout", "-q", "main");
  for (const folder of ["pkgA", "pkgB"]) mkdirSync(join(root, folder));
  writeFileSync(join(root, "pkgA", "a.ts"), "export const a = () => 1;\n");
  writeFileSync(join(root, "pkgB", "b.ts"), 'export const b = () => eval("pre");\n');
  writeFileSync(join(root, "tests", "class-guards", "readers.test.ts"), [
    'import { Node, Project } from "ts-morph";',
    'import { guardRule, hit } from "./support/guard.ts";',
    "const reader = (glob: string) => { let project: Project | undefined; return () => project ??= (() => { const made = new Project({ skipAddingFilesFromTsConfig: true }); made.addSourceFilesAtPaths(glob); return made; })(); };",
    'const evals = (id: string) => ({ id, why: "no eval", fix: "parse it", find: (project: Project) => project.getSourceFiles().flatMap(file => file.getDescendants()',
    '  .filter(node => Node.isCallExpression(node) && node.getExpression().getText() === "eval").map(node => hit(node))) });',
    `guardRule(evals("EV-A"), new URL("./a.allow.json", import.meta.url), reader(${JSON.stringify(`${alias.split(sep).join("/")}/pkgA/*.ts`)}));`,
    'guardRule(evals("EV-B"), new URL("./b.allow.json", import.meta.url), reader("pkgB/*.ts"));',
    "",
  ].join("\n"));
  git("add", "-A");
  git("commit", "-q", "-m", "packages");
  git("fetch", "-q", "origin");
  git("checkout", "-q", "work");
  git("merge", "-q", "--no-edit", "main");
  writeFileSync(join(root, "pkgA", "a.ts"), 'export const a = () => eval("new");\n');
  git("commit", "-q", "-am", "a new eval");
  const run = guard({}, "tests/class-guards/readers.test.ts");
  assert.equal(run.status, 1, run.output);
  assert.match(run.output, /NEW {4}EV-A {2}pkgA\/a\.ts:1 in a: eval\("new"\)/);
  assert.doesNotMatch(run.output, /NEW {4}EV-B/);
});

test("when git can't show a changed file as it stood at the base, the allowlist alone decides", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  // git diff reads only the trees, so it still lists src/a.ts as changed; its blob at main is gone, as in a partial clone.
  const blob = git("rev-parse", "main:src/a.ts").trim();
  rmSync(join(root, ".git", "objects", blob.slice(0, 2), blob.slice(2)));
  const run = guard({});
  assert.equal(run.status, 1, run.output);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:1 in one: eval\("1"\)/);
  assert.match(run.output, /git can't show src\/a\.ts as it stood at/);
});

test("when git can't read the base commit's files, the allowlist alone decides, so no hit passes as the base's", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  // The base commit stays, so the run finds it, but its tree is gone, as in a clone missing objects: git diff fails.
  const tree = git("rev-parse", "main^{tree}").trim();
  rmSync(join(root, ".git", "objects", tree.slice(0, 2), tree.slice(2)));
  const run = guard({});
  assert.equal(run.status, 1, run.output);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:1 in one: eval\("1"\)/);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:2 in two: eval\("2"\)/);
  assert.match(run.output, /git couldn't list the files changed since/);
});

test("when the change touches what decides the code's types, such as tsconfig.json, the allowlist alone decides", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ESNext", module: "NodeNext", moduleResolution: "NodeNext", allowImportingTsExtensions: true, noEmit: true, strict: false } }));
  git("commit", "-q", "-am", "loosen");
  const run = guard({});
  assert.equal(run.status, 1, run.output);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:1 in one: eval\("1"\)/);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:2 in two: eval\("2"\)/);
  assert.match(run.output, /tsconfig\.json changed since/);
});

test("with no base commit in the checkout, the allowlist alone decides", t => {
  const { root, git, guard } = scratchRepository();
  t.after(() => rm(root, { recursive: true, force: true }));
  git("remote", "remove", "origin");
  const run = guard({});
  assert.equal(run.status, 1, run.output);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:1 in one: eval\("1"\)/);
  assert.match(run.output, /NEW {4}EV-1 {2}src\/a\.ts:2 in two: eval\("2"\)/);
});

// A rule over both the shipped code and the tests, with one allowlist holding a hit in each: the test guardRule
// registers passes only if it checks the hits of both projects against the whole list at once.
const bothFolder = temporary("pdd-kit-class-guard-");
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
  assert.deepEqual([...files].filter(file => file.startsWith("scripts/tools/")), [], "the tool set's build scripts are left out");
  assert.deepEqual([...files].filter(file => file.includes(".model/")), [], "model replay harnesses stay out of shipped code");
  const wrong = [...files].filter(file => /\.test\.[cm]?[jt]s$/.test(file) || /(^|\/)tests?\//.test(file) || /\.d\.[cm]?ts$/.test(file) || file.endsWith("trust-gate-body.mjs") || file.endsWith("trust-kit/body.mjs"));
  assert.deepEqual(wrong, []);
});

test("the test sources are the suites and the tests beside the code, and nothing shipped", () => {
  const files = [...new Set(testProject().getSourceFiles().map(file => hit(file).file))];
  assert.ok(files.some(file => file.endsWith("class-guards/guard.test.ts")), "the test sources hold this file");
  assert.ok(files.every(file => /\.test\.[cm]?[jt]s$/.test(file) || /(^|\/)tests?\//.test(file)), files.filter(file => !/(^|\/)tests?\//.test(file)).join(", "));
});
