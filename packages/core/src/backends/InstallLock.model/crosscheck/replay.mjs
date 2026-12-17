// Trace replay for packages/core/src/backends/InstallLock.model: runs real installs of one tool at one version through pinnedToolHome, each in
// a Node process of its own, kills some of them, records what each install's command and what it left running did, and
// asks TLC whether InstallLock can do the same in the same order (TraceInstallLock.tla). It covers installs of one
// command into the tool's own folder (relocatable: false), on POSIX only: the Windows drain is a job object, which these
// runs don't reach, and installs of more commands, or into a staging folder, aren't run.
// Every process it starts, the installs and TLC alike, gets a home, tools home and configuration folders in its scratch
// folder, never the caller's: TLC's wrapper installs the pinned TLA+ tools there, which needs the network.
// Prints one line per trace, then the summary {"cases", "edge_cases", "disagreements", "errors", "examples"}: the
// generated and edge traces TLC gave a verdict on, how many of those the model can't do, and the traces that got no
// verdict. It exits 1 when any trace disagrees or got no verdict, and 2 when its settings are wrong.
import { execFile, spawn } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { installOutcome, traceVerdict } from "./verdict.mjs";

const here = import.meta.dirname;
const root = resolve(here, "../../../../../..");
const pddKit = join(root, "bin", "pdd-kit.mjs");
const installTs = pathToFileURL(join(root, "packages", "core", "src", "backends", "install.ts")).href;
const seed = process.env.PDD_SEED ?? "1";

/** Stops the replay before it runs anything, with exit status 2: its settings are wrong. */
function refuse(message) {
  console.error(message);
  process.exit(2);
}

/** The whole number in the environment variable `name`, at least `least`; `fallback` when it isn't set. */
function count(name, fallback, least) {
  const text = process.env[name] ?? String(fallback);
  if (!/^[0-9]+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < least) refuse(`${name} must be a whole number of at least ${least}, not ${JSON.stringify(text)}.`);
  return Number(text);
}
const cases = count("PDD_CASES", 40, 0);
const parallel = count("PDD_PARALLEL", 4, 1);
// PDD_RECORDED names a file of logs an earlier run saved with PDD_SAVE, so a model mutant replays the same runs; a trace
// it has no log of gets no verdict, rather than a new run.
const recordedFile = process.env.PDD_RECORDED || undefined;
if (recordedFile !== undefined && !existsSync(recordedFile)) refuse(`PDD_RECORDED names ${recordedFile}, which isn't there.`);
let saved;
if (recordedFile !== undefined) {
  try {
    saved = JSON.parse(readFileSync(recordedFile, "utf8"));
  } catch (error) {
    refuse(`PDD_RECORDED names ${recordedFile}, which isn't JSON: ${error.message}`);
  }
  if (saved === null || typeof saved !== "object" || Array.isArray(saved)) refuse(`PDD_RECORDED names ${recordedFile}, which isn't an object of saved runs.`);
}

/**
 * Whether `recorded` is a log as record() gives it, so nothing else reaches MCTrace.tla and MCTrace.cfg: installs
 * named p1, p2, ..., events of those, and the killed and stopped among them.
 */
function wellFormed(recorded) {
  const names = value => Array.isArray(value) && value.every(name => typeof name === "string" && /^p[1-9][0-9]*$/.test(name));
  if (recorded === null || typeof recorded !== "object" || !names(recorded.procs) || !names(recorded.killed) || (recorded.stopped !== undefined && !names(recorded.stopped))) return false;
  const procs = new Set(recorded.procs);
  return Array.isArray(recorded.log)
    && recorded.log.every(event => event !== null && typeof event === "object" && Object.keys(event).length === 2 && ["run", "write", "die", "done", "stop"].includes(event.k) && procs.has(event.p))
    && [...recorded.killed, ...recorded.stopped ?? []].every(name => procs.has(name));
}
// PDD_RECORD_ONLY records the runs and replays none: coverage.mjs runs it so, with NODE_V8_COVERAGE in its environment.
const recordOnly = process.env.PDD_RECORD_ONLY === "1";
if (recordOnly && recordedFile !== undefined) refuse("PDD_RECORD_ONLY records new runs, and PDD_RECORDED replays saved ones: set one of them, not both.");

