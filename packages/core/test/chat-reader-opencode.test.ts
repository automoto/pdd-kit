import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { chatLink, type ChatPlace } from "../src/progress/chat-place.ts";
import { opencodeDatabase, opencodePartMessages, opencodeReader } from "../src/progress/chat-readers/opencode.ts";
import { defaultBudget, type ReaderContext } from "../src/progress/chat-readers/reader.ts";

const place = (marker = "pk3c91e07a"): ChatPlace => ({ marker, at: "2026-12-12T01:34:07.000Z", sessions: [{ agent: "opencode", session: "ses_1" }] });
const claim = { agent: "opencode" as const, session: "ses_1" };
const context = (home: string, env: ReaderContext["env"] = {}): ReaderContext => ({ home, env, budget: { ...defaultBudget } });

/** The three tables OpenCode 1.19.6 keeps chats in, as its own database's sqlite_master lists them. */
const schema = [
  "CREATE TABLE `message` (`id` text PRIMARY KEY, `session_id` text NOT NULL, `time_created` integer NOT NULL, `time_updated` integer NOT NULL, `data` text NOT NULL, CONSTRAINT `fk_message_session_id_session_id_fk` FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE)",
  "CREATE TABLE `part` (`id` text PRIMARY KEY, `message_id` text NOT NULL, `session_id` text NOT NULL, `time_created` integer NOT NULL, `time_updated` integer NOT NULL, `data` text NOT NULL, CONSTRAINT `fk_part_message_id_message_id_fk` FOREIGN KEY (`message_id`) REFERENCES `message`(`id`) ON DELETE CASCADE)",
  "CREATE TABLE `session` (`id` text PRIMARY KEY, `project_id` text NOT NULL, `workspace_id` text, `parent_id` text, `slug` text NOT NULL, `directory` text NOT NULL, `path` text, `title` text NOT NULL, `version` text NOT NULL, `share_url` text, `summary_additions` integer, `summary_deletions` integer, `summary_files` integer, `summary_diffs` text, `metadata` text, `cost` real DEFAULT 0 NOT NULL, `tokens_input` integer DEFAULT 0 NOT NULL, `tokens_output` integer DEFAULT 0 NOT NULL, `tokens_reasoning` integer DEFAULT 0 NOT NULL, `tokens_cache_read` integer DEFAULT 0 NOT NULL, `tokens_cache_write` integer DEFAULT 0 NOT NULL, `revert` text, `permission` text, `agent` text, `model` text, `time_created` integer NOT NULL, `time_updated` integer NOT NULL, `time_compacting` integer, `time_archived` integer, CONSTRAINT `fk_session_project_id_project_id_fk` FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON DELETE CASCADE)",
  "CREATE INDEX `message_session_time_created_id_idx` ON `message` (`session_id`,`time_created`,`id`)",
  "CREATE INDEX `part_message_id_id_idx` ON `part` (`message_id`,`id`)",
  "CREATE INDEX `part_session_idx` ON `part` (`session_id`)",
];

const t0 = Date.parse("2026-12-12T01:30:00.000Z");
const assistant = (parentID: string) => ({ parentID, role: "assistant", mode: "build", agent: "build", path: { cwd: "/work/shop", root: "/work/shop" }, cost: 0, tokens: { total: 10, input: 8, output: 2, reasoning: 0, cache: { write: 0, read: 0 } }, modelID: "big-pickle", providerID: "opencode", time: { created: t0 }, finish: "tool-calls" });
const finish = { type: "step-finish", reason: "tool-calls", cost: 0, tokens: { total: 10, input: 8, output: 2, reasoning: 0, cache: { write: 0, read: 0 } } };

