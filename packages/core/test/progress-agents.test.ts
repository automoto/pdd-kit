import { home, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { registry } from "../src/backends/registry.ts";
import { execProgram, thisNode } from "../src/program-launch.ts";
import { chatLine, progressHook, statusLine, type AgentCall } from "../src/progress/agent-progress.ts";
import { runProgress } from "../src/progress/progress-cli.ts";
import { applyClaim, progressFile, type ProgressRecord } from "../src/progress/progress-record.ts";
import { backendTitles, progressViewAt } from "../src/progress/view.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const native = { skip: needsNativeAddon };
const posix = { skip: process.platform === "win32" ? "the agent's own status line command isn't run on Windows" : false };
const cliBin = join(dirname(dirname(fileURLToPath(import.meta.url))), "bin", "pdd-kit.mjs");

async function folder(t: TestContext, prefix = "pdd-kit-agent-progress-"): Promise<string> {
  const made = temporary(prefix);
  t.after(() => rm(made, { recursive: true, force: true }));
  return made;
}

const at = "2026-12-11T10:00:00.000Z";
const planAt = (step: NonNullable<ProgressRecord["plans"][number]["step"]>): ProgressRecord => ({
  version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
  plans: [{ slug: "refunds", step, tries: { review: 0, attack: 0 }, backends: ["verus"], history: [{ step, at }] }],
});

async function seed(root: string, record: ProgressRecord): Promise<void> {
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify(record));
}

/** An agent's call: its JSON on stdin, a terminal-like environment of the test's own, and the folder it runs in. */
function call(payload: unknown, env: NodeJS.ProcessEnv, cwd: string): AgentCall {
  return { input: Buffer.from(typeof payload === "string" ? payload : JSON.stringify(payload)), env, cwd };
}

