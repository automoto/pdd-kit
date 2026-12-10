// Trace replay for models/tla/McpRoots: drives the real `pdd-kit mcp` with seeded client scripts, records what it
// read and wrote, and asks TLC whether McpRoots can read and write the same in the same order (TraceMcpRoots.tla).
// Prints one line per trace, then the summary {"cases", "edge_cases", "disagreements", "replayed", "examples"}, where
// replayed counts the traces TLC judged; a run that only records prints {"recording_only", "recorded", "errors"} instead,
// which no differential takes for a replay.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

import { disagreementCount, replayPasses } from "../../../../packages/core/src/backends/tla/replay-rules.ts";
import { exitCodeOf, pathKinds, plannedVerdicts, runVerdict, savedRunProblem, settingsProblem, summaryLine, tlaEvent, wellFormedEvent, wholeSetting } from "./verdict.mjs";

const here = import.meta.dirname;
const root = resolve(here, "../../../..");
const pddKit = join(root, "bin", "pdd-kit.mjs");
const server = join(root, "packages", "core", "bin", "pdd-kit.mjs");
const seed = process.env.PDD_SEED ?? "1";
const cases = wholeSetting(process.env.PDD_CASES, 100, 0);
const parallel = wholeSetting(process.env.PDD_PARALLEL, 6, 1);
if (cases === undefined || parallel === undefined) {
  console.error(`PDD_CASES must be a whole number from 0 and PDD_PARALLEL one from 1 (they are ${JSON.stringify(process.env.PDD_CASES)} and ${JSON.stringify(process.env.PDD_PARALLEL)}): nothing ran`);
  process.exit(2);
}
// PDD_RECORDED names a file of logs an earlier run saved with PDD_SAVE, so a model mutant replays the same runs; every
// trace must be in it, with the scenario's client events and end markers (savedRunProblem), which says nothing of where
// the file came from. PDD_RECORD_ONLY records the runs and replays none: coverage.mjs runs it so, with NODE_V8_COVERAGE.
const recordedFile = process.env.PDD_RECORDED || undefined;
if (recordedFile !== undefined && !existsSync(recordedFile)) {
  console.error(`PDD_RECORDED names ${recordedFile}, which isn't there: nothing ran`);
  process.exit(2);
}
const replaying = recordedFile !== undefined;
const recordOnly = process.env.PDD_RECORD_ONLY === "1";
const clash = settingsProblem({ recordOnly, recorded: recordedFile });
if (clash) {
  console.error(`${clash}: nothing ran`);
  process.exit(2);
}
const saved = replaying ? JSON.parse(readFileSync(recordedFile, "utf8")) : undefined;

function random(text) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = ms => new Promise(done => setTimeout(done, ms));
const scratch = mkdtempSync(join(tmpdir(), "mcp-roots-replay-"));
const scratchReal = realpathSync(scratch);
const project = join(scratch, "project");
const folders = { f1: join(project, "f1"), f2: join(project, "f2"), out: join(project, "out") };
/** A link to a folder: a junction on Windows, which needs no privilege to make. */
const folderLink = process.platform === "win32" ? "junction" : "dir";

/**
 * Makes the folders the recorded runs search, for a run that records. Each folder a root can name holds links: one to
 * the out folder, which no answer lists; two whose targets don't exist, outside every folder and in the folder; and two
 * that loop. A call's path resolves through them as McpRoots' PathKinds says: pathIn names the path, in the folder, for
 * each kind.
 */
function makeFolders() {
  for (const [name, folder] of Object.entries(folders)) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "lib.rs"), `fn ${name}_marker() {}\n`);
  }
  writeFileSync(join(folders.f1, "slow.py"), "value = 1\n".repeat(200_000));
  const elsewhere = join(scratch, "elsewhere");
  mkdirSync(elsewhere);
  for (const name of ["f1", "f2"]) {
    const folder = folders[name];
    symlinkSync(folders.out, join(folder, "link-out"), folderLink);
    symlinkSync(join(elsewhere, "not-yet"), join(folder, "dangling-out"), folderLink);
    symlinkSync(join(folder, "not-yet"), join(folder, "dangling-in"), folderLink);
    symlinkSync(join(folder, "loop-b"), join(folder, "loop-a"), folderLink);
    symlinkSync(join(folder, "loop-a"), join(folder, "loop-b"), folderLink);
  }
}
const pathIn = {
  inside: ["lib.rs"],
  missingInside: ["not-yet", "lib.rs"],
  outside: ["link-out", "lib.rs"],
  missingUnderOutsideLink: ["link-out", "not-yet.rs"],
  danglingToOutside: ["dangling-out", "lib.rs"],
  danglingToInside: ["dangling-in"],
  loop: ["loop-a"],
};
const pathOf = (target, kind) => (target === "out" ? join(folders.out, "lib.rs") : join(folders[target], ...pathIn[kind]));

