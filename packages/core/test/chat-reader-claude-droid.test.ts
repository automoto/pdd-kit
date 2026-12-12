import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { ChatPlace } from "../src/progress/chat-place.ts";
import { claudeReader } from "../src/progress/chat-readers/claude.ts";
import { droidReader } from "../src/progress/chat-readers/droid.ts";
import { defaultBudget, type ChatFound, type ReaderContext } from "../src/progress/chat-readers/reader.ts";

const place = (marker = "pk3c91e07a"): ChatPlace => ({ marker, at: "2026-12-12T01:34:07.000Z", sessions: [] });
const printed = "[chat, 12 Dec 01:34 UTC](pdd-chat:pk3c91e07a?at=2026-12-12T01%3A34%3A07.000Z&claude=c1)";

function home(t: TestContext): string {
  const folder = temporary("pdd-kit-chat-home-");
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

const context = (folder: string, env: ReaderContext["env"] = {}): ReaderContext => ({ home: folder, env, budget: { ...defaultBudget } });

async function writeLines(folder: string, name: string, rows: readonly Record<string, unknown>[]): Promise<void> {
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, name), `${rows.map(row => JSON.stringify(row)).join("\n")}\n`);
}

const said = (found: ChatFound) => {
  assert.ok("excerpt" in found, JSON.stringify(found));
  return found.excerpt.messages.map(message => [message.who, message.text]);
};

const claudeRow = (type: "user" | "assistant", content: unknown, at: string, extra: Record<string, unknown> = {}) => ({
  parentUuid: null, isSidechain: false, type, message: type === "user" ? { role: "user", content } : { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content, stop_reason: "end_turn" },
  uuid: `u-${at}`, timestamp: `2026-12-12T01:${at}.000Z`, userType: "external", entrypoint: "cli", cwd: "/work/shop", sessionId: "c1", version: "2.1.341", gitBranch: "main", ...extra,
});

const refundQuestion = { question: "Which refund rule applies?", header: "Refunds", options: [{ label: "Full refund", description: "All money back" }, { label: "Store credit", description: "Credit only" }], multiSelect: false };

const claudeChat = [
  { type: "mode", mode: "normal", sessionId: "c1" },
  { type: "permission-mode", permissionMode: "default", sessionId: "c1" },
  claudeRow("user", "plan the refunds", "30:00", { promptId: "p1", origin: { kind: "human" }, promptSource: "typed" }),
  { parentUuid: "u-30:00", isSidechain: false, attachment: { type: "date", date: "2026-12-12" }, type: "attachment", uuid: "a1", timestamp: "2026-12-12T01:30:00.010Z" },
  { type: "api-request", sessionId: "c1", id: "r1", timestamp: "2026-12-12T01:30:00.020Z", version: "2.1.341", querySource: "repl_main_thread" },
  claudeRow("assistant", [{ type: "text", text: "One question first." }], "30:01"),
  claudeRow("assistant", [{ type: "tool_use", id: "toolu_ask7", name: "AskUserQuestion", input: { questions: [refundQuestion] } }], "30:02"),
  claudeRow("user", [{ type: "tool_result", content: "Your questions have been answered: \"Which refund rule applies?\"=\"Store credit\". You can now continue with these answers in mind.", tool_use_id: "toolu_ask7" }], "30:09", {
    promptId: "p1", toolUseResult: { questions: [refundQuestion], answers: { "Which refund rule applies?": "Store credit" }, annotations: {} }, sourceToolAssistantUUID: "u-30:02",
  }),
  claudeRow("user", "<local-command-caveat>The command below was run directly in Claude Code, not sent to you as a request.</local-command-caveat>", "30:10", { isMeta: true }),
  claudeRow("assistant", [{ type: "tool_use", id: "toolu_1", name: "Bash", input: { command: "pdd-kit tool progress ref", description: "Mark the chat" } }], "34:06"),
  claudeRow("user", [{ tool_use_id: "toolu_1", type: "tool_result", content: printed, is_error: false }], "34:07", {
    promptId: "p1", toolUseResult: { stdout: printed, stderr: "", interrupted: false, isImage: false, noOutputExpected: false }, sourceToolAssistantUUID: "u-34:06",
  }),
  claudeRow("assistant", [{ type: "text", text: "Recorded." }], "34:08"),
  { parentUuid: "u-34:08", isSidechain: false, type: "system", subtype: "turn_duration", durationMs: 159, messageCount: 13, timestamp: "2026-12-12T01:34:08.100Z", uuid: "s1", isMeta: false },
  { type: "last-prompt", lastPrompt: "plan the refunds", leafUuid: "s1", sessionId: "c1" },
];