const terminal = (homeFolder: string, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv =>
  ({ HOME: homeFolder, USERPROFILE: homeFolder, PATH: process.env.PATH, TERM: "xterm-256color", LANG: "en_US.UTF-8", ...extra });

/** Claude Code 2.1.341's statusLine stdin, as it was seen. */
const claudePayload = (project: string, current: string) => ({
  session_id: "3d72e1aa", transcript_path: join(current, "t.jsonl"), cwd: current, effort: { level: "medium" },
  model: { id: "claude-opus-5-5", display_name: "Opus 5.5" }, workspace: { current_dir: current, project_dir: project, added_dirs: [] },
  version: "2.1.341", output_style: { name: "default" }, cost: {}, context_window: {}, exceeds_200k_tokens: false, fast_mode: false, thinking: { enabled: true },
});

/** Copilot CLI 1.0.125's statusLine stdin, which has no project_dir. */
const copilotPayload = (current: string, cwd: string) => ({
  cwd, session_id: "e682d050", session_name: "s", transcript_path: join(cwd, "t.jsonl"), model: { id: "m", display_name: "M", auto_tier: null, pending_auto_tier: null },
  workspace: { current_dir: current }, username: "u", remote: { connected: false }, version: "1.0.125", cost: {}, context_window: {}, ai_used: {}, allow_all_enabled: false,
});

/** Droid 1.32.4's statusLine stdin. */
const droidPayload = (cwd: string) => ({
  session_id: "d1", transcript_path: join(cwd, "t.jsonl"), session_settings_path: join(cwd, "s.json"), cwd, workspace: { current_dir: cwd },
  model: { id: "m", display_name: "M", reasoning_effort: "high" }, computer: { id: "c", name: "c" }, context: {}, version: "1.32.4",
});

/** Gemini CLI 0.73.0's AfterTool stdin. */
const geminiPayload = (session: string, cwd: string) => ({
  session_id: session, transcript_path: join(cwd, "chats", "session.jsonl"), cwd, hook_event_name: "AfterTool", timestamp: at,
  tool_name: "run_shell_command", tool_input: { command: "echo hi" }, tool_response: { llmContent: "hi", returnDisplay: "hi" },
});

/** Copilot CLI 1.0.125's postToolUse stdin, in its own camelCase. */
const copilotHookPayload = (session: string, cwd: string) => ({
  sessionId: session, timestamp: 1797027781833, cwd, toolCallId: "call_1", toolName: "bash", toolArgs: { command: "echo hi" },
  toolResult: { resultType: "success", textResultForLlm: "hi" },
});

const specLine = "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them";
const specMessage = "⊢ PDD refunds 19% · Writing and checking the contracts · Next: reviewers check them";

test("each agent's status line finds the project where its stdin names it, and prints the line plain under NO_COLOR", async t => {
  const root = await folder(t);
  const elsewhere = await folder(t);
  await seed(root, planAt("plan.spec"));
  const env = terminal(home(), { NO_COLOR: "1" });
  assert.equal(await statusLine("claude", call(claudePayload(root, elsewhere), env, elsewhere)), `${specLine}\n`, "Claude Code: workspace.project_dir before current_dir and cwd");
  assert.equal(await statusLine("copilot", call(copilotPayload(root, elsewhere), env, elsewhere)), `${specLine}\n`, "Copilot CLI: workspace.current_dir before cwd");
  assert.equal(await statusLine("droid", call(droidPayload(root), env, elsewhere)), `${specLine}\n`, "Droid: cwd");
  assert.equal(await statusLine("claude", call("not json", env, root)), `${specLine}\n`, "stdin that isn't JSON reads as {}: the folder the command runs in");
});

test("a status line is coloured in a terminal, with ASCII marks for a dumb one or a locale that isn't UTF-8, and fits COLUMNS less two", async t => {
  const root = await folder(t);
  const homeFolder = home();
  await seed(root, planAt("plan.ready"));
  const payload = droidPayload(root);
  assert.equal(
    await statusLine("droid", call(payload, terminal(homeFolder), root)),
    "⊢ PDD refunds ▓▓▓▓▓▓▓░░░░░ 56% · \x1b[1;33mWaiting for you: approve the plan to start proving (plans/refunds.md)\x1b[22;39m\n",
  );
  await seed(root, planAt("plan.spec"));
  assert.equal(await statusLine("droid", call(payload, terminal(homeFolder, { TERM: "dumb" }), root)), "PDD refunds ##---------- 19% - Writing and checking the contracts - Next: reviewers check them\n");
  assert.equal(await statusLine("droid", call(payload, terminal(homeFolder, { LANG: "C", NO_COLOR: "1" }), root)), "PDD refunds ##---------- 19% - Writing and checking the contracts - Next: reviewers check them\n");
  const fitted = await statusLine("claude", call(payload, terminal(homeFolder, { COLUMNS: "56" }), root));
  assert.equal(fitted, "⊢ PDD refunds 19% · Writing and checking the contracts\n", "54 columns: what comes next and the bar go first");
  assert.equal(await statusLine("claude", call(payload, terminal(homeFolder, { COLUMNS: "wide" }), root)), `${specLine}\n`, "a COLUMNS that isn't a whole number sets no width");
});

test("with no record a status line prints nothing, except Droid's, which reads no output as a failing status line", async t => {
  const root = await folder(t);
  const env = terminal(home(), { NO_COLOR: "1" });
  assert.equal(await statusLine("claude", call(claudePayload(root, root), env, root)), "");
  assert.equal(await statusLine("copilot", call(copilotPayload(root, root), env, root)), "");
  assert.equal(await statusLine("droid", call(droidPayload(root), env, root)), "⊢ PDD · No verification in progress\n");
});

test("status line polls drop the completed bar at five seconds and keep the agent's normal idle output", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) + 4_999 });
  const root = await folder(t);
  const env = terminal(home(), { NO_COLOR: "1" });
  await seed(root, planAt("ship.done"));
  const input = call(claudePayload(root, root), env, root);
  assert.match(await statusLine("claude", input), /100% · Done/);
  t.mock.timers.tick(1);
  assert.equal(await statusLine("claude", input), "");
  assert.equal(await statusLine("copilot", call(copilotPayload(root, root), env, root)), "");
  assert.equal(await statusLine("droid", call(droidPayload(root), env, root)), "⊢ PDD · No verification in progress\n");
  await seed(root, planAt("plan.spec"));
  assert.equal(await statusLine("claude", input), `${specLine}\n`);
});