if (process.platform === "win32") {
  console.log(JSON.stringify({ cases: 0, edge_cases: 0, disagreements: 0, errors: 0, examples: [], skipped: "the replay drives the POSIX drain; Windows' is a job object" }));
  process.exit(0);
}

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
const scratch = mkdtempSync(join(tmpdir(), "install-lock-replay-"));
const scratchReal = realpathSync(scratch);
for (const dir of ["home", "config", "cache", "tla-tools"]) mkdirSync(join(scratch, dir));
/** The scratch home and configuration folders, which every process the replay starts gets in place of the caller's. */
const sandbox = { HOME: join(scratch, "home"), USERPROFILE: join(scratch, "home"), XDG_CONFIG_HOME: join(scratch, "config"), XDG_CACHE_HOME: join(scratch, "cache") };

/**
 * The command each install runs, as `sh -c`, with the log ($1), its install's name ($2) and how long what it leaves
 * running waits before it writes ($3, in seconds; 0 writes at once, from the command itself). It logs `run` as it
 * starts; it makes the tool pass its check; what writes logs `write` once it has written the folder, and `die` as the
 * last thing it does. The process it leaves behind keeps the descriptor of `<version>.running` it inherits, as a
 * build's processes do.
 */
const command = [
  'log=$1; p=$2; delay=$3',
  'echo "run $p" >> "$log"',
  'mkdir -p bin && echo 1.2.3 > bin/tool',
  'if [ "$delay" = 0 ]; then echo "$p" >> written; echo "write $p" >> "$log"; echo "die $p" >> "$log"; exit 0; fi',
  '(sleep "$delay"; echo "$p" >> written; echo "write $p" >> "$log"; echo "die $p" >> "$log") > /dev/null 2>&1 &',
  'exit 0',
].join("\n");

/**
 * An install, in a Node process of its own: pinnedToolHome for the widget, then `done <name>` in the log once it returns
 * the finished tool. With LOCK_TIMEOUT, its command's time limit in ms, it logs `stop <name>` once it stops because what
 * its command started still ran when that limit passed.
 */
const installer = `
  const { pinnedToolHome } = await import(process.env.LOCK_INSTALL_TS);
  const { appendFileSync } = await import("node:fs");
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const e = process.env;
  const tool = {
    tool: "widget", version: "1.2.3", hosts: ["widgets.example.org"], relocatable: false, timeoutMs: e.LOCK_TIMEOUT ? Number(e.LOCK_TIMEOUT) : undefined,
    installed: async dir => (await readFile(join(dir, "bin", "tool"), "utf8").catch(() => "")).trim() === "1.2.3",
    install: () => [{ argv: ["sh", "-c", e.LOCK_COMMAND, "sh", e.LOCK_LOG, e.LOCK_NAME, e.LOCK_DELAY] }],
  };
  try {
    await pinnedToolHome(tool, AbortSignal.timeout(60_000));
    appendFileSync(e.LOCK_LOG, "done " + e.LOCK_NAME + "\\n");
    process.stdout.write("returned");
  } catch (error) {
    if (e.LOCK_TIMEOUT && error.message.includes("a process it started still ran after")) {
      appendFileSync(e.LOCK_LOG, "stop " + e.LOCK_NAME + "\\n");
      process.stdout.write("stopped");
    } else process.stdout.write("FAILED " + error.message);
  }`;

/**
 * A run: `installs` installs of the widget, each starting `start` ms in, its command leaving what writes running for
 * `delay` seconds, killed `kill` ms in when that is a number, and giving its command `timeout` ms when that is one.
 */
function generate(next) {
  const count = 2 + Math.floor(next() * 2);
  return {
    installs: Array.from({ length: count }, () => ({
      start: Math.floor(next() * 300),
      delay: [0, 0.1, 0.3, 0.6][Math.floor(next() * 4)],
      kill: next() < 0.35 ? 50 + Math.floor(next() * 700) : undefined,
    })),
  };
}

