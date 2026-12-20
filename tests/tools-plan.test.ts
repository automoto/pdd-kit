import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import type { Repository } from "../.github/scripts/test-plan.ts";
import { changedLinesOf, familyInputs, familyJobs, familyPlan, familyPlatforms, libraryPlatforms, planOutputs, platformTier, runnersOf, type FamilyPlan } from "../.github/scripts/tools-plan.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const root = join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
const tree: Repository = { files, read: path => readFileSync(join(root, path), "utf8") };

type Job = { name?: string; needs?: string | string[]; if?: string; uses?: string; with?: Record<string, string>; steps?: { run?: string }[] };
const workflow = load(readFileSync(join(root, ".github", "workflows", "tools.yml"), "utf8")) as { on: { pull_request: { paths: string[] } }; jobs: Record<string, Job> };

/** The family jobs a plan builds, by name, or "every". */
const built = (plan: FamilyPlan) => (plan.every ? "every" : [...plan.jobs.keys()].sort());
const changing = (path: string, repository = tree) => built(familyPlan(repository, [{ path, deleted: false }]));

test("a pull request builds only the families whose scripts read what it changes: lsc.ts the lean family alone, which installs and smoke-tests lsc, and the TLA+ pins TLA+ and Gobra (which uses TLA+'s JRE)", () => {
  assert.deepEqual(changing("packages/core/src/backends/lemmascript/lsc.ts"), ["lean"]);
  assert.deepEqual(changing("packages/core/src/backends/tla/pins.ts"), ["gobra", "tla"]);
  assert.deepEqual(changing("packages/core/src/backends/gobra-kit/pins.ts"), ["gobra", "tla"]);
  assert.deepEqual(changing("packages/core/src/backends/lean-kit/pins.ts"), ["lean"]);
  assert.deepEqual(changing("README.md"), [], "a change no family reads builds none");
  assert.deepEqual(changing("packages/core/src/backends/lemmascript/index.ts"), [], "the LemmaScript backend no family's script loads");
});

test("a family that a changed family's zips feed builds too, with every family whose zips it needs from the run", () => {
  assert.deepEqual(changing("scripts/tools/verus/pins.mjs"), ["fstar", "pal", "verus"], "pal builds with Verus's Rust and F*'s release");
  assert.deepEqual(changing("scripts/tools/palcs/pins.mjs"), ["fstar-source", "palcs"], "pal-csharp uses the pinned F* nightly");
  assert.deepEqual(changing("packages/core/src/backends/pulse-csharp/setup.ts"), ["fstar-source", "palcs"]);
  assert.deepEqual(changing("packages/core/src/backends/pulse-c/pal.ts"), ["fstar", "pal", "verus"]);
  assert.deepEqual(changing("scripts/tools/fstar/lib.sh"), ["fstar", "fstar-source", "pal", "palcs", "verus"], "both F* rows share the fstar folder");
});

test("every family builds for a change to a file every family reads, or more than one, to the plan or the workflows, or for a deleted script", () => {
  for (const path of ["scripts/tools/unzip.sh", "scripts/tools/pack-staged.sh", "scripts/tools/inventory.mjs", "packages/core/src/backends/install.ts", "packages/core/scripts/artifact-install.mjs", "packages/core/src/backends/pulse-c/toolchain.ts", "packages/core/src/backends/pulse-csharp/nightly.ts", ".github/workflows/tools.yml", ".github/workflows/tools-family.yml", ".github/scripts/tools-plan.ts", "package-lock.json", "package.json", "packages/core/package.json", "packages/setup/package.json", "apps/amp-plugin/package.json"]) {
    assert.equal(changing(path), "every", path);
  }
  assert.match((familyPlan(tree, [{ path: "packages/core/src/backends/tla/old.ts", deleted: true }]) as { why: string }).why, /deletes packages\/core\/src\/backends\/tla\/old\.ts/);
  assert.equal(built(familyPlan(tree, [{ path: "scripts/tools/old-helper.txt", deleted: true }])), "every", "a file of scripts/tools' own, gone or not");
  assert.deepEqual(built(familyPlan(tree, [{ path: "scripts/tools/tla/fixtures/old.txt", deleted: true }], tree)), ["gobra", "tla"], "a file gone from a family's folder builds that family and any family that uses its zips");
});