/** One run of the real server, with a log of what it read (inputs, as sent) and wrote (as received). */
class Run {
  constructor() {
    const env = { ...process.env };
    delete env.PLUGIN_ROOT;
    this.child = spawn(process.execPath, [server, "mcp"], { cwd: project, stdio: ["pipe", "pipe", "ignore"], env });
    this.log = [];
    this.seen = [];
    this.callIds = new Map();
    this.requests = [];
    this.lastLine = Date.now();
    this.closed = new Promise(done => this.child.on("close", code => done(code)));
    createInterface({ input: this.child.stdout }).on("line", line => {
      this.lastLine = Date.now();
      const message = JSON.parse(line);
      this.seen.push(message);
      if (message.method === "roots/list") {
        const r = Number(String(message.id).replace("pdd-kit-", ""));
        this.requests[r] = { id: message.id, sentAt: Date.now(), answered: false };
        this.log.push({ k: "request", r });
      } else if (message.method === undefined && this.callIds.has(message.id)) {
        this.log.push({ k: "response", c: this.callIds.get(message.id), kind: kindOf(message) });
      }
    });
    this.pings = 0;
  }
  send(message) {
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }
  async settle() {
    const id = `barrier-${++this.pings}`;
    this.send({ jsonrpc: "2.0", id, method: "ping" });
    const started = Date.now();
    while (!this.seen.some(message => message.id === id)) {
      if (Date.now() - started > 15_000) throw new Error("the server didn't answer a ping within 15 seconds");
      await sleep(5);
    }
    while (Date.now() - this.lastLine < 120) await sleep(20);
  }
  responded(c) {
    return this.log.some(event => event.k === "response" && event.c === c);
  }
}

function kindOf(message) {
  if (message.error) return "invalid";
  const result = message.result;
  if (!result?.isError) return "ok";
  const text = result.content?.[0]?.text ?? "";
  if (text.startsWith("ast_grep got invalid arguments")) return "invalid";
  if (text.startsWith("ast_grep has no folder it may search")) return "noFolder";
  if (text.startsWith("ast_grep searches only inside the folders")) return "outside";
  return "error";
}

const valid = (target, slow, kind) => ({ name: "ast_grep", arguments: slow ? { pat: "1", paths: [join(folders.f1, "slow.py")] } : { pat: "fn $NAME() {}", paths: [pathOf(target, kind)] } });

/** Runs one client script. Each step is a client message; the driver waits for the server to settle after it. */
async function record(script) {
  const run = new Run();
  let callNumber = 0;
  const calls = new Map();
  try {
    run.send({ jsonrpc: "2.0", id: "init", method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: script.roots ? { roots: { listChanged: true } } : {} } });
    run.log.push({ k: "init", roots: script.roots });
    await run.settle();
    for (const step of script.steps) {
      if (step.k === "notify") {
        run.log.push({ k: "notify" });
        run.send({ jsonrpc: "2.0", method: step.initialized ? "notifications/initialized" : "notifications/roots/list_changed" });
      } else if (step.k === "call") {
        const c = `c${++callNumber}`;
        const id = 100 + callNumber;
        run.callIds.set(id, c);
        calls.set(c, id);
        const pk = step.pk ?? (step.t === "out" ? "outside" : "inside");
        run.log.push({ k: "call", c, valid: step.valid, t: step.t, pk });
        const params = !step.valid ? (step.unknownTool ? { name: "grep", arguments: {} } : { name: "ast_grep", arguments: { pat: "fn" } }) : valid(step.t, step.slow, pk);
        run.send({ jsonrpc: "2.0", id, method: "tools/call", params });
      } else if (step.k === "cancel") {
        if (!run.responded(step.c) && step.safe === "after") continue;
        run.log.push({ k: "cancel", c: step.c });
        run.send({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: calls.get(step.c), reason: "replay" } });
      } else if (step.k === "answer" || step.k === "error") {
        const request = run.requests[step.r];
        if (step.k === "error") {
          run.log.push({ k: "error", r: step.r });
          run.send({ jsonrpc: "2.0", id: request.id, error: { code: -32603, message: "replay" } });
        } else {
          const usable = step.folders.map(name => ({ uri: pathToFileURL(folders[name]).href }));
          const unusable = step.junk ? [{ uri: "https://example.com/repo" }, { uri: pathToFileURL(join(project, "missing")).href }] : [];
          run.log.push({ k: "answer", r: step.r, folders: step.folders });
          run.send({ jsonrpc: "2.0", id: request.id, result: { roots: [...unusable, ...usable] } });
        }
      } else if (step.k === "reinit") {
        run.log.push({ k: "init", roots: step.roots });
        run.send({ jsonrpc: "2.0", id: `reinit-${run.pings}`, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: step.roots ? { roots: { listChanged: true } } : {} } });
      } else if (step.k === "expire") {
        await sleep(5_400);
      } else if (step.k === "close") {
        break;
      }
      await run.settle();
    }
    run.log.push({ k: "close" });
    run.child.stdin.end();
    const code = await run.closed;
    if (code !== 0) throw new Error(`the server exited ${code}, not 0`);
    run.log.push({ k: "end" });
    return { log: run.log, code, calls: callNumber, requests: run.requests.length - 1 };
  } catch (error) {
    run.child.kill();
    throw error;
  }
}

