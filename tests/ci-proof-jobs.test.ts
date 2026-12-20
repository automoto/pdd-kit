import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { proofBootstrap } from "../.github/scripts/run-ci-steps.ts";

import { shellLine } from "../packages/core/src/backends/knowledge.ts";
import { registry } from "../packages/core/src/backends/registry.ts";

/** A step that runs a command, and the folder it runs in when it isn't the checkout's top. */
type Run = { run: string; cwd?: string };

/** A step a proof job adds to, or puts in place of, its backend's steps, with the reason the job differs there. */
type Change = { why: string } & ({ before: string; add: Run } | { replace: string; with: Run[] });

/**
 * The proof jobs in .github/workflows/test.yml run the checkout's own bootstrap followed by the proof steps that
 * `pdd-kit tool <backend> knowledge` prints for a project, copied as they are and in their order. A change to those
 * steps changes the jobs in the same pull request. Each job may differ from its backend's steps only by the steps every
 * job runs first (`ciOnly`) and the changes listed here, each at its place, with its reason; any other difference fails,
 * and so does a listed change that is gone.
 */
const jobs: Record<string, { backend: string; changes: Change[] }> = {
  "proofs-lemmascript": {
    backend: "lemmascript",
    changes: [{
      before: "Regenerate each committed .def.lean and fail on any difference from the committed generated files",
      add: { run: "node .github/scripts/unit-sources.ts" },
      why: "every TypeScript file with a //@ clause, and every committed unit's test file with a SPOT or a refuted SPOT, has its generated file committed, since the steps below find the units by their committed generated files and would never check a file without one",
    }, {
      before: "Regenerate each committed .def.lean and fail on any difference from the committed generated files",
      add: { run: "node .github/scripts/unit-shards.ts ${{ matrix.shard }}/${{ needs.plan.outputs.lemmascript-runners }}" },
      why: "the plan's runners (36, or as few as six on a pull request that proves only some units) share the units by their measured seconds, each with every unit its part imports, by leaving the others' generated files out of this checkout's index: a speed-up, not a check",
    }, {
      before: "Regenerate each committed .def.lean and fail on any difference from the committed generated files",
      add: { run: "npm ci --ignore-scripts --no-audit --no-fund\nnode .github/scripts/unit-backends.ts" },
      why: "the backend's own refusals on each committed unit, as `pdd-kit tool backend` makes them locally, so CI blocks what the local tool refuses; a project's CI runs no pdd-kit, so the backend's own steps can't",
    }, {
      before: "Regenerate each committed .def.lean and fail on any difference from the committed generated files",
      add: { run: "git reset -q\nnode .github/scripts/unit-shards.ts ${{ matrix.shard }}/${{ needs.plan.outputs.lemmascript-runners }} --touched\necho \"units=$(git ls-files '*.def.lean' | wc -l)\" >> \"$GITHUB_OUTPUT\"" },
      why: "on a pull request, the Lean steps prove only the runner's part of the units the change touches, after the check above took every unit: a speed-up, not a check",
    }, {
      before: "Regenerate each committed .def.lean and fail on any difference from the committed generated files",
      add: { run: "node ../../../.github/scripts/mathlib-modules.ts > \"$RUNNER_TEMP/mathlib-modules\" || : > \"$RUNNER_TEMP/mathlib-modules\"\nmapfile -t modules < \"$RUNNER_TEMP/mathlib-modules\"\nfor attempt in 1 2 3; do\n  case \"$attempt\" in 1) set -- get \"${modules[@]}\" ;; 2) set -- get! \"${modules[@]}\" ;; *) set -- get! ;; esac\n  timeout --kill-after=30s 12m lake exe cache \"$@\" && exit 0\n  echo \"::warning::lake exe cache $1 failed or ran past 12 minutes (attempt $attempt of 3)\"\n  sleep $((attempt * 20))\ndone\nexit 1", cwd: ".pdd-kit/vendor/LemmaScript" },
      why: "Mathlib's prebuilt files for the pinned commit, only the modules the units need and what those import, on a runner with a unit to prove, after main's cached Lean builds are restored; a fetch that stalls stops and goes again, the last time for every file: a speed-up, not a check",
    }, {
      before: "Run the committed .github/pdd-kit/trust-gate.mjs over every committed unit, which passes only when each assumption the proofs rest on carries its TRUSTED comment and none is an escape",
      add: { run: "lake exe cache get", cwd: ".pdd-kit/vendor/LemmaScript" },
      why: "on the first runner only, Mathlib's prebuilt files for the faithful subset's evidence below, when this runner had no unit to prove: a speed-up, not a check",
    }, {
      before: "Run the committed .github/pdd-kit/trust-gate.mjs over every committed unit, which passes only when each assumption the proofs rest on carries its TRUSTED comment and none is an escape",
      add: { run: "node --test packages/core/test/lemmascript-faithful-differential.test.ts packages/core/test/lemmascript-gen-capture.test.ts" },
      why: "on the first runner only, the faithful subset's Node-against-Lean evidence, and the check that the Lean generateLean captures from the pinned lsc gen, which never writes into the project, is byte for byte what lsc gen writes; both need the pinned lsc and the built LemmaScript checkout this job sets up",
    }],
  },
  "proofs-verus": {
    backend: "verus",
    changes: [{
      replace: "For every crate with [package.metadata.verus], verify it and run the committed .github/pdd-kit/trust-gate.mjs verus with Node.js, which passes only when the crate's whole trust account holds",
      with: [
        { run: "node .github/pdd-kit/trust-gate.mjs verus --crate packages/natives/kernel" },
        { run: "cargo +1.100.0 test --locked -p pdd-kit-natives-kernel", cwd: "packages/natives" },
        { run: "npm ci --ignore-scripts --no-audit --no-fund\nnpm run build:native\nsource=\"$(node bin/pdd-kit.mjs tool verus source | sed -n 's/^.* is checked out at //p')\"\nPDD_KIT_VERUS_SOURCE=\"$source\" node --test --test-reporter=tap --test-name-pattern \"Rust lexer reads the same tokens\" packages/core/test/spec-quality.test.ts | tee \"$RUNNER_TEMP/rust-lexer.tap\"\ngrep -qx '# pass 2' \"$RUNNER_TEMP/rust-lexer.tap\"" },
      ],
      why: "PDD Kit's own test fixtures hold Verus code that must fail, so CI checks the one crate it ships proved, with the replaced step's own command, and runs that crate's tests with the Rust that Verus checked it with; with that Rust and the pinned Verus's source, mutants.ts's Rust lexer is compared with rustc's, whose two tests skip on the test job's runners, which have neither",
    }],
  },
  "proofs-tla": {
    backend: "tla",
    changes: [{
      before: "Install the pinned TLA+ tools",
      add: { run: 'echo "$JAVA_HOME_21_X64/bin" >> "$GITHUB_PATH"' },
      why: "the checkout's bootstrap uses the runner's Java 21 for TLC",
    }, {
      before: "Run TLC on every model configuration, failing on a violation, an error or a result TLC left unchecked",
      add: { run: "npm ci --ignore-scripts --no-audit --no-fund\nnode scripts/ReleaseInstall.model/crosscheck/replay.mjs" },
      why: "the installer replay checks real Bash operations and outcomes against TLC before exploring all model inputs",
    }],
  },
};