test("a deleted file builds the families whose scripts read it before the change, none when none did, and every family when the plan can't read the tree before it; a rename is a deletion and an addition", () => {
  // The tree before the change: this one, with the deleted files in it, read by tla's build or by no one.
  const before = (extra: Record<string, string>, build = ""): Repository => ({
    files: [...files, ...Object.keys(extra)],
    read: path => extra[path] ?? tree.read(path) + (path === "scripts/tools/tla/build.sh" ? build : ""),
  });
  const unread = before({ "packages/core/src/backends/tla/old.ts": "export const old = 1;\n" });
  assert.deepEqual(built(familyPlan(tree, [{ path: "packages/core/src/backends/tla/old.ts", deleted: true }], unread)), [], "no family read it");
  const read = before({ "packages/core/src/backends/tla/old.ts": "export const old = 1;\n" }, '\nnode "$repo/packages/core/src/backends/tla/old.ts"\n');
  assert.deepEqual(built(familyPlan(tree, [{ path: "packages/core/src/backends/tla/old.ts", deleted: true }], read)), ["gobra", "tla"], "tla's build read it");
  const renamed: Repository = { files: [...files, "packages/core/src/backends/tla/new.ts"], read: path => (path === "packages/core/src/backends/tla/new.ts" ? "export const old = 1;\n" : tree.read(path) + (path === "scripts/tools/lean/build.sh" ? '\nnode "$repo/packages/core/src/backends/tla/new.ts"\n' : "")) };
  assert.deepEqual(built(familyPlan(renamed, [{ path: "packages/core/src/backends/tla/old.ts", deleted: true }, { path: "packages/core/src/backends/tla/new.ts", deleted: false }], read)), ["gobra", "lean", "tla"], "the families that read the old name, and those that read the new one");
  assert.equal(built(familyPlan(tree, [{ path: "packages/core/src/backends/tla/old.ts", deleted: true }])), "every", "with no tree before the change, every family");
  const shared = before({ "packages/core/src/backends/old-shared.ts": "export const old = 1;\n" }, '\nnode "$repo/packages/core/src/backends/old-shared.ts"\n');
  const sharedToo: Repository = { files: shared.files, read: path => shared.read(path) + (path === "scripts/tools/verus/smoke.sh" ? '\nnode "$repo/packages/core/src/backends/old-shared.ts"\n' : "") };
  assert.equal(built(familyPlan(tree, [{ path: "packages/core/src/backends/old-shared.ts", deleted: true }], sharedToo)), "every", "a file more than one family read before");
});