/**
 * A seeded random client script. It keeps to the MCP lifecycle (initialize first) and cancels a call only when the
 * server can't be racing it: the call waits for a roots/list answer the script hasn't sent, or its response is in.
 */
function generate(next) {
  const pick = list => list[Math.floor(next() * list.length)];
  const roots = next() < 0.8;
  const steps = [];
  let requests = 0;
  const answered = new Set();
  let waitedOut = 0;
  const calls = [];
  const length = 3 + Math.floor(next() * 7);
  if (roots && next() < 0.7) {
    steps.push({ k: "notify", initialized: true });
    requests++;
  }
  for (let n = 0; n < length; n++) {
    const latestOpen = requests > waitedOut && !answered.has(requests);
    const choice = next();
    if (choice < 0.3) {
      const t = pick(["f1", "f2", "out"]);
      const isValid = next() < 0.9;
      const pk = t === "out" ? "outside" : next() < 0.5 ? "inside" : pick(pathKinds);
      if (roots && isValid && requests === 0) requests++;
      calls.push({ c: `c${calls.length + 1}`, waitsOn: roots && isValid && requests > waitedOut && !answered.has(requests) ? requests : 0 });
      steps.push({ k: "call", valid: isValid, t, pk, unknownTool: !isValid && next() < 0.5 });
    } else if (choice < 0.45 && roots && requests < 3) {
      steps.push({ k: "notify" });
      requests++;
      for (const call of calls) if (call.waitsOn) call.waitsOn = requests;
    } else if (choice < 0.7 && requests > 0) {
      const open = Array.from({ length: requests }, (_, k) => k + 1).filter(r => !answered.has(r));
      if (open.length === 0) continue;
      const r = pick(open);
      answered.add(r);
      if (next() < 0.15) steps.push({ k: "error", r });
      else steps.push({ k: "answer", r, folders: pick([[], ["f1"], ["f2"], ["f1", "f2"]]), junk: next() < 0.2 });
      for (const call of calls) if (call.waitsOn === r) call.waitsOn = 0;
    } else if (choice < 0.85 && calls.length > 0) {
      const call = pick(calls);
      const waiting = call.waitsOn !== 0 && call.waitsOn === requests && latestOpen;
      steps.push({ k: "cancel", c: call.c, safe: waiting ? "waiting" : "after" });
    } else if (choice < 0.9 && requests > waitedOut) {
      steps.push({ k: "expire" });
      waitedOut = requests;
      for (const call of calls) call.waitsOn = 0;
    } else if (choice < 0.95) {
      steps.push({ k: "reinit", roots: next() < 0.5 });
    }
  }
  return { roots, steps };
}

