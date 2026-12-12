import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { chatLink, chatPlaceHere, chatPlacesIn, chatReference, isChatPlace, parseChatReference, placeTime, sessionClaims, type ChatPlace } from "../src/progress/chat-place.ts";
import { defaultBudget, type ReaderContext } from "../src/progress/chat-readers/reader.ts";
import { piReader, sessionEntryMessages, storedSessionReader } from "../src/progress/chat-readers/session-format.ts";

const place = (sessions: ChatPlace["sessions"], marker = "pk3c91e07a"): ChatPlace => ({ marker, at: "2026-12-12T01:34:07.000Z", sessions });

test("each agent's own variable names its session, and a call id only where the agent gives one", () => {
  assert.deepEqual(sessionClaims({ CODEX_THREAD_ID: "019a-t", CODEX_SESSION_ID: "019a-root", CODEX_TOOL_CALL_ID: "call_1" }), [{ agent: "codex", session: "019a-t", call: "call_1" }]);
  assert.deepEqual(sessionClaims({ PDD_KIT_OPENCODE_SESSION: "ses_1", PDD_KIT_OPENCODE_CALL: "toolu_1" }), [{ agent: "opencode", session: "ses_1", call: "toolu_1" }]);
  assert.deepEqual(sessionClaims({ COPILOT_AGENT_SESSION_ID: "e682" }), [{ agent: "copilot", session: "e682" }]);
  assert.deepEqual(sessionClaims({ CLAUDE_CODE_SESSION_ID: "3d72" }), [{ agent: "claude", session: "3d72" }]);
  assert.deepEqual(sessionClaims({ FACTORY_SESSION_ID: "f1" }), [{ agent: "droid", session: "f1" }]);
  assert.deepEqual(sessionClaims({ KIRO_SESSION_ID: "k1" }), [{ agent: "kiro", session: "k1" }]);
  assert.deepEqual(sessionClaims({ GEMINI_CLI: "1" }), [{ agent: "gemini" }]);
  assert.deepEqual(sessionClaims({ PI_SESSION_ID: "p1" }), [{ agent: "pi", session: "p1" }]);
  assert.deepEqual(sessionClaims({}), []);
});

test("Atomic also sets PI_SESSION_ID, so the same id is Atomic's alone; a shell an agent started inside Atomic names both, its own first", () => {
  assert.deepEqual(sessionClaims({ ATOMIC_SESSION_ID: "a1", PI_SESSION_ID: "a1" }), [{ agent: "atomic", session: "a1" }]);
  assert.deepEqual(sessionClaims({ ATOMIC_SESSION_ID: "a1", PI_SESSION_ID: "a1", COPILOT_AGENT_SESSION_ID: "c1" }), [{ agent: "copilot", session: "c1" }, { agent: "atomic", session: "a1" }]);
});

test("an id that could name another file, or the shell's own control characters, is no claim", () => {
  for (const bad of ["../../etc", "a/b", ".hidden", "a\nb", "x".repeat(129), ""]) assert.deepEqual(sessionClaims({ CLAUDE_CODE_SESSION_ID: bad }), [], bad);
  assert.deepEqual(sessionClaims({ CODEX_THREAD_ID: "t1", CODEX_TOOL_CALL_ID: "../x" }), [{ agent: "codex", session: "t1" }]);
});

test("a reference names the place in full, reads back as the same place, and refuses what pdd-kit didn't write", () => {
  const here = chatPlaceHere({ COPILOT_AGENT_SESSION_ID: "e682", CODEX_THREAD_ID: "t1", CODEX_TOOL_CALL_ID: "call_1", GEMINI_CLI: "1" }, new Date("2026-12-12T01:34:07Z"), "pk3c91e07a");
  assert.ok(isChatPlace(here));
  assert.equal(chatReference(here), "pdd-chat:pk3c91e07a?at=2026-12-12T01%3A34%3A07.000Z&codex=t1&codex.call=call_1&copilot=e682&gemini=");
  assert.deepEqual(parseChatReference(chatReference(here)), here);
  for (const bad of ["https://x", "pdd-chat:pk1?at=2026-12-12T01:34:07Z", "pdd-chat:pk3c91e07a", "pdd-chat:pk3c91e07a?at=x", "pdd-chat:pk3c91e07a?at=2026-12-12T01:34:07Z&nobody=1", "pdd-chat:pk3c91e07a?at=2026-12-12T01:34:07Z&claude=../x", "pdd-chat:pk3c91e07a?at=2026-12-12T01:34:07Z&claude.call=c"]) {
    assert.equal(parseChatReference(bad), undefined, bad);
  }
});

