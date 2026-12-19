import { pinnedTools, temporary } from "../../../../test/support/hermetic.ts";
import "../../../../test/support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { mock } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { parseTlcOutput } from "../../../backends/tla/output.ts";
import { javaRuntimePin, tlaJar } from "../../../backends/tla/pins.ts";
import { runTlc } from "../../../backends/tla/tlc.ts";
import { execProgramSync, resolveProgram } from "../../../program-launch.ts";
import { issueReceipt, readReceipt, worktreeState } from "../../receipts.ts";

const cases = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(cases) && cases >= 0);
const call = (key, exitCode, at, before = "current", now = exitCode === 0 ? "current" : "") => ({ key, exitCode, at, before, now });
const edges = [
  [true, call(1, 1, 1), call(2, 1, 2)],
  [true, call(1, 0, 1), call(1, 1, 2)],
  [false, call(1, 1, 2), call(1, 0, 1)],
  [false, call(1, 1, 2), call(1, 0, 2)],
  [false, call(1, 1, 1), call(1, 0, 2)],
  [false, call(1, 1, 2), call(2, 0, 1)],
  [true, call(1, 0, 1, "other"), call(2, 0, 2, "")],
  [true, call(1, 1, 1, "omitted"), call(2, 0, 2, "omitted")],
  [false, call(1, 0, 1, "", ""), call(2, 0, 2, "omitted", "")],
  [false, call(1, 0, 1, "current", ""), call(2, 1, 2, "")],
];
const generated = Array.from({ length: cases }, (_, i) => {
  const bytes = createHash("sha256").update(`${process.env.PDD_SEED ?? "1"}:${i}`).digest();
  const draw = b => call(1 + (b & 1), (b >> 1) & 1, 1 + ((b >> 2) & 1), ["current", "other", "", "omitted"][(b >> 3) & 3]);
  return [Boolean(bytes[0] & 1), draw(bytes[1]), draw(bytes[2])];
});

const deadline = setTimeout(() => { throw Error("Receipt recording exceeded 120 seconds"); }, 120_000);
const root = temporary("receipts-project-");
const git = resolveProgram("git");
assert.ok(git);
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
execProgramSync(git, ["init", "-q", root], { env: gitEnv });
const previous = await worktreeState(root);
const files = [["a.rs", "helper.rs"], ["b.rs"], ["c.rs"]];
for (const path of files.flat()) await writeFile(join(root, path), "fn f() {}\n");
const fingerprint = await worktreeState(root);
assert.ok(previous && fingerprint && previous !== fingerprint);
const beforeValues = { current: fingerprint, other: previous, "": "", omitted: undefined };
const noGit = temporary("receipts-unreadable-");
assert.equal(await worktreeState(noGit), undefined);
const receipts = project => join(project, ".pdd-kit", "state", "receipts");
for (const project of [root, noGit]) await mkdir(receipts(project), { recursive: true });
const path = project => join(receipts(project), "verus-trust.json");

function issue(project, { key, exitCode, at, before }, reverse = false) {
  const targets = files[key - 1].map(path => ({ path, folder: false }));
  if (reverse) {
    targets.reverse();
    targets.push(targets[0]);
  }
  mock.timers.setTime(at * 1000);
  return issueReceipt(project, "verus", "trust", exitCode, targets, undefined, beforeValues[before]);
}

async function observe(project) {
  const { runs } = await readReceipt(project, "verus", "trust");
  assert.equal(runs.length, files.length);
  const disk = [];
  for (const run of runs) {
    assert.ok(run.targets.every(t => !t.folder));
    const paths = [...new Set(run.targets.map(t => t.path))].sort();
    const index = files.findIndex(set => isDeepStrictEqual(set, paths));
    assert.ok(index >= 0 && disk[index] === undefined);
    if (run.worktree !== undefined) assert.equal(run.worktree, fingerprint);
    disk[index] = { exitCode: run.exitCode, at: Date.parse(run.at) / 1000, proof: run.worktree !== undefined };
  }
  return disk;
}

async function record(overlap, first, second) {
  const project = [first, second].some(c => c.exitCode === 0 && !c.now) ? noGit : root;
  await writeFile(path(project), seed);
  const turns = [];
  async function invoke(i, input) {
    turns.push(i);
    const reply = await issue(project, input, i === 2);
    turns.push(i, i, i, i, i);
    return reply;
  }
  const replies = overlap ? await Promise.all([invoke(1, first), invoke(2, second)])
    : [await invoke(1, first), await invoke(2, second)];
  return { calls: [first, second], turns, replies, disk: await observe(project) };
}

const traces = [];
const lockClock = Date.now;
mock.timers.enable({ apis: ["Date"], now: 0 });
mock.method(Date, "now", lockClock);
for (const key of [1, 2, 3]) assert.ok(await issue(root, call(key, 0, 0)));
const initial = await observe(root);
const seed = await readFile(path(root));
for (const scenario of [...edges, ...generated]) traces.push(await record(...scenario));
mock.reset();
clearTimeout(deadline);

function tla(value) {
  if (Array.isArray(value)) return `<<${value.map(tla).join(", ")}>>`;
  if (typeof value === "object") return `[${Object.entries(value).map(([k, v]) => `${k} |-> ${tla(v)}`).join(", ")}]`;
  return typeof value === "string" ? JSON.stringify(value) : String(value).toUpperCase();
}
const cwd = temporary("receipts-tlc-");
await copyFile(join(import.meta.dirname, "../ReceiptUpdates.tla"), join(cwd, "ReceiptUpdates.tla"));
await copyFile(join(import.meta.dirname, "TraceReceiptUpdates.tla"), join(cwd, "TraceReceiptUpdates.tla"));
const configText = "INIT Start\nNEXT Advance\nINVARIANT TraceAgrees\nCHECK_DEADLOCK TRUE\n";
await writeFile(join(cwd, "TraceReceiptUpdates.cfg"), configText);
await writeFile(join(cwd, "Recorded.tla"), `---- MODULE Recorded ----\nInitialDisk == ${tla(initial)}\nTraces == <<\n${traces.map(tla).join(",\n")}\n>>\n====\n`);
const bin = join(pinnedTools, javaRuntimePin.tool, javaRuntimePin.version, "bin");
const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` };
const run = await runTlc("TraceReceiptUpdates.tla", { cwd, signal: new AbortController().signal, env, jar: tlaJar(pinnedTools), timeoutMs: 60_000 });
const outcome = parseTlcOutput(run.output, { exitCode: run.exitCode, timedOut: run.timedOut, configText });
if (outcome.kind !== "pass") {
  console.error(run.output);
  if (outcome.kind !== "counterexample") process.exit(125);
  const index = Number(outcome.steps.at(-1)?.variables.trace);
  console.error(`Recorded trace ${index}: ${JSON.stringify(traces[index - 1])}`);
  process.exit(1);
}
assert.equal(outcome.distinct, traces.length * 13, "TLC must visit the initial state and twelve steps of every pair");
console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: traces.length, examples: [] }));
