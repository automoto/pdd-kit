import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { recordingEnv } from "../packages/core/src/backends/SpecQualityJobs.model/crosscheck/coverage.mjs";
import { exitCodeOf, plannedVerdicts, runVerdict, savedRunProblem, settingsProblem, summaryLine, tlaEntry, tlcResult, verdictOf, wellFormedEntry, wholeSetting } from "../packages/core/src/backends/SpecQualityJobs.model/crosscheck/verdict.mjs";
import { runTool } from "../packages/core/src/backends/tool-cli.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const harness = join(import.meta.dirname, "..", "packages/core/src/backends/SpecQualityJobs.model", "crosscheck", "replay.mjs");

// What `pdd-kit tool tla tlc` prints first for each of TLC's outcomes on a trace spec, as packages/core/src/backends/tla/output.ts writes it.
const agrees = "COUNTEREXAMPLE: invariant TraceUnfinished is violated, by this trace:\n  1. Initial predicate: i = 0";
const agreesInitially = "COUNTEREXAMPLE: invariant TraceUnfinished is violated by an initial state, by this trace:\n  1. Initial predicate: i = 0";
const disagrees = "PASS: TLC explored all 12 distinct reachable states (20 generated, depth 4) and found no violation. This holds for the configuration's constants and constraints only.";
const otherInvariantMentioningTheEnd = "COUNTEREXAMPLE: invariant TypeOK is violated, by this trace:\n  1. Initial predicate: i = 0\n  2. TraceNext (line 3 of TraceSpecQualityJobs, near TraceUnfinished): i = 1";
const unchecked = "UNCHECKED, never proven:\n  - TLC stopped with 3 states left on its queue";
const failed = "ERROR: TLC couldn't check this: TraceUnfinished is not defined";

test("the SpecQualityJobs replay reads a trace's verdict from the outcome TLC printed first: only its end invariant violated agrees, and only a pass disagrees", () => {
  assert.deepEqual(tlcResult(agrees), { kind: "counterexample", violated: "TraceUnfinished" });
  assert.equal(verdictOf(agrees), "agrees");
  assert.equal(verdictOf(agreesInitially), "agrees");
  assert.equal(verdictOf(disagrees), "disagrees");
  assert.deepEqual(tlcResult(otherInvariantMentioningTheEnd), { kind: "counterexample", violated: "TypeOK" });
  assert.equal(verdictOf(otherInvariantMentioningTheEnd), "error", "another invariant's counterexample says nothing about the trace, though a later line names TraceUnfinished");
  assert.equal(verdictOf(unchecked), "error");
  assert.equal(verdictOf(failed), "error");
});

