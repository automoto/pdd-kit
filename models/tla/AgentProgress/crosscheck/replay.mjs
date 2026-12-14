import { pinnedTools, temporary } from "../../../../packages/core/test/support/hermetic.ts";
import "../../../../packages/core/test/support/setup.ts";
import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { tlaJar } from "../../../../packages/core/src/backends/tla/pins.ts";
import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { runAgentProgress } from "../../../../packages/core/src/progress/agent-cli.ts";

const here = import.meta.dirname;
const scratch = temporary("agent-replay-");
const seed = process.env.PDD_SEED ?? "639";
const cases = Number(process.env.PDD_CASES ?? 10);
assert(Number.isSafeInteger(cases) && cases >= 0);
Object.assign(process.env, { NO_COLOR: "1", LANG: "en_US.UTF-8", TERM: "xterm" });
delete process.env.COLUMNS;

const lines = new Map([
  ["original", "original"],
  ["⊢ PDD · No verification in progress", "idle"],
  ["⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them", "writingBar"],
  ["⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Checking the contracts · Next: reviewers check them", "checkingBar"],
  ["⊢ PDD refunds 19% · Writing and checking the contracts · Next: reviewers check them", "writing"],
  ["⊢ PDD refunds 19% · Checking the contracts · Next: reviewers check them", "checking"],
  ["⊢ PDD · quick check · blue", "blue"],
  ["⊢ PDD · quick check · green", "green"],
  ["⊢ PDD · The progress record can't be read: run pdd-kit tool progress show for why", "warning"],
]);
function line(text) {
  assert(lines.has(text), `Unexpected line: ${JSON.stringify(text)}`);
  return lines.get(text);
}
function decode(kind, text) {
  if (text === "") return [];
  assert(text.endsWith("\n"));
  if (kind === "status-line") return text.slice(0, -1).split("\n").map(line);
  if (text === "{}\n") return ["{}"];
  const value = JSON.parse(text);
  if (value.type === "progress") {
    assert.equal(text, `${JSON.stringify({ type: "progress", message: value.message })}\n`);
    return ["progress", line(value.message)];
  }
  assert.equal(text, `${JSON.stringify({ systemMessage: value.systemMessage })}\n`);
  return ["systemMessage", line(value.systemMessage)];
}

const names = ["gemini", "copilot"].flatMap(agent => ["043a718774c572bd", "e3b98a4da31a127d"].map(hash => `${agent}-${hash}`));
async function observe(folder) {
  const entries = await readdir(folder).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  assert(entries.every(name => names.includes(name)));
  return Promise.all(names.map(async name => entries.includes(name) ? line(await readFile(join(folder, name), "utf8")) : ""));
}

function fixture(record) {
  const second = ["link2", "quick2", "green"].includes(record);
  const at = second ? "2026-12-12T10:01:00Z" : "2026-12-12T10:00:00Z";
  const marker = second ? "pk00000002" : "pk00000001";
  const chat = record === "legacy" ? undefined : { at, marker, sessions: [] };
  if (["quick1", "quick2", "green"].includes(record)) {
    const quick = { step: "quick.checking", note: record === "green" ? "green" : "blue", at, chat };
    return { version: 1, setup: [], plans: [], active: { kind: "quick" }, quick };
  }
  const step = record === "check" ? "plan.check" : "plan.spec";
  const slug = "refunds";
  const plan = { slug, step, tries: { review: 0, attack: 0 }, backends: ["verus"], history: [{ step, at, chat }] };
  return { version: 1, setup: [], plans: [plan], active: { kind: "plan", slug } };
}

async function invoke(cwd, { kind, agent, session }) {
  const input = JSON.stringify(agent === "copilot" ? { cwd, sessionId: session } : { cwd, session_id: session });
  const output = [];
  const code = await runAgentProgress(kind, [agent], { out: text => output.push(text), err: text => assert.fail(text) },
    Readable.from([input]), new AbortController().signal);
  assert.equal(code, 0);
  return decode(kind, output.join(""));
}

async function recordTrace(requests) {
  const cwd = temporary("agent-project-");
  const state = join(cwd, ".pdd-kit", "state");
  const path = join(state, "progress.json");
  const shown = join(state, "shown");
  const saved = join(process.env.HOME, ".pdd-kit", "statusline");
  await mkdir(state, { recursive: true });
  await mkdir(saved, { recursive: true });
  const trace = [];
  for (const { call, record } of requests) {
    const { agent, own, io } = call;
    const command = join(saved, `${agent}.json`);
    if (own) await writeFile(command, JSON.stringify({ command: "printf 'original  \\n\\n'" }));
    else await rm(command, { force: true });
    if (record === "absent") await rm(path, { force: true });
    else await writeFile(path, record === "invalid" ? "{" : JSON.stringify(fixture(record)));
    const blocked = io === "readError" ? join(shown, names[0]) : join(state, ".gitignore");
    if (io !== "ok") await mkdir(blocked, { recursive: true });
    const out = await invoke(cwd, call);
    if (io !== "ok") await rm(blocked, { recursive: true });
    trace.push({ call, record, out, files: await observe(shown) });
  }
  return trace;
}