/**
 * Steps every job in test.yml runs before its own, which no backend's knowledge prints, matched by their exact name. Each
 * proof job runs each of them once, first, with the same command, in the same folder, as the test job.
 */
const ciOnly: Record<string, string> = {
  "Check Node.js against engines": "the check that the runner's Node.js meets package.json's engines.node floor, which runs first in every job",
};

type Workflow = { jobs: Record<string, { steps: { name?: string; run?: string; "working-directory"?: string }[] }> };

/** The steps a job runs: its backend's steps, as knowledge prints them, with the job's changes made at their places. */
function expected(steps: readonly { name: string; run: Run["run"] }[], changes: readonly Change[], job: string): Run[] {
  const out: Run[] = [];
  for (const step of steps) {
    for (const change of changes) if ("before" in change && change.before === step.name) out.push(change.add);
    const replaced = changes.find(change => "replace" in change && change.replace === step.name);
    if (replaced && "with" in replaced) out.push(...replaced.with);
    else out.push({ run: step.run });
  }
  for (const change of changes) {
    const anchor = "before" in change ? change.before : change.replace;
    assert.ok(steps.some(step => step.name === anchor), `${job}'s backend has no step "${anchor}" any more: change the differences this test allows`);
  }
  return out;
}

test("each proof job in test.yml runs the checkout's bootstrap then the backend's CI proof steps in order, apart from the listed changes", async () => {
  assert.deepEqual(Object.keys(proofBootstrap).sort(), registry.map(backend => backend.id).sort());
  const workflow = load(await readFile(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as Workflow;
  for (const [name, job] of Object.entries(jobs)) {
    const backend = registry.find(entry => entry.id === job.backend);
    assert.ok(backend, `no backend ${job.backend}`);
    assert.ok(workflow.jobs[name], `test.yml has no job ${name}`);
    const steps = workflow.jobs[name].steps.filter(step => step.run !== undefined);
    const shared = Object.keys(ciOnly);
    assert.deepEqual(steps.slice(0, shared.length).map(step => step.name), shared, `${name} doesn't start with the steps every job runs first: ${shared.join(", ")}`);
    for (const step of steps.slice(0, shared.length)) {
      const own = workflow.jobs.test?.steps.find(other => other.name === step.name);
      assert.equal(step.run, own?.run, `${name}'s "${step.name}" isn't the test job's command`);
      assert.equal(step["working-directory"], own?.["working-directory"], `${name}'s "${step.name}" doesn't run in the test job's folder`);
    }
    const runs: Run[] = steps.slice(shared.length).map(step => ({
      run: step.run!.replace(/\n$/, ""),
      ...step["working-directory"] === undefined ? {} : { cwd: step["working-directory"] },
    }));
    const own = [...proofBootstrap[backend.id]!, ...backend.ci.steps].map(step => ({ name: step.name, run: shellLine(step.run) }));
    assert.deepEqual(
      runs,
      expected(own, job.changes, name),
      `${name} in .github/workflows/test.yml differs from the checkout's bootstrap or ${job.backend}'s proof steps: copy each changed command into its step's run, in the same order`,
    );
  }
});

test("the lemmascript clause check job reads the plan's units' //@ clauses with the pinned lsc, beside the proof jobs, and its result reports on every run", async () => {
  type Step = { name?: string; run?: string; if?: string; env?: Record<string, string>; "working-directory"?: string };
  const workflow = load(await readFile(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as { jobs: Record<string, { name?: string; if?: string; needs?: unknown; strategy?: { matrix?: { shard?: unknown } }; steps: Step[] }> };
  const job = workflow.jobs["lemmascript-clauses"];
  assert.ok(job, "test.yml has no lemmascript-clauses job");
  // Its runners share the units the plan gives them, each named by its part, and one check passes only when all of them
  // did, or when the plan gave them none (.github/scripts/pr-legs.ts's clausePlan; every unit on every run but a pull
  // request's).
  assert.equal(job.strategy?.matrix?.shard, "${{ fromJSON(needs.plan.outputs.clause-shards) }}");
  assert.equal(job.name, "lemmascript clause check (${{ matrix.shard }}/${{ needs.plan.outputs.clause-runners }})");
  assert.equal(job.needs, "plan", "the clause check needs only the plan, nothing the proof jobs make");
  assert.equal(job.if, "needs.plan.outputs.clause-runners != '0'", "it runs whenever the plan gives it a unit");
  const result = workflow.jobs["lemmascript-clauses-result"];
  assert.equal(result?.name, "lemmascript clause check");
  assert.deepEqual(result?.needs, ["plan", "lemmascript-clauses"]);
  assert.equal(result?.if, "always()", "the clause check's result runs even when a runner fails or none ran, so it never shows as skipped");
  const verdict = result!.steps.at(-1)!;
  const passes = (plan: string, runners: string, planned: string) => spawnSync("bash", ["--norc", "--noprofile", "-e", "-c", verdict.run!], { env: { ...process.env, PLAN: plan, RUNNERS: runners, PLANNED: planned } }).status === 0;
  if (process.platform !== "win32") {
    assert.equal(passes("success", "success", "6"), true);
    assert.equal(passes("success", "skipped", "0"), true, "a pull request that reaches no unit passes with no runner");
    for (const [plan, runners, planned] of [["success", "skipped", "2"], ["success", "failure", "6"], ["success", "cancelled", "1"], ["failure", "skipped", "0"], ["success", "skipped", ""]]) {
      assert.equal(passes(plan!, runners!, planned!), false, `plan ${plan}, runners ${runners}, ${planned} planned`);
    }
  }
  const own = (name: string) => workflow.jobs.test!.steps.find(step => step.name === name);
  const step = (name: string) => job.steps.find(each => each.name === name);
  for (const name of [...Object.keys(ciOnly), "Install the pinned lemmascript npm package into pdd-kit's tools folder"]) {
    assert.equal(step(name)?.run, own(name)?.run, `the clause check's "${name}" isn't the test job's command`);
    assert.equal(step(name)?.if, own(name)?.if, `the clause check's "${name}" doesn't run when the test job's does`);
  }
  const check = job.steps.at(-1)!;
  assert.equal(check.env?.PDD_KIT_REAL_LEMMASCRIPT, "1", "the clause test skips unless PDD_KIT_REAL_LEMMASCRIPT is 1");
  assert.equal(check.env?.PDD_KIT_CLAUSE_SHARD, "${{ matrix.shard }}/${{ needs.plan.outputs.clause-runners }}", "each runner reads its own part of the units, and together they read every unit the plan gives");
  assert.equal(check.env?.PDD_KIT_CLAUSE_UNITS, "${{ needs.plan.outputs.clause-units }}", "the plan's units, or every unit when it names none");
  const pattern = /--test-name-pattern="([^"]+)" packages\/core\/test\/lemmascript-faithful\.test\.ts$/.exec(check.run ?? "");
  assert.ok(pattern, `the clause check's last step runs lemmascript-faithful.test.ts by a test name: ${check.run}`);
  // The name it runs by is the clause test's, so renaming the test can't leave the job running nothing.
  const tests = await readFile(join(import.meta.dirname, "..", "packages", "core", "test", "lemmascript-faithful.test.ts"), "utf8");
  const titles = [...tests.matchAll(/^test\("([^"]+)"/gm)].map(match => match[1]!).filter(title => title.includes(pattern[1]!));
  assert.deepEqual(titles, ["every LemmaScript unit's //@ clauses are inside the faithful subset, as the pinned lsc parses them, or wait on a listed rewrite"]);
});
