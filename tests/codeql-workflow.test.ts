import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { temporary } from "../packages/core/test/support/hermetic.ts";

type Workflow = { jobs: { analyze: { strategy: { matrix: { include: { language: string; sources: string; changes: string }[] } }; steps: { id?: string; run?: string }[] } } };

const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", "codeql.yml"), "utf8")) as Workflow;
const languages = workflow.jobs.analyze.strategy.matrix.include;
const step = workflow.jobs.analyze.steps.find(entry => entry.id === "sources")!;

/** Whether the workflow's check step, run as GitHub runs it in `cwd` for `event`, would analyze each language; or how it failed. */
function analyzed(cwd: string, event: string): Record<string, boolean> | string {
  const out: Record<string, boolean> = {};
  for (const language of languages) {
    const output = join(temporary("pdd-kit-codeql-output-"), "output");
    writeFileSync(output, "");
    const ran = spawnSync("bash", ["--noprofile", "--norc", "-e", "-o", "pipefail", "-c", step.run!], {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "", HOME: cwd, GITHUB_OUTPUT: output, LANGUAGE: language.language, PATTERNS: language.sources, CHANGES: language.changes, EVENT: event },
    });
    if (ran.status !== 0) return `${language.language}: ${ran.stdout}${ran.stderr}`;
    out[language.language] = /^found=true$/m.test(readFileSync(output, "utf8"));
  }
  return out;
}

/** A repository holding every language's files, then a merge commit, as GitHub makes for a pull request, of a branch that changes `changed`. */
function pullRequest(changed: string[]): string {
  const repo = temporary("pdd-kit-codeql-");
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8" });
  const write = (path: string, text: string) => { mkdirSync(join(repo, dirname(path)), { recursive: true }); writeFileSync(join(repo, path), text); };
  git("init", "-q", "-b", "main");
  for (const path of [".github/workflows/test.yml", ".github/workflows/codeql.yml", "apps/a/A.cs", "packages/core/src/a.ts", "packages/natives/src/lib.rs", "packages/natives/Cargo.toml"]) write(path, "a\n");
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  git("checkout", "-q", "-b", "change");
  for (const path of changed) write(path, "b\n");
  git("add", "-A");
  git("commit", "-q", "-m", "change");
  git("checkout", "-q", "main");
  git("merge", "-q", "--no-ff", "--no-edit", "change");
  return repo;
}

const all = { actions: true, csharp: true, "javascript-typescript": true, rust: true };

test("a pull request analyzes only the languages whose files it changes, and every one when it changes this workflow; each job still passes", { skip: process.platform === "win32" ? "the workflow runs on Linux" : false }, () => {
  assert.deepEqual(analyzed(pullRequest(["packages/core/src/a.ts"]), "pull_request"), { actions: false, csharp: false, "javascript-typescript": true, rust: false });
  assert.deepEqual(analyzed(pullRequest(["packages/natives/Cargo.toml"]), "pull_request"), { actions: false, csharp: false, "javascript-typescript": false, rust: true }, "a crate's manifest is Rust's");
  assert.deepEqual(analyzed(pullRequest(["apps/b/B.csproj"]), "pull_request"), { actions: false, csharp: true, "javascript-typescript": false, rust: false });
  assert.deepEqual(analyzed(pullRequest(["docs/guide.md"]), "pull_request"), { actions: false, csharp: false, "javascript-typescript": false, rust: false });
  assert.deepEqual(analyzed(pullRequest([".github/workflows/codeql.yml"]), "pull_request"), all, "a change to how CodeQL runs analyzes every language");
});

test("a push, the merge queue, the weekly run and a manual run analyze every language with files; a language with none never analyzes", { skip: process.platform === "win32" ? "the workflow runs on Linux" : false }, () => {
  const repo = pullRequest(["docs/guide.md"]);
  for (const event of ["push", "merge_group", "schedule", "workflow_dispatch"]) assert.deepEqual(analyzed(repo, event), all, event);
  execFileSync("git", ["rm", "-q", "-r", "packages/natives"], { cwd: repo });
  assert.equal((analyzed(repo, "push") as Record<string, boolean>).rust, false);
});

test("a pull request whose change git can't read analyzes every language with files, and a folder git can't list fails the job", { skip: process.platform === "win32" ? "the workflow runs on Linux" : false }, () => {
  const repo = temporary("pdd-kit-codeql-one-");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  writeFileSync(join(repo, "a.ts"), "a\n");
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "one"], { cwd: repo });
  execFileSync("git", ["add", "-A"], { cwd: repo });
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "two"], { cwd: repo });
  execFileSync("git", ["replace", "--graft", "HEAD"], { cwd: repo });
  assert.equal((analyzed(repo, "pull_request") as Record<string, boolean>)["javascript-typescript"], true, "no first parent to compare with");
  assert.match(analyzed(temporary("pdd-kit-codeql-no-git-"), "push") as string, /git couldn't list the actions files/);
});