/** Messages and their parts, shaped like the rows OpenCode 1.19.6 wrote in a real run, in the order OpenCode shows them. */
const chat: { id: string; data: Record<string, unknown>; parts: Record<string, unknown>[] }[] = [
  { id: "msg_a1", data: { role: "user", time: { created: t0 }, agent: "build", model: { providerID: "opencode", modelID: "big-pickle" }, summary: { diffs: [] } }, parts: [
    { type: "text", text: "plan the refunds" },
    { type: "text", text: "Called the Read tool with the following input: {}", synthetic: true },
  ] },
  { id: "msg_a2", data: assistant("msg_a1"), parts: [
    { type: "step-start" },
    { type: "reasoning", text: "The person wants a plan.", time: { start: t0 + 1000, end: t0 + 1100 } },
    { type: "text", text: "One question first.", time: { start: t0 + 2000, end: t0 + 2100 } },
    { type: "tool", tool: "question", callID: "call_q1", state: { status: "completed", input: { questions: [{ question: "Round half up?", header: "Rounding", options: [{ label: "Yes", description: "0.5 goes up" }, { label: "No", description: "0.5 goes to even" }] }] }, output: "User has answered your questions: \"Round half up?\"=\"Yes\". You can now continue with the user's answers in mind.", title: "Asked 1 question", metadata: { answers: [["Yes"]] }, time: { start: t0 + 3000, end: t0 + 9000 } } },
    finish,
  ] },
  { id: "msg_a3", data: assistant("msg_a1"), parts: [
    { type: "step-start" },
    { type: "tool", tool: "bash", callID: "call_b1", state: { status: "completed", input: { command: "pdd-kit tool progress ref", description: "Mark this place" }, output: `${chatLink(place())}\n`, metadata: { output: `${chatLink(place())}\n`, exit: 0, truncated: false }, title: "pdd-kit tool progress ref", time: { start: t0 + 10_000, end: t0 + 11_000 } } },
    finish,
  ] },
  { id: "msg_a4", data: assistant("msg_a1"), parts: [
    { type: "reasoning", text: "The reference is pk3c91e07a.", time: { start: t0 + 12_000, end: t0 + 12_100 } },
    { type: "text", text: "Recorded.", time: { start: t0 + 13_000, end: t0 + 13_100 } },
  ] },
];

/** An OpenCode database at `file` holding session ses_1 with `chat`, its rows written out of order, as a writer may. */
function writeDatabase(file: string, messages = chat): DatabaseSync {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: false });
  db.exec("PRAGMA journal_mode = WAL");
  for (const statement of schema) db.exec(statement);
  db.prepare("INSERT INTO session (id, project_id, slug, directory, title, version, time_created, time_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run("ses_1", "global", "brave-otter", "/work/shop", "Plan the refunds", "1.19.6", t0, t0);
  const message = db.prepare("INSERT INTO message (id, session_id, time_created, time_updated, data) VALUES (?, ?, ?, ?, ?)");
  const part = db.prepare("INSERT INTO part (id, message_id, session_id, time_created, time_updated, data) VALUES (?, ?, ?, ?, ?, ?)");
  [...messages].reverse().forEach(({ id, data, parts }) => {
    const created = t0 + messages.findIndex(entry => entry.id === id);
    message.run(id, "ses_1", created, created, JSON.stringify(data));
    parts.forEach((data, index) => part.run(`prt_${id.slice(4)}_${index}`, id, "ses_1", created + index, created + index, JSON.stringify(data)));
  });
  return db;
}

/** Closes `db`, then removes `home`: Windows removes no file that a handle still holds open. */
async function closeThenRemove(db: DatabaseSync, home: string): Promise<void> {
  if (db.isOpen) db.close();
  await rm(home, { recursive: true, force: true });
}

async function openCodeHome(t: TestContext, messages = chat, data = join(".local", "share")) {
  const home = temporary("pdd-kit-opencode-chat-");
  const folder = join(home, data, "opencode");
  await mkdir(folder, { recursive: true });
  const db = writeDatabase(join(folder, "opencode.db"), messages);
  t.after(() => closeThenRemove(db, home));
  return { home, db };
}

test("the OpenCode reader finds the marker in its session's parts, with the question, the answer and the messages around it in order", async t => {
  const { home } = await openCodeHome(t);
  const found = await opencodeReader.find(claim, place(), context(home));
  assert.ok("excerpt" in found);
  assert.deepEqual(found.excerpt.messages, [
    { who: "you", text: "plan the refunds", at: "2026-12-12T01:30:00.000Z" },
    { who: "agent", text: "One question first.", at: "2026-12-12T01:30:02.000Z" },
    { who: "agent", text: "Asked: Round half up? (Yes / No)", at: "2026-12-12T01:30:03.000Z" },
    { who: "you", text: "Answered: Yes", at: "2026-12-12T01:30:09.000Z" },
    { who: "tool", text: "bash: pdd-kit tool progress ref", at: "2026-12-12T01:30:10.000Z" },
    { who: "tool", text: "[chat, 12 Dec 01:34 UTC](pdd-chat:pk3c91e07a?at=2026-12-12T01%3A34%3A07.000Z&opencode=ses_1)", at: "2026-12-12T01:30:11.000Z", call: "call_b1" },
    { who: "agent", text: "Recorded.", at: "2026-12-12T01:30:13.000Z" },
  ]);
  assert.equal(found.excerpt.marked, 5);
  assert.equal(found.excerpt.session, "ses_1");
});

