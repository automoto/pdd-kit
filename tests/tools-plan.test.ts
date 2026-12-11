import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import type { Repository } from "../.github/scripts/test-plan.ts";
import { familyInputs, familyJobs, familyPlan, type FamilyPlan } from "../.github/scripts/tools-plan.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const root = join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
const tree: Repository = { files, read: path => readFileSync(join(root, path), "utf8") };

type Job = { needs?: string | string[]; if?: string; uses?: string; with?: Record<string, string> };
const workflow = load(readFileSync(join(root, ".github", "workflows", "tools.yml"), "utf8")) as { on: { pull_request: { paths: string[] } }; jobs: Record<string, Job> };

/** The family jobs a plan builds, by name, or "every". */
const built = (plan: FamilyPlan) => (plan.every ? "every" : [...plan.jobs.keys()].sort());
const changing = (path: string, repository = tree) => built(familyPlan(repository, [{ path, deleted: false }]));

test("a pull request builds only the families whose scripts read what it changes: lsc.ts the lean family alone, which installs and smoke-tests lsc, and the TLA+ pins TLA+ alone", () => {
  assert.deepEqual(changing("packages/core/src/backends/lemmascript/lsc.ts"), ["lean"]);
  assert.deepEqual(changing("packages/core/src/backends/tla/pins.ts"), ["tla"]);
  assert.deepEqual(changing("packages/core/src/backends/lean-kit/pins.ts"), ["lean"]);
  assert.deepEqual(changing("README.md"), [], "a change no family reads builds none");
  assert.deepEqual(changing("packages/core/src/backends/lemmascript/index.ts"), [], "the LemmaScript backend no family's script loads");
});

test("a family that a changed family's zips feed builds too, with every family whose zips it needs from the run", () => {
  assert.deepEqual(changing("scripts/tools/verus/pins.mjs"), ["fstar", "pal", "verus"], "pal builds with Verus's Rust and F*'s release");
  assert.deepEqual(changing("scripts/tools/palcs/pins.mjs"), ["fstar-source", "palcs"], "pal-csharp builds with F* built from source");
  assert.deepEqual(changing("packages/core/src/backends/pulse-c/pal.ts"), ["fstar", "pal", "verus"]);
  assert.deepEqual(changing("scripts/tools/fstar/lib.sh"), ["fstar", "fstar-source", "pal", "palcs", "verus"], "both F* rows share the fstar folder");
});

test("every family builds for a change to a file every family reads, or more than one, to the plan or the workflows, or for a deleted script", () => {
  for (const path of ["scripts/tools/unzip.sh", "scripts/tools/pack-staged.sh", "scripts/tools/inventory.mjs", "packages/core/src/backends/install.ts", "packages/core/scripts/artifact-install.mjs", "packages/core/src/backends/pulse-c/toolchain.ts", "packages/core/src/backends/pulse-csharp/setup.ts", ".github/workflows/tools.yml", ".github/workflows/tools-family.yml", ".github/scripts/tools-plan.ts", "package-lock.json", "package.json", "packages/core/package.json", "packages/setup/package.json", "apps/amp-plugin/package.json"]) {
    assert.equal(changing(path), "every", path);
  }
  assert.match((familyPlan(tree, [{ path: "packages/core/src/backends/tla/old.ts", deleted: true }]) as { why: string }).why, /deletes packages\/core\/src\/backends\/tla\/old\.ts/);
  assert.equal(built(familyPlan(tree, [{ path: "scripts/tools/old-helper.txt", deleted: true }])), "every", "a file of scripts/tools' own, gone or not");
  assert.deepEqual(built(familyPlan(tree, [{ path: "scripts/tools/tla/fixtures/old.txt", deleted: true }])), ["tla"], "a file gone from a family's folder builds that family");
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
  assert.deepEqual(changing(extra, reading), ["tla"]);
});

test("a change git lists no file of builds every family", () => {
  assert.equal(built(familyPlan(tree, [])), "every");
});

test("a tag, the nightly run, a run by hand and a merge group build every family, so checksums sees the whole set", () => {
  const scratch = temporary("tools-plan-");
  for (const event of ["push", "schedule", "workflow_dispatch", "merge_group"]) {
    const output = join(scratch, `${event}.txt`);
    execFileSync(process.execPath, [join(root, ".github", "scripts", "tools-plan.ts")], { cwd: root, env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: output }, stdio: "ignore" });
    assert.equal(readFileSync(output, "utf8"), `jobs=${JSON.stringify(Object.keys(familyJobs))}\nevery=true\n`, event);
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
});

/** The tools each family's build makes, as scripts/tools/inventory.mjs names them. */
const makes: Record<string, string[]> = {
  fstar: ["fstar"],
  verus: ["verus", "rust"],
  tla: ["tla2tools", "apalache", "temurin-jre"],
  lean: ["lean", "lemmascript", "lemmascript-lake"],
  palcs: ["pal-csharp", "dotnet-runtime"],
  pal: ["pal"],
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
