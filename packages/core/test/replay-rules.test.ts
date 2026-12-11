import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { disagreementCount, disagreementsFrom, replayPasses, traceVerdict } from "../src/backends/tla/replay-rules.ts";
import { exitCodeOf, plannedVerdicts, runVerdict, savedRunProblem, settingsProblem, summaryLine, tlaEvent, tlcResult, verdictOf, wellFormedEvent, wholeSetting } from "../../../models/tla/McpRoots/crosscheck/verdict.mjs";
import { disagreementsOf, runVerdict as setupRunVerdict, tlcResult as setupTlcResult } from "../../../models/tla/SetupProtocol/crosscheck/verdict.mjs";
import { runTool } from "../src/backends/tool-cli.ts";
import { temporary } from "./support/hermetic.ts";
import { seeded } from "./support/seeded.ts";

// The proofs of replay-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules
// only compare whole strings for equality and count array elements, never a length or a position in a string, so the
// two readings agree on every well-formed string. Lean has no character for a lone surrogate; for strings with one,
// these tests run each contract as Node reads it, restated in JavaScript.

const words = ["", "pass", "counterexample", "unchecked", "error", "agrees", "disagrees", "TraceUnfinished", "TypeOK", "\u{1F600}", "\uD83D", "\uDE00", "pass\uD83D", "\uDE00\uD83D", "Trace\u{1F600}"];

test("each verdict keeps its contract in Node on any outcome, invariant and trace-end name, astral characters and lone surrogates included", () => {
  for (const kind of words) {
    for (const violated of words) {
      for (const traceEnd of words) {
        const verdict = traceVerdict(kind, violated, traceEnd);
        const where = JSON.stringify([kind, violated, traceEnd]);
        assert.equal(verdict === "agrees", kind === "counterexample" && traceEnd !== "" && violated === traceEnd, where);
        assert.equal(verdict === "disagrees", kind === "pass", where);
        assert.ok(["agrees", "disagrees", "error"].includes(verdict), where);
      }
    }
  }
});

test("the replay's count and pass keep their contracts in Node on verdict lists of any strings", () => {
  const next = seeded(7);
  for (let n = 0; n < 2000; n++) {
    const verdicts = Array.from({ length: next(7) }, () => words[next(words.length)]!);
    const where = JSON.stringify(verdicts);
    assert.equal(disagreementCount(verdicts), disagreementsFrom(verdicts, 0), where);
    assert.equal(disagreementCount(verdicts), verdicts.filter(verdict => verdict !== "agrees").length, where);
    assert.equal(replayPasses(verdicts), verdicts.length > 0 && verdicts.every(verdict => verdict === "agrees"), where);
  }
  assert.equal(disagreementCount(Array.from({ length: 1_000_000 }, () => "error")), 1_000_000, "a long replay needs no stack");
});

/** The McpRoots harness's verdict before it called traceVerdict, from what `pdd-kit tool tla tlc` printed. */
function previousVerdict(output: string): string {
  if (/^COUNTEREXAMPLE/m.test(output) && /TraceUnfinished/.test(output)) return "agrees";
  if (/^PASS/m.test(output)) return "disagrees";
  return "error";
}

const fixtures = join(import.meta.dirname, "fixtures", "tla-replay");
// Each fixture with the outcome, the violated invariant, the verdict, and the verdict of the reading it replaced.
const cases: [string, string, string, string, string][] = [
  ["agrees", "counterexample", "TraceUnfinished", "agrees", "agrees"],
  ["agrees-initial", "counterexample", "TraceUnfinished", "agrees", "agrees"],
  ["disagrees", "pass", "", "disagrees", "disagrees"],
  ["other-invariant", "counterexample", "Small", "error", "error"],
  // The stricter rule: the old reading took any counterexample whose output named TraceUnfinished anywhere, here a module's name.
  ["other-invariant-mentions", "counterexample", "Small", "error", "agrees"],
  ["error", "error", "", "error", "error"],
  ["unchecked", "unchecked", "", "error", "error"],
];

test("the McpRoots harness reads each outcome TLC printed for a trace spec as traceVerdict decides it, as before except for another invariant's counterexample", () => {
  for (const [name, kind, violated, verdict, previous] of cases) {
    const output = readFileSync(join(fixtures, `${name}.txt`), "utf8");
    assert.deepEqual(tlcResult(output), { kind, violated }, name);
    assert.equal(verdictOf(output), verdict, name);
    assert.equal(verdictOf(output), traceVerdict(kind, violated, "TraceUnfinished"), name);
    assert.equal(previousVerdict(output), previous, name);
  }
});

