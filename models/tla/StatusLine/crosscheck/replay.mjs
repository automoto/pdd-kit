import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { closeSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { agents } from "../../../../packages/setup/src/agents.ts";
import { machineFor, readState } from "../../../../packages/setup/src/machine.ts";
import { listedStatusLine, offerStatusLine, restoreStatusLine } from "../../../../packages/setup/src/status-line.ts";

const agent = agents.find(a => a.id === "claude");
const cases = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(cases) && cases >= 0);
const seed = process.env.PDD_SEED ?? "639";
let draws = 0;
const pick = (...values) => values[createHash("sha256").update(`${seed}:${draws++}`).digest().readUInt32BE() % values.length];
const mode = () => pick("yes", "yes", "askYes", "askNo", "no", "skip");
const dry = () => pick(false, false, false, true);
const generated = () => ({
  first: pick("missing", "empty", "mine", "bad"), mode: mode(), dry: dry(), declined: dry(), existing: dry(),
  during: pick(undefined, "mine", "empty", "bad", "kit1"),
  retry: { file: pick("A", "B"), cmd: pick("kit1", "kit2"), clear: dry(), mode: mode(), dry: dry() },
  edit: pick(undefined, "extra", "empty", "theirs", "missing", "bad"),
  saved: pick(undefined, "changed", "missing", "link"), mismatch: dry(), preview: dry(),
});
const edges = [
  {}, { mode: "no" }, { mode: "skip" }, { mode: "askNo" }, { mode: "askYes", declined: true }, { declined: true },
  { mode: "askYes", during: "mine" }, { first: "mine", mode: "askYes", during: "bad" }, { first: "mine", dry: true },
  { first: "mine", mode: "askYes", appears: true }, { mode: "askNo", appears: true },
  { first: "mine", retry: { file: "B", mode: "askNo" } }, { retry: { file: "B" } }, { retry: { clear: true, mode: "askNo" } },
  { first: "mine", retry: { clear: true } }, { retry: { cmd: "kit2" } }, { first: "mine", retry: { cmd: "kit2" } },
  { first: "mine", mismatch: true }, { first: "mine", edit: "theirs" }, { first: "mine", edit: "extra" }, { edit: "extra" },
  { first: "mine", saved: "link" }, { first: "mine", saved: "changed" }, { first: "mine", preview: true }, { edit: "bad" },
];

const commands = { mine: "echo sky", theirs: "echo night", kit1: "'/kit1' tool progress status-line claude", kit2: "'/kit2' tool progress status-line claude" };
const mine = '{"command":"echo sky"}\n';
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
function savedCommand(path) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  } catch (error) {
    if (error.code === "ENOENT") return { kind: "missing" };
    if (error.code === "ELOOP") return { kind: "link" };
    throw error;
  }
  try {
    const bytes = readFileSync(fd);
    return { kind: bytes.toString("utf8") === mine ? "mine" : "changed", hash: hash(bytes) };
  } finally {
    closeSync(fd);
  }
}
function line(setting) {
  if (setting === undefined) return "empty";
  const name = Object.keys(commands).find(k => commands[k] === setting.command);
  assert.ok(name, "unrecognized statusLine");
  return name;
}
function file(path) {
  if (!existsSync(path)) return { line: "missing", extra: false };
  const text = readFileSync(path, "utf8");
  if (text === "{") return { line: "bad", extra: false };
  const config = JSON.parse(text);
  return { line: line(config.statusLine), extra: config.theme === "night" };
}
function change(path, value) {
  if (value === undefined) return;
  if (value === "missing") return rmSync(path, { force: true });
  if (value === "bad") return writeFileSync(path, "{");
  if (value === "extra") {
    if (["bad", "missing"].includes(file(path).line)) return;
    return writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, "utf8")), theme: "night" }));
  }
  writeFileSync(path, JSON.stringify(value === "empty" ? {} : { statusLine: { type: "command", command: commands[value] } }));
}
function reply(outcome) {
  if (outcome === undefined) return "none";
  if (!outcome.ok) return "problem";
  if (outcome.done === undefined) return "skip";
  const names = [
    ["status line added", "added"], ["status line already set", "set"], ["no status line", "declined"],
    ["setup already manages", "other"], ["won't reuse", "saved"], ["changed while setup asked", "stale"], ["would", "dry"], ["changed after uninstall", "unbound"],
    ["removed the settings file", "removed"], ["put back the status line", "put"], ["is as it was", "same"], ["changed since setup set it", "changed"],
  ];
  const found = names.find(([text]) => outcome.done.includes(text));
  assert.ok(found, outcome.done);
  return found[1];
}