test("a change of only core library code the family scripts reach through their pin modules, with no line that may set a pin, builds on linux-x64 and win32-x64 only; anything else, or any doubt, builds every platform", () => {
  const tier = (path: string, ...lines: string[]) => platformTier(tree, [{ path, deleted: false }], () => lines);
  assert.deepEqual(tier("packages/core/src/backends/install.ts", "-  const kept = path;", "+  const kept = realPath(path);"), { narrow: true, why: "every change is core library code the family scripts reach only through their pin modules" });
  assert.equal(tier("packages/core/src/backends/install.ts", "+  sha256: \"0123\",").narrow, false, "a line that may set a pin");
  assert.equal(tier("packages/core/src/backends/install.ts", "+  const url = \"https://example.org/x.zip\";").narrow, false);
  for (const path of ["packages/core/src/backends/pulse-c/toolchain.ts", "packages/core/src/backends/tla/pins.ts", "packages/core/src/backends/lemmascript/lsc.ts", "packages/core/scripts/artifact-install.mjs", "scripts/tools/fstar/lib.sh", "README.md", ".github/workflows/tools.yml"]) {
    assert.equal(tier(path, "+  const x = 1;").narrow, false, path);
  }
  assert.equal(platformTier(tree, [{ path: "packages/core/src/backends/install.ts", deleted: true }], () => []).narrow, false, "a deletion");
  assert.equal(platformTier(tree, [{ path: "packages/core/src/backends/install.ts", deleted: false }], () => undefined).narrow, false, "lines git can't give");
  assert.equal(platformTier(tree, [{ path: "packages/core/src/backends/install.ts", deleted: false }], () => []).narrow, false, "a change that shows no line");
  assert.equal(platformTier(tree, [], () => []).narrow, false, "no change");
  assert.equal(platformTier(tree, [{ path: "packages/core/src/backends/install.ts", deleted: false }, { path: "README.md", deleted: false }], () => ["+x"]).narrow, false, "one change that isn't core library code");
  // Git quotes a path with é in it in a patch header; each path's lines come from a diff of that path alone.
  const repo = temporary("tools-plan-quoted-");
  const run = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.quotePath=true", ...args], { cwd: repo, encoding: "utf8" });
  run("init", "-q");
  mkdirSync(join(repo, "packages", "core", "src"), { recursive: true });
  const quoted = "packages/core/src/\u00e9 x.ts";
  writeFileSync(join(repo, quoted), "export const a = 1;\n");
  run("add", "-A");
  run("commit", "-q", "-m", "base");
  writeFileSync(join(repo, quoted), "export const a = 1;\nexport const asset = \"https://example.org/x.zip\";\n");
  run("commit", "-q", "-am", "head");
  assert.match(run("diff", "HEAD^1", "HEAD"), /^diff --git "a\/packages\/core\/src\/\\303\\251 x\.ts"/m, "git quotes this path in its header");
  assert.deepEqual(changedLinesOf(quoted, repo), ["+export const asset = \"https://example.org/x.zip\";"]);
  assert.equal(platformTier(tree, [{ path: quoted, deleted: false }], path => changedLinesOf(path, repo)).narrow, false, "the URL it adds may set a pin");
  assert.equal(changedLinesOf(quoted, temporary("tools-plan-no-git-")), undefined, "no git, no lines");
  // Narrowed, each family keeps linux-x64, win32-x64 and the runner that stages its platform-independent tools.
  const narrowed = runnersOf(true);
  for (const [name, { platforms, smoke }] of Object.entries(narrowed)) {
    for (const entry of platforms) assert.ok((libraryPlatforms as readonly string[]).includes(entry.platform) || entry.any === true, `${name} ${entry.platform}`);
    assert.deepEqual(smoke, [], name);
    assert.ok(platforms.some(entry => entry.platform === "linux-x64"), name);
  }
  assert.deepEqual(narrowed.lean!.platforms.map(entry => entry.platform), ["linux-x64", "darwin-arm64", "win32-x64"], "lean stages its platform-independent tools on darwin-arm64");
  assert.deepEqual(runnersOf(false), familyPlatforms);
  // Checksums runs only when every family builds on every platform.
  const every: FamilyPlan = { every: true, why: "x" };
  assert.match(planOutputs(every, false), /^every=true$/m);
  assert.match(planOutputs(every, true), /^every=false$/m);
});

test("a path a family's script, or a file every family reads, names that the plan can't find or builds at run time, a relative import of no file, or a module loaded by a name it can't resolve, builds every family", () => {
  const naming = (file: string, line: string): Repository => ({ files, read: path => tree.read(path) + (path === file ? `\n${line}\n` : "") });
  const why = (repository: Repository) => (familyPlan(repository, [{ path: "README.md", deleted: false }]) as { why?: string }).why ?? "";
  const cases: [file: string, line: string, named: string][] = [
    ["scripts/tools/tla/build.sh", 'node "$repo/packages/core/src/backends/tla/gone.ts"', "$repo/packages/core/src/backends/tla/gone.ts"],
    ["scripts/tools/tla/build.sh", 'node "$repo/packages/core/src/backends/$fam/pins.ts"', "$repo/packages/core/src/backends/$fam/pins.ts"],
    ["scripts/tools/tla/smoke.mjs", 'const extra = join(root, "packages/core/src/backends/tla/gone.ts");', "packages/core/src/backends/tla/gone.ts"],
    ["scripts/tools/pal/pins.mjs", 'const { gone } = await load("pulse-c/gone.ts");', "pulse-c/gone.ts"],
    ["scripts/tools/pal/pins.mjs", "const { gone } = await load(`pulse-c/${name}.ts`);", "pulse-c/${name}.ts"],
    ["packages/core/src/backends/tla/pins.ts", 'import { gone } from "./gone.ts";', "./gone.ts"],
    ["scripts/tools/pack-staged.sh", 'node "$repo/packages/core/src/backends/gone.ts"', "$repo/packages/core/src/backends/gone.ts"],
  ];
  for (const [file, line, named] of cases) assert.ok(why(naming(file, line)).includes(`${file} names ${named}`), `${file}: ${line}`);
  assert.equal(changing("README.md", naming("scripts/tools/verus/pins.mjs", "const release = await import(process.argv[3]);")), "every", "a computed load beside no module the plan can find");
  assert.deepEqual(familyInputs(tree).unresolved, [], "on this tree the plan follows every path the families' scripts name");
});