test("a completed plan behind a quick check, setup or active plan cannot hide that work", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) + 10_000 });
  const root = await folder(t);
  const input = call(claudePayload(root, root), terminal(home(), { NO_COLOR: "1" }), root);
  const done = planAt("ship.done");
  await seed(root, applyClaim(done, { target: { kind: "quick" }, step: "quick.checking" }, at));
  assert.match(await statusLine("claude", input), /quick check/);
  await seed(root, applyClaim(done, { target: { kind: "setup", backend: "verus" }, step: "setup.install" }, at));
  assert.match(await statusLine("claude", input), /Setting up Verus/);
  for (const step of ["plan.ready", "blocked", "failed", "ship.ci"] as const) {
    await seed(root, applyClaim(done, { target: { kind: "plan", slug: "pricing" }, step }, at));
    assert.match(await statusLine("claude", input), /pricing/, step);
  }
});

test("only the displayed plan's last matching, dated completion can expire its line", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) + 5_000 });
  const root = await folder(t);
  const input = call(claudePayload(root, root), terminal(home()), root);
  const done = planAt("ship.done");
  const plan = done.plans[0]!;
  const visible: (typeof plan.history)[] = [
    [],
    [{ step: "ship.done", at: "unknown" }],
    [{ step: "ship.ci", at }],
    [{ step: "ship.done", at: "2026-12-11T10:00:06.000Z" }],
  ];
  for (const history of visible) {
    await seed(root, { ...done, plans: [{ ...plan, history }] });
    assert.match(await statusLine("claude", input), /100% · Done/, JSON.stringify(history));
  }
  const other = applyClaim(done, { target: { kind: "plan", slug: "pricing" }, step: "plan.spec" }, new Date().toISOString());
  await seed(root, { ...other, active: done.active });
  assert.equal(await statusLine("claude", input), "", "the active plan, not the last plan in the file");
  await seed(root, { ...other, active: undefined });
  assert.match(await statusLine("claude", input), /pricing/, "with no active entry the line follows the most recent plan");
});

test("a backend's setup is named by its title in the status line, the hook and the checklist an integration draws", native, async t => {
  const root = await folder(t);
  await seed(root, { version: 1, setup: [{ backend: "verus", step: "setup.install", at }], plans: [], active: { kind: "setup", backend: "verus" } });
  const env = terminal(home(), { NO_COLOR: "1" });
  assert.equal(await statusLine("claude", call(claudePayload(root, root), env, root)), "⊢ PDD · Setting up Verus: installing it\n");
  assert.equal(await progressHook("gemini", call(geminiPayload("s", root), env, root)), "{\"systemMessage\":\"⊢ PDD · Setting up Verus: installing it\"}\n");
  await seed(root, { version: 1, setup: [{ backend: "verus", step: "setup.ready", at }], plans: [], active: { kind: "setup", backend: "verus" } });
  const view = await progressViewAt(root);
  assert.equal(view?.line, "⊢ PDD · Verus is set up");
  assert.deepEqual(view?.groups.map(group => [group.label, group.items.map(entry => entry.label)]), [["Set up", ["Verus"]]]);
});

/** Keeps `command` as the agent's own status line, as setup does when the agent had one. */
async function original(homeFolder: string, agent: string, command: string): Promise<void> {
  await mkdir(join(homeFolder, ".pdd-kit", "statusline"), { recursive: true });
  await writeFile(join(homeFolder, ".pdd-kit", "statusline", `${agent}.json`), `${JSON.stringify({ command })}\n`);
}