/** The fixed edge cases: the stories the SPOTs tell, and the races the repository's own tests set up. */
const edges = [
  { name: "listed", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1" }] },
  { name: "outside", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f2" }] },
  { name: "noFolder", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: [] }, { k: "call", valid: true, t: "f1" }] },
  { name: "replaced", roots: true, steps: [{ k: "notify", initialized: true }, { k: "call", valid: true, t: "f2" }, { k: "notify" }, { k: "answer", r: 1, folders: ["f2"] }, { k: "answer", r: 2, folders: ["f1"] }] },
  { name: "stale", roots: true, steps: [{ k: "notify", initialized: true }, { k: "notify" }, { k: "answer", r: 2, folders: ["f1"] }, { k: "answer", r: 1, folders: ["f2"] }, { k: "call", valid: true, t: "f2" }] },
  { name: "late", roots: true, steps: [{ k: "notify", initialized: true }, { k: "expire" }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1" }] },
  { name: "lateWhileWaiting", roots: true, steps: [{ k: "notify", initialized: true }, { k: "call", valid: true, t: "f1" }, { k: "expire" }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1" }] },
  { name: "errorAnswer", roots: true, steps: [{ k: "notify", initialized: true }, { k: "error", r: 1 }, { k: "call", valid: true, t: "f1" }] },
  { name: "cancelWaiting", roots: true, steps: [{ k: "notify", initialized: true }, { k: "call", valid: true, t: "f1" }, { k: "cancel", c: "c1", safe: "waiting" }, { k: "answer", r: 1, folders: [] }] },
  { name: "cancelWaitingOutside", roots: true, steps: [{ k: "notify", initialized: true }, { k: "call", valid: true, t: "f2" }, { k: "cancel", c: "c1", safe: "waiting" }, { k: "answer", r: 1, folders: ["f1"] }] },
  { name: "cancelSearching", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1", slow: true }, { k: "cancel", c: "c1", safe: "searching" }] },
  { name: "cancelAfter", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1" }, { k: "cancel", c: "c1", safe: "after" }] },
  { name: "closePending", roots: true, steps: [{ k: "notify", initialized: true }, { k: "call", valid: true, t: "f1" }, { k: "close" }] },
  { name: "closeSearching", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1", slow: true }, { k: "close" }] },
  { name: "plain", roots: false, steps: [{ k: "call", valid: true, t: "out" }, { k: "notify", initialized: true }] },
  { name: "invalid", roots: true, steps: [{ k: "call", valid: false, t: "f1" }, { k: "call", valid: false, t: "f1", unknownTool: true }] },
  { name: "twoCalls", roots: true, steps: [{ k: "notify", initialized: true }, { k: "call", valid: true, t: "f1" }, { k: "call", valid: true, t: "f2" }, { k: "answer", r: 1, folders: ["f1"] }] },
  { name: "callBeforeInitialized", roots: true, steps: [{ k: "call", valid: true, t: "f1" }, { k: "notify", initialized: true }, { k: "answer", r: 2, folders: ["f1"] }, { k: "answer", r: 1, folders: ["f2"] }] },
  { name: "junkRoots", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f2"], junk: true }, { k: "call", valid: true, t: "f2" }, { k: "call", valid: true, t: "f1" }] },
  { name: "reinitialize", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1" }, { k: "reinit", roots: true }, { k: "call", valid: true, t: "f1" }] },
  { name: "reinitializeWithoutRoots", roots: true, steps: [{ k: "notify", initialized: true }, { k: "reinit", roots: false }, { k: "answer", r: 1, folders: [] }, { k: "call", valid: true, t: "f1" }] },
  { name: "listChangedAfterGrant", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1", "f2"] }, { k: "call", valid: true, t: "f1" }, { k: "notify" }, { k: "call", valid: true, t: "f2" }, { k: "answer", r: 2, folders: ["f2"] }] },
  { name: "missingInside", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1", pk: "missingInside" }] },
  { name: "danglingLinks", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1", "f2"] }, { k: "call", valid: true, t: "f1", pk: "danglingToOutside" }, { k: "call", valid: true, t: "f1", pk: "danglingToInside" }, { k: "call", valid: true, t: "f2", pk: "danglingToOutside" }] },
  { name: "linksOut", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1", pk: "outside" }, { k: "call", valid: true, t: "f1", pk: "missingUnderOutsideLink" }] },
  { name: "loop", roots: true, steps: [{ k: "notify", initialized: true }, { k: "answer", r: 1, folders: ["f1"] }, { k: "call", valid: true, t: "f1", pk: "loop" }] },
  { name: "plainLinks", roots: false, steps: [{ k: "call", valid: true, t: "f1", pk: "danglingToOutside" }, { k: "call", valid: true, t: "f1", pk: "loop" }, { k: "call", valid: true, t: "f1", pk: "outside" }] },
];

/** Asks TLC whether McpRoots can take the recorded log, through pdd-kit's own TLC wrapper. */
async function replay(name, recorded) {
  if (!recorded.log.every(wellFormedEvent)) return "error: the log has an event TraceMcpRoots.tla can't read";
  const dir = join(scratch, "tlc", name);
  mkdirSync(dir, { recursive: true });
  for (const file of ["McpRoots.tla"]) copyFileSync(join(here, "..", file), join(dir, file));
  copyFileSync(join(here, "TraceMcpRoots.tla"), join(dir, "TraceMcpRoots.tla"));
  const calls = Array.from({ length: Math.max(1, recorded.calls) }, (_, k) => `"c${k + 1}"`).join(", ");
  writeFileSync(join(dir, "MCTrace.tla"), `---- MODULE MCTrace ----\nEXTENDS TraceMcpRoots\nTheLog == <<\n  ${recorded.log.map(tlaEvent).join(",\n  ")}\n>>\n====\n`);
  writeFileSync(join(dir, "MCTrace.cfg"), `CONSTANTS\n    Calls = {${calls}}\n    Folders = {"f1", "f2"}\n    Outside = "out"\n    MaxAsks = ${Math.max(1, recorded.requests)}\n    Log <- TheLog\nINIT TraceInit\nNEXT TraceNext\nINVARIANT TraceUnfinished\nCHECK_DEADLOCK FALSE\n`);
  const run = await new Promise(done => {
    mkdirSync(join(dir, "tmp"));
    const env = { ...process.env, JAVA_TOOL_OPTIONS: `-Djava.io.tmpdir=${join(dir, "tmp")}` };
    const child = spawn(process.execPath, [pddKit, "tool", "tla", "tlc", "--config", join(dir, "MCTrace.cfg"), join(dir, "MCTrace.tla"), "-workers", "1"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => (stdout += chunk));
    child.stderr.on("data", chunk => (stderr += chunk));
    child.on("error", error => done({ stdout, stderr: `${stderr}${error.message}`, code: null, signal: null }));
    child.on("close", (code, signal) => done({ stdout, stderr, code, signal }));
  });
  const { verdict, detail } = runVerdict(run);
  return verdict === "error" ? `error: ${detail}` : verdict;
}

async function pool(items, limit, work) {
  const results = new Array(items.length);
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (at < items.length) {
      const index = at++;
      results[index] = await work(items[index], index);
    }
  }));
  return results;
}

const next = random(seed);
const generated = Array.from({ length: cases }, (_, n) => ({ name: `generated-${n + 1}`, ...generate(next) }));
const all = [...edges.map(edge => ({ ...edge, edge: true })), ...generated];
const logs = {};
// One verdict for each trace: agrees, disagrees, or error for a trace TLC couldn't judge or that couldn't be recorded.
const verdicts = [];
const examples = [];
const errors = [];
try {
  if (!replaying) makeFolders();
  await pool(all, parallel, async script => {
    try {
      if (replaying && saved[script.name] === undefined) throw new Error(`${recordedFile} holds no run of this trace`);
      const problem = replaying ? savedRunProblem(saved[script.name], script) : "";
      if (problem) throw new Error(`${recordedFile}'s run of this trace can't be replayed: ${problem}`);
      const recorded = replaying ? saved[script.name] : await record(script);
      logs[script.name] = recorded;
      if (recordOnly) return;
      const verdict = await replay(script.name, recorded);
      console.log(`${script.name}: ${verdict} (${recorded.log.length} events, exit ${recorded.code})`);
      verdicts.push(verdict === "agrees" || verdict === "disagrees" ? verdict : "error");
      if (verdict !== "agrees") {
        if (verdict !== "disagrees") errors.push(`${script.name}: ${verdict}`);
        if (examples.length < 5) examples.push({ trace: script.name, verdict, log: recorded.log });
      }
    } catch (error) {
      verdicts.push("error");
      errors.push(`${script.name}: ${error.message}`);
      console.log(`${script.name}: error: ${error.message}`);
    }
  });
  if (process.env.PDD_SAVE) writeFileSync(process.env.PDD_SAVE, JSON.stringify(logs));
} finally {
  if (!process.env.PDD_KEEP) {
    const found = lstatSync(scratch);
    if (found.isSymbolicLink() || !found.isDirectory() || realpathSync(scratch) !== scratchReal) throw new Error(`${scratch} is no longer this run's scratch folder; nothing was removed`);
    rmSync(scratch, { recursive: true });
  }
  else console.log(`kept ${scratch}`);
}
// A planned trace that gave no verdict, or no recording, never counts as checked.
const missing = all.length - (recordOnly ? Object.keys(logs).length : verdicts.length);
if (missing > 0) errors.push(`${missing} of ${all.length} planned traces gave ${recordOnly ? "no recording" : "no verdict"}`);
const judged = recordOnly ? verdicts : plannedVerdicts(verdicts, all.length);
if (errors.length) console.log(`errors: ${errors.join("; ")}`);
if (!recordOnly) console.log(`replay: ${replayPasses(judged) ? "passes" : "fails"}, ${disagreementCount(judged)} of ${judged.length} traces not taken`);
console.log(summaryLine({ recordOnly, cases: generated.length, edgeCases: edges.length, recorded: Object.keys(logs).length, verdicts: judged, errors: errors.length, examples }));
process.exitCode = exitCodeOf({ recordOnly, verdicts: judged, errors: errors.length });