test("a link reads as a time in UTC, and the links in a decisions file come back in order", () => {
  const first = place([{ agent: "claude", session: "s1" }]);
  const second = place([{ agent: "pi", session: "s2" }], "pk00000001");
  assert.equal(placeTime("2026-12-02T09:05:00Z"), "2 Dec 09:05 UTC");
  assert.equal(chatLink(first), `[chat, 12 Dec 01:34 UTC](${chatReference(first)})`);
  assert.deepEqual(chatPlacesIn(`- **A.** Answer: yes. ${chatLink(first)}\n- **B.** ${chatLink(second)} and [a page](https://example.com)`), [first, second]);
});

async function piSessions(t: TestContext): Promise<string> {
  const home = temporary("pdd-kit-chat-home-");
  t.after(() => rm(home, { recursive: true, force: true }));
  return home;
}

const entry = (message: Record<string, unknown>, at = "2026-12-12T01:34:00.000Z") => JSON.stringify({ type: "message", id: "a1b2c3d4", parentId: null, timestamp: at, message });

test("the Pi reader finds the marker in its session's file, with the question, the answer and the messages around it", async t => {
  const home = await piSessions(t);
  const folder = join(home, ".pi", "agent", "sessions", "--work-shop--");
  await mkdir(folder, { recursive: true });
  const printed = "[chat, 12 Dec 01:34 UTC](pdd-chat:pk3c91e07a?at=2026-12-12T01%3A34%3A07.000Z&pi=p1)";
  const lines = [
    JSON.stringify({ type: "session", version: 4, id: "p1", createdAt: "2026-12-12T01:30:00.000Z", cwd: "/work/shop" }),
    entry({ role: "user", content: "plan the refunds", timestamp: 1 }),
    entry({ role: "assistant", content: [{ type: "text", text: "One question first." }, { type: "toolCall", id: "c1", name: "ask_user_question", arguments: { questions: [{ question: "Round half up?", options: [{ label: "Yes" }, { label: "No" }] }] } }] }),
    entry({ role: "toolResult", toolCallId: "c1", toolName: "ask_user_question", content: [{ type: "text", text: "Yes" }], isError: false, timestamp: 2 }),
    entry({ role: "assistant", content: [{ type: "toolCall", id: "c2", name: "bash", arguments: { command: "pdd-kit tool progress ref" } }] }),
    entry({ role: "toolResult", toolCallId: "c2", toolName: "bash", content: [{ type: "text", text: printed }], isError: false, timestamp: 3 }),
    entry({ role: "assistant", content: [{ type: "text", text: "Recorded." }] }),
  ];
  await writeFile(join(folder, "2026-12-12T01-30-00-000Z_p1.jsonl"), `${lines.join("\n")}\n`);
  const context: ReaderContext = { home, env: {}, budget: { ...defaultBudget } };
  const found = await piReader.find({ agent: "pi", session: "p1" }, place([{ agent: "pi", session: "p1" }]), context);
  assert.ok("excerpt" in found);
  assert.deepEqual(found.excerpt.messages.map(message => [message.who, message.text]), [
    ["you", "plan the refunds"],
    ["agent", "One question first."],
    ["agent", "Asked: Round half up? (Yes / No)"],
    ["you", "Answered: Yes"],
    ["tool", "bash: pdd-kit tool progress ref"],
    ["tool", printed],
    ["agent", "Recorded."],
  ]);
  assert.equal(found.excerpt.marked, 5);
  assert.deepEqual(await piReader.find({ agent: "pi", session: "p1" }, place([{ agent: "pi", session: "p1" }], "pk99999999"), { ...context, budget: { ...defaultBudget } }), { unreachable: { kind: "marker-not-found", agent: "pi", session: "p1" } });
  assert.deepEqual(await piReader.find({ agent: "pi", session: "gone" }, place([]), { ...context, budget: { ...defaultBudget } }), { unreachable: { kind: "history-not-found", agent: "pi", session: "gone" } });
  assert.equal(piReader.resume("p1"), "pi --session p1");
});

test("a search reads no file larger than its budget, and no session file that leads out of the agent's folder", async t => {
  const home = await piSessions(t);
  const folder = join(home, ".pi", "agent", "sessions", "--w--");
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "t_p1.jsonl"), `${entry({ role: "user", content: "pk3c91e07a" })}\n`);
  const small = await piReader.find({ agent: "pi", session: "p1" }, place([]), { home, env: {}, budget: { files: 8, bytes: 10 } });
  assert.equal("unreachable" in small && small.unreachable.kind, "read-refused");
  const outside = temporary("pdd-kit-chat-outside-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, "secret.jsonl"), `${entry({ role: "user", content: "pk3c91e07a" })}\n`);
  try {
    await symlink(join(outside, "secret.jsonl"), join(folder, "t_p2.jsonl"));
  } catch {
    t.skip("this host makes no symbolic link");
    return;
  }
  const linked = await piReader.find({ agent: "pi", session: "p2" }, place([]), { home, env: {}, budget: { ...defaultBudget } });
  assert.deepEqual(linked, { unreachable: { kind: "history-not-found", agent: "pi", session: "p2" } }, "a session file that is a link is left out, never read");
});