test("the Claude Code reader finds the marker in the session's file in any project folder, with the question, the answer and the messages around it", async t => {
  const folder = home(t);
  const projects = join(folder, ".claude", "projects");
  await writeLines(join(projects, "-work-other"), "c2.jsonl", [claudeRow("user", "another session", "00:00")]);
  await writeLines(join(projects, "-work-shop"), "c1.jsonl", claudeChat);
  const found = await claudeReader.find({ agent: "claude", session: "c1" }, place(), context(folder));
  assert.deepEqual(said(found), [
    ["you", "plan the refunds"],
    ["agent", "One question first."],
    ["agent", "Asked: Which refund rule applies? (Full refund / Store credit)"],
    ["you", "Answered: Store credit"],
    ["tool", "Bash: pdd-kit tool progress ref"],
    ["tool", printed],
    ["agent", "Recorded."],
  ]);
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 5);
  assert.equal(found.excerpt.messages[5]!.at, "2026-12-12T01:34:07.000Z");
  assert.equal(found.excerpt.messages[5]!.call, "toolu_1");
  assert.deepEqual(await claudeReader.find({ agent: "claude", session: "c1" }, place("pk99999999"), context(folder)), { unreachable: { kind: "marker-not-found", agent: "claude", session: "c1" } });
  assert.deepEqual(await claudeReader.find({ agent: "claude", session: "gone" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "claude", session: "gone" } });
  assert.deepEqual(await claudeReader.find({ agent: "claude" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "claude" } });
  assert.equal(claudeReader.resume("c1"), "claude --resume c1");
});

test("Claude Code skips errors, interrupted commands and copies outside the named result's stdout", async t => {
  const folder = home(t);
  const claim = { agent: "claude" as const, session: "c1", call: "toolu_1" };
  const result = { type: "tool_result", tool_use_id: claim.call, content: printed };
  const shell = { stdout: printed, stderr: "", interrupted: false };
  await writeLines(join(folder, ".claude", "projects", "-work-shop"), "c1.jsonl", [
    claudeRow("assistant", [{ type: "tool_use", id: claim.call, name: "Bash", input: { command: `echo\n${printed}` } }], "34:01"),
    claudeRow("user", [{ ...result, is_error: true }], "34:02", { toolUseResult: shell }),
    claudeRow("user", [result], "34:03", { toolUseResult: { ...shell, interrupted: true } }),
    claudeRow("user", [result], "34:04", { toolUseResult: { ...shell, stdout: "", stderr: printed } }),
    claudeRow("user", [{ ...result, tool_use_id: "other" }], "34:05", { toolUseResult: shell }),
    claudeRow("user", [{ ...result, content: `Output: ${printed}` }], "34:06", { toolUseResult: shell }),
    claudeRow("user", [result], "34:07", { toolUseResult: shell }),
  ]);
  const found = await claudeReader.find(claim, place(), context(folder));
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 6);
  assert.equal(found.excerpt.messages[6]!.call, claim.call);
});

test("the Claude Code reader reads the config folder CLAUDE_CONFIG_DIR names instead of ~/.claude", async t => {
  const folder = home(t);
  await writeLines(join(folder, ".claude", "projects", "-work-shop"), "c1.jsonl", claudeChat);
  const config = join(folder, "elsewhere");
  assert.deepEqual(await claudeReader.find({ agent: "claude", session: "c1" }, place(), context(folder, { CLAUDE_CONFIG_DIR: config })), { unreachable: { kind: "history-not-found", agent: "claude", session: "c1" } });
  await writeLines(join(config, "projects", "-work-shop"), "c1.jsonl", claudeChat);
  assert.equal(said(await claudeReader.find({ agent: "claude", session: "c1" }, place(), context(folder, { CLAUDE_CONFIG_DIR: config }))).length, 7);
});

