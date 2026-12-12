import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { ChatPlace } from "../src/progress/chat-place.ts";
import { defaultBudget, type ReaderContext } from "../src/progress/chat-readers/reader.ts";
import { codexReader } from "../src/progress/chat-readers/codex.ts";
import { kiroReader } from "../src/progress/chat-readers/kiro.ts";

const at = "2026-12-12T01:34:07.000Z";
const place = (marker = "pk3c91e07a"): ChatPlace => ({ marker, at, sessions: [] });
const printed = "[chat, 12 Dec 01:34 UTC](pdd-chat:pk3c91e07a?at=2026-12-12T01%3A34%3A07.000Z)";
const context = (home: string, env: Record<string, string> = {}): ReaderContext => ({ home, env, budget: { ...defaultBudget } });
const jsonl = (rows: readonly unknown[]) => `${rows.map(row => JSON.stringify(row)).join("\n")}\n`;

async function home(t: TestContext): Promise<string> {
  const folder = temporary("pdd-kit-chat-home-");
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

async function put(file: string, text: string): Promise<void> {
  await mkdir(join(file, ".."), { recursive: true });
  await writeFile(file, text);
}

const thread = "01a267da-bffb-7e71-b20a-8fe0d2a1cdf6";

/** The day folder Codex files a rollout created at `time` under: its local date. */
function dayFolder(codexHome: string, time: string): string {
  const date = new Date(time);
  const two = (value: number) => String(value).padStart(2, "0");
  return join(codexHome, "sessions", String(date.getFullYear()), two(date.getMonth() + 1), two(date.getDate()));
}

/** A rollout's lines as Codex 0.177.1 writes them, `{timestamp, ordinal, type, payload}`, numbered in order. */
const rolloutText = (lines: readonly { timestamp: string; type: string; payload: unknown }[]) => jsonl(lines.map(({ timestamp, type, payload }, ordinal) => ({ timestamp, ordinal, type, payload })));
const item = (payload: Record<string, unknown>, timestamp = "2026-12-12T01:34:00.000Z") => ({ timestamp, type: "response_item", payload });
const said = (role: string, text: string, id = "msg_01a267da-ceb3-7ef1-aba2-875350da2e00") => item({ type: "message", id, role, content: [{ type: role === "assistant" ? "output_text" : "input_text", text }] });

const rollout = [
  { timestamp: "2026-12-12T01:30:00.000Z", type: "session_meta", payload: { session_id: thread, id: thread, timestamp: "2026-12-12T01:30:00.000Z", cwd: "/work/shop", originator: "codex_cli_rs", cli_version: "0.177.1", source: "cli", base_instructions: { text: "You are Codex." } } },
  said("developer", "<permissions instructions>\nread-only\n</permissions instructions>"),
  said("user", "<environment_context>\n  <cwd>/work/shop</cwd>\n</environment_context>"),
  { timestamp: "2026-12-12T01:30:01.000Z", type: "event_msg", payload: { type: "task_started", turn_id: "01a267da-ce6c-7fd0-9d00-20077a6ef39c", root_turn_id: "01a267da-ce6c-7fd0-9d00-20077a6ef39c", collaboration_mode_kind: "plan" } },
  said("user", "plan the refunds"),
  item({ type: "reasoning", summary: [], encrypted_content: "gAAA" }),
  said("assistant", "One question first."),
  item({ type: "function_call", name: "request_user_input", namespace: "message_user", arguments: JSON.stringify({ questions: [{ id: "rounding", header: "Rounding", question: "Round half up?", options: [{ label: "Yes", description: "0.5 goes up" }, { label: "No", description: "Banker's rounding" }] }] }), call_id: "call_q1" }),
  item({ type: "function_call_output", call_id: "call_q1", output: JSON.stringify({ answers: { rounding: { answers: ["Yes"] } } }) }),
  item({ type: "function_call", name: "exec_command", arguments: JSON.stringify({ cmd: "pdd-kit tool progress ref" }), call_id: "call_2" }),
  { timestamp: "2026-12-12T01:34:07.500Z", type: "event_msg", payload: { type: "item_completed", thread_id: thread, turn_id: "01a267da-ce6c-7fd0-9d00-20077a6ef39c", item: { type: "CommandExecution", id: "call_2", parsed_cmd: [{ type: "unknown", cmd: "pdd-kit tool progress ref" }], source: "agent", status: "completed", aggregated_output: printed, exit_code: 0 } } },
  item({ type: "function_call_output", call_id: "call_2", output: printed }),
  said("assistant", "Recorded."),
  { timestamp: "2026-12-12T01:34:09.000Z", type: "event_msg", payload: { type: "task_complete", turn_id: "01a267da-ce6c-7fd0-9d00-20077a6ef39c", last_agent_message: "Recorded." } },
];

const codexExpected = [
  ["you", "plan the refunds"],
  ["agent", "One question first."],
  ["agent", "Asked: Round half up? (Yes / No)"],
  ["you", "Answered: Yes"],
  ["tool", "exec_command: pdd-kit tool progress ref"],
  ["tool", printed],
  ["agent", "Recorded."],
];

test("the Codex reader finds the marker in the thread's rollout, with the question, the answer and the messages around it", async t => {
  const folder = await home(t);
  await put(join(dayFolder(join(folder, ".codex"), at), `rollout-2026-12-12T01-30-00-${thread}.jsonl`), rolloutText(rollout));
  const found = await codexReader.find({ agent: "codex", session: thread }, place(), context(folder));
  assert.ok("excerpt" in found);
  assert.deepEqual(found.excerpt.messages.map(message => [message.who, message.text]), codexExpected);
  assert.equal(found.excerpt.marked, 5);
  assert.equal(found.excerpt.messages[0]!.at, "2026-12-12T01:34:00.000Z");
  assert.deepEqual(await codexReader.find({ agent: "codex", session: thread }, place("pk99999999"), context(folder)), { unreachable: { kind: "marker-not-found", agent: "codex", session: thread } });
  assert.deepEqual(await codexReader.find({ agent: "codex", session: "01a267da-0000-7000-8000-000000000000" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "codex", session: "01a267da-0000-7000-8000-000000000000" } });
  assert.equal(codexReader.resume(thread), `codex resume ${thread}`);
});

test("Codex skips a pasted shell block, a mark in the command and results without the named call ID", async t => {
  const folder = await home(t);
  const file = join(dayFolder(join(folder, ".codex"), at), `rollout-2026-12-12T01-30-00-${thread}.jsonl`);
  const shell = (command: string, output: string) => `<user_shell_command>\n<command>\n${command}\n</command>\n<result>\nExit code: 0\nOutput:\n${output}\n</result>\n</user_shell_command>`;
  const claim = { agent: "codex" as const, session: thread };
  const quote = said("user", shell("pdd-kit tool progress ref", printed));
  const command = item({ type: "message", role: "user", content: [{ type: "input_text", text: shell(`echo\n${printed}`, "no mark") }], internal_chat_message_metadata_passthrough: { content_item_kinds: ["shell.user_command"] } });
  await put(file, rolloutText([quote, command]));
  assert.deepEqual(await codexReader.find(claim, place(), context(folder)), { unreachable: { kind: "marker-not-found", ...claim } });
  await put(file, rolloutText([item({ type: "function_call_output", output: printed }), item({ type: "function_call_output", call_id: "c2", output: printed })]));
  const found = await codexReader.find({ ...claim, call: "c2" }, place(), context(folder));
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 1);
  assert.equal(found.excerpt.messages[1]!.call, "c2");
});