async function record(home, scenario) {
  const machine = machineFor({ env: { HOME: home, PDD_KIT_TOOLS_HOME: join(home, "tools") }, platform: "linux", dryRun: false, say() {} });
  const paths = { A: join(home, "A", "settings.json"), B: join(home, "B", "settings.json") };
  const saved = join(machine.dataHome, "statusline", "claude.json");
  for (const path of [paths.A, paths.B, saved]) mkdirSync(dirname(path), { recursive: true });
  change(paths.A, scenario.first);
  if (scenario.existing) writeFileSync(saved, "other");
  const state = scenario.declined ? { statusLine: { claude: { declined: true } } } : {};
  function observe(command = savedCommand(saved)) {
    const r = state.statusLine?.claude;
    const kind = !r ? "none" : r.declined ? "declined" : "live";
    const rec = {
      kind, file: r?.settings === paths.B ? "B" : "A", created: r?.created ?? false,
      before: line(r?.before), wrote: line(r?.wrote), original: r?.original !== undefined,
    };
    if (kind === "live") assert.equal(r.settings, paths[rec.file]);
    return { A: file(paths.A), B: file(paths.B), rec, saved: command.kind };
  }
  const script = [];
  async function offer({ file: profile = "A", mode = "yes", dry: preview = false, cmd = "kit1", during, appears, clear }) {
    if (clear) change(paths.A, "empty");
    const req = { file: profile, mode, cmd, dry: preview, again: script.length > 0, bound: false };
    const m = { ...machine, env: { ...machine.env, CLAUDE_CONFIG_DIR: dirname(paths[profile]) }, dryRun: preview, command: `/${cmd}` };
    const input = observe();
    let asked = false;
    let seen = input;
    const ask = async () => {
      asked = true;
      if (appears) writeFileSync(saved, "other");
      if (mode === "askYes") change(paths[profile], during);
      seen = observe();
      return mode === "askYes" ? " Yes " : "";
    };
    const choice = ["no", "yes"].includes(mode) ? mode : undefined;
    const outcome = await offerStatusLine(agent, m, state, choice, mode === "skip" ? undefined : ask);
    const result = reply(outcome);
    const command = savedCommand(saved);
    if (result === "added") {
      const r = state.statusLine.claude;
      assert.deepEqual(readState(m), state);
      assert.equal(r.written, hash(readFileSync(paths[profile])));
      if (r.original !== undefined) assert.equal(r.original, command.hash);
    }
    script.push({ req, input, during: seen[profile].line, duringSaved: seen.saved, asked, reply: result, output: observe(command) });
  }
  await offer(scenario);
  if (scenario.retry && script[0].reply === "added") await offer(scenario.retry);
  const listed = listedStatusLine(agent, state)?.binding;
  change(paths.A, scenario.edit);
  if (scenario.saved) {
    rmSync(saved, { force: true });
    if (scenario.saved === "changed") writeFileSync(saved, "other");
    if (scenario.saved === "link") {
      writeFileSync(join(home, "target"), mine);
      symlinkSync(join(home, "target"), saved);
    }
  }
  const input = observe();
  const req = { file: input.rec.file, mode: "restore", cmd: "", dry: !!scenario.preview, again: false, bound: !scenario.mismatch };
  const outcome = restoreStatusLine(agent, { ...machine, dryRun: req.dry }, state, scenario.mismatch ? "different listing" : listed);
  script.push({ req, input, during: "", asked: false, reply: reply(outcome), output: observe() });
  return script;
}

function tla(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (Array.isArray(value)) return `<<${value.map(tla).join(",\n")}>>`;
  return `[${Object.entries(value).map(([key, item]) => `${key} |-> ${tla(item)}`).join(", ")}]`;
}

const scratch = mkdtempSync(join(tmpdir(), "status-line-replay-"));
try {
  const scenarios = [...edges, ...Array.from({ length: cases }, generated)];
  const runs = [];
  for (const [i, scenario] of scenarios.entries()) runs.push(await record(join(scratch, String(i)), scenario));
  const here = import.meta.dirname;
  for (const f of ["TraceStatusLine.tla", "TraceStatusLine.cfg"]) copyFileSync(join(here, f), join(scratch, f));
  copyFileSync(join(here, "..", "StatusLine.tla"), join(scratch, "StatusLine.tla"));
  writeFileSync(join(scratch, "StatusLineRuns.tla"), `---- MODULE StatusLineRuns ----\nRuns == ${tla(runs)}\n====\n`);
  const cli = resolve(here, "../../../../bin/pdd-kit.mjs");
  const checked = spawnProgramSync(thisNode, [cli, "tool", "tla", "tlc", join(scratch, "TraceStatusLine.tla")], { encoding: "utf8", cwd: scratch });
  if (checked.status !== 0 || !checked.stdout.startsWith("PASS:")) {
    console.error(checked.error ?? checked.stderr + checked.stdout);
    process.exitCode = checked.status === 125 ? 125 : 1;
  } else {
    console.log(checked.stdout.split("\n")[0]);
    console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: runs.length, examples: [] }));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