test("the agent's own status line runs first, in the project folder with the same stdin, and prints above PDD Kit's", posix, async t => {
  const root = await folder(t);
  const elsewhere = await folder(t);
  const homeFolder = home();
  await seed(root, planAt("plan.spec"));
  await original(homeFolder, "claude", "cat > seen.json; printf 'theirs \\033[31mred\\033[0m  \\n\\n'");
  const input = call(claudePayload(root, elsewhere), terminal(homeFolder, { NO_COLOR: "1" }), elsewhere);
  assert.equal(await statusLine("claude", input), `theirs \x1b[31mred\x1b[0m\n${specLine}\n`);
  assert.deepEqual(await readFile(join(root, "seen.json")), input.input, "it read the agent's stdin, in the project folder");
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) + 5_000 });
  await seed(root, planAt("ship.done"));
  assert.equal(await statusLine("claude", input), "theirs \x1b[31mred\x1b[0m\n", "only PDD Kit's line expires");
  await rm(progressFile(root));
  await original(homeFolder, "droid", "printf 'theirs'");
  assert.equal(await statusLine("droid", call(droidPayload(root), terminal(homeFolder), root)), "theirs\n", "with no record, only theirs: Droid's has output");
});

test("an own status line that fails or hangs prints nothing, and PDD Kit's still shows", posix, async t => {
  const root = await folder(t);
  const homeFolder = home();
  await seed(root, planAt("plan.spec"));
  const env = terminal(homeFolder, { NO_COLOR: "1" });
  await original(homeFolder, "copilot", "printf partial; exit 3");
  assert.equal(await statusLine("copilot", call(copilotPayload(root, root), env, root)), `${specLine}\n`);
  await original(homeFolder, "copilot", "printf early; sleep 30");
  assert.equal(await statusLine("copilot", call(copilotPayload(root, root), env, root)), `${specLine}\n`, "stopped after its 4 seconds, before it could exit 0 with its output");
  await writeFile(join(homeFolder, ".pdd-kit", "statusline", "copilot.json"), "{\"command\": 3}");
  assert.equal(await statusLine("copilot", call(copilotPayload(root, root), env, root)), `${specLine}\n`, "a kept setting with no command string runs nothing");
});

test("Gemini CLI's hook shows the line once per session: again only for a new step, and in another session", native, async t => {
  const root = await folder(t);
  const hookFolder = await folder(t);
  const env = terminal(home());
  assert.equal(await progressHook("gemini", call(geminiPayload("6338fc5c", root), env, hookFolder)), "{}\n", "no record: nothing to show");
  await seed(root, planAt("plan.spec"));
  const first = await progressHook("gemini", call(geminiPayload("6338fc5c", root), env, hookFolder));
  assert.equal(first, `{"systemMessage":"${specMessage}"}\n`, "plain: no colour and no width, whatever the terminal");
  assert.equal(await progressHook("gemini", call(geminiPayload("6338fc5c", root), env, hookFolder)), "{}\n", "the same line again in that session");
  assert.equal(await progressHook("gemini", call(geminiPayload("another", root), env, hookFolder)), `{"systemMessage":"${specMessage}"}\n`, "another session");
  await seed(root, planAt("plan.check"));
  assert.equal(await progressHook("gemini", call(geminiPayload("6338fc5c", root), env, hookFolder)), "{\"systemMessage\":\"⊢ PDD refunds 19% · Checking the contracts · Next: reviewers check them\"}\n");
  assert.equal(await progressHook("gemini", call("not json", env, hookFolder)), "{}\n", "no project there");
});