test("OpenCode uses the completed output, not the command text, an error, or a result missing the named ID", async t => {
  const output = "Chat mark: pk3c91e07a";
  const input = { command: `echo\n${output}` };
  const { home } = await openCodeHome(t, [{ id: "msg_a3", data: assistant("msg_a1"), parts: [
    { type: "tool", tool: "bash", callID: "other", state: { status: "error", input, error: output } },
    { type: "tool", tool: "bash", state: { status: "completed", input, output } },
    { type: "tool", tool: "bash", callID: "c2", state: { status: "completed", input, output } },
  ] }]);
  const unnamed = await opencodeReader.find(claim, place(), context(home));
  assert.ok("excerpt" in unnamed);
  assert.equal(unnamed.excerpt.marked, 3);
  const named = await opencodeReader.find({ ...claim, call: "c2" }, place(), context(home));
  assert.ok("excerpt" in named);
  assert.equal(named.excerpt.marked, 5);
  assert.equal(named.excerpt.messages[5]!.call, "c2");
});

test("OpenCode finds the named output beyond twenty other calls and their surrounding messages", async t => {
  const state = { status: "completed", output: "Chat mark: pk3c91e07a" };
  const result = (callID: string) => ({ id: `msg_${callID}`, data: assistant("msg_a1"), parts: [{ type: "tool", tool: "bash", callID, state }] });
  const other = Array.from({ length: 20 }, (_, i) => result(`other${i}`));
  const gap = Array.from({ length: 20 }, (_, i) => ({ id: `msg_gap${i}`, data: { role: "user" }, parts: [{ type: "text", text: "Continue" }] }));
  const { home } = await openCodeHome(t, [...other, ...gap, result("last")]);
  const found = await opencodeReader.find({ ...claim, call: "last" }, place(), context(home));
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.messages[found.excerpt.marked]!.call, "last");
  assert.deepEqual(await opencodeReader.find({ ...claim, call: "absent" }, place(), context(home)), { unreachable: { kind: "marker-not-found", ...claim } });
});

test("the OpenCode reader reads the database while OpenCode holds it open, and after it closes", async t => {
  const { home, db } = await openCodeHome(t);
  assert.ok("excerpt" in await opencodeReader.find(claim, place(), context(home)));
  db.close();
  assert.ok("excerpt" in await opencodeReader.find(claim, place(), context(home)));
});

test("the OpenCode reader names a missing marker, a missing session and a missing database apart", async t => {
  const { home } = await openCodeHome(t);
  assert.deepEqual(await opencodeReader.find(claim, place("pk99999999"), context(home)), { unreachable: { kind: "marker-not-found", agent: "opencode", session: "ses_1" } });
  const missing = context(home);
  assert.deepEqual(await opencodeReader.find({ agent: "opencode", session: "ses_gone" }, place(), missing), { unreachable: { kind: "history-not-found", agent: "opencode", session: "ses_gone" } });
  assert.deepEqual(missing.budget, defaultBudget);
  assert.deepEqual(await opencodeReader.find({ agent: "opencode" }, place(), context(home)), { unreachable: { kind: "history-not-found", agent: "opencode" } });
  const empty = temporary("pdd-kit-opencode-empty-");
  t.after(() => rm(empty, { recursive: true, force: true }));
  const absent = context(empty);
  assert.deepEqual(await opencodeReader.find(claim, place(), absent), { unreachable: { kind: "history-not-found", agent: "opencode", session: "ses_1" } });
  assert.deepEqual(absent.budget, defaultBudget);
});

