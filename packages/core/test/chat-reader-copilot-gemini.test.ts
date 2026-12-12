import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { ChatPlace } from "../src/progress/chat-place.ts";
import { copilotReader } from "../src/progress/chat-readers/copilot.ts";
import { geminiReader } from "../src/progress/chat-readers/gemini.ts";
import { defaultBudget, type ChatFound, type ReaderContext } from "../src/progress/chat-readers/reader.ts";

const marker = "pk3c91e07a";
const printed = `[chat, 12 Dec 01:34 UTC](pdd-chat:${marker}?at=2026-12-12T01%3A34%3A07.000Z)`;
const place = (sessions: ChatPlace["sessions"], mark = marker): ChatPlace => ({ marker: mark, at: "2026-12-12T01:34:07.000Z", sessions });

function home(t: TestContext): string {
  const folder = temporary("pdd-kit-chat-home-");
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

const context = (folder: string, more: Partial<ReaderContext> = {}): ReaderContext => ({ home: folder, env: {}, budget: { ...defaultBudget }, ...more });
const shown = (found: ChatFound) => {
  assert.ok("excerpt" in found, JSON.stringify(found));
  return { messages: found.excerpt.messages.map(message => [message.who, message.text]), marked: found.excerpt.marked, session: found.excerpt.session };
};
const lines = (records: readonly unknown[]) => `${records.map(record => JSON.stringify(record)).join("\n")}\n`;

let eventCount = 0;
const event = (type: string, data: Record<string, unknown>, ephemeral?: boolean) => {
  eventCount += 1;
  return { type, data, id: `0000000${eventCount}-0000-4000-8000-000000000000`, timestamp: `2026-12-12T01:34:0${eventCount % 10}.000Z`, parentId: null, ...ephemeral === undefined ? {} : { ephemeral } };
};
const form = { properties: { choice: { type: "string", title: "Choice", enum: ["Yes", "No"], default: "Yes" } }, required: ["choice"] };

const copilotEvents = [
  event("session.start", { sessionId: "e682d050", version: 1, producer: "copilot-agent", copilotVersion: "1.0.125", startTime: "2026-12-12T01:33:59.000Z" }),
  event("system.message", { role: "system", content: "You are the GitHub Copilot CLI." }),
  event("user.message", { content: "plan the refunds", messageId: "m1", turnId: "0" }),
  event("assistant.turn_start", { turnId: "0" }),
  event("assistant.message", { messageId: "m2", content: "One question first.", toolRequests: [{ toolCallId: "call_ask1", name: "ask_user", arguments: { message: "Round half up?", requestedSchema: form }, type: "function" }], turnId: "0" }),
  event("tool.execution_start", { toolCallId: "call_ask1", toolName: "ask_user", arguments: { message: "Round half up?", requestedSchema: form }, turnId: "0" }),
  event("human_response.recorded", { requestId: "r1", toolCallId: "call_ask1", actor: "human_response", response: { responseKind: "ask_user", content: { choice: "Yes" }, message: "Round half up?", requestedSchema: { type: "object", ...form } } }),
  event("hook.start", { hookInvocationId: "h1", hookType: "postToolUse", input: {} }),
  event("hook.end", { hookInvocationId: "h1", hookType: "postToolUse", success: true }),
  event("tool.execution_complete", { toolCallId: "call_ask1", success: true, turnId: "0", result: { content: "User responded: Yes", detailedContent: "User responded:\nChoice: Yes" } }),
  event("assistant.message", { messageId: "m3", content: "", toolRequests: [{ toolCallId: "call_2", name: "bash", arguments: { command: "pdd-kit tool progress ref", description: "mark" }, type: "function" }], turnId: "1" }),
  event("tool.execution_start", { toolCallId: "call_2", toolName: "bash", arguments: { command: "pdd-kit tool progress ref", description: "mark" }, turnId: "1" }),
  event("tool.execution_complete", { toolCallId: "call_2", success: true, turnId: "1", shellExecution: { exitCode: 0 }, result: { content: `${printed}\n<shellId: 0 completed with exit code 0>` } }),
  event("assistant.message", { messageId: "m4", content: "Recorded.", toolRequests: [], turnId: "2" }),
  event("assistant.turn_end", { turnId: "2" }),
  event("session.shutdown", { shutdownType: "routine" }),
];

async function copilotSession(folder: string, session: string, events: readonly unknown[]): Promise<void> {
  await mkdir(join(folder, "session-state", session), { recursive: true });
  await writeFile(join(folder, "session-state", session, "events.jsonl"), lines(events));
  await writeFile(join(folder, "session-state", session, "workspace.yaml"), "cwd: /work/shop\n");
}

test("the Copilot reader finds the marker in its session's events, with the ask_user question, the answer kept in human_response.recorded, and the messages around it", async t => {
  const folder = home(t);
  await copilotSession(join(folder, ".copilot"), "e682d050", copilotEvents);
  const claim = { agent: "copilot" as const, session: "e682d050" };
  assert.deepEqual(shown(await copilotReader.find(claim, place([claim]), context(folder))), {
    messages: [
      ["you", "plan the refunds"],
      ["agent", "One question first."],
      ["agent", "Asked: Round half up? (Yes / No)"],
      ["you", "Answered: Yes"],
      ["tool", "bash: pdd-kit tool progress ref"],
      ["tool", `${printed}\n<shellId: 0 completed with exit code 0>`],
      ["agent", "Recorded."],
    ],
    marked: 5,
    session: "e682d050",
  });
  assert.deepEqual(await copilotReader.find({ ...claim, call: "other" }, place([claim]), context(folder)), { unreachable: { kind: "marker-not-found", agent: "copilot", session: "e682d050" } });
  assert.ok("excerpt" in await copilotReader.find({ ...claim, call: "call_2" }, place([claim]), context(folder)));
  assert.deepEqual(await copilotReader.find(claim, place([claim], "pk99999999"), context(folder)), { unreachable: { kind: "marker-not-found", agent: "copilot", session: "e682d050" } });
  assert.deepEqual(await copilotReader.find({ agent: "copilot", session: "gone" }, place([]), context(folder)), { unreachable: { kind: "history-not-found", agent: "copilot", session: "gone" } });
  assert.equal(copilotReader.resume("e682d050"), "copilot --resume=e682d050");
});

test("the Copilot reader looks under COPILOT_HOME, and under ~/.copilot when it is empty, as Copilot's interactive shell leaves it", async t => {
  const folder = home(t);
  const claim = { agent: "copilot" as const, session: "c1" };
  await copilotSession(join(folder, "elsewhere"), "c1", copilotEvents);
  assert.equal(shown(await copilotReader.find(claim, place([claim]), context(folder, { env: { COPILOT_HOME: join(folder, "elsewhere") } }))).marked, 5);
  assert.deepEqual(await copilotReader.find(claim, place([claim]), context(folder, { env: { COPILOT_HOME: "" } })), { unreachable: { kind: "history-not-found", agent: "copilot", session: "c1" } });
});

test("a Copilot question asked through user_input shows its question with the answer, and a declined ask_user says so", async t => {
  const folder = home(t);
  await copilotSession(join(folder, ".copilot"), "c2", [
    event("human_response.recorded", { requestId: "r2", actor: "human_response", response: { responseKind: "user_input", question: "Which currency?", choices: ["EUR", "USD"], answer: "EUR", wasFreeform: false } }),
    event("tool.execution_start", { toolCallId: "call_ask2", toolName: "ask_user", arguments: { message: "Round half up?", requestedSchema: form } }),
    event("human_response.recorded", { requestId: "r3", toolCallId: "call_ask2", actor: "human_response", response: { responseKind: "ask_user", content: {}, action: "decline", message: "Round half up?", requestedSchema: { type: "object", ...form } } }),
    event("tool.execution_complete", { toolCallId: "call_ask2", success: true, result: { content: "User declined" } }),
    event("tool.execution_start", { toolCallId: "call_3", toolName: "bash", arguments: { command: "pdd-kit tool progress ref" } }),
    event("tool.execution_complete", { toolCallId: "call_3", success: true, result: { content: printed } }),
  ]);
  const claim = { agent: "copilot" as const, session: "c2" };
  assert.deepEqual(shown(await copilotReader.find(claim, place([claim]), context(folder))).messages, [
    ["agent", "Asked: Which currency? (EUR / USD)"],
    ["you", "Answered: EUR"],
    ["agent", "Asked: Round half up? (Yes / No)"],
    ["you", "Declined to answer."],
    ["tool", "bash: pdd-kit tool progress ref"],
    ["tool", printed],
  ]);
});

test("a Copilot event the reader doesn't know makes no message, so a marker only such events hold is refused", async t => {
  const folder = home(t);
  await copilotSession(join(folder, ".copilot"), "c3", [event("session.info", { message: printed }), event("assistant.reasoning", { content: printed })]);
  const claim = { agent: "copilot" as const, session: "c3" };
  const found = await copilotReader.find(claim, place([claim]), context(folder));
  assert.equal("unreachable" in found && found.unreachable.kind, "read-refused");
});

const geminiSession = "0da2baf8-bef8-4c62-b4e6-d837e559741f";
const askCall = { id: "ask_user__ask_user_1797039107786_0", name: "ask_user", args: { questions: [{ question: "Round half up?", header: "Rounding", type: "choice", options: [{ label: "Yes", description: "half up" }, { label: "No", description: "half even" }] }] }, displayName: "Ask User" };
const shellCall = { id: "run_shell_command__run_shell_command_1797039226477_0", name: "run_shell_command", args: { command: "pdd-kit tool progress ref", description: "mark" }, displayName: "Shell" };
const tokens = { input: 10, output: 5, cached: 0, thoughts: 0, tool: 0, total: 15 };
const answered = (call: { id: string; name: string }, output: string) => [{ functionResponse: { id: call.id, name: call.name, response: { output } } }];

const geminiRecords = [
  { sessionId: geminiSession, projectHash: "3fe18371", startTime: "2026-12-12T01:31:47.587Z", lastUpdated: "2026-12-12T01:31:47.587Z", kind: "main" },
  { id: "d04923d3", timestamp: "2026-12-12T01:31:47.588Z", type: "user", content: [{ text: "<session_context>\nThis is the Gemini CLI.\n</session_context>" }] },
  { $set: { lastUpdated: "2026-12-12T01:31:47.589Z" } },
  { id: "7a03ca28", timestamp: "2026-12-12T01:31:47.758Z", type: "user", content: [{ text: "plan the refunds" }] },
  { id: "e24e755a", timestamp: "2026-12-12T01:31:47.857Z", type: "gemini", content: "One question first.", thoughts: [], tokens, model: "gemini-3.8-flash" },
  { id: "e24e755a", timestamp: "2026-12-12T01:31:47.857Z", type: "gemini", content: "One question first.", thoughts: [], tokens, model: "gemini-3.8-flash", toolCalls: [{ ...askCall, status: "scheduled", timestamp: "2026-12-12T01:31:47.858Z" }] },
  { id: "e24e755a", timestamp: "2026-12-12T01:31:47.857Z", type: "gemini", content: "One question first.", thoughts: [], tokens, model: "gemini-3.8-flash", toolCalls: [{ ...askCall, status: "success", timestamp: "2026-12-12T01:31:49.913Z", result: answered(askCall, "{\"answers\":{\"0\":\"Yes\"}}"), resultDisplay: "**User answered:**\n  Rounding: Round half up?\n    → Yes" }] },
  { id: "f307968f", timestamp: "2026-12-12T01:31:49.915Z", type: "user", content: answered(askCall, "{\"answers\":{\"0\":\"Yes\"}}") },
  { id: "00476789", timestamp: "2026-12-12T01:34:06.564Z", type: "gemini", content: "", thoughts: [], tokens, model: "gemini-3.8-flash" },
  { id: "00476789", timestamp: "2026-12-12T01:34:06.564Z", type: "gemini", content: "", thoughts: [], tokens, model: "gemini-3.8-flash", toolCalls: [{ ...shellCall, status: "scheduled", timestamp: "2026-12-12T01:34:06.565Z" }] },
  { id: "00476789", timestamp: "2026-12-12T01:34:06.564Z", type: "gemini", content: "", thoughts: [], tokens, model: "gemini-3.8-flash", toolCalls: [{ ...shellCall, status: "success", timestamp: "2026-12-12T01:34:07.648Z", result: answered(shellCall, `<untrusted_context>\nOutput: ${printed}\n</untrusted_context>`), resultDisplay: printed }] },
  { id: "8851321d", timestamp: "2026-12-12T01:34:07.650Z", type: "user", content: answered(shellCall, `<untrusted_context>\nOutput: ${printed}\n</untrusted_context>`) },
  { id: "8ee61405", timestamp: "2026-12-12T01:34:07.662Z", type: "gemini", content: "Recorded.", thoughts: [], tokens, model: "gemini-3.8-flash" },
  { $set: { lastUpdated: "2026-12-12T01:34:07.662Z" } },
  { $patch: { updates: [{ id: "00476789", content: [{ functionCall: { id: shellCall.id, name: shellCall.name, args: shellCall.args } }] }, { id: "8ee61405", content: [{ text: "Recorded." }] }] } },
];

async function geminiChat(folder: string, slug: string, name: string, records: readonly unknown[], changed?: Date): Promise<void> {
  const chats = join(folder, ".gemini", "tmp", slug, "chats");
  await mkdir(chats, { recursive: true });
  await writeFile(join(chats, name), lines(records));
  if (changed !== undefined) await utimes(join(chats, name), changed, changed);
}

const projects = (folder: string, map: Record<string, string>) => writeFile(join(folder, ".gemini", "projects.json"), JSON.stringify({ projects: map }, null, 2));

test("the Gemini reader finds the marker in the chats of the folder Gemini ran in that holds the project, each message's last copy only, and names the session", async t => {
  const folder = home(t);
  await geminiChat(folder, "shop", "session-2026-12-12T01-31-0da2baf8.jsonl", geminiRecords);
  await projects(folder, { "/work/shop": "shop" });
  assert.deepEqual(shown(await geminiReader.find({ agent: "gemini" }, place([{ agent: "gemini" }]), context(folder, { project: "/work/shop/billing" }))), {
    messages: [
      ["you", "plan the refunds"],
      ["agent", "One question first."],
      ["agent", "Asked: Round half up? (Yes / No)"],
      ["you", "Answered: Yes"],
      ["tool", "run_shell_command: pdd-kit tool progress ref"],
      ["tool", `<untrusted_context>\nOutput: ${printed}\n</untrusted_context>`],
      ["agent", "Recorded."],
    ],
    marked: 5,
    session: geminiSession,
  });
  assert.deepEqual(await geminiReader.find({ agent: "gemini" }, place([], "pk99999999"), context(folder, { project: "/work/shop" })), { unreachable: { kind: "marker-not-found", agent: "gemini" } });
  assert.deepEqual(await geminiReader.find({ agent: "gemini" }, place([]), context(folder, { project: "/work/other" })), { unreachable: { kind: "history-not-found", agent: "gemini" } });
  assert.equal(geminiReader.resume(geminiSession), `gemini --resume ${geminiSession}`);
  assert.equal(geminiReader.resume(undefined), undefined);
});

test("Gemini requires the output ID, not the command ID or a displayed copy of the result", async t => {
  const folder = home(t);
  const claim = { agent: "gemini" as const, call: shellCall.id };
  const name = "session-2026-12-12T01-31-0da2baf8.jsonl";
  const missing = { ...shellCall, result: [{ functionResponse: { response: { output: printed } } }] };
  const shownOnly = { ...shellCall, resultDisplay: printed };
  const save = (toolCalls: unknown[]) => geminiChat(folder, "shop", name, [geminiRecords[0], { id: "m1", type: "gemini", toolCalls }]);
  await save([shownOnly, missing]);
  assert.deepEqual(await geminiReader.find(claim, place([claim]), context(folder)), { unreachable: { kind: "marker-not-found", agent: "gemini", session: geminiSession } });
  await save([shownOnly, missing, { ...shellCall, result: answered(shellCall, `Output: ${printed}`) }]);
  const found = await geminiReader.find(claim, place([claim]), context(folder));
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 5);
  assert.equal(found.excerpt.messages[5]!.call, shellCall.id);
});

