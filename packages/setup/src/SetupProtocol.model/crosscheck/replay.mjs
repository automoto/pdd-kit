// Trace replay for packages/setup/src/SetupProtocol.model: runs the real `pdd-kit setup` and `pdd-kit uninstall --yes` in a
// temporary HOME, with fake Claude Code, Kiro CLI and Amp CLIs that can kill the run or fail at a named step, and with
// the person's changes between runs. It records the disk after each run or change, and asks TLC whether SetupProtocol
// can take the same runs and leave the same disk (TraceSetupProtocol.tla).
// Prints one line per trace, then the summary {"cases", "edge_cases", "disagreements", "replayed", "examples"}, where
// replayed counts the traces TLC judged.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, closeSync, constants, copyFileSync, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { disagreementsOf, runVerdict } from "./verdict.mjs";

const here = import.meta.dirname;
const root = resolve(here, "../../../../..");
const pddKit = join(root, "bin", "pdd-kit.mjs");
const driver = join(root, "packages", "setup", "test", "run-in-child.ts");
const seed = process.env.PDD_SEED ?? "1";
/** An environment variable that must be a safe whole number of at least `least`; anything else ends the replay at once. */
function wholeNumber(name, fallback, least) {
  const text = process.env[name] ?? fallback;
  const value = Number(text);
  if (/^\d+$/.test(text) && Number.isSafeInteger(value) && value >= least) return value;
  console.error(`${name} must be a whole number of at least ${least}, not ${JSON.stringify(text)}; nothing was replayed`);
  process.exit(2);
}
const cases = wholeNumber("PDD_CASES", "30", 0);
const parallel = wholeNumber("PDD_PARALLEL", "4", 1);
// PDD_RECORDED names a file of logs an earlier run saved with PDD_SAVE, so a model mutant replays the same runs: every
// trace comes from it, and one it doesn't hold ends the replay; only with PDD_RECORDED unset are runs recorded.
// PDD_RECORD_ONLY records the runs and replays none: coverage.mjs runs it so, with NODE_V8_COVERAGE in its environment.
const recordOnly = process.env.PDD_RECORD_ONLY === "1";
if (recordOnly && process.env.PDD_RECORDED !== undefined) {
  console.error("PDD_RECORD_ONLY records new runs, and PDD_RECORDED replays saved ones: set one of them, not both; nothing was recorded");
  process.exit(2);
}
let saved;
if (process.env.PDD_RECORDED !== undefined) {
  try {
    saved = JSON.parse(readFileSync(process.env.PDD_RECORDED, "utf8"));
  } catch (error) {
    console.error(`PDD_RECORDED names ${process.env.PDD_RECORDED}, which holds no saved runs (${error.message}); nothing was replayed`);
    process.exit(2);
  }
  if (saved === null || typeof saved !== "object" || Array.isArray(saved)) {
    console.error(`PDD_RECORDED names ${process.env.PDD_RECORDED}, which holds no saved runs (its JSON isn't an object of traces); nothing was replayed`);
    process.exit(2);
  }
}

const pluginRoot = (name) => (existsSync(join(root, "apps", name, ".plugin-root")) ? join(root, "apps", name, ".plugin-root") : join(root, "apps", name));
const kiroSource = pluginRoot("kiro-cli");
const pldbUrl = "https://pldb.kirancodes.me/mcp";
/** Where a marketplace named pdd-kit from another source points, as the person added it. */
const elsewhere = "/elsewhere/pdd-kit";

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

const scratch = mkdtempSync(join(tmpdir(), "setup-protocol-replay-"));
const scratchReal = realpathSync(scratch);

/**
 * The fake agents. Each records its calls, keeps what is added to it the way the real agent shows it, and, at `killed
 * <step>` with kill-<step> in the state folder, kills the setup or uninstall that ran it. Kiro CLI copies the power's
 * folder, as the real one does; fail-<step> makes Kiro CLI's install or Amp's add fail.
 */