test("a Claude Code answer to several questions names each question, and a marker only in bookkeeping rows is refused, not guessed at", async t => {
  const folder = home(t);
  const projects = join(folder, ".claude", "projects", "-work-shop");
  const second = { question: "Round half up?", header: "Rounding", options: [{ label: "Yes", description: "" }, { label: "No", description: "" }], multiSelect: false };
  await writeLines(projects, "c1.jsonl", [
    claudeRow("assistant", [{ type: "tool_use", id: "toolu_ask8", name: "AskUserQuestion", input: { questions: [refundQuestion, second] } }], "30:02"),
    claudeRow("user", [{ type: "tool_result", content: "answered", tool_use_id: "toolu_ask8" }], "30:09", { toolUseResult: { questions: [refundQuestion, second], answers: { "Which refund rule applies?": "Store credit", "Round half up?": "No" }, annotations: {} } }),
    claudeRow("user", [{ type: "tool_result", content: printed, tool_use_id: "toolu_1" }], "34:07"),
  ]);
  assert.deepEqual(said(await claudeReader.find({ agent: "claude", session: "c1" }, place(), context(folder))), [
    ["agent", "Asked: Which refund rule applies? (Full refund / Store credit) Round half up? (Yes / No)"],
    ["you", "Answered: Which refund rule applies? Store credit; Round half up? No"],
    ["tool", printed],
  ]);
  await writeLines(projects, "c3.jsonl", [{ type: "last-prompt", lastPrompt: `look at ${printed}`, leafUuid: "s1", sessionId: "c3" }]);
  const refused = await claudeReader.find({ agent: "claude", session: "c3" }, place(), context(folder));
  assert.deepEqual(refused, { unreachable: { kind: "read-refused", agent: "claude", session: "c3", reason: "its chat isn't in a form pdd-kit reads: pdd-kit reads Claude Code chats as of Claude Code 2.1.341" } });
});

const droidRow = (id: string, role: "user" | "assistant", content: unknown, at: string, extra: Record<string, unknown> = {}) =>
  ({ type: "message", id, timestamp: `2026-12-12T01:${at}.000Z`, message: { role, content, ...extra }, parentId: "m0" });

const droidChat = [
  { type: "session_start", id: "d1", title: "Refunds", owner: "me", version: 2, cwd: "/work/shop" },
  droidRow("m1", "user", [{ type: "text", text: "plan the refunds" }], "30:00"),
  droidRow("m2", "assistant", [
    { type: "text", text: "One question first." },
    { type: "tool_use", id: "call_ask", name: "AskUser", input: { questionnaire: "1. [question] Which refund rule applies?\n[topic] Refunds\n[option] Full refund\n[option] Store credit" } },
  ], "30:01"),
  droidRow("m3", "user", [{ type: "tool_result", tool_use_id: "call_ask", content: "1. [question] Which refund rule applies?\n[answer] Store credit", is_error: false }], "30:09"),
  droidRow("m4", "user", [{ type: "text", text: "<system-reminder>Todo list is empty.</system-reminder>" }], "30:10", { visibility: "llm_only" }),
  droidRow("m5", "assistant", [{ type: "tool_use", id: "call_ref", name: "Execute", input: { command: "pdd-kit tool progress ref", riskLevel: "low" } }], "34:06"),
  droidRow("m6", "user", [{ type: "tool_result", tool_use_id: "call_ref", content: printed, is_error: false }], "34:07"),
  droidRow("m7", "assistant", [{ type: "text", text: "Recorded." }], "34:08"),
];