/** Runs where an install is killed while what its command left running still writes, before and after the others started. */
const edges = [
  { name: "edge-killed-holder-leaves-writer", installs: [{ start: 0, delay: 0.6, kill: 300 }, { start: 100, delay: 0, kill: undefined }] },
  { name: "edge-killed-before-others-start", installs: [{ start: 0, delay: 0.6, kill: 200 }, { start: 400, delay: 0.1, kill: undefined }, { start: 450, delay: 0, kill: undefined }] },
  { name: "edge-three-take-turns", installs: [{ start: 0, delay: 0.3, kill: undefined }, { start: 0, delay: 0.3, kill: undefined }, { start: 0, delay: 0.3, kill: undefined }] },
  { name: "edge-all-killed-but-one", installs: [{ start: 0, delay: 0.3, kill: 150 }, { start: 50, delay: 0.3, kill: 700 }, { start: 100, delay: 0, kill: undefined }] },
  // An install gives up once its command's leftover outlives its time limit and the 5 s that follow it: the next one
  // waits for the leftover. And one whose leftover ends within those 5 s stops all the same.
  { name: "edge-gives-up-leftover-runs-on", installs: [{ start: 0, delay: 6, kill: undefined, timeout: 300 }, { start: 100, delay: 0, kill: undefined }] },
  { name: "edge-gives-up-leftover-ends", installs: [{ start: 0, delay: 1.5, kill: undefined, timeout: 300 }, { start: 100, delay: 0, kill: undefined }] },
];

/** Records a run: starts each install, kills the ones the run kills, and reads the log once every install and what it left running ended. */
async function record(script) {
  const tools = join(scratch, "tools", script.name);
  mkdirSync(tools, { recursive: true });
  const log = join(scratch, "logs", `${script.name}.log`);
  mkdirSync(join(scratch, "logs"), { recursive: true });
  writeFileSync(log, "");
  const results = await Promise.all(script.installs.map(async (install, k) => {
    await sleep(install.start);
    const name = `p${k + 1}`;
    const env = { ...process.env, ...sandbox, PDD_KIT_TOOLS_HOME: tools, LOCK_INSTALL_TS: installTs, LOCK_COMMAND: command, LOCK_LOG: log, LOCK_NAME: name, LOCK_DELAY: String(install.delay), LOCK_TIMEOUT: String(install.timeout ?? "") };
    delete env.ATOMIC_OFFLINE;
    delete env.PI_OFFLINE;
    const child = execFile(process.execPath, ["--input-type=module", "-e", installer], { env, timeout: 90_000 });
    let out = "";
    let sentKill = false;
    child.stdout.on("data", text => (out += text));
    const ended = new Promise(done => {
      child.on("error", error => done({ error }));
      child.on("close", (code, signal) => done({ code, signal }));
    });
    if (install.kill !== undefined) {
      setTimeout(() => {
        sentKill = true;
        child.kill("SIGKILL");
      }, install.kill - install.start > 0 ? install.kill - install.start : 0);
    }
    const { error, code, signal } = await ended;
    const outcome = error === undefined ? installOutcome({ sentKill, timed: install.timeout !== undefined, code, signal, out }) : undefined;
    return { name, out: error?.message ?? out, outcome, exit: error === undefined ? code ?? signal : "no start" };
  }));
  // What a killed install's command left running ends on its own: wait for every `run` to have its `die`, and give no
  // log, so no verdict, when one hasn't within 10 s.
  const unended = () => {
    const lines = readFileSync(log, "utf8").split("\n");
    return lines.filter(line => line.startsWith("run ")).length - lines.filter(line => line.startsWith("die ")).length;
  };
  for (let waited = 0; unended() !== 0; waited += 100) {
    if (waited >= 10_000) throw new Error(`what ${unended()} of its commands started hadn't ended 10 s after every install did`);
    await sleep(100);
  }
  const events = readFileSync(log, "utf8").split("\n").filter(Boolean).map(line => {
    const [k, p] = line.split(" ");
    return { k, p };
  });
  const failed = results.filter(result => result.outcome === undefined);
  if (failed.length) throw new Error(`${failed.map(result => `${result.name} (exit ${result.exit}): ${result.out || "no output"}`).join("; ")}`);
  return { log: events, procs: results.map(result => result.name), killed: results.filter(result => result.outcome === "killed").map(result => result.name), stopped: results.filter(result => result.outcome === "stopped").map(result => result.name) };
}

const tla = value => {
  if (typeof value === "string") return JSON.stringify(value);
  return `[${Object.entries(value).map(([key, field]) => `${key} |-> ${tla(field)}`).join(", ")}]`;
};

