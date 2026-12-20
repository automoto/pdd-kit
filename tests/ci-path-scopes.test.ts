import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, matchesGlob } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { temporary } from "../packages/core/test/support/hermetic.ts";

const workflows = join(import.meta.dirname, "..", ".github", "workflows");
type Steps = { steps: { id?: string; run?: string; if?: string; uses?: string }[] };
const review = load(readFileSync(join(workflows, "dependency-review.yml"), "utf8")) as { on: Record<string, unknown>; jobs: Record<string, Steps> };
const release = load(readFileSync(join(workflows, "release.yml"), "utf8")) as { on: { pull_request: { paths: string[] } } };

/** Whether the dependency review's check step, run as GitHub runs it in `cwd`, says the change touches a dependency; or how it failed. */
function touched(cwd: string): boolean | string {
  const step = review.jobs["dependency-review"]!.steps.find(entry => entry.id === "dependencies")!;
  const output = join(temporary("pdd-kit-review-output-"), "output");
  writeFileSync(output, "");
  const ran = spawnSync("bash", ["--noprofile", "--norc", "-e", "-o", "pipefail", "-c", step.run!], { cwd, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: cwd, GITHUB_OUTPUT: output } });
  if (ran.status !== 0) return `${ran.stdout}${ran.stderr}`;
  return /^touched=true$/m.test(readFileSync(output, "utf8"));
}

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" });

/** A repository, then a merge commit, as GitHub makes for a pull request, of a branch that changes `changed`. */
function pullRequest(changed: string[]): string {
  const repo = temporary("pdd-kit-review-");
  const write = (path: string, text: string) => { mkdirSync(join(repo, dirname(path)), { recursive: true }); writeFileSync(join(repo, path), text); };
  git(repo, "init", "-q", "-b", "main");
  for (const path of ["package.json", "packages/core/package.json", "packages/core/src/a.ts", "packages/natives/Cargo.lock", ".github/workflows/test.yml"]) write(path, "a\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "base");
  git(repo, "checkout", "-q", "-b", "change");
  for (const path of changed) write(path, "b\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "change");
  git(repo, "checkout", "-q", "main");
  git(repo, "merge", "-q", "--no-ff", "--no-edit", "change");
  return repo;
}

const linux = process.platform === "linux" ? false : "the workflows run in Linux runners' Bash";

test("the dependency review runs on a pull request only when it changes a manifest, a lockfile or a workflow, at any depth, and always reports", { skip: linux }, () => {
  assert.equal(touched(pullRequest(["packages/core/src/a.ts", "docs/guide.md"])), false);
  for (const path of ["packages/core/package.json", "package-lock.json", "packages/natives/Cargo.lock", "packages/natives/kernel/Cargo.toml", "apps/x/X.csproj", "tools/requirements-dev.txt", "uv.lock", ".github/workflows/test.yml"]) {
    assert.equal(touched(pullRequest([path])), true, path);
  }
  const steps = review.jobs["dependency-review"]!.steps;
  const action = steps.find(entry => entry.uses?.startsWith("actions/dependency-review-action@"));
  assert.equal(action?.if, "github.event_name != 'pull_request' || steps.dependencies.outputs.touched == 'true'", "a merge group always reviews");
  assert.deepEqual(Object.keys(review.on).sort(), ["merge_group", "pull_request"], "the required check's workflow runs on every pull request, with no path filter");
  assert.equal(review.on.pull_request, null);
});

test("the dependency review runs when git can't read what a pull request changed", { skip: linux }, () => {
  const repo = pullRequest(["packages/core/src/a.ts"]);
  git(repo, "replace", "--graft", "HEAD");
  assert.equal(touched(repo), true);
});

/** Whether a pull request changing `path` starts the release workflow, by its paths filter: the last pattern that matches decides. */
function startsRelease(path: string): boolean {
  let started = false;
  for (const pattern of release.on.pull_request.paths) {
    const exclude = pattern.startsWith("!");
    if (matchesGlob(path, exclude ? pattern.slice(1) : pattern)) started = !exclude;
  }
  return started;
}

test("a pull request builds the release archives when it changes what they are built from, the installers or the release test, never for a test the archives leave out", () => {
  for (const path of ["packages/setup/src/agents.ts", "packages/natives/src/lib.rs", "packages/natives/kernel/src/scope.rs", "packages/natives/Cargo.lock", "scripts/install.sh", "scripts/release-version.mjs", ".github/workflows/release.yml", ".github/scripts/check-node.mjs", "packages/core/bin/load-typescript.mjs", "tests/release-install.test.ts", "tests/support/gh-release-shim.mjs", "package-lock.json"]) {
    assert.equal(startsRelease(path), true, path);
  }
  for (const path of ["packages/setup/test/uninstall.test.ts", "packages/natives/test/addon.test.ts", "packages/natives/kernel/tests/scope.rs", "packages/setup/src/paths.test.ts", "packages/core/src/cli.ts", "docs/guide.md"]) {
    assert.equal(startsRelease(path), false, path);
  }
});