const killed = `killed() { if [ -f "$STATE/kill-$1" ]; then rm -f "$STATE/kill-$1"; kill -9 "$PPID"; exit 0; fi; }`;
const fakes = {
  claude: `
case "$*" in
  "plugin marketplace list --json") cat "$STATE/claude.json" 2>/dev/null || echo "[]" ;;
  "plugin marketplace add "*) echo '[{"name":"pdd-kit","source":"directory","path":"'"$4"'"}]' > "$STATE/claude.json" ;;
  "plugin marketplace remove pdd-kit") rm -f "$STATE/claude.json" ;;
esac`,
  "kiro-cli": `
power="$HOME/.kiro/powers/installed/pdd-kit"
case "$*" in
  "powers install "*)
    killed before-powers-install
    if [ -f "$STATE/fail-powers-install" ]; then exit 1; fi
    rm -rf "$power" && mkdir -p "$(dirname "$power")" && cp -R "$3" "$power"
    killed powers-install ;;
  "powers uninstall pdd-kit") rm -rf "$power"; killed powers-uninstall ;;
esac`,
  amp: `
settings="$XDG_CONFIG_HOME/amp/settings.json"
case "$*" in
  "mcp add pldb "*)
    killed before-mcp-add
    if [ -f "$STATE/fail-mcp-add" ]; then exit 1; fi
    mkdir -p "$(dirname "$settings")" && echo '{"amp.mcpServers":{"pldb":{"url":"'"$4"'"}}}' > "$settings"
    killed mcp-add ;;
  "mcp remove pldb") killed before-mcp-remove; echo '{}' > "$settings" ;;
esac`,
};

/** A temporary HOME with the pdd-kit command in place and the fake agents on a PATH that holds no real one. */
function world(name) {
  const at = join(scratch, name);
  const home = join(at, "home");
  const bin = join(at, "bin");
  const state = join(at, "state");
  for (const folder of [home, bin, state, join(home, ".local", "bin")]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(home, ".local", "bin", "pdd-kit"), "#!/bin/sh\n");
  for (const [program, body] of Object.entries(fakes)) {
    writeFileSync(join(bin, program), `#!/bin/sh\necho "${program} $*" >> "$STATE/calls.log"\n${killed}\n${body}\nexit 0\n`);
    chmodSync(join(bin, program), 0o755);
  }
  const env = { HOME: home, XDG_CONFIG_HOME: join(home, ".config"), PATH: `${bin}:/usr/bin:/bin`, STATE: state };
  return { home, state, env, power: join(home, ".kiro", "powers", "installed", "pdd-kit"), settings: join(home, ".config", "amp", "settings.json") };
}

/**
 * Runs setup or uninstall in a process of its own, which the fake agent kills at `kill` when the run gets there: the
 * step it was killed at, or "none", with its exit status, 0 or 1, when it ran to its end. A run that couldn't start,
 * ended another way, or was killed without the fake agent's kill firing, is an error, never a log entry.
 */
function run(w, command, args, kill) {
  const ran = spawnSync(process.execPath, [driver, command, ...args], { env: { ...process.env, PDD_KIT_TEST_ENV: JSON.stringify(w.env) }, encoding: "utf8" });
  if (ran.error) throw new Error(`${command} couldn't run: ${ran.error.message}`);
  const out = `${ran.stdout}${ran.stderr}`;
  const fired = kill !== undefined && !existsSync(join(w.state, `kill-${kill}`));
  if (ran.signal !== null) {
    if (ran.signal !== "SIGKILL" || !fired) throw new Error(`${command} ended by ${ran.signal}, not by the kill at ${kill ?? "no step"}: ${out}`);
    return { killed: kill, status: "none", out };
  }
  if (fired) throw new Error(`the fake agent killed ${command} at ${kill}, but it ran on and exited ${ran.status}: ${out}`);
  if (ran.status !== 0 && ran.status !== 1) throw new Error(`${command} exited ${ran.status}: ${out}`);
  return { killed: "none", status: ran.status, out };
}

/**
 * The bytes of `path` when it is a regular file, read through one open that refuses a link where the host can, and
 * O_NONBLOCK so a FIFO can't hold it; undefined for anything else.
 */
function regularFile(path) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch {
    return undefined;
  }
  try {
    return fstatSync(fd).isFile() ? readFileSync(fd) : undefined;
  } finally {
    closeSync(fd);
  }
}

/** Whether two trees hold the same names, kinds, file bytes and link targets. */
function sameTree(a, b) {
  const sa = lstatSync(a, { throwIfNoEntry: false });
  const sb = lstatSync(b, { throwIfNoEntry: false });
  if (!sa || !sb) return false;
  if (sa.isSymbolicLink() || sb.isSymbolicLink()) return sa.isSymbolicLink() && sb.isSymbolicLink() && readlinkSync(a) === readlinkSync(b);
  if (sa.isDirectory() || sb.isDirectory()) {
    if (!sa.isDirectory() || !sb.isDirectory()) return false;
    const na = readdirSync(a).sort();
    const nb = readdirSync(b).sort();
    return na.length === nb.length && na.every((n, k) => n === nb[k] && sameTree(join(a, n), join(b, n)));
  }
  const fa = regularFile(a);
  const fb = regularFile(b);
  return fa !== undefined && fb !== undefined && fa.equals(fb);
}

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
};