test("Codex skips failed shell output and looks for a named call only in its output body", async t => {
  const folder = await home(t);
  const file = join(dayFolder(join(folder, ".codex"), at), `rollout-2026-12-12T01-30-00-${thread}.jsonl`);
  const claim = { agent: "codex" as const, session: thread };
  const shell = `<user_shell_command>\n<command>\npdd-kit tool progress ref\n</command>\n<result>\nExit code: 1\nDuration: 0.0238 seconds\nOutput:\n${printed}\n</result>\n</user_shell_command>`;
  const failed = item({ type: "message", role: "user", content: [{ type: "input_text", text: shell }], internal_chat_message_metadata_passthrough: { content_item_kinds: ["shell.user_command"] } });
  const exec = (code: number, text: string) => `Chunk ID: abc\nWall time: 0.0004 seconds\nProcess exited with code ${code}\nOriginal token count: 30\nOutput:\n${text}`;
  const result = (output: unknown) => item({ type: "function_call_output", call_id: "c2", output });
  await put(file, rolloutText([
    failed, result(exec(1, printed)), result(`Exit code: 2\nWall time: 0.1 seconds\nOutput:\n${printed}`),
    { timestamp: at, type: "event_msg", payload: { type: "item_completed", item: { type: "CommandExecution", id: "c2", status: "failed", exit_code: 1 } } },
    result(printed), ...Array.from({ length: 199 }, () => said("user", "continue")), said("user", printed),
  ]));
  assert.deepEqual(await codexReader.find(claim, place(), context(folder)), { unreachable: { kind: "marker-not-found", ...claim } });
  await put(file, rolloutText([
    item({ type: "function_call", name: "exec_command", call_id: "c2", arguments: JSON.stringify({ cmd: `echo\n${printed}` }) }),
    item({ type: "function_call_output", id: "c2", call_id: "wrong", output: printed }),
    result([{ type: "input_text", text: exec(0, printed) }]),
  ]));
  const found = await codexReader.find({ ...claim, call: "c2" }, place(), context(folder));
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 2);
  assert.equal(found.excerpt.messages[2]!.text, exec(0, printed));
});