test("Gemini skips failed and mismatched responses and decodes only the shell's first Output label", async t => {
  const folder = home(t);
  const claim = { agent: "gemini" as const };
  const shell = { ...shellCall, status: "success", result: answered(shellCall, printed) };
  const save = (toolCalls: unknown[]) => geminiChat(folder, "shop", "session-2026-12-12T01-31-0da2baf8.jsonl", [geminiRecords[0], { id: "m1", type: "gemini", toolCalls }]);
  const other = { ...shellCall, name: "read_file" };
  await save([
    { ...shell, status: "error" }, { ...shell, status: "cancelled" },
    { ...shell, result: [{ functionResponse: { id: shell.id, name: shell.name, response: { output: printed, error: "failed" } } }] },
    { ...shell, id: "different" },
    { ...shell, result: answered(shell, `<untrusted_context>\nOutput: ${printed}\nExit Code: 1\n</untrusted_context>`) },
    { ...shell, result: answered(shell, `Output: note\nOutput: ${printed}`) },
    { ...other, result: answered(other, `Output: ${printed}`) },
  ]);
  assert.deepEqual(await geminiReader.find(claim, place([claim]), context(folder)), { unreachable: { kind: "marker-not-found", agent: "gemini", session: geminiSession } });
  await save([{ ...shell, result: answered(shell, `<untrusted_context source="shell_remote">\r\nOutput: ${printed}\r\n</untrusted_context>`) }]);
  assert.equal(shown(await geminiReader.find(claim, place([claim]), context(folder))).marked, 1);
});