test("a module of scripts/tools/ that names a repository file by its path reads it, static imports or not", () => {
  const extra = "packages/core/src/backends/verus/support.ts";
  assert.deepEqual(changing(extra), [], "no family reads it on this tree");
  const reading: Repository = { files, read: path => tree.read(path) + (path === "scripts/tools/tla/smoke.mjs" ? `\nconst extra = join(root, "${extra}");\n` : "") };
  assert.deepEqual(changing(extra, reading), ["gobra", "tla"]);
});

test("a change git lists no file of builds every family", () => {
  assert.equal(built(familyPlan(tree, [])), "every");
});

test("a tag, the nightly run, a run by hand and a merge group build every family, so checksums sees the whole set", () => {
  const scratch = temporary("tools-plan-");
  for (const event of ["push", "schedule", "workflow_dispatch", "merge_group"]) {
    const output = join(scratch, `${event}.txt`);
    execFileSync(process.execPath, [join(root, ".github", "scripts", "tools-plan.ts")], { cwd: root, env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: output }, stdio: "ignore" });
    assert.equal(readFileSync(output, "utf8"), `jobs=${JSON.stringify(Object.keys(familyJobs))}\nevery=true\nplatforms=${JSON.stringify(runnersOf(false))}\n`, event);
  }
});

test("tools.yml runs each family job of the plan's table only when the plan names it, after the jobs whose zips it uses, and checksums only when every family builds", () => {
  const calls = Object.entries(workflow.jobs).filter(([, job]) => job.uses === "./.github/workflows/tools-family.yml").map(([name]) => name);
  assert.deepEqual(calls.sort(), Object.keys(familyJobs).sort(), "the table lists every family job");
  for (const [name, { folder, uses }] of Object.entries(familyJobs)) {
    const job = workflow.jobs[name]!;
    assert.equal(job.with?.family, folder, name);
    assert.deepEqual([job.needs].flat(), ["plan", "tag", ...uses], `${name} needs the plan, the tag and each job whose zips it uses`);
    assert.deepEqual((job.with?.uses ?? "").split(" ").filter(Boolean), [...new Set(uses.map(use => familyJobs[use]!.folder))], `${name} downloads the zips of each family it uses`);
    assert.equal(job.if, `contains(fromJSON(needs.plan.outputs.jobs), '${name}')`, name);
  }
  assert.deepEqual([workflow.jobs.checksums!.needs].flat().sort(), ["plan", "tag", ...Object.keys(familyJobs)].sort());
  assert.equal(workflow.jobs.checksums!.if, "needs.plan.outputs.every == 'true'");
  assert.equal(workflow.jobs.tag!.if, "needs.plan.outputs.jobs != '[]'");
  for (const name of Object.keys(familyJobs)) {
    assert.equal(workflow.jobs[name]!.with?.platforms, `\${{ toJSON(fromJSON(needs.plan.outputs.platforms)['${name}'].platforms) }}`, name);
    assert.equal(workflow.jobs[name]!.with?.["smoke-platforms"], `\${{ toJSON(fromJSON(needs.plan.outputs.platforms)['${name}'].smoke) }}`, name);
  }
});