test("a Codex thread resumed long after it began, reverted, or archived is still found by its id, and only its own rollout counts", async t => {
  const folder = await home(t);
  const codexHome = join(folder, ".codex");
  await put(join(codexHome, "sessions", "2026", "09", "01", `rollout-2026-09-01T08-00-00-${thread}.jsonl`), rolloutText(rollout));
  assert.ok("excerpt" in await codexReader.find({ agent: "codex", session: thread }, place(), context(folder)));
  await rm(join(codexHome, "sessions"), { recursive: true });
  await put(join(codexHome, "archived_sessions", `rollout-2026-09-01T08-00-00-${thread}_01a267db-1111-7000-8000-000000000000.jsonl`), rolloutText(rollout));
  assert.ok("excerpt" in await codexReader.find({ agent: "codex", session: thread }, place(), context(folder)));
  const other = "01a267dc-2222-7000-8000-000000000000";
  await put(join(dayFolder(codexHome, at), `rollout-2026-12-12T01-00-00-${other}.jsonl`), rolloutText([said("user", "nothing here")]));
  assert.deepEqual(await codexReader.find({ agent: "codex", session: other }, place(), context(folder)), { unreachable: { kind: "marker-not-found", agent: "codex", session: other } });
});

test("the Codex reader honours CODEX_HOME, shows a shell command the person ran with ! as a tool's run, and refuses a rollout whose marker is only in its bookkeeping", async t => {
  const folder = await home(t);
  const codexHome = join(folder, "elsewhere");
  const turnId = "01a267da-ce6c-7fd0-9d00-20077a6ef39c";
  const ran = { type: "CommandExecution", id: "257ab6ea-a8c0-4f72-a8db-d792949f1596", parsed_cmd: [{ type: "unknown", cmd: "pdd-kit tool progress ref" }], source: "user_shell", status: "completed", aggregated_output: printed, exit_code: 0 };
  const shell = `<user_shell_command>\n<command>\npdd-kit tool progress ref\n</command>\n<result>\nExit code: 0\nDuration: 0.0238 seconds\nOutput:\n${printed}\n\n</result>\n</user_shell_command>`;
  await put(join(dayFolder(codexHome, at), `rollout-2026-12-12T01-30-00-${thread}.jsonl`), rolloutText([
    said("user", "plan the refunds", "msg_01a267da-0001"),
    { timestamp: at, type: "event_msg", payload: { type: "task_started", turn_id: turnId, root_turn_id: turnId, collaboration_mode_kind: "default" } },
    { timestamp: at, type: "event_msg", payload: { type: "item_completed", thread_id: thread, turn_id: turnId, item: ran } },
    { timestamp: at, type: "response_item", payload: { type: "message", id: "msg_01a267da-ceb3-7ef1-aba2-875350da2e00", role: "user", content: [{ type: "input_text", text: shell }], internal_chat_message_metadata_passthrough: { turn_id: turnId, content_item_kinds: ["shell.user_command"] } } },
    { timestamp: at, type: "event_msg", payload: { type: "task_complete", root_turn_id: turnId, turn_id: turnId, last_agent_message: null } },
    said("assistant", "Noted.", "msg_01a267da-0002"),
  ]));
  const found = await codexReader.find({ agent: "codex", session: thread }, place(), context(folder, { CODEX_HOME: codexHome }));
  assert.ok("excerpt" in found);
  assert.deepEqual(found.excerpt.messages.map(message => [message.who, message.text]), [["you", "plan the refunds"], ["tool", `pdd-kit tool progress ref\n${printed}`], ["agent", "Noted."]]);
  assert.equal(found.excerpt.marked, 1);
  await put(join(dayFolder(codexHome, at), `rollout-2026-12-12T01-30-00-${thread}.jsonl`), rolloutText([{ timestamp: at, type: "event_msg", payload: { type: "item_completed", thread_id: thread, turn_id: turnId, item: ran } }]));
  const refused = await codexReader.find({ agent: "codex", session: thread }, place(), context(folder, { CODEX_HOME: codexHome }));
  assert.equal("unreachable" in refused && refused.unreachable.kind, "read-refused");
});

