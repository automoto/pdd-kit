import "./support/setup.ts";
import { home, temporary } from "./support/hermetic.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import assert from "node:assert/strict";
import { closeSync, mkdirSync, openSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";
import { join } from "node:path";
import { test } from "node:test";

import { progressHook } from "../src/progress/agent-progress.ts";
import { runUpdate, type UpdateCall } from "../src/update.ts";
import { compareVersions, latestStableRelease, refreshLatestRelease, updateNotice } from "../src/update-check.ts";

const day = 24 * 60 * 60 * 1000;
const now = 1_800_000_000_000;
const notice = "PDD Kit 0.0.9 is available (installed: 0.0.8). Run `pdd-kit update` to update.";

function homeWith(state?: object): NodeJS.ProcessEnv {
  const HOME = home();
  if (state) {
    mkdirSync(join(HOME, ".pdd-kit", "state"), { recursive: true });
    writeFileSync(join(HOME, ".pdd-kit", "state", "update-check.json"), JSON.stringify(state));
  }
  return { HOME, USERPROFILE: HOME };
}

const stateOf = (env: NodeJS.ProcessEnv) => JSON.parse(readFileSync(join(env.HOME!, ".pdd-kit", "state", "update-check.json"), "utf8"));

test("compareVersions orders releases by number, a prerelease before its release", () => {
  assert.equal(compareVersions("0.0.10", "0.0.9"), 1);
  assert.equal(compareVersions("v0.0.9", "0.0.9"), 0);
  assert.equal(compareVersions("0.0.9-rc.1", "0.0.9"), -1);
  assert.equal(compareVersions("0.0.9-rc.10", "0.0.9-rc.2"), 1);
  assert.equal(compareVersions("0.1.0", "0.0.99"), 1);
  assert.equal(compareVersions("latest", "0.0.9"), undefined);
  assert.equal(compareVersions("1.0.9007199254740993", "1.0.9007199254740992"), 1);
  assert.equal(compareVersions("1.0.0-rc.9007199254740992", "1.0.0-rc.9007199254740993"), -1);
  assert.equal(compareVersions("1.0.0-rc.1", "0.99.999"), 1);
});

const native = { skip: needsNativeAddon };
const markedApp = temporary();
writeFileSync(join(markedApp, ".pdd-kit-installer"), "");

test("a release extracted without the installer's marker never suggests an in-place update", async () => {
  const env = homeWith({ latest: "0.0.9" });
  let lookups = 0;
  assert.equal(updateNotice({ env, installed: "0.0.8", app: temporary(), now, refresh: () => lookups++ }), undefined);
  await new Promise(done => setImmediate(done));
  assert.equal(lookups, 0);
  assert.deepEqual(stateOf(env), { latest: "0.0.9" });
});

test("invalid cache times recover and a clock correction postpones checks by at most one day", native, async () => {
  let lookups = 0;
  const opts = { app: markedApp, installed: "0.0.8", now, refresh: () => lookups++ };
  const corrupt = homeWith({ checkedAt: "bad", shownAt: null, latest: "0.0.9", shown: "0.0.9" });
  assert.equal(updateNotice({ ...opts, env: corrupt }), notice);
  const env = homeWith({ ...stateOf(corrupt), checkedAt: now + day * 365, shownAt: now + day * 365 });
  assert.equal(updateNotice({ ...opts, env }), undefined);
  assert.equal(updateNotice({ ...opts, env, now: now + day - 1 }), undefined);
  assert.equal(updateNotice({ ...opts, env, now: now + day }), notice);
  await new Promise(done => setImmediate(done));
  assert.equal(lookups, 2);
});

test("updateNotice shows a newer release once a day, and never for a source checkout or with checks off", native, () => {
  const refreshed: string[] = [];
  const refresh = () => void refreshed.push("looked up");
  const env = homeWith({ checkedAt: now - 1000, latest: "0.0.9" });
  assert.equal(updateNotice({ app: markedApp, env, installed: "0.0.8", now, refresh }), notice);
  assert.equal(updateNotice({ app: markedApp, env, installed: "0.0.8", now: now + 1000, refresh }), undefined, "again the same day");
  assert.deepEqual(refreshed, [], "the last lookup is under a day old");
  assert.equal(updateNotice({ app: markedApp, env: homeWith({ checkedAt: now, latest: "0.0.9", shown: "0.0.9", shownAt: now - day }), installed: "0.0.8", now, refresh }), notice, "a day later");
  assert.equal(updateNotice({ app: markedApp, env: homeWith({ checkedAt: now, latest: "0.0.8" }), installed: "0.0.8", now, refresh }), undefined, "up to date");
  assert.equal(updateNotice({ app: markedApp, env: homeWith({ checkedAt: now, latest: "0.0.7" }), installed: "0.0.8", now, refresh }), undefined, "never older");
  assert.equal(updateNotice({ app: markedApp, env: homeWith({ checkedAt: now, latest: "0.0.9" }), installed: "0.0.0", now, refresh }), undefined, "a source checkout");
  for (const off of [{ PDD_KIT_NO_UPDATE_CHECK: "1" }, { PDD_KIT_OFFLINE: "1" }]) {
    assert.equal(updateNotice({ app: markedApp, env: { ...homeWith({ checkedAt: now, latest: "0.0.9" }), ...off }, installed: "0.0.8", now, refresh }), undefined, JSON.stringify(off));
  }
  assert.deepEqual(refreshed, []);
});

test("updateNotice starts one lookup when the last is a day old, and doesn't wait for it", native, async () => {
  const env = homeWith({ checkedAt: now - day - 1 });
  let lookups = 0;
  const refresh = () => new Promise<void>(() => void lookups++);
  assert.equal(updateNotice({ app: markedApp, env, installed: "0.0.8", now, refresh }), undefined, "nothing known yet");
  assert.equal(updateNotice({ app: markedApp, env, installed: "0.0.8", now: now + 1, refresh }), undefined);
  await new Promise(done => setImmediate(done));
  assert.equal(lookups, 1, "the first claims the day's lookup");
  assert.equal(stateOf(env).checkedAt, now);
});

test("timestamps outside the proof's integer domain cannot start a lookup or show a notice", async () => {
  let lookups = 0;
  for (const time of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const env = homeWith({ latest: "0.0.9" });
    assert.equal(updateNotice({ app: markedApp, env, installed: "0.0.8", now: time, refresh: () => lookups++ }), undefined);
    assert.deepEqual(stateOf(env), { latest: "0.0.9" });
  }
  await new Promise(done => setImmediate(done));
  assert.equal(lookups, 0);
});

test("overlapping agents cannot both claim the notice or the lookup", native, async () => {
  const env = homeWith({ latest: "0.0.9" });
  const binding = await loadNativeBinding();
  const lock = openSync(join(env.HOME!, ".pdd-kit", "state", "update-check.json.lock"), "w");
  let lookups = 0;
  const options = { app: markedApp, env, installed: "0.0.8", now, refresh: () => lookups++ };
  try {
    assert.ok(binding.installLockTry(lock));
    assert.equal(updateNotice(options), undefined);
    assert.deepEqual(stateOf(env), { latest: "0.0.9" });
  } finally {
    closeSync(lock);
  }
  assert.equal(updateNotice(options), notice);
  assert.equal(updateNotice({ ...options, now: now - 1 }), undefined, "a clock rollback doesn't renew either claim");
  await new Promise(done => setImmediate(done));
  assert.equal(lookups, 1);
  assert.deepEqual(stateOf(env), { latest: "0.0.9", shown: "0.0.9", checkedAt: now - 1, shownAt: now - 1 });
});

test("a background lookup keeps its result if a notice briefly holds the lock", native, async () => {
  const env = homeWith({ checkedAt: now });
  const binding = await loadNativeBinding();
  const lock = openSync(join(env.HOME!, ".pdd-kit", "state", "update-check.json.lock"), "w");
  assert.ok(binding.installLockTry(lock));
  const refresh = refreshLatestRelease(env, async () => Response.json({ tag_name: "0.0.9" }));
  await new Promise(done => setImmediate(done));
  closeSync(lock);
  await refresh;
  assert.deepEqual(stateOf(env), { checkedAt: now, latest: "0.0.9" });
});

test("GitHub CLI looks up the release without prompting and preserves a legacy tag", { skip: process.platform === "win32" }, async () => {
  const bin = temporary();
  writeFileSync(join(bin, "gh"), `#!/bin/sh
[ "$GH_PROMPT_DISABLED" = 1 ] && [ "$*" = 'api --hostname github.com repos/githubnext/pdd-kit/releases/latest --jq .tag_name' ] || exit 1
echo v0.0.10
`, { mode: 0o700 });
  assert.equal(await latestStableRelease(undefined, { ...homeWith(), PATH: bin }), "v0.0.10");
});

test("refreshLatestRelease keeps GitHub's latest stable release, and nothing when the lookup fails", native, async () => {
  const env = homeWith({ checkedAt: 1, shown: "0.0.8", shownAt: 2 });
  const answer = (status: number, body: object) => async () => new Response(JSON.stringify(body), { status });
  await refreshLatestRelease(env, answer(200, { tag_name: "0.0.9" }));
  assert.deepEqual(stateOf(env), { checkedAt: 1, shown: "0.0.8", shownAt: 2, latest: "0.0.9" });
  await assert.rejects(refreshLatestRelease(env, answer(500, {})));
  for (const tag_name of ["0.1.0-rc.1", "tools-1.0.0", "vv0.0.9", "v0.0.0", "0.0.0", "0.0.10\n", ["0.0.9"]]) {
    await assert.rejects(refreshLatestRelease(env, answer(200, { tag_name })), /no stable release tag/);
  }
  assert.equal(stateOf(env).latest, "0.0.9");
});

test("the hook shows the notice: alone at session start, above the progress line after a tool", async () => {
  const cwd = temporary();
  const call = (shown: string | undefined) => ({ input: Buffer.from(JSON.stringify({ session_id: "s", cwd })), env: homeWith(), cwd, updateNotice: () => shown });
  assert.equal(await progressHook("session-start", call(notice)), `${JSON.stringify({ systemMessage: notice })}\n`);
  assert.equal(await progressHook("session-start", call(undefined)), "", "plain stdout at session start would reach the model");
  assert.equal(await progressHook("gemini", call(notice)), `${JSON.stringify({ systemMessage: notice })}\n`);
  assert.equal(await progressHook("copilot", call(notice)), `${JSON.stringify({ type: "progress", message: notice })}\n`);
  assert.equal(await progressHook("copilot", call(undefined)), "");
});

function release(setup?: object) {
  const app = temporary();
  writeFileSync(join(app, ".pdd-kit-installer"), "");
  const env = homeWith();
  const record = join(env.HOME!, ".pdd-kit", "setup.json");
  mkdirSync(join(env.HOME!, ".pdd-kit"), { recursive: true });
  if (setup) writeFileSync(record, JSON.stringify(setup));
  const runs: { program: string; args: string[]; stdin?: string; env: NodeJS.ProcessEnv }[] = [];
  const lines: string[] = [];
  const io = { out: (text: string) => void lines.push(text), err: (text: string) => void lines.push(text) };
  const call = (latest: string | Error, status = 0): UpdateCall => ({
    env, app, installed: "0.0.8", platform: "linux",
    latest: async () => { if (latest instanceof Error) throw latest; return latest; },
    run: async (program, args, options) => { runs.push({ program, args, ...options }); return status; },
  });
  return { app, env, record, io, runs, lines, call };
}

test("pdd-kit update runs the installed installer for a newer release, for the agents setup last named", async () => {
  const r = release({ agents: ["claude", "codex"] });
  assert.equal(await runUpdate(r.io, r.call("0.0.10")), 0);
  assert.deepEqual(r.runs, [{ program: "bash", args: ["--norc", "--noprofile", "-s", "--", "--version", "0.0.10", "--agents", "claude,codex"], stdin: join(r.app, "scripts", "install.sh"), env: r.env }]);
  assert.match(r.lines.join(""), /Updated PDD Kit from 0\.0\.8 to 0\.0\.10\./);
});

test("pdd-kit update keeps a fresh --minimal install minimal, but repeats normal setup for an empty record", async () => {
  for (const [setup, options] of [[undefined, ["--minimal"]], [{}, []]] as const) {
    const r = release(setup);
    assert.equal(await runUpdate(r.io, r.call("v0.0.9")), 0);
    assert.deepEqual(r.runs[0]?.args, ["--norc", "--noprofile", "-s", "--", "--version", "v0.0.9", ...options]);
  }
});

test("pdd-kit update passes the Windows installer path, tag and agents as data, not PowerShell code", async () => {
  for (const [setup, options] of [[undefined, " -Minimal"], [{}, ""], [{ agents: ["pi", "amp"] }, " -Agents $env:PDD_KIT_UPDATE_AGENTS"]] as const) {
    const r = release(setup);
    r.env.HOME = home(); // Windows setup uses USERPROFILE, not HOME.
    assert.equal(await runUpdate(r.io, { ...r.call("v0.0.9"), platform: "win32" }), 0);
    const { program, args, env } = r.runs[0]!;
    assert.equal(program, "powershell");
    assert.deepEqual(args.slice(0, -1), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command"]);
    const script = args.at(-1)!;
    assert.ok(!script.includes(r.app));
    assert.doesNotMatch(script, /v0\.0\.9|pi,amp/);
    assert.match(script, /\$env:PDD_KIT_INSTALLER/);
    assert.ok(script.endsWith(` -Version $env:PDD_KIT_UPDATE_TAG${options}`));
    assert.equal(env.PDD_KIT_INSTALLER, join(r.app, "scripts", "install.ps1"));
    assert.equal(env.PDD_KIT_UPDATE_TAG, "v0.0.9");
    assert.equal(env.PDD_KIT_UPDATE_AGENTS, setup && "agents" in setup ? "pi,amp" : undefined);
  }
});

test("pdd-kit update stops before installing if setup's record is malformed or unreadable", async () => {
  for (const contents of ['{"private value"', "null", "[]", '{"agents":[]}', '{"agents":"claude"}', '{"agents":["claude","unknown"]}', undefined]) {
    const r = release();
    if (contents === undefined) mkdirSync(r.record);
    else writeFileSync(r.record, contents);
    assert.equal(await runUpdate(r.io, r.call("0.0.9")), 1, contents);
    assert.deepEqual(r.runs, []);
    assert.match(r.lines.join(""), contents === undefined ? /read .*setup\.json/ : /invalid .*setup\.json/i);
    assert.doesNotMatch(r.lines.join(""), /private value/);
  }
});

test("a linked setup record is neither a saved selection nor a minimal install", { skip: process.platform === "win32" }, async () => {
  const r = release();
  const other = join(temporary(), "selection.json");
  writeFileSync(other, JSON.stringify({ agents: ["pi"] }));
  symlinkSync(other, r.record);
  assert.equal(await runUpdate(r.io, r.call("0.0.9")), 1);
  assert.deepEqual(r.runs, []);
  assert.match(r.lines.join(""), /read .*setup\.json/);
});

test("pdd-kit update refuses a prerelease, a checkout tag or a version it can't compare", async () => {
  for (const [installed, latest] of [["0.0.8", "0.0.9-rc.1"], ["0.0.8", "0.0.0"], ["0.0.8", "latest"], ["unknown", "0.0.9"]] as const) {
    const r = release({});
    assert.equal(await runUpdate(r.io, { ...r.call(latest), installed }), 1, latest);
    assert.deepEqual(r.runs, []);
    assert.match(r.lines.join(""), /nothing changed/);
  }
});

test("pdd-kit update skips even the lookup offline or in a checkout, but not when only notices are off", async t => {
  const r = release({});
  const latest = t.mock.fn(async () => "0.0.9");
  const call = { ...r.call("0.0.9"), latest };
  assert.equal(await runUpdate(r.io, { ...call, installed: "0.0.0" }), 1);
  assert.equal(await runUpdate(r.io, { ...call, app: temporary() }), 1);
  assert.match(r.lines.join(""), /source checkout.*git pull/);
  r.env.PDD_KIT_OFFLINE = "1";
  assert.equal(await runUpdate(r.io, call), 1);
  assert.match(r.lines.join(""), /PDD_KIT_OFFLINE/);
  assert.equal(latest.mock.callCount(), 0);
  assert.deepEqual(r.runs, []);
  r.env.PDD_KIT_OFFLINE = "0";
  r.env.PDD_KIT_NO_UPDATE_CHECK = "1";
  assert.equal(await runUpdate(r.io, call), 0);
  assert.equal(r.runs.length, 1);
});

test("pdd-kit update changes nothing when current, newer or unable to look up a release", async () => {
  for (const [latest, code, said] of [["0.0.8", 0, /is the latest stable release/], ["0.0.7", 0, /newer than the latest stable release, 0\.0\.7/], [new Error("offline"), 1, /Couldn't look up .*offline/]] as const) {
    const r = release();
    assert.equal(await runUpdate(r.io, r.call(latest)), code);
    assert.deepEqual(r.runs, []);
    assert.match(r.lines.join(""), said);
  }
});

test("a failed installer may already have replaced PDD Kit: check the version and retry only the original setup", async () => {
  for (const [setup, retry] of [[undefined, undefined], [{}, "pdd-kit setup"], [{ agents: ["claude", "codex"] }, "pdd-kit setup --agents claude,codex"]] as const) {
    const r = release(setup);
    assert.equal(await runUpdate(r.io, r.call("0.0.9", 1)), 1);
    assert.equal(r.runs.length, 1);
    const text = r.lines.join("");
    assert.match(text, /exit code 1/);
    assert.match(text, /pdd-kit --version/);
    assert.doesNotMatch(text, /still installed|nothing changed|works as before/);
    if (retry) assert.ok(text.includes(`${retry}.`), text);
    else assert.doesNotMatch(text, /pdd-kit setup/);
  }
});