test("one tools check reports on every run: it passes when the plan passed and every job it planned passed, and fails when a planned job was skipped by a failure before it", () => {
  const result = workflow.jobs.result!;
  assert.equal(result.name, "tools");
  assert.equal(result.if, "always()");
  assert.deepEqual([result.needs].flat().sort(), ["plan", "tag", "checksums", ...Object.keys(familyJobs)].sort());
  const run = result.steps!.at(-1)!.run!;
  const script = /node -e '([\s\S]*)'\s*$/.exec(run)?.[1];
  assert.ok(script, run);
  const passes = (plan: string, jobs: string[], every: boolean, results: Record<string, string>) => {
    const needs: Record<string, { result: string; outputs?: Record<string, string> }> = { plan: { result: plan, outputs: { jobs: JSON.stringify(jobs), every: String(every) } } };
    for (const name of ["tag", ...Object.keys(familyJobs), "checksums"]) needs[name] = { result: results[name] ?? "skipped" };
    return spawnSync(process.execPath, ["-e", script!], { env: { ...process.env, NEEDS: JSON.stringify(needs) }, stdio: "ignore" }).status === 0;
  };
  assert.equal(passes("success", ["tla"], false, { tag: "success", tla: "success" }), true, "the planned family and the tag passed, the rest skipped");
  assert.equal(passes("success", [], false, {}), true, "no family planned");
  const every = Object.keys(familyJobs);
  assert.equal(passes("success", every, true, Object.fromEntries([...every, "tag", "checksums"].map(name => [name, "success"]))), true, "every family on every platform, checksummed");
  assert.equal(passes("success", every, true, Object.fromEntries([...every, "tag"].map(name => [name, "success"]))), false, "checksums skipped on a run that builds everything");
  assert.equal(passes("success", ["pal", "fstar", "verus"], false, { tag: "success", fstar: "success", verus: "success" }), false, "pal planned but skipped");
  assert.equal(passes("success", ["tla"], false, { tag: "failure" }), false, "the tag failed, so tla was skipped");
  assert.equal(passes("success", ["tla"], false, { tag: "success", tla: "cancelled" }), false);
  assert.equal(passes("success", ["tla"], false, { tag: "success", tla: "success", lean: "failure" }), false, "a job the plan left out failed");
  assert.equal(passes("failure", [], false, {}), false, "the plan failed");
});

/** The tools each family's build makes, as scripts/tools/inventory.mjs names them. */
const makes: Record<string, string[]> = {
  fstar: ["fstar"],
  verus: ["verus", "rust"],
  tla: ["tla2tools", "apalache", "temurin-jre"],
  lean: ["lean", "lemmascript", "lemmascript-lake"],
  palcs: ["pal-csharp", "dotnet-runtime"],
  pal: ["pal"],
  gobra: ["gobra", "gobra-z3"],
};

test("each family uses exactly the families whose zips its scripts read, and each tool in the inventory is one family's", () => {
  const inventory = [...readFileSync(join(root, "scripts", "tools", "inventory.mjs"), "utf8").matchAll(/\btool: "([^"]+)"/g)].map(match => match[1]!);
  assert.deepEqual([...new Set(inventory)].sort(), Object.values(makes).flat().sort());
  assert.deepEqual(Object.keys(makes).sort(), [...new Set(Object.values(familyJobs).map(job => job.folder))].sort());
  for (const [name, { folder, uses }] of Object.entries(familyJobs)) {
    const scripts = files.filter(file => file.startsWith(`scripts/tools/${folder}/`) && file.endsWith(".sh")).map(file => tree.read(file).replace(/^\s*#.*$/gm, "")).join("\n");
    const read = new Set([...scripts.matchAll(/\$ZIPS\/([a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*)-\$|\binstall_used ([a-z][a-z0-9-]*)/g)].map(match => (match[1] ?? match[2])!));
    const usedFolders = new Set(uses.map(use => familyJobs[use]!.folder));
    for (const tool of read) assert.ok([folder, ...usedFolders].some(family => makes[family]!.includes(tool)), `${name} reads ${tool}'s zip, which neither it nor a family it uses makes`);
    for (const used of usedFolders) assert.ok(makes[used]!.some(tool => read.has(tool)), `${name} uses ${used}, whose zips its scripts never read`);
  }
});

/** Whether `path` matches a GitHub path filter: `**` crosses folders, `*` doesn't. */
const matches = (pattern: string, path: string) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\0").replace(/\*/g, "[^/]*").replace(/\0/g, ".*")}$`).test(path);

test("tools.yml runs on a pull request that changes any file a family reads, so the plan sees every change that can build one", () => {
  const { inputs, shared } = familyInputs(tree);
  const read = new Set([...shared, ...[...inputs.values()].flatMap(set => [...set])]);
  const paths = workflow.on.pull_request.paths;
  const missed = [...read].filter(file => !paths.some(pattern => matches(pattern, file)));
  assert.deepEqual(missed, [], "add each to tools.yml's pull_request paths");
});