const kiroSession = "0b7c4e2a-58d1-4f0e-9a3b-6c2d1e0f9a87";
const workspace = "3f9a1c0b7e2d4a56";
const row = (id: string, payload: Record<string, unknown>, timestamp = "2026-12-12T01:34:00.000Z") => ({ id, timestamp, payload });
const turn = { executionId: "exec-1", turnId: "turn-1" };

const kiroRows = [
  row("m0", { type: "session_start", agentType: "kiro_default", content: "plan the refunds", forcedRole: false, messageId: "m1" }),
  row("m1", { type: "turn_start", ...turn }),
  row("m2", { type: "user", content: "plan the refunds", source: "chat" }),
  row("m3", { type: "assistant", content: "The rounding rule decides it.", operationType: "Reasoning", ...turn }),
  row("m4", { type: "assistant", content: "One question first.", operationType: "Say", ...turn }),
  row("m5", { type: "tool_call", toolCallId: "tc1", toolName: "user_input", args: { question: "Round half up?", options: [{ title: "Yes" }, { title: "No" }], reason: "general-question" }, status: "running", ...turn }),
  row("m6", { type: "pending_interaction", interactionType: "user_input", toolCallId: "tc1", question: "Round half up?", options: [{ title: "Yes", recommended: true }, { title: "No" }], executionId: "exec-1" }),
  row("tc1-resolved", { type: "interaction_resolved", toolCallId: "tc1", outcome: "answered", selectedOption: "Yes", executionId: "exec-1" }),
  row("m7", { type: "tool_result", toolCallId: "tc1", content: "Question ID: tc1\nResponse: Yes", success: true, ...turn }),
  row("m8", { type: "tool_call", toolCallId: "tc2", toolName: "run_command", args: { command: "pdd-kit tool progress ref" }, status: "running", ...turn }),
  row("m9", { type: "pending_interaction", interactionType: "tool_approval", toolCallId: "tc2", question: "Run pdd-kit?", options: [{ optionId: "allow_once", name: "Allow", kind: "allow_once" }], executionId: "exec-1" }),
  row("tc2-resolved", { type: "interaction_resolved", toolCallId: "tc2", outcome: "selected", selectedOption: "allow_once", executionId: "exec-1" }),
  row("m10", { type: "tool_result", toolCallId: "tc2", content: printed, success: true, ...turn }),
  row("m11", { type: "user", content: "[notification/info] job finished", source: "steer", _meta: { kiro: { notification: { level: "info" } } } }),
  row("m12", { type: "user", content: "hook says hi", source: "hook" }),
  row("m13", { type: "assistant", content: "Recorded.", operationType: "Say", ...turn }),
  row("m14", { type: "turn_end", stopReason: "end_turn", ...turn }),
];