test("the McpRoots harness judges a trace only from a run of pdd-kit tool tla tlc that exited 0 or 1 by itself, by the outcome on its first line, and fails when any trace ended in an error", () => {
  const agrees = readFileSync(join(fixtures, "agrees.txt"), "utf8");
  assert.deepEqual(runVerdict({ stdout: agrees, stderr: "a warning", code: 0, signal: null }), { verdict: "agrees", detail: "" }, "standard error is diagnostics, never the outcome");
  // tla tlc exits 1 for a counterexample, so a run that exited 0 or 1 is judged by the outcome on its first line.
  assert.deepEqual(runVerdict({ stdout: agrees, stderr: "", code: 1, signal: null }), { verdict: "agrees", detail: "" }, "a counterexample exits 1");
  assert.match(runVerdict({ stdout: "", stderr: "Java wasn't found", code: 1, signal: null }).detail, /^pdd-kit tool tla tlc printed no outcome first: Java wasn't found/);
  for (const code of [2, 125, 127]) assert.match(runVerdict({ stdout: agrees, stderr: "", code, signal: null }).detail, new RegExp(`^pdd-kit tool tla tlc exited ${code}: `), `exit ${code} judged nothing`);
  assert.equal(runVerdict({ stdout: agrees, stderr: "", code: null, signal: "SIGTERM" }).verdict, "error", "a stopped command judged nothing");
  assert.equal(runVerdict({ stdout: `Installing tla2tools.jar\n${agrees}`, stderr: "", code: 0, signal: null }).verdict, "error", "the outcome must be the first line");
  assert.equal(runVerdict({ stdout: "", stderr: "COUNTEREXAMPLE: invariant TraceUnfinished is violated, by this trace:", code: 0, signal: null }).verdict, "error", "an outcome on standard error isn't the command's");
  assert.equal(exitCodeOf({ recordOnly: false, verdicts: ["agrees", "disagrees"], errors: 0 }), 0, "a disagreement is a result, not a failed run");
  assert.equal(exitCodeOf({ recordOnly: false, verdicts: ["agrees", "error"], errors: 1 }), 1);
  assert.equal(exitCodeOf({ recordOnly: true, verdicts: [], errors: 0 }), 0);
  assert.equal(exitCodeOf({ recordOnly: true, verdicts: ["error"], errors: 1 }), 1);
});

test("pdd-kit tool tla differential takes the harness's replay summary, and refuses the line a recording-only run prints", async t => {
  const harness = temporary("pdd-kit-replay-summary-");
  t.after(() => rmSync(harness, { recursive: true, force: true }));
  const run = async (line: string) => {
    writeFileSync(join(harness, "print.mjs"), `console.log(${JSON.stringify(line)});\n`);
    writeFileSync(join(harness, "manifest.json"), JSON.stringify({ replay: ["node", "print.mjs"] }));
    const out = join(harness, `report-${Math.random().toString(36).slice(2)}.json`);
    await runTool("tla", "differential", [harness, "--out", out, "--cases", "3"], { out: () => {}, err: () => {} }, AbortSignal.timeout(60_000));
    return JSON.parse(readFileSync(out, "utf8")) as { cases: number; disagreements: number; errors: string[] };
  };
  const replayed = await run(summaryLine({ recordOnly: false, cases: 3, edgeCases: 1, recorded: 4, verdicts: ["agrees", "agrees", "agrees", "agrees"], errors: 0, examples: [] }));
  assert.deepEqual([replayed.cases, replayed.disagreements, replayed.errors], [3, 0, []]);
  // A trace TLC gave no verdict on is a disagreement the summary counts, and no trace TLC judged, so it isn't credited.
  const unjudged = await run(summaryLine({ recordOnly: false, cases: 3, edgeCases: 1, recorded: 4, verdicts: ["agrees", "disagrees", "agrees", "error"], errors: 1, examples: [] }));
  assert.deepEqual([unjudged.cases, unjudged.disagreements], [3, 2]);
  assert.ok(unjudged.errors.some(error => /judged 3 traces, not all 4/.test(error)), JSON.stringify(unjudged.errors));
  for (const line of [summaryLine({ recordOnly: true, cases: 3, edgeCases: 1, recorded: 4, verdicts: [], errors: 0, examples: [] }), summaryLine({ recordOnly: false, cases: 3, edgeCases: 1, recorded: 0, verdicts: [], errors: 0, examples: [] })]) {
    const refused = await run(line);
    assert.ok(refused.errors.some(error => /names no whole, non-negative cases, edge_cases and disagreements/.test(error)), `${line}: ${JSON.stringify(refused.errors)}`);
  }
});

test("the McpRoots harness counts a planned trace that gave no verdict as an error, and refuses before it runs a worker count, a case count or a recorded-runs file it can't use", () => {
  assert.deepEqual(plannedVerdicts(["agrees"], 3), ["agrees", "error", "error"]);
  assert.deepEqual(plannedVerdicts(["agrees", "disagrees"], 2), ["agrees", "disagrees"]);
  assert.deepEqual(plannedVerdicts([], 0), []);
  assert.equal(exitCodeOf({ recordOnly: false, verdicts: [], errors: 0 }), 1, "a replay that judged no trace vouches for nothing");
  assert.deepEqual([undefined, "", "6", "0", "1", "-1", "1.5", "1e3", " 2", "9007199254740993", "x"].map(text => wholeSetting(text, 6, 1)), [6, 6, 6, undefined, 1, undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.equal(wholeSetting("0", 100, 0), 0);
  const harness = join(import.meta.dirname, "..", "..", "..", "models", "tla", "McpRoots", "crosscheck", "replay.mjs");
  const refuse = (env: Record<string, string>) => spawnSync(process.execPath, [harness], { env: { ...process.env, ...env }, encoding: "utf8", timeout: 60_000 });
  const settings: Record<string, string>[] = [{ PDD_PARALLEL: "0" }, { PDD_CASES: "-1" }, { PDD_PARALLEL: "two" }, { PDD_RECORDED: join(import.meta.dirname, "no-such-recorded-runs.json") }];
  for (const env of settings) {
    const run = refuse(env);
    assert.equal(run.status, 2, `${JSON.stringify(env)}: ${run.stderr}`);
    assert.match(run.stderr, /nothing ran/, JSON.stringify(env));
    assert.equal(run.stdout, "", JSON.stringify(env));
  }
});

test("a saved run is replayed only when it has the shape of a whole run of its scenario: its server exited 0, the client's events match the scenario's field by field, and it ends", () => {
  const script = { roots: true, steps: [{ k: "call", valid: true, t: "f1" }, { k: "answer", r: 1, folders: ["f1"] }, { k: "cancel", c: "c1" }, { k: "close" }] };
  const log = [{ k: "init", roots: true }, { k: "request", r: 1 }, { k: "call", c: "c1", valid: true, t: "f1", pk: "inside" }, { k: "answer", r: 1, folders: ["f1"] }, { k: "close" }, { k: "response", c: "c1", kind: "ok" }, { k: "end" }];
  const whole = JSON.parse(JSON.stringify({ log, code: 0, calls: 1, requests: 1 }));
  assert.equal(savedRunProblem(whole, script), "");
  const reordered = { ...whole, log: [{ roots: true, k: "init" }, ...whole.log.slice(1, 2), { pk: "inside", t: "f1", valid: true, c: "c1", k: "call" }, ...whole.log.slice(3)] };
  assert.equal(savedRunProblem(reordered, script), "", "the same values with their members in another order are the same events");
  assert.match(savedRunProblem({ ...whole, log: [] }, script), /end/, "an empty log");
  assert.match(savedRunProblem({ ...whole, log: log.slice(0, 4) }, script), /end/, "a log cut short");
  assert.match(savedRunProblem({ ...whole, log: [{ k: "init", roots: true }, { k: "close" }, { k: "end" }] }, script), /client's events/, "a log without the scenario's call");
  assert.match(savedRunProblem({ ...whole, log: [{ k: "init", roots: false }, ...log.slice(1)] }, script), /client's events/, "another scenario's opening");
  assert.match(savedRunProblem({ ...whole, code: 1 }, script), /exit 0/);
  assert.match(savedRunProblem({ log, code: 0 }, script), /count/);
  assert.match(savedRunProblem(undefined, script), /no log/);
  assert.equal(settingsProblem({ recordOnly: true, recorded: undefined }), "");
  assert.equal(settingsProblem({ recordOnly: false, recorded: "saved.json" }), "");
  assert.match(settingsProblem({ recordOnly: true, recorded: "saved.json" }), /can't be set together/);
});

test("with an actual saved recording, McpRoots' harness refuses to record and replay at once, refuses a saved run with no events, and its coverage records afresh", { timeout: 600_000 }, () => {
  const crosscheck = join(import.meta.dirname, "..", "..", "..", "models", "tla", "McpRoots", "crosscheck");
  const folder = temporary("pdd-kit-replay-saved-");
  const saved = join(folder, "saved.json");
  const node = (script: string, env: Record<string, string>) => spawnSync(process.execPath, [join(crosscheck, script)], { cwd: crosscheck, env: { ...process.env, PDD_CASES: "0", PDD_PARALLEL: "4", ...env }, encoding: "utf8", timeout: 300_000 });
  try {
    const recorded = node("replay.mjs", { PDD_RECORD_ONLY: "1", PDD_SAVE: saved });
    assert.equal(recorded.status, 0, recorded.stderr);
    const runs = JSON.parse(readFileSync(saved, "utf8")) as Record<string, { log: unknown[] }>;
    assert.ok(Object.keys(runs).length > 0 && Object.values(runs).every(run => run.log.length > 2), "the recording saved a run of each trace, with its events");

    const both = node("replay.mjs", { PDD_RECORD_ONLY: "1", PDD_RECORDED: saved });
    assert.equal(both.status, 2, both.stderr);
    assert.match(both.stderr, /can't be set together: nothing ran/);
    assert.equal(both.stdout, "");

    const hollow = join(folder, "hollow.json");
    writeFileSync(hollow, JSON.stringify(Object.fromEntries(Object.keys(runs).map(name => [name, { log: [], code: 0, calls: 0, requests: 0 }]))));
    const replayed = node("replay.mjs", { PDD_RECORDED: hollow });
    assert.equal(replayed.status, 1, replayed.stdout);
    const summary = JSON.parse(replayed.stdout.trim().split("\n").at(-1)!) as { disagreements: number };
    assert.equal(summary.disagreements, Object.keys(runs).length, "every saved run with no events is an error, never judged");

    const coverage = node("coverage.mjs", { PDD_RECORDED: saved });
    assert.equal(coverage.status, 0, coverage.stderr);
    const percent = Number(/([0-9.]+)%\s*$/.exec(coverage.stdout)?.[1]);
    assert.ok(percent > 0, `coverage ran the server afresh, not the saved runs: ${coverage.stdout}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the McpRoots harness writes a trace for TLC only from events of the fixed shape TraceMcpRoots.tla reads, each field written explicitly", () => {
  const events: [Record<string, unknown>, string][] = [
    [{ k: "init", roots: true }, '[k |-> "init", roots |-> TRUE]'],
    [{ k: "notify" }, '[k |-> "notify"]'],
    [{ k: "call", c: "c1", valid: false, t: "out", pk: "outside" }, '[k |-> "call", c |-> "c1", valid |-> FALSE, t |-> "out", pk |-> "outside"]'],
    [{ k: "cancel", c: "c2" }, '[k |-> "cancel", c |-> "c2"]'],
    [{ k: "answer", r: 2, folders: ["f1", "f2"] }, '[k |-> "answer", r |-> 2, folders |-> {"f1", "f2"}]'],
    [{ k: "error", r: 1 }, '[k |-> "error", r |-> 1]'],
    [{ k: "request", r: 3 }, '[k |-> "request", r |-> 3]'],
    [{ k: "response", c: "c1", kind: "noFolder" }, '[k |-> "response", c |-> "c1", kind |-> "noFolder"]'],
    [{ k: "close" }, '[k |-> "close"]'],
    [{ k: "end" }, '[k |-> "end"]'],
  ];
  for (const [event, text] of events) {
    assert.ok(wellFormedEvent(event), JSON.stringify(event));
    assert.equal(tlaEvent(event as { k: string }), text);
  }
  const malformed: unknown[] = [
    null, [], "end", { k: "start" }, { k: "end", extra: 1 }, { k: "init" }, { k: "init", roots: "TRUE" },
    { k: "call", c: "c1", valid: true, t: "f3", pk: "inside" }, { k: "call", c: 'c1"] \\/ TRUE', valid: true, t: "f1", pk: "inside" },
    { k: "call", c: "c0", valid: true, t: "f1", pk: "inside" }, { k: "request", r: 0 }, { k: "request", r: "1 /\\ FALSE" }, { k: "request", r: 1.5 },
    { k: "answer", r: 1, folders: ["f1", "f1"] }, { k: "answer", r: 1, folders: ["out"] }, { k: "response", c: "c1", kind: "PASS" },
  ];
  for (const event of malformed) assert.equal(wellFormedEvent(event), false, JSON.stringify(event));
  const script = { roots: false, steps: [] };
  const run = { log: [{ k: "init", roots: false }, { k: "close" }, { k: "end" }], code: 0, calls: 0, requests: -1 };
  assert.equal(savedRunProblem(run, script), "");
  assert.match(savedRunProblem({ ...run, log: [{ k: "init", roots: false }, { k: "request", r: "1 /\\ FALSE" }, { k: "close" }, { k: "end" }] }, script), /can't read/);
  assert.match(savedRunProblem({ ...run, log: [{ k: "init", roots: false }, { k: "close", by: "x" }, { k: "end" }] }, script), /can't read/);
});

test("pdd-kit tool tla differential credits a replay summary only when it says TLC judged every trace: replayed must be a whole number equal to cases plus edge_cases", async t => {
  const harness = temporary("pdd-kit-replay-complete-");
  t.after(() => rmSync(harness, { recursive: true, force: true }));
  const run = async (summary: Record<string, unknown>) => {
    writeFileSync(join(harness, "print.mjs"), `console.log(${JSON.stringify(JSON.stringify(summary))});\n`);
    writeFileSync(join(harness, "manifest.json"), JSON.stringify({ replay: ["node", "print.mjs"] }));
    const out = join(harness, `report-${Math.random().toString(36).slice(2)}.json`);
    await runTool("tla", "differential", [harness, "--out", out, "--cases", "3"], { out: () => {}, err: () => {} }, AbortSignal.timeout(60_000));
    return JSON.parse(readFileSync(out, "utf8")) as { errors: string[] };
  };
  const whole = { cases: 3, edge_cases: 1, disagreements: 0, examples: [] };
  assert.deepEqual((await run({ ...whole, replayed: 4 })).errors, [], "a summary whose replayed covers every case and edge case is credited");
  for (const replayed of [undefined, 3, 0, 5, -1, 3.5, "4"]) {
    const summary = replayed === undefined ? whole : { ...whole, replayed };
    const { errors } = await run(summary);
    assert.ok(errors.some(error => /replayed/.test(error)), `${JSON.stringify(summary)} was credited: ${JSON.stringify(errors)}`);
  }
});

test("the SetupProtocol harness judges each trace TLC ran as traceVerdict decides it, so another invariant's counterexample is an error", () => {
  for (const [name, kind, violated, verdict] of cases) {
    const stdout = readFileSync(join(fixtures, `${name}.txt`), "utf8");
    assert.deepEqual(setupTlcResult(stdout), { kind, violated }, name);
    assert.equal(setupRunVerdict({ stdout, stderr: "", code: 0, signal: null }).verdict, verdict, name);
  }
});

test("the SetupProtocol harness judges a run that exited 0 or 1 by the outcome on its first line, nothing from any other exit, a signal or another first line, and counts every planned trace that didn't agree", () => {
  const agrees = readFileSync(join(fixtures, "agrees.txt"), "utf8");
  const disagrees = readFileSync(join(fixtures, "disagrees.txt"), "utf8");
  for (const code of [0, 1]) {
    assert.equal(setupRunVerdict({ stdout: agrees, stderr: "", code, signal: null }).verdict, "agrees", `exit ${code}`);
    assert.equal(setupRunVerdict({ stdout: disagrees, stderr: "", code, signal: null }).verdict, "disagrees", `exit ${code}`);
  }
  for (const code of [2, 125, null]) assert.equal(setupRunVerdict({ stdout: agrees, stderr: "", code, signal: null }).verdict, "error", `exit ${code}`);
  assert.match(setupRunVerdict({ stdout: "", stderr: "Java wasn't found", code: 125, signal: null }).detail, /exited 125: Java wasn't found/);
  assert.match(setupRunVerdict({ stdout: "Installing tla2tools.jar", stderr: "", code: 1, signal: null }).detail, /printed no outcome first: Installing tla2tools.jar/);
  assert.equal(setupRunVerdict({ stdout: agrees, stderr: "", code: null, signal: "SIGTERM" }).verdict, "error");
  assert.equal(setupRunVerdict({ stdout: `Installing tla2tools.jar\n${agrees}`, stderr: "", code: 0, signal: null }).verdict, "error");
  assert.deepEqual(setupRunVerdict({ stdout: agrees, stderr: "a warning", code: 0, signal: null }), { verdict: "agrees", detail: "" });
  assert.equal(disagreementsOf(["a", "b", "c", "d"], new Map([["a", "agrees"], ["b", "disagrees"], ["c", "error"]])), 3, "one disagreed, one ended in an error and one never ran");
});
