import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { agents } from "../../../../packages/setup/src/agents.ts";
import { machineFor, readState, writeState } from "../../../../packages/setup/src/machine.ts";
import { offerStatusLine } from "../../../../packages/setup/src/status-line.ts";

const cases = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(cases) && cases >= 0);
const seed = process.env.PDD_SEED ?? "645";
let draws = 0;
const pick = (...items) => items[createHash("sha256").update(`${seed}:${draws++}`).digest().readUInt32BE() % items.length];
const flag = () => pick(true, false);
const file = (body, link = false) => ({ body, link });
const absent = file("gone"), broken = file("gone", true), live = file("empty", true), listed = file("kit", true);
const offer = (route, input, mode = "yes", path = "Ann Lee", dry = false) => ({ route, files: [input], mode, path, dry });
const plugin = (route, files, dry = false) => ({ route, files, mode: "none", dry });
const edges = [
  offer("claude", broken), offer("claude", live), offer("copilot", live, "ask", "50%"), offer("droid", broken, "skip"),
  offer("copilot", broken, "prior"), offer("claude", broken, "no"), offer("droid", broken, "ask"), offer("claude", broken, "yes", "Ann", true),
  offer("winCopilot", absent), offer("winCopilot", absent, "yes", "%USERNAME%"), offer("winCopilot", live, "yes", "50%"),
  offer("winCopilot", broken, "ask", "50%"), offer("winCopilot", broken, "no", "%"), offer("winCopilot", broken),
  plugin("install", [broken, broken, absent]), plugin("uninstall", [broken, broken, broken]),
  plugin("install", [broken, absent, absent]), plugin("install", [absent, broken, absent]), plugin("install", [live, listed, broken]),
  plugin("install", [absent, live, broken], true), plugin("install", [file("invalid"), broken, absent]),
  plugin("uninstall", [broken, listed, listed]), plugin("uninstall", [listed, broken, listed]), plugin("uninstall", [listed, listed, broken]),
  plugin("uninstall", [absent, live, listed]), plugin("uninstall", [listed, live, listed], true),
];
function generate() {
  const route = pick("claude", "droid", "copilot", "winCopilot", "install", "uninstall");
  const bodies = ["gone", "empty", "invalid", "unreadable"];
  if (route === "install" || route === "uninstall") {
    return plugin(route, Array.from({ length: 3 }, () => file(pick(...bodies, "kit"), flag())), flag());
  }
  return offer(route, file(pick(...bodies), flag()), pick("yes", "ask", "no", "skip", "prior"), pick("Ann Lee", "50%", "%USERNAME%"), flag());
}

const stat = path => lstatSync(path, { throwIfNoEntry: false });
function fixture(path, input, url, command) {
  const key = path.endsWith("cli.json") ? "plugins" : "plugin";
  const target = `${path}.target`;
  mkdirSync(dirname(path), { recursive: true });
  if (input.link) symlinkSync(target, path, "file");
  if (input.body === "unreadable") mkdirSync(input.link ? target : path);
  else if (input.body !== "gone") {
    const config = { theme: "mine" };
    if (!command) config[key] = input.body === "kit" ? ["other", url] : ["other"];
    writeFileSync(path, input.body === "invalid" ? "{" : JSON.stringify(config));
  }
  return () => {
    const link = stat(path)?.isSymbolicLink() ?? false;
    if (link) assert.equal(readlinkSync(path), target);
    const content = stat(link ? target : path);
    if (!content) return file("gone", link);
    if (content.isDirectory()) return file("unreadable", link);
    const text = readFileSync(path, "utf8");
    if (text === "{") return file("invalid", link);
    const config = JSON.parse(text);
    if (input.body === "empty" || input.body === "kit") assert.equal(config.theme, "mine");
    if (command) {
      if (!Object.hasOwn(config, "statusLine")) return file("empty", link);
      assert.equal(config.statusLine.command, command);
      return file("kit", link);
    }
    const plugins = config[key];
    assert.deepEqual(plugins.filter(item => item !== url), input.body === "gone" ? [] : ["other"]);
    return file(plugins.includes(url) ? "kit" : "empty", link);
  };
}