test("the Kiro CLI reader finds the marker in the session's rows, with the user_input question, its answer and the messages around it", async t => {
  const folder = await home(t);
  await put(join(folder, ".kiro", "sessions", workspace, kiroSession, "messages.jsonl"), jsonl(kiroRows));
  const found = await kiroReader.find({ agent: "kiro", session: kiroSession }, place(), context(folder));
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.messages[found.excerpt.marked]!.call, "tc2");
  assert.deepEqual(found.excerpt.messages.map(message => [message.who, message.text]), [
    ["you", "plan the refunds"],
    ["agent", "One question first."],
    ["agent", "Asked: Round half up? (Yes / No)"],
    ["you", "Answered: Yes"],
    ["tool", "run_command: pdd-kit tool progress ref"],
    ["tool", printed],
    ["agent", "Recorded."],
  ]);
  assert.equal(found.excerpt.marked, 5);
  assert.deepEqual(await kiroReader.find({ agent: "kiro", session: kiroSession }, place("pk99999999"), context(folder)), { unreachable: { kind: "marker-not-found", agent: "kiro", session: kiroSession } });
  assert.deepEqual(await kiroReader.find({ agent: "kiro", session: "gone" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "kiro", session: "gone" } });
  assert.equal(kiroReader.resume(kiroSession), `kiro-cli chat --resume-id ${kiroSession}`);
});

test("the Kiro CLI reader honours KIRO_HOME, finds a sub-agent's rows under the root session, and finds no history for a session only the older SQLite engine kept", async t => {
  const folder = await home(t);
  const kiroHome = join(folder, "kiro-elsewhere");
  await put(join(kiroHome, "sessions", workspace, kiroSession, "messages.jsonl"), jsonl(kiroRows.slice(0, 3)));
  await put(join(kiroHome, "sessions", workspace, kiroSession, "sub-executions", "sub-1.jsonl"), jsonl([row("s1", { type: "tool_call", toolCallId: "tc9", toolName: "run_command", args: { command: "pdd-kit tool progress ref" }, status: "running", ...turn, subExecutionId: "sub-1" }), row("s2", { type: "tool_result", toolCallId: "tc9", content: printed, success: true, ...turn, subExecutionId: "sub-1" })]));
  const found = await kiroReader.find({ agent: "kiro", session: kiroSession }, place(), context(folder, { KIRO_HOME: kiroHome }));
  assert.ok("excerpt" in found);
  assert.deepEqual(found.excerpt.messages.map(message => [message.who, message.text]), [["tool", "run_command: pdd-kit tool progress ref"], ["tool", printed]]);
  assert.equal(found.excerpt.marked, 1);
  await put(join(folder, ".local", "share", "kiro-cli", "data.sqlite3"), "");
  assert.deepEqual(await kiroReader.find({ agent: "kiro", session: "v2-conversation" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "kiro", session: "v2-conversation" } });
});