test("Copilot CLI's hook prints one progress line only when the line changed, and finds the project in COPILOT_PROJECT_DIR", native, async t => {
  const root = await folder(t);
  const pluginFolder = await folder(t);
  const env = terminal(home());
  assert.equal(await progressHook("copilot", call(copilotHookPayload("e682d050", root), env, pluginFolder)), "", "no record: nothing");
  await seed(root, planAt("plan.spec"));
  assert.equal(await progressHook("copilot", call(copilotHookPayload("e682d050", root), env, pluginFolder)), `{"type":"progress","message":"${specMessage}"}\n`);
  assert.equal(await progressHook("copilot", call(copilotHookPayload("e682d050", root), env, pluginFolder)), "");
  const claudeStyle = { session_id: "snake", hook_event_name: "PostToolUse", tool_name: "bash", tool_input: {} };
  const withDir = { ...env, COPILOT_PROJECT_DIR: root };
  assert.equal(await progressHook("copilot", call(claudeStyle, withDir, pluginFolder)), `{"type":"progress","message":"${specMessage}"}\n`, "session_id and the project from COPILOT_PROJECT_DIR");
  assert.equal(await progressHook("copilot", call(claudeStyle, withDir, pluginFolder)), "");
});

test("an update notice and a new progress step share one hook reply", native, async t => {
  const root = await folder(t);
  const env = terminal(home());
  await seed(root, planAt("plan.spec"));
  const updateNotice = () => "PDD Kit 1.0.0 is available.";
  const message = `${updateNotice()}\n${specMessage}`;
  const gemini = call(geminiPayload("s", root), env, root);
  const copilot = call(copilotHookPayload("s", root), env, root);
  assert.deepEqual(JSON.parse(await progressHook("gemini", { ...gemini, updateNotice })), { systemMessage: message });
  assert.deepEqual(JSON.parse(await progressHook("copilot", { ...copilot, updateNotice })), { type: "progress", message });
  assert.equal(await progressHook("gemini", gemini), "{}\n");
  assert.equal(await progressHook("copilot", copilot), "");
});

test("overlapping hooks announce a change once per agent and session, including across processes", native, async t => {
  const root = await folder(t);
  const env = terminal(home());
  const gemini = (session: string) => progressHook("gemini", call(geminiPayload(session, root), env, root));
  const copilot = () => new Promise<string>((done, fail) => {
    const child = execProgram(thisNode, [cliBin, "tool", "progress", "hook", "copilot"], { cwd: root, env, timeout: 30_000 },
      (error, out, err) => error || err ? fail(error ?? new Error(err)) : done(out));
    child.stdin!.end(JSON.stringify(copilotHookPayload("s", root)));
  });
  await seed(root, planAt("plan.spec"));
  for (const session of ["s", "t"]) {
    const replies = await Promise.all(Array.from({ length: 4 }, () => gemini(session)));
    assert.deepEqual(replies.sort(), [`{"systemMessage":"${specMessage}"}\n`, "{}\n", "{}\n", "{}\n"]);
  }
  const first = await Promise.all(Array.from({ length: 4 }, copilot));
  assert.deepEqual(first.sort(), ["", "", "", `{"type":"progress","message":"${specMessage}"}\n`]);
  await seed(root, planAt("plan.check"));
  const changed = await Promise.all(Array.from({ length: 4 }, copilot));
  assert.deepEqual(changed.sort(), ["", "", "", '{"type":"progress","message":"⊢ PDD refunds 19% · Checking the contracts · Next: reviewers check them"}\n']);
});

test("the hook drops what it kept for sessions untouched for a week when it keeps a line", native, async t => {
  const root = await folder(t);
  await seed(root, planAt("plan.spec"));
  const shown = join(root, ".pdd-kit", "state", "shown");
  await mkdir(shown, { recursive: true });
  const old = join(shown, "gemini-0000000000000000");
  const recent = join(shown, "copilot-0000000000000000");
  await writeFile(old, "old");
  await writeFile(recent, "recent");
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  await utimes(old, eightDaysAgo, eightDaysAgo);
  assert.equal(await progressHook("gemini", call(geminiPayload("s", root), terminal(home()), root)), `{"systemMessage":"${specMessage}"}\n`);
  assert.equal(existsSync(old), false);
  assert.equal(await readFile(recent, "utf8"), "recent");
});