let calibrated;
/** The fingerprint setup records for the power PDD Kit's version installs: read from a setup that installed it. */
function calibrate() {
  const w = world("calibration");
  const ran = run(w, "setup", ["--agents", "kiro"]);
  if (ran.status !== 0) throw new Error(`the calibration setup exited ${ran.status}: ${ran.out}`);
  calibrated = readJson(join(w.home, ".pdd-kit", "setup.json"))?.kiroPower;
  if (typeof calibrated !== "string") throw new Error("a clean setup recorded no Kiro CLI power to calibrate with");
}

/** The disk as the model sees it. */
function observe(w) {
  const power = existsSync(w.power) ? (sameTree(w.power, kiroSource) ? "v1" : "x") : "none";
  const server = readJson(w.settings)?.["amp.mcpServers"]?.pldb;
  const pldb = server === undefined ? "none" : JSON.stringify(server) === JSON.stringify({ url: pldbUrl }) ? "setups" : "custom";
  const market = (readJson(join(w.state, "claude.json")) ?? []).find(entry => entry.name === "pdd-kit");
  const record = readJson(join(w.home, ".pdd-kit", "setup.json"));
  const kPower = record?.kiroPower === undefined ? "none" : record.kiroPower === calibrated ? "v1" : "x";
  return {
    power,
    pldb,
    market: market === undefined ? "none" : market.path === elsewhere ? "other" : "ours",
    recFile: record !== undefined,
    rec: { kPower, kPending: record?.kiroPending === true, ampPldb: record?.ampPldb === true, ampPending: record?.ampPending === true },
  };
}

/** The integrations a run's output named with the one command that removes each. */
const named = (out) => [...(out.includes("`kiro-cli powers uninstall pdd-kit`") ? ["kiro"] : []), ...(out.includes("`amp mcp remove pldb`") ? ["amp"] : [])];

const kills = { setup: ["before-powers-install", "powers-install", "before-mcp-add", "mcp-add"], uninstall: ["powers-uninstall", "before-mcp-remove"] };
const fails = ["powers-install", "mcp-add"];

/**
 * Whether `script` takes `step` now, given the disk the last entry saw and what the run just before named. A generated
 * script drops each step of the person's the model doesn't let the person take at that point: a power or a pldb server
 * added where one is, or a removal of an item the run just before didn't name. An edge script takes every step.
 */
function takes(script, step, now, lastNamed) {
  if (script.edge) return true;
  if (step.k === "powerByHand") return now.power === "none";
  if (step.k === "pldbByHand") return now.pldb === "none";
  if (step.k === "removedByHand") return lastNamed.includes(step.item) && (step.item === "kiro" ? now.power : now.pldb) !== "none";
  return true;
}

/**
 * Whether a saved log is the whole of `script`'s run: well-formed entries, a start, then one entry for each step the
 * script takes, in order and of its kind, a run's with its own --purge and killed at its own step or not at all.
 */
function whole(script, log) {
  if (!Array.isArray(log) || log.length === 0 || !log.every(wellFormed) || log[0].k !== "start") return false;
  let at = 1;
  let lastNamed = [];
  for (const step of script.steps) {
    if (!takes(script, step, log[at - 1], lastNamed)) continue;
    const entry = log[at];
    if (entry === undefined || entry.k !== step.k) return false;
    if ((step.k === "setup" || step.k === "uninstall") && (entry.purge !== (step.purge === true) || (entry.killed !== "none" && entry.killed !== step.kill))) return false;
    lastNamed = entry.named;
    at++;
  }
  return at === log.length;
}