test("a named call needs its own output ID even when an unidentified result prints the same mark", async () => {
  const context = { home: temporary(), env: {}, budget: { ...defaultBudget } };
  const claim = { agent: "pi" as const, session: "p1", call: "c2" };
  const message = { role: "toolResult", toolName: "bash", content: "Chat mark: pk3c91e07a" };
  const entries = [{ type: "message", message }];
  const reader = storedSessionReader(piReader, async () => entries);
  assert.deepEqual(await reader.find(claim, place([claim]), context), { unreachable: { kind: "marker-not-found", agent: "pi", session: "p1" } });
  const named = { ...message, toolCallId: "c2" };
  entries.push({ type: "message", message: named });
  const found = await reader.find(claim, place([claim]), context);
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 1);
});

test("the output line needs the complete mark or chat link, not a longer marker or a quoted link", async () => {
  const context = { home: temporary(), env: {}, budget: { ...defaultBudget } };
  const claim = { agent: "pi" as const, session: "p1" };
  const mark = "Chat mark: pk3c91e07a";
  const link = chatLink(place([claim]));
  const result = (content: string) => ({ type: "message", message: { role: "toolResult", toolName: "bash", content } });
  const entries = [`${mark}f`, `${mark} followed by prose`, `> ${link}`, `[chat, another](pdd-chat:pk00000000?at=x) ${link}`].map(result);
  const reader = storedSessionReader(piReader, async () => entries);
  assert.deepEqual(await reader.find(claim, place([claim]), context), { unreachable: { kind: "marker-not-found", agent: "pi", session: "p1" } });
  for (const text of [`status\r\n${mark}\r\n`, `${link}\n`]) {
    entries.push(result(text));
    const found = await reader.find(claim, place([claim]), context);
    assert.ok("excerpt" in found);
    assert.equal(found.excerpt.marked, 4);
    entries.pop();
  }
});

test("only an emitted chat link or a valid record marker locates a Pi result", async () => {
  const context = { home: temporary(), env: {}, budget: { ...defaultBudget } };
  const claim = { agent: "pi" as const, session: "p1" };
  const link = chatLink(place([claim]));
  const missing = { unreachable: { kind: "marker-not-found", ...claim } };
  const find = (content: string, marker?: string) => {
    const reader = storedSessionReader(piReader, async () => [{ type: "message", message: { role: "toolResult", toolName: "bash", content } }]);
    return reader.find(claim, place([claim], marker), context);
  };
  for (const content of [
    "[chat, 12 Dec 01:34 UTC](pdd-chat:pk3c91e07a?at=x)",
    link.replace("pi=p1", "pi=../other"), link.replace("01:34", "01:35"), link.replace("12 Dec 01:34 UTC", "copied"),
    `Output: ${link}`, "Output: Chat mark: pk3c91e07a",
  ]) assert.deepEqual(await find(content), missing, content);
  assert.deepEqual(await find("Chat mark: pk123", "pk123"), missing);
});

test("a command can quote the entire marker line, but only its output can locate the place", async () => {
  const context = { home: temporary(), env: {}, budget: { ...defaultBudget } };
  const claim = { agent: "pi" as const, session: "p1" };
  const link = chatLink(place([claim]));
  const command = `cat <<'END'\nChat mark: pk3c91e07a\n${link}\nEND`;
  const entries = [
    { type: "message", message: { role: "assistant", content: [{ type: "toolCall", name: "bash", arguments: { command } }] } },
    { type: "message", message: { role: "bashExecution", command, output: "not here" } },
  ];
  const reader = storedSessionReader(piReader, async () => entries);
  assert.deepEqual(await reader.find(claim, place([claim]), context), { unreachable: { kind: "marker-not-found", agent: "pi", session: "p1" } });
  entries.push({ type: "message", message: { role: "bashExecution", command: "pdd-kit tool progress ref", output: link } });
  const found = await reader.find(claim, place([claim]), context);
  assert.ok("excerpt" in found);
  assert.equal(found.excerpt.marked, 2);
  assert.deepEqual(found.excerpt.messages[2], { who: "tool", text: `pdd-kit tool progress ref\n${link}` });
});

test("an Atomic or Pi entry that isn't a message, or a message the reader doesn't know, makes no message", () => {
  assert.deepEqual(sessionEntryMessages({ type: "compaction", summary: "x" }), []);
  assert.deepEqual(sessionEntryMessages({ type: "message", message: { role: "custom", content: "x" } }), []);
  assert.deepEqual(sessionEntryMessages({ type: "message", message: { role: "bashExecution", command: "ls", output: "a", timestamp: 0 } }), [{ who: "tool", text: "ls\na", output: "a", at: "1970-01-01T00:00:00.000Z" }]);
});