test("with no project the Gemini reader searches every folder's chats, the last changed first, past a chat that only quotes the link, and none that started after the place", async t => {
  const folder = home(t);
  const other = [geminiRecords[0], { id: "u1", timestamp: "2026-12-12T01:34:07.000Z", type: "user", content: [{ text: `quoting ${printed}` }] }];
  await geminiChat(folder, "older", "session-2026-12-12T01-31-0da2baf8.jsonl", geminiRecords, new Date("2026-12-12T01:35:00Z"));
  await geminiChat(folder, "newer", "session-2026-12-12T01-20-aaaaaaaa.jsonl", other, new Date("2026-12-12T01:40:00Z"));
  await geminiChat(folder, "later", "session-2026-12-12T01-35-bbbbbbbb.jsonl", other, new Date("2026-12-12T01:50:00Z"));
  const found = shown(await geminiReader.find({ agent: "gemini" }, place([]), context(folder)));
  assert.equal(found.marked, 5, "the command's output in the older chat, not the newer chat's quote of its link");
  assert.equal(found.messages[5]![0], "tool");
  await rm(join(folder, ".gemini", "tmp", "older"), { recursive: true });
  assert.deepEqual(await geminiReader.find({ agent: "gemini" }, place([]), context(folder)), { unreachable: { kind: "marker-not-found", agent: "gemini", session: geminiSession } }, "a quote alone names no chat as the source");
  await rm(join(folder, ".gemini", "tmp", "newer"), { recursive: true });
  assert.deepEqual(await geminiReader.find({ agent: "gemini" }, place([]), context(folder)), { unreachable: { kind: "history-not-found", agent: "gemini" } });
});

test("the Gemini reader looks under GEMINI_CLI_HOME, and a marker /rewind dropped is not found", async t => {
  const folder = home(t);
  const elsewhere = join(folder, "elsewhere");
  await geminiChat(elsewhere, "shop", "session-2026-12-12T01-31-0da2baf8.jsonl", [...geminiRecords, { $rewindTo: "00476789" }]);
  await projects(elsewhere, { "/work/shop": "shop" });
  assert.deepEqual(await geminiReader.find({ agent: "gemini" }, place([]), context(folder, { project: "/work/shop" })), { unreachable: { kind: "history-not-found", agent: "gemini" } });
  assert.deepEqual(await geminiReader.find({ agent: "gemini" }, place([]), context(folder, { project: "/work/shop", env: { GEMINI_CLI_HOME: elsewhere } })), { unreachable: { kind: "marker-not-found", agent: "gemini", session: geminiSession } });
});