/** Runs one script, step by step, and returns its log. */
function record(script) {
  const w = world(script.name);
  const { start } = script;
  if (start.market) writeFileSync(join(w.state, "claude.json"), JSON.stringify([{ name: "pdd-kit", source: "directory", path: elsewhere }]));
  if (start.power) handPower(w, false);
  if (start.pldb) handPldb(w, start.pldb);
  const log = [{ k: "start", ...observe(w), killed: "none", status: "none", purge: false, named: [] }];
  let lastNamed = [];
  for (const step of script.steps) {
    if (!takes(script, step, log[log.length - 1], lastNamed)) continue;
    if (step.k === "setup" || step.k === "uninstall") {
      if (step.kill) writeFileSync(join(w.state, `kill-${step.kill}`), "");
      if (step.fail) writeFileSync(join(w.state, `fail-${step.fail}`), "");
      const ran = run(w, step.k, step.k === "setup" ? [] : ["--yes", ...(step.purge ? ["--purge"] : [])], step.kill);
      for (const point of [...kills.setup, ...kills.uninstall]) rmSync(join(w.state, `kill-${point}`), { force: true });
      for (const point of fails) rmSync(join(w.state, `fail-${point}`), { force: true });
      lastNamed = named(ran.out);
      log.push({ k: step.k, ...observe(w), killed: ran.killed, status: ran.status, purge: step.purge === true, named: lastNamed });
      continue;
    }
    if (step.k === "powerByHand") handPower(w, step.exact);
    else if (step.k === "pldbByHand") handPldb(w, step.same ? "same" : "custom");
    else if (step.item === "kiro") rmSync(w.power, { recursive: true, force: true });
    else writeFileSync(w.settings, "{}\n");
    lastNamed = [];
    log.push({ k: step.k, ...observe(w), killed: "none", status: "none", purge: false, named: [] });
  }
  return log;
}

function handPower(w, exact) {
  mkdirSync(join(w.power, ".."), { recursive: true });
  if (exact) spawnSync("cp", ["-R", kiroSource, w.power]);
  else {
    mkdirSync(w.power, { recursive: true });
    writeFileSync(join(w.power, "plugin.json"), "{\"name\":\"pdd-kit\",\"mine\":true}\n");
  }
}

function handPldb(w, kind) {
  mkdirSync(join(w.settings, ".."), { recursive: true });
  const server = kind === "same" ? { url: pldbUrl } : { url: pldbUrl, headers: { Authorization: "Bearer mine" } };
  writeFileSync(w.settings, JSON.stringify({ "amp.mcpServers": { pldb: server } }));
}

/** A script of runs and the person's changes, from the seed. */
function generate(next, name) {
  const pick = (items) => items[Math.floor(next() * items.length)];
  const start = { market: next() < 0.3, power: next() < 0.2, pldb: next() < 0.3 ? pick(["same", "custom"]) : undefined };
  const steps = [];
  const length = 3 + Math.floor(next() * 5);
  for (let n = 0; n < length; n++) {
    const roll = next();
    if (roll < 0.15) steps.push({ k: "powerByHand", exact: next() < 0.5 });
    else if (roll < 0.25) steps.push({ k: "pldbByHand", same: next() < 0.5 });
    else if (roll < 0.32) steps.push({ k: "removedByHand", item: pick(["kiro", "amp"]) });
    else {
      const k = roll < 0.7 ? "setup" : "uninstall";
      const step = { k, purge: k === "uninstall" && next() < 0.3 };
      if (next() < 0.4) step.kill = pick(kills[k]);
      else if (k === "setup" && next() < 0.15) step.fail = pick(fails);
      steps.push(step);
    }
  }
  return { name, start, steps };
}

/** Scripts for the paths the properties are about: each run killed at each step a fake agent names, failures, and the person's changes between. */
const setupRun = (extra = {}) => ({ k: "setup", purge: false, ...extra });
const uninstallRun = (extra = {}) => ({ k: "uninstall", purge: false, ...extra });
const edges = [
  { name: "kiro-install-killed", start: {}, steps: [setupRun({ kill: "powers-install" }), setupRun(), uninstallRun(), { k: "removedByHand", item: "kiro" }, setupRun(), uninstallRun()] },
  { name: "amp-add-killed", start: {}, steps: [setupRun({ kill: "mcp-add" }), setupRun(), uninstallRun(), { k: "removedByHand", item: "amp" }, setupRun(), uninstallRun()] },
  { name: "identical-power-by-hand", start: {}, steps: [setupRun({ kill: "before-powers-install" }), { k: "powerByHand", exact: true }, setupRun(), uninstallRun()] },
  { name: "identical-pldb-by-hand", start: {}, steps: [setupRun({ kill: "before-mcp-add" }), { k: "pldbByHand", same: true }, uninstallRun(), setupRun()] },
  { name: "power-copied-after-removal", start: {}, steps: [setupRun(), uninstallRun({ kill: "powers-uninstall" }), { k: "powerByHand", exact: true }, uninstallRun()] },
  { name: "pldb-remove-killed", start: {}, steps: [setupRun(), uninstallRun({ kill: "before-mcp-remove" }), uninstallRun(), setupRun()] },
  { name: "install-fails", start: {}, steps: [setupRun({ fail: "powers-install" }), setupRun({ fail: "mcp-add" }), setupRun(), uninstallRun()] },
  { name: "purge-after-stopped", start: {}, steps: [setupRun({ kill: "powers-install" }), uninstallRun({ purge: true }), setupRun(), uninstallRun({ purge: true })] },
  { name: "other-sources", start: { market: true, power: true, pldb: "custom" }, steps: [setupRun(), uninstallRun(), setupRun({ kill: "before-mcp-add" }), uninstallRun()] },
];