/** `pdd-kit tool progress <args…>` in this process, with `stdin` as what the agent writes. */
async function progressWith(stdin: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const [name, ...rest] = args;
  const code = await runProgress(name, rest, { out: text => void out.push(text), err: text => void err.push(text) }, backendTitles(registry), new AbortController().signal, Readable.from([Buffer.from(stdin)]));
  return { code, out: out.join(""), err: err.join("") };
}

test("a completion past the display deadline stays in progress show and the session's chat", native, async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) + 5_000 });
  const root = await folder(t);
  const done = planAt("ship.done");
  await seed(root, done);
  const shown = await progressWith("", "show", "--project", root, "--format", "json");
  assert.equal(shown.code, 0, shown.err);
  const result = JSON.parse(shown.out);
  assert.equal(result.percent, 100);
  assert.match(result.line, /100% · Done/);
  assert.deepEqual(result.record, done);
  const message = await progressHook("copilot", call(copilotHookPayload("s", root), terminal(home()), root));
  assert.match(message, /100% · Done/);
});

test("pdd-kit tool progress hook reads the agent's stdin, and status-line and hook name their agents", native, async t => {
  const root = await folder(t);
  await seed(root, planAt("plan.spec"));
  assert.deepEqual(await progressWith(JSON.stringify(copilotHookPayload("cli", root)), "hook", "copilot"), { code: 0, out: `{"type":"progress","message":"${specMessage}"}\n`, err: "" });
  for (const args of [["hook"], ["hook", "claude"], ["status-line", "gemini"], ["status-line", "droid", "claude"]]) {
    const ran = await progressWith("{}", ...args);
    assert.equal(ran.code, 2, args.join(" "));
    assert.match(ran.err, /^Name the agent: pdd-kit tool progress (hook <gemini\|copilot\|session-start>|status-line <claude\|copilot\|droid>)\n/);
  }
  assert.equal((await progressWith("{}", "hook", "gemini", "--project", root)).code, 2, "the project comes from stdin, not an option");
});

test("pdd-kit tool progress status-line reads its stdin from the agent's pipe", { skip: needsNativeAddon }, async t => {
  const root = await folder(t);
  await seed(root, planAt("plan.spec"));
  const env = { ...terminal(home(), { NO_COLOR: "1" }) };
  const ran = spawnSync(process.execPath, [cliBin, "tool", "progress", "status-line", "copilot"], { input: JSON.stringify(copilotPayload(root, root)), env, cwd: env.HOME, encoding: "utf8", timeout: 30_000 });
  assert.deepEqual({ code: ran.status, out: ran.stdout, err: ran.stderr }, { code: 0, out: `${specLine}\n`, err: "" });
  const help = spawnSync(process.execPath, [cliBin, "tool", "progress", "hook", "--help"], { env, cwd: env.HOME, encoding: "utf8", timeout: 30_000 });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^Prints what a plugin's hook shows: an update notice, and the status line when it changed\.\n\nUsage:\n  pdd-kit tool progress hook <gemini\|copilot\|session-start>\n/);
});

test("a chat message carries the plan's percentage without the bar's cells, keeps a stopped run's mark, and leaves lines with no bar as they are", () => {
  assert.equal(chatLine("⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them"), "⊢ PDD refunds 19% · Writing and checking the contracts · Next: reviewers check them");
  assert.equal(chatLine("⊢ PDD refunds (1 of 3) ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5)"), "⊢ PDD refunds (1 of 3) 31% · Reviewers are checking the contracts (try 2 of 5)");
  assert.equal(chatLine("⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · Blocked: the spec needs a decision"), "⊢ PDD refunds ✗ 81% · Blocked: the spec needs a decision");
  for (const plain of ["⊢ PDD · quick check · ▓░ looks like a bar", "⊢ PDD · Setting up Verus: installing it", "⊢ PDD · No verification in progress"]) assert.equal(chatLine(plain), plain);
});