test("the SpecQualityJobs replay judges a trace only from a run of pdd-kit tool tla tlc that exited 0 or 1 by itself, by the outcome on its standard output's first line", () => {
  assert.deepEqual(runVerdict({ stdout: agrees, stderr: "a warning", code: 0, signal: null }), { verdict: "agrees", detail: "" }, "standard error is diagnostics, never the outcome");
  // tla tlc exits 1 for a counterexample, so a run that exited 0 or 1 is judged by the outcome on its first line.
  assert.deepEqual(runVerdict({ stdout: agrees, stderr: "", code: 1, signal: null }), { verdict: "agrees", detail: "" }, "a counterexample exits 1");
  assert.match(runVerdict({ stdout: "", stderr: "Java wasn't found", code: 1, signal: null }).detail, /^pdd-kit tool tla tlc printed no outcome first: Java wasn't found/);
  for (const code of [2, 125, 127]) assert.match(runVerdict({ stdout: agrees, stderr: "", code, signal: null }).detail, new RegExp(`^pdd-kit tool tla tlc exited ${code}: `), `exit ${code} judged nothing`);
  assert.equal(runVerdict({ stdout: agrees, stderr: "", code: null, signal: "SIGTERM" }).verdict, "error", "a stopped command judged nothing");
  assert.equal(runVerdict({ stdout: `Installing tla2tools.jar\n${agrees}`, stderr: "", code: 0, signal: null }).verdict, "error", "the outcome must be the first line");
  assert.equal(runVerdict({ stdout: "", stderr: agrees, code: 0, signal: null }).verdict, "error", "an outcome on standard error isn't the command's");
  assert.equal(exitCodeOf({ recordOnly: false, verdicts: ["agrees", "disagrees"], errors: 0 }), 0, "a disagreement is a result, not a failed run");
  assert.equal(exitCodeOf({ recordOnly: false, verdicts: ["agrees", "error"], errors: 1 }), 1);
  assert.equal(exitCodeOf({ recordOnly: false, verdicts: [], errors: 0 }), 1, "a replay that judged no trace vouches for nothing");
  assert.equal(exitCodeOf({ recordOnly: true, verdicts: [], errors: 0 }), 0);
  assert.deepEqual(plannedVerdicts(["agrees"], 3), ["agrees", "error", "error"], "a planned trace that gave no verdict is an error");
});

test("pdd-kit tool tla differential takes the replay's summary, and refuses the line a recording-only run or a replay that judged nothing prints", async t => {
  const folder = temporary("spec-quality-jobs-summary-");
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const run = async (line: string) => {
    writeFileSync(join(folder, "print.mjs"), `console.log(${JSON.stringify(line)});\n`);
    writeFileSync(join(folder, "manifest.json"), JSON.stringify({ replay: ["node", "print.mjs"] }));
    const out = join(folder, `report-${Math.random().toString(36).slice(2)}.json`);
    await runTool("tla", "differential", [folder, "--out", out, "--cases", "3"], { out: () => {}, err: () => {} }, AbortSignal.timeout(60_000));
    return JSON.parse(readFileSync(out, "utf8")) as { cases: number; edge_cases: number; disagreements: number; errors: string[] };
  };
  const replayed = await run(summaryLine({ recordOnly: false, cases: 3, edgeCases: 1, recorded: 4, verdicts: ["agrees", "agrees", "disagrees", "agrees"], errors: 0, examples: [] }));
  assert.deepEqual([replayed.cases, replayed.edge_cases, replayed.disagreements, replayed.errors], [3, 1, 1, []], "a trace TLC judged as disagreeing counts as a disagreement");
  // A trace TLC gave no verdict on is a disagreement the summary counts, and no trace TLC judged, so it isn't credited.
  const unjudged = await run(summaryLine({ recordOnly: false, cases: 3, edgeCases: 1, recorded: 4, verdicts: ["agrees", "agrees", "disagrees", "error"], errors: 1, examples: [] }));
  assert.deepEqual([unjudged.cases, unjudged.edge_cases, unjudged.disagreements], [3, 1, 2]);
  assert.ok(unjudged.errors.some(error => /judged 3 traces, not all 4/.test(error)), JSON.stringify(unjudged.errors));
  for (const line of [
    summaryLine({ recordOnly: true, cases: 3, edgeCases: 1, recorded: 4, verdicts: [], errors: 0, examples: [] }),
    summaryLine({ recordOnly: false, cases: 3, edgeCases: 1, recorded: 0, verdicts: [], errors: 0, examples: [] }),
  ]) {
    const refused = await run(line);
    assert.ok(refused.errors.some(error => /names no whole, non-negative cases, edge_cases and disagreements/.test(error)), `${line}: ${JSON.stringify(refused.errors)}`);
  }
});

test("the SpecQualityJobs replay refuses, before it runs, a worker count or case count it can't use, a missing saved file, and recording and replaying at once", () => {
  assert.deepEqual([undefined, "", "4", "0", "1", "-1", "1.5", "1e3", " 2", "9007199254740993", "x"].map(text => wholeSetting(text, 4, 1)), [4, 4, 4, undefined, 1, undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.equal(wholeSetting("0", 100, 0), 0);
  assert.notEqual(settingsProblem({ recordOnly: true, recorded: "runs.json" }), "");
  assert.equal(settingsProblem({ recordOnly: true, recorded: undefined }), "");
  const folder = temporary("spec-quality-jobs-settings-");
  try {
    writeFileSync(join(folder, "runs.json"), "{}");
    const settings: Record<string, string>[] = [
      { PDD_PARALLEL: "0" },
      { PDD_CASES: "-1" },
      { PDD_PARALLEL: "two" },
      { PDD_RECORDED: join(folder, "no-such-runs.json") },
      { PDD_RECORD_ONLY: "1", PDD_RECORDED: join(folder, "runs.json") },
    ];
    for (const env of settings) {
      const run = spawnSync(process.execPath, [harness], { env: { ...process.env, ...env }, encoding: "utf8", timeout: 60_000 });
      assert.equal(run.status, 2, `${JSON.stringify(env)}: ${run.stderr}`);
      assert.match(run.stderr, /nothing ran/, JSON.stringify(env));
      assert.equal(run.stdout, "", JSON.stringify(env));
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  assert.deepEqual(recordingEnv({ PATH: "/bin", PDD_RECORDED: "runs.json", PDD_SAVE: "saved.json", PDD_SEED: "7" }, "/coverage"), { PATH: "/bin", PDD_SEED: "7", PDD_RECORD_ONLY: "1", NODE_V8_COVERAGE: "/coverage" }, "coverage records afresh, whatever saved runs the caller names");
});

test("a saved run is replayed only with log entries of the shapes TraceSpecQualityJobs.tla reads, ending once with the run's end, and the script's constants", () => {
  const constants = { W: 2, N: 3, Planned: 3, Iterating: false, Budgeted: false, Cached: [] };
  const expected = { N: 3, Planned: 3, Iterating: false, Budgeted: false, jobs: 2 };
  const log = [
    { k: "start", w: 1, p: 0, late: false },
    { k: "cancel", late: false },
    { k: "report", positions: [0, 1, 2], outcomes: ["killed", "killed", "survived"], stopped: "none", jobs: 2, late: false },
  ];
  assert.equal(savedRunProblem({ constants, log }, expected), "");
  assert.equal(tlaEntry(log[2]!), '[k |-> "report", positions |-> <<0, 1, 2>>, outcomes |-> <<"killed", "killed", "survived">>, stopped |-> "none", jobs |-> 2, late |-> FALSE]');
  assert.match(savedRunProblem({ constants, log: [] }, expected), /doesn't end/);
  assert.match(savedRunProblem({ constants, log: log.slice(0, 2) }, expected), /doesn't end/);
  assert.match(savedRunProblem({ constants, log: [...log, { k: "failed", late: false }] }, expected), /once/);
  assert.match(savedRunProblem({ constants, log: [{ k: "start", w: 1, p: 0, late: false, extra: 1 }, log[2]] }, expected), /can't read/);
  assert.match(savedRunProblem({ constants, log: [{ k: "start", w: 0, p: 0, late: false }, log[2]] }, expected), /can't read/);
  assert.match(savedRunProblem({ constants: { ...constants, Iterating: true }, log }, expected), /Iterating isn't the script's/);
  assert.match(savedRunProblem({ constants: { ...constants, Cached: [{ position: 3, outcome: "killed" }] }, log }, expected), /constants/);
  assert.match(savedRunProblem(undefined, expected), /no log/);
  assert.match(savedRunProblem({ constants: { ...constants, W: 3 }, log }, expected), /workers/, "the workers come from the script's jobs, never from the saved run");
  assert.match(savedRunProblem({ constants: { ...constants, Cached: [{ position: 0, outcome: "killed" }] }, log }, expected), /full run/, "a full run never reads the cache");
  const iterating = { ...expected, Iterating: true, jobs: 4 };
  const reused = [{ position: 0, outcome: "killed" }, { position: 2, outcome: "survived" }];
  assert.equal(savedRunProblem({ constants: { ...constants, Iterating: true, W: 1, Cached: reused }, log }, iterating), "", "4 jobs with 1 of 3 mutants left run one worker");
  assert.match(savedRunProblem({ constants: { ...constants, Iterating: true, W: 1, Cached: [reused[0], reused[0]] }, log }, iterating), /two cached outcomes for one position/);
  assert.equal(wellFormedEntry({ k: "toString" }), false, "an inherited name isn't a kind of entry");
  assert.equal(wellFormedEntry({ k: "constructor", late: false }), false);
  assert.equal(wellFormedEntry({ k: "rerun", w: 1, p: 2, late: true }), true);
  assert.equal(wellFormedEntry({ k: "report", positions: [0], outcomes: ["passed"], stopped: "none", jobs: 1, late: false }), false);
  assert.throws(() => tlaEntry({ k: "end" }), /can't read/);
});