const kinds = ["start", "setup", "uninstall", "powerByHand", "pldbByHand", "removedByHand"];
const isOneOf = (values) => (value) => values.includes(value);
const isBoolean = (value) => typeof value === "boolean";
/** Whether `object`'s own keys are exactly `keys`. */
const hasKeys = (object, keys) => Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));

/** Whether `entry` is a log entry of the shape TraceSetupProtocol.tla reads, with a value it knows in every field. */
function wellFormed(entry) {
  if (entry === null || typeof entry !== "object" || entry.rec === null || typeof entry.rec !== "object") return false;
  const { rec } = entry;
  return hasKeys(entry, ["k", "power", "pldb", "market", "recFile", "rec", "killed", "status", "purge", "named"])
    && hasKeys(rec, ["kPower", "kPending", "ampPldb", "ampPending"]) && isOneOf(kinds)(entry.k) && isOneOf(["none", "v1", "x"])(entry.power) && isOneOf(["none", "setups", "custom"])(entry.pldb)
    && isOneOf(["none", "ours", "other"])(entry.market) && isBoolean(entry.recFile)
    && isOneOf(["none", "v1", "x"])(rec.kPower) && isBoolean(rec.kPending) && isBoolean(rec.ampPldb) && isBoolean(rec.ampPending)
    && isOneOf(["none", ...kills.setup, ...kills.uninstall])(entry.killed) && isOneOf(["none", 0, 1])(entry.status)
    && isBoolean(entry.purge) && Array.isArray(entry.named) && entry.named.every(isOneOf(["kiro", "amp"]));
}

/**
 * A well-formed entry as a TLA+ record, written from its known fields only: every value is one of a fixed few strings,
 * a boolean or 0 or 1, so JSON's quoting is TLA+'s.
 */
function tlaEntry(entry) {
  const text = (value) => JSON.stringify(value);
  const truth = (value) => (value ? "TRUE" : "FALSE");
  const { rec } = entry;
  return `[k |-> ${text(entry.k)}, power |-> ${text(entry.power)}, pldb |-> ${text(entry.pldb)}, market |-> ${text(entry.market)}, `
    + `recFile |-> ${truth(entry.recFile)}, rec |-> [kPower |-> ${text(rec.kPower)}, kPending |-> ${truth(rec.kPending)}, `
    + `ampPldb |-> ${truth(rec.ampPldb)}, ampPending |-> ${truth(rec.ampPending)}], killed |-> ${text(entry.killed)}, `
    + `status |-> ${entry.status === "none" ? text("none") : String(entry.status)}, purge |-> ${truth(entry.purge)}, `
    + `named |-> {${entry.named.map(text).join(", ")}}]`;
}

/**
 * Asks TLC whether SetupProtocol can take the recorded log, through pdd-kit's own TLC wrapper: `agrees`, `disagrees`
 * or `error`, as verdict.mjs reads the wrapper's run, with why an error is one.
 */