const status = (record, agent = "claude", own = "") => ({ record, call: { kind: "status-line", agent, own, session: "", io: "ok" } });
const hook = (record, agent = "gemini", session = "s", io = "ok") => ({ record, call: { kind: "hook", agent, own: "", session, io } });
const original = process.platform === "win32" ? "" : "original";
const edges = [
  [status("absent"), status("absent", "droid"), status("link1", "claude", original), status("link2", "claude", original), status("check", "copilot")],
  [hook("legacy"), hook("legacy"), hook("link1", "copilot"), hook("link1", "copilot"), hook("link1", "gemini", "t"), hook("check"), hook("legacy")],
  [hook("quick1"), status("quick2"), hook("quick2"), hook("green"), hook("absent"), hook("green")],
  [hook("link1"), status("invalid"), hook("invalid"), hook("invalid"), hook("link2")],
  [hook("check", "gemini", "s", "writeError"), hook("check"), hook("check")],
  [hook("legacy", "gemini", "s", "readError"), hook("legacy")],
];
let random = 1;
for (const c of seed) random = (Math.imul(random, 31) + c.charCodeAt(0)) >>> 0;
function pick(values) {
  random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
  return values[Math.floor(random / 2 ** 32 * values.length)];
}
const records = ["absent", "legacy", "link1", "link2", "check", "invalid", "quick1", "quick2", "green"];
const generated = Array.from({ length: cases }, () => Array.from({ length: 6 }, () =>
  pick([true, false]) ? hook(pick(records), pick(["gemini", "copilot"]), pick(["s", "t"])) : status(pick(records), pick(["claude", "copilot", "droid"]))));
const traces = [];
for (const requests of [...edges, ...generated]) traces.push(await recordTrace(requests));

const pairs = [];
for (const [agent, session] of [["gemini", "s"], ["copilot", "s"], ["copilot", "t"]]) {
  const cwd = temporary("agent-pair-");
  const state = join(cwd, ".pdd-kit", "state");
  await mkdir(state, { recursive: true });
  await writeFile(join(state, "progress.json"), JSON.stringify(fixture("green")));
  const calls = [hook("green", agent).call, hook("green", agent, session).call];
  const replies = await Promise.all(calls.map(call => invoke(cwd, call)));
  pairs.push({ calls, replies, files: await observe(join(state, "shown")) });
}

function tla(value) {
  if (Array.isArray(value)) return `<<${value.map(tla).join(", ")}>>`;
  if (typeof value === "string") return JSON.stringify(value);
  return `[${Object.entries(value).map(([name, item]) => `${name} |-> ${tla(item)}`).join(", ")}]`;
}
await mkdir(dirname(tlaJar()), { recursive: true });
await copyFile(tlaJar(pinnedTools), tlaJar());
await copyFile(join(here, "..", "AgentProgress.tla"), join(scratch, "AgentProgress.tla"));
await copyFile(join(here, "TraceAgentProgress.tla"), join(scratch, "TraceAgentProgress.tla"));
await writeFile(join(scratch, "RecordedCalls.tla"), `---- MODULE RecordedCalls ----\nCalls == <<\n${traces.map(tla).join(",\n")}\n>>\nPairs == ${tla(pairs)}\n====\n`);
const constants = (await readFile(join(here, "..", "MCAgentProgress.cfg"), "utf8")).split("SPECIFICATION")[0];
await writeFile(join(scratch, "TraceAgentProgress.cfg"), `${constants}INIT TraceInit\nNEXT TraceNext\nINVARIANT Matches\nCHECK_DEADLOCK TRUE\n`);
const cli = resolve(here, "../../../../bin/pdd-kit.mjs");
await copyFile(join(here, "TracePairs.tla"), join(scratch, "TracePairs.tla"));
const pairConstants = (await readFile(join(here, "..", "AgentProgressOverlap.cfg"), "utf8")).split("INIT")[0];
await writeFile(join(scratch, "TracePairs.cfg"), `${pairConstants}INIT PairInit\nNEXT PairNext\nINVARIANT Matches\nCHECK_DEADLOCK TRUE\n`);
for (const [module, count] of [["TraceAgentProgress", traces.flat().length], ["TracePairs", pairs.length * 2]]) {
  const ran = spawnProgramSync(thisNode, [cli, "tool", "tla", "tlc", `${module}.tla`, "-workers", "1"], { cwd: scratch, encoding: "utf8" });
  assert.equal(ran.status, 0, [ran.error, ran.stderr, ran.stdout].join("\n"));
  assert.match(ran.stdout, /^PASS:/);
  console.log(`${count} calls: ${ran.stdout.split("\n")[0]}`);
}
console.log(JSON.stringify({ cases, edge_cases: edges.length + pairs.length, replayed: traces.length + pairs.length, disagreements: 0, examples: [] }));