/** Asks TLC whether InstallLock can take the recorded log, through pdd-kit's own TLC wrapper. */
async function replay(name, recorded) {
  const dir = join(scratch, "tlc", name);
  mkdirSync(dir, { recursive: true });
  copyFileSync(join(here, "..", "InstallLock.tla"), join(dir, "InstallLock.tla"));
  copyFileSync(join(here, "TraceInstallLock.tla"), join(dir, "TraceInstallLock.tla"));
  writeFileSync(join(dir, "MCTrace.tla"), `---- MODULE MCTrace ----\nEXTENDS TraceInstallLock\nTheLog == <<\n  ${recorded.log.map(tla).join(",\n  ")}\n>>\n====\n`);
  writeFileSync(join(dir, "MCTrace.cfg"), `CONSTANTS\n    Procs = {${recorded.procs.map(tla).join(", ")}}\n    Killed = {${recorded.killed.map(tla).join(", ")}}\n    Stopped = {${(recorded.stopped ?? []).map(tla).join(", ")}}\n    Windows = FALSE\n    KillOnClose = FALSE\n    Log <- TheLog\nINIT TraceInit\nNEXT TraceNext\nINVARIANT TraceUnfinished\nCHECK_DEADLOCK FALSE\n`);
  const run = await new Promise(done => {
    mkdirSync(join(dir, "tmp"));
    const env = { ...process.env, ...sandbox, PDD_KIT_TOOLS_HOME: join(scratch, "tla-tools"), JAVA_TOOL_OPTIONS: `-Djava.io.tmpdir=${join(dir, "tmp")}` };
    const child = spawn(process.execPath, [pddKit, "tool", "tla", "tlc", "--config", join(dir, "MCTrace.cfg"), join(dir, "MCTrace.tla"), "-workers", "1"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => (stdout += chunk));
    child.stderr.on("data", chunk => (stderr += chunk));
    child.on("error", error => done({ error }));
    child.on("close", (code, signal) => done({ code, signal, stdout, stderr }));
  });
  if (run.error) return `error: TLC's wrapper didn't start: ${run.error.message}`;
  return traceVerdict(run);
}

async function pool(items, limit, work) {
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (at < items.length) {
      const index = at++;
      await work(items[index]);
    }
  }));
}

const next = random(seed);
const generated = Array.from({ length: cases }, (_, n) => ({ name: `generated-${n + 1}`, ...generate(next) }));
const all = [...edges, ...generated];
const logs = {};
let disagreements = 0;
const verdicts = { edge: 0, generated: 0 };
const examples = [];
const errors = [];
try {
  await pool(all, parallel, async script => {
    try {
      const recorded = saved === undefined ? await record(script) : Object.hasOwn(saved, script.name) ? saved[script.name] : undefined;
      if (recorded === undefined) throw new Error(`${recordedFile} has no log of it`);
      if (!wellFormed(recorded)) throw new Error(`its log isn't one this replay records`);
      logs[script.name] = recorded;
      if (recordOnly) {
        console.log(`${script.name}: recorded (${recorded.log.length} events, ${recorded.procs.length} installs, killed ${recorded.killed.join(" ") || "none"})`);
        return;
      }
      const verdict = await replay(script.name, recorded);
      if (verdict === "agrees" || verdict === "disagrees") verdicts[script.name.startsWith("edge-") ? "edge" : "generated"]++;
      console.log(`${script.name}: ${verdict} (${recorded.log.length} events, ${recorded.procs.length} installs, killed ${recorded.killed.join(" ") || "none"})`);
      if (verdict !== "agrees") {
        if (verdict === "disagrees") disagreements++;
        else errors.push(`${script.name}: ${verdict}`);
        if (examples.length < 5) examples.push({ trace: script.name, verdict, log: recorded.log, killed: recorded.killed });
      }
    } catch (error) {
      errors.push(`${script.name}: ${error.message}`);
      console.log(`${script.name}: error: ${error.message}`);
    }
  });
  if (process.env.PDD_SAVE) writeFileSync(process.env.PDD_SAVE, JSON.stringify(logs));
} finally {
  if (!process.env.PDD_KEEP) {
    const found = lstatSync(scratch);
    if (found.isSymbolicLink() || !found.isDirectory() || realpathSync(scratch) !== scratchReal) throw new Error(`${scratch} is no longer this run's scratch folder; nothing was removed`);
    rmSync(scratch, { recursive: true, force: true });
  }
  else console.log(`kept ${scratch}`);
}
if (errors.length) console.log(`errors: ${errors.join("; ")}`);
console.log(JSON.stringify({ cases: verdicts.generated, edge_cases: verdicts.edge, disagreements, errors: errors.length, examples }));
process.exitCode = disagreements > 0 || errors.length > 0 ? 1 : 0;