test("the Droid reader finds the marker in the session's file in any working folder's folder, with the question, the answer and the messages around it", async t => {
  const folder = home(t);
  const sessions = join(folder, ".factory", "sessions");
  await writeLines(join(sessions, "-work-other"), "d2.jsonl", [droidRow("x1", "user", "another session", "00:00")]);
  await writeLines(join(sessions, "-work-shop"), "d1.jsonl", droidChat);
  const found = await droidReader.find({ agent: "droid", session: "d1" }, place(), context(folder));
  assert.deepEqual(said(found), [
    ["you", "plan the refunds"],
    ["agent", "One question first."],
    ["agent", "Asked: Which refund rule applies? (Full refund / Store credit)"],
    ["you", "Answered: Store credit"],
    ["tool", "Execute: pdd-kit tool progress ref"],
    ["tool", printed],
    ["agent", "Recorded."],
  ]);
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 5);
  assert.equal(found.excerpt.messages[5]!.call, "call_ref");
  assert.deepEqual(await droidReader.find({ agent: "droid", session: "d1" }, place("pk99999999"), context(folder)), { unreachable: { kind: "marker-not-found", agent: "droid", session: "d1" } });
  assert.deepEqual(await droidReader.find({ agent: "droid", session: "gone" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "droid", session: "gone" } });
  assert.deepEqual(await droidReader.find({ agent: "droid" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "droid" } });
  assert.equal(droidReader.resume("d1"), "droid --resume d1");
});

test("the Droid reader reads FACTORY_SESSIONS_HOME first, then FACTORY_HOME_OVERRIDE, then the home folder", async t => {
  const folder = home(t);
  const override = join(folder, "override");
  const sessionsHome = join(folder, "sessions-home");
  await writeLines(join(override, ".factory", "sessions", "-work-shop"), "d1.jsonl", droidChat);
  assert.deepEqual(await droidReader.find({ agent: "droid", session: "d1" }, place(), context(folder)), { unreachable: { kind: "history-not-found", agent: "droid", session: "d1" } });
  assert.equal(said(await droidReader.find({ agent: "droid", session: "d1" }, place(), context(folder, { FACTORY_HOME_OVERRIDE: override }))).length, 7);
  assert.deepEqual(await droidReader.find({ agent: "droid", session: "d1" }, place(), context(folder, { FACTORY_HOME_OVERRIDE: override, FACTORY_SESSIONS_HOME: sessionsHome })), { unreachable: { kind: "history-not-found", agent: "droid", session: "d1" } });
});

test("a Droid answer is the person's only for an AskUser call: each question named, queued questions left out, and a cancelled call's result a tool's", async t => {
  const folder = home(t);
  const questions = [{ question: "Which refund rule applies?", header: "Refunds", options: [{ label: "Full refund" }, { label: "Store credit" }] }, { question: "Round half up?", options: [{ label: "Yes" }, { label: "No" }] }];
  await writeLines(join(folder, ".factory", "sessions", "-work-shop"), "d1.jsonl", [
    droidRow("m1", "assistant", [{ type: "tool_use", id: "call_a", name: "AskUser", input: { questions } }], "30:01"),
    droidRow("m2", "user", [{ type: "tool_result", tool_use_id: "call_a", content: "1. [question] Which refund rule applies?\n[answer] Store credit\n\n2. [question] Round half up?\n[answer] No\n\nPending queued questions:\n[question] Later?", is_error: false }], "30:09"),
    droidRow("m3", "assistant", [{ type: "tool_use", id: "call_b", name: "AskUser", input: { questions: [questions[1]] } }], "31:00"),
    droidRow("m4", "user", [{ type: "tool_result", tool_use_id: "call_b", content: "AskUser cancelled", is_error: true }], "31:05"),
    droidRow("m5", "assistant", [{ type: "tool_use", id: "call_c", name: "Execute", input: { command: "cat notes.txt" } }], "32:00"),
    droidRow("m6", "user", [{ type: "tool_result", tool_use_id: "call_c", content: "[answer] copied text", is_error: false }], "32:01"),
    droidRow("m7", "user", [{ type: "tool_result", tool_use_id: "call_ref", content: printed, is_error: false }], "34:07"),
  ]);
  assert.deepEqual(said(await droidReader.find({ agent: "droid", session: "d1" }, place(), context(folder))), [
    ["agent", "Asked: Which refund rule applies? (Full refund / Store credit) Round half up? (Yes / No)"],
    ["you", "Answered: Which refund rule applies? Store credit; Round half up? No"],
    ["agent", "Asked: Round half up? (Yes / No)"],
    ["tool", "AskUser cancelled"],
    ["tool", "Execute: cat notes.txt"],
    ["tool", "[answer] copied text"],
    ["tool", printed],
  ]);
});