const replies = new Map([
  [undefined, "skip"], ["status line added", "added"], ["no status line, as you chose", "declined"],
  ["would ask about the status line", "wouldAsk"], ["status line would be added", "wouldAdd"],
  ["kept things as they are: the pdd-kit command's path holds a %, which cmd.exe reads as a variable even inside quotes", "percent"],
  ["installed", "installed"], ["already in the plugin list", "already"], ["removed", "removed"], ["nothing to remove", "nothing"],
]);
function reply(outcome, paths) {
  if (outcome.ok) {
    assert.ok(replies.has(outcome.done), outcome.done);
    return { result: replies.get(outcome.done), failedAt: 0 };
  }
  const index = paths.findIndex(path => outcome.why.includes(path));
  assert.notEqual(index, -1, outcome.why);
  const path = paths[index];
  if (outcome.why.includes(" is a link to ")) {
    assert.equal(outcome.why, `${path} is a link to ${path}.target, which isn't there; fix or remove the link, then run setup again`);
    return { result: "dangling", failedAt: index + 1 };
  }
  const invalid = outcome.why.includes("isn't valid JSON");
  assert.ok(invalid || outcome.why.startsWith("couldn't read "), outcome.why);
  return { result: invalid ? "invalid" : "unreadable", failedAt: index + 1 };
}

async function record(home, { route, mode, dry, files, path }) {
  const windows = route === "winCopilot";
  const id = mode === "none" ? "opencode" : windows ? "copilot" : route;
  const agent = agents.find(a => a.id === id);
  const env = { HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: join(home, "tools") };
  const machine = machineFor({ env, platform: windows ? "win32" : "linux", dryRun: dry, app: join(home, "app"), say() {} });
  if (mode !== "none") machine.command = windows ? `C:\\Users\\${path}\\pdd-kit.cmd` : `/home/${path}/pdd-kit`;
  const req = { route, mode, dry, percent: mode !== "none" && machine.command.includes("%") };
  const command = mode === "none" ? undefined : `${windows ? `"${machine.command}"` : `'${machine.command}'`} tool progress status-line ${id}`;
  const url = pathToFileURL(join(machine.app, "apps", "opencode-plugin")).href;
  const paths = mode === "none" ? ["opencode", "tui", "cli"].map(name => join(machine.configHome, "opencode", `${name}.json`)) : [agent.statusLine.settings(machine)];
  const observations = paths.map((name, i) => fixture(name, files[i], url, command));
  const entry = observations.map(read => read());
  assert.deepEqual(entry, files);
  const state = mode === "prior" ? { statusLine: { [id]: { declined: true } } } : {};
  if (mode === "prior") writeState({ ...machine, dryRun: false }, state);
  let asked = false;
  const ask = async () => { asked = true; return "yes"; };
  const choice = mode === "yes" || mode === "no" ? mode : undefined;
  const outcome = mode === "none" ? agent[route](undefined, machine, state) : await offerStatusLine(agent, machine, state, choice, mode === "skip" ? undefined : ask);
  const disk = observations.map(read => read());
  const saved = state.statusLine?.[id];
  const rec = !saved ? "none" : saved.declined ? "declined" : saved.created ? "created" : "edited";
  assert.deepEqual(readState(machine), state);
  if (!saved) assert.equal(stat(join(machine.dataHome, "setup.json")), undefined);
  assert.equal(stat(join(machine.dataHome, "statusline", `${id}.json`)), undefined);
  return { req, entry, disk, asked, rec, ...reply(outcome, paths) };
}

function tla(value) {
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `<<${value.map(tla).join(",\n")}>>`;
  return `[${Object.entries(value).map(([key, item]) => `${key} |-> ${tla(item)}`).join(", ")}]`;
}

const scratch = mkdtempSync(join(tmpdir(), "eligibility-"));
try {
  const runs = [];
  for (const scenario of [...edges, ...Array.from({ length: cases }, generate)]) runs.push(await record(join(scratch, String(runs.length)), scenario));
  const here = import.meta.dirname;
  for (const name of ["TraceEligibility.tla", "TraceEligibility.cfg"]) copyFileSync(join(here, name), join(scratch, name));
  copyFileSync(join(here, "..", "StatusLineEligibility.tla"), join(scratch, "StatusLineEligibility.tla"));
  writeFileSync(join(scratch, "Calls.tla"), `---- MODULE Calls ----\nRuns == ${tla(runs)}\n====\n`);
  const cli = resolve(here, "../../../../bin/pdd-kit.mjs");
  const check = spawnProgramSync(thisNode, [cli, "tool", "tla", "tlc", join(scratch, "TraceEligibility.tla")], { cwd: scratch, encoding: "utf8" });
  if (check.status !== 0 || !check.stdout.startsWith("PASS:")) {
    console.error(check.error ?? check.stderr + check.stdout);
    process.exitCode = check.status === 125 ? 125 : 1;
  } else {
    assert.ok(check.stdout.includes(`initial states: ${runs.length} distinct states generated`));
    console.log(check.stdout.split("\n")[0]);
    console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: runs.length, examples: [] }));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