async function replay(name, log) {
  const dir = join(scratch, "tlc", name);
  mkdirSync(join(dir, "tmp"), { recursive: true });
  copyFileSync(join(here, "..", "SetupProtocol.tla"), join(dir, "SetupProtocol.tla"));
  copyFileSync(join(here, "TraceSetupProtocol.tla"), join(dir, "TraceSetupProtocol.tla"));
  writeFileSync(join(dir, "MCTrace.tla"), `---- MODULE MCTrace ----\nEXTENDS TraceSetupProtocol\nTheLog == <<\n  ${log.map(tlaEntry).join(",\n  ")}\n>>\n====\n`);
  const killCount = log.filter(entry => entry.killed !== "none").length;
  writeFileSync(join(dir, "MCTrace.cfg"), `CONSTANTS\n    MaxKills = ${killCount}\n    Fixed = TRUE\n    Log <- TheLog\nINIT TraceInit\nNEXT TraceNext\nINVARIANT TraceUnfinished\nCHECK_DEADLOCK FALSE\n`);
  const run = await new Promise(done => {
    const env = { ...process.env, JAVA_TOOL_OPTIONS: `-Djava.io.tmpdir=${join(dir, "tmp")}` };
    const child = spawn(process.execPath, [pddKit, "tool", "tla", "tlc", "--config", join(dir, "MCTrace.cfg"), join(dir, "MCTrace.tla"), "-workers", "1"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => (stdout += chunk));
    child.stderr.on("data", chunk => (stderr += chunk));
    child.on("error", error => done({ stdout, stderr: `${stderr}${error.message}`, code: null, signal: null }));
    child.on("close", (code, signal) => done({ stdout, stderr, code, signal }));
  });
  return runVerdict(run);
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
const generated = Array.from({ length: cases }, (_, n) => generate(next, `generated-${n + 1}`));
const all = [...edges.map(edge => ({ ...edge, edge: true })), ...generated];
const unsaved = saved === undefined ? [] : all.filter(script => !whole(script, saved[script.name])).map(script => script.name);
const logs = {};
/** Each trace's verdict, `agrees`, `disagrees` or `error`, and in record-only mode how many runs were recorded. */
const verdicts = new Map();
let recorded = 0;
const examples = [];
const errors = [];
try {
  if (unsaved.length) {
    console.error(`PDD_RECORDED holds no whole run for ${unsaved.join(", ")}; nothing was replayed. Unset it to record new runs.`);
    process.exitCode = 2;
  } else {
    if (saved === undefined) calibrate();
    await pool(all, parallel, async script => {
      try {
        const log = saved === undefined ? record(script) : saved[script.name];
        logs[script.name] = log;
        if (recordOnly) {
          recorded++;
          return;
        }
        const { verdict, detail } = await replay(script.name, log);
        verdicts.set(script.name, verdict);
        console.log(`${script.name}: ${verdict}${detail ? `: ${detail}` : ""} (${log.length - 1} steps, ${log.filter(entry => entry.killed !== "none").length} killed)`);
        if (verdict === "error") errors.push(`${script.name}: ${detail}`);
        if (verdict !== "agrees" && examples.length < 5) examples.push({ trace: script.name, verdict, log });
      } catch (error) {
        verdicts.set(script.name, "error");
        errors.push(`${script.name}: ${error.message}`);
        console.log(`${script.name}: error: ${error.message}`);
      }
    });
    if (process.env.PDD_SAVE) writeFileSync(process.env.PDD_SAVE, JSON.stringify(logs));
  }
} finally {
  if (!process.env.PDD_KEEP) {
    const found = lstatSync(scratch);
    if (found.isSymbolicLink() || !found.isDirectory() || realpathSync(scratch) !== scratchReal) throw new Error(`${scratch} is no longer this run's scratch folder; nothing was removed`);
    rmSync(scratch, { recursive: true });
  } else console.log(`kept ${scratch}`);
}
if (!unsaved.length && recordOnly) {
  // Recording replays nothing, so it prints no summary of checked traces: only what it recorded, and its exit status.
  console.log(`recorded ${recorded} of ${all.length} runs${errors.length ? `; errors: ${errors.join("; ")}` : ""}`);
  if (errors.length || recorded !== all.length) process.exitCode = 1;
} else if (!unsaved.length) {
  // The summary counts as replayed only the traces TLC judged; a planned trace with no verdict is an error, and every
  // trace that didn't agree is a disagreement, as replay-rules.ts counts them.
  const notRun = all.filter(script => !verdicts.has(script.name)).map(script => script.name);
  if (notRun.length) errors.push(`${notRun.length} traces never ran: ${notRun.join(", ")}`);
  if (errors.length) console.log(`errors: ${errors.join("; ")}`);
  const judged = (scripts) => scripts.filter(script => verdicts.get(script.name) === "agrees" || verdicts.get(script.name) === "disagrees").length;
  const disagreements = disagreementsOf(all.map(script => script.name), verdicts);
  console.log(JSON.stringify({ cases: judged(generated), edge_cases: judged(edges), disagreements, replayed: judged(all), examples }));
  if (errors.length) process.exitCode = 1;
}