test("the OpenCode reader finds the database under XDG_DATA_HOME, or the file OPENCODE_DB names", async t => {
  const { home } = await openCodeHome(t, chat, "data");
  assert.equal(opencodeDatabase({ home, env: {} }), join(home, ".local", "share", "opencode", "opencode.db"));
  assert.equal(opencodeDatabase({ home, env: { XDG_DATA_HOME: join(home, "data") } }), join(home, "data", "opencode", "opencode.db"));
  assert.equal(opencodeDatabase({ home, env: { OPENCODE_DB: "beta.db" } }), join(home, ".local", "share", "opencode", "beta.db"));
  assert.equal(opencodeDatabase({ home, env: { OPENCODE_DB: join(home, "elsewhere.db") } }), join(home, "elsewhere.db"));
  assert.equal(opencodeDatabase({ home, env: { OPENCODE_DB: ":memory:" } }), undefined);
  assert.ok("excerpt" in await opencodeReader.find(claim, place(), context(home, { XDG_DATA_HOME: join(home, "data") })));
});

test("OpenCode charges one file and the session's message and part bytes only when they fit", async t => {
  const data = { role: "assistant" };
  const part = { type: "tool", tool: "bash", state: { status: "completed", output: "✓\nChat mark: pk3c91e07a" } };
  const { home } = await openCodeHome(t, [{ id: "msg_1", data, parts: [part] }]);
  const bytes = Buffer.byteLength(JSON.stringify(data) + JSON.stringify(part));
  const budget = { files: 1, bytes: bytes - 1 };
  const small = await opencodeReader.find(claim, place(), { home, env: {}, budget });
  assert.ok("unreachable" in small && small.unreachable.kind === "read-refused");
  assert.match(small.unreachable.reason, /larger than the search may read/);
  assert.deepEqual(budget, { files: 1, bytes: bytes - 1 });
  budget.bytes = bytes;
  assert.ok("excerpt" in await opencodeReader.find(claim, place(), { home, env: {}, budget }));
  assert.deepEqual(budget, { files: 0, bytes: 0 });
  const spent = await opencodeReader.find(claim, place(), { home, env: {}, budget: { files: 0, bytes } });
  assert.ok("unreachable" in spent && spent.unreachable.kind === "read-refused");
  assert.match(spent.unreachable.reason, /as many files/);
});

test("the OpenCode reader refuses a marker only in a part it doesn't know", async t => {
  const unknown = await openCodeHome(t, [{ id: "msg_b1", data: assistant("msg_b0"), parts: [{ type: "future-part", text: "pk3c91e07a" }] }]);
  const refused = await opencodeReader.find(claim, place(), context(unknown.home));
  assert.ok("unreachable" in refused && refused.unreachable.kind === "read-refused");
  assert.match(refused.unreachable.reason, /OpenCode 1\.19\.6/);
});

test("an OpenCode part the reader doesn't know, or one OpenCode adds itself, makes no message; a failed tool shows its error", () => {
  assert.deepEqual(opencodePartMessages("assistant", t0, { type: "reasoning", text: "x", time: { start: t0 } }), []);
  assert.deepEqual(opencodePartMessages("assistant", t0, { type: "step-start" }), []);
  assert.deepEqual(opencodePartMessages("user", t0, { type: "text", text: "x", synthetic: true }), []);
  assert.deepEqual(opencodePartMessages("system", t0, { type: "text", text: "x" }), []);
  assert.deepEqual(opencodePartMessages("assistant", t0, { type: "tool", tool: "bash", callID: "c", state: { status: "unknown" } }), []);
  assert.deepEqual(opencodePartMessages("assistant", t0, { type: "tool", tool: "bash", callID: "c", state: { status: "error", input: { command: "false" }, error: "exit 1", time: { start: t0, end: t0 + 1000 } } }), [
    { who: "tool", text: "bash: false", at: "2026-12-12T01:30:00.000Z" },
    { who: "tool", text: "exit 1", at: "2026-12-12T01:30:01.000Z" },
  ]);
});

test("the OpenCode reader's resume command reopens the session", () => {
  assert.equal(opencodeReader.resume("ses_1"), "opencode -s ses_1");
  assert.equal(opencodeReader.resume(undefined), undefined);
  assert.equal(opencodeReader.checkedAt, "OpenCode chats as of OpenCode 1.19.6");
});
