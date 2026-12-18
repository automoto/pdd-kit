import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { coreReaders, findChatPlace, withHostReaders } from "../src/progress/chat-find.ts";
import type { ChatPlace } from "../src/progress/chat-place.ts";
import { excerptMessages, toolResult } from "../src/progress/chat-readers/reader.ts";
import { storedSessionReader } from "../src/progress/chat-readers/session-format.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const place: ChatPlace = { marker: "pk1234abcd", at: "2026-12-12T09:00:00.000Z", sessions: [{ agent: "pi", session: "S", call: "c2" }] };
const line = "Chat mark: pk1234abcd";
const entry = (message: object) => ({ type: "message", message });
const output = (toolCallId: string) => entry({ role: "toolResult", toolName: "bash", toolCallId, content: line });

test("the preview counts whole characters and finds a mark beyond the part it shows", () => {
  const full = "🦉".repeat(600);
  const prefix = "x".repeat(598) + "🦉";
  const excerpt = excerptMessages([
    { who: "you", text: `  ${full}  ` },
    { who: "agent", text: `${full}a` },
    toolResult(`${prefix}${"y".repeat(65536)}\n${line}`, "c2"),
  ], place.marker, "c2");
  assert.deepEqual(excerpt, { marked: 2, messages: [
    { who: "you", text: full },
    { who: "agent", text: `${"🦉".repeat(599)}…` },
    { who: "tool", text: `${prefix}…`, call: "c2" },
  ] });
});

test("Pi spends one file on a newer quote before it can select the named call in the older file", { skip: needsNativeAddon }, async () => {
  const home = temporary("lookup-pi-");
  const quote = JSON.stringify(entry({ role: "user", content: line }));
  const older = [output("c1"), output("c2")].map(row => JSON.stringify(row)).join("\n");
  await writeFile(join(home, "new_S.jsonl"), quote);
  await writeFile(join(home, "old_S.jsonl"), older);
  await utimes(join(home, "old_S.jsonl"), 100, 100);
  const context = (files: number) => ({ home, env: { PI_CODING_AGENT_SESSION_DIR: home }, budget: { files, bytes: Buffer.byteLength(quote + older) } });
  const short = context(1);
  assert.deepEqual(await findChatPlace(place, short), { unreachable: { kind: "read-refused", agent: "pi", session: "S", reason: "the search read as many files as it may" } });
  assert.deepEqual(short.budget, { files: 0, bytes: Buffer.byteLength(older) });
  const full = context(2);
  assert.deepEqual(await findChatPlace(place, full), { excerpt: { agent: "pi", session: "S", marked: 1, messages: [
    { who: "tool", text: line, call: "c1" }, { who: "tool", text: line, call: "c2" },
  ] } });
  assert.deepEqual(full.budget, { files: 0, bytes: 0 });
});

test("when a quote and an online claim both fail, lookup returns the first failure, not a ranked one", async () => {
  const context = { home: temporary(), env: {}, budget: { files: 0, bytes: 0 } };
  const readers = withHostReaders({ pi: storedSessionReader(coreReaders.pi, async () => [entry({ role: "user", content: line })]) });
  const amp = { agent: "amp" as const, session: "T" };
  assert.deepEqual(await findChatPlace({ ...place, sessions: [...place.sessions, amp] }, context, readers),
    { unreachable: { kind: "marker-not-found", agent: "pi", session: "S" } });
  assert.deepEqual(await findChatPlace({ ...place, sessions: [amp, ...place.sessions] }, context, readers),
    { unreachable: { kind: "online", agent: "amp", session: "T" } });
});

test("lookup passes an unidentified result, command text and longer prefixes to reach the named output", async () => {
  const context = { home: temporary(), env: {}, budget: { files: 0, bytes: 0 } };
  const earlier = [
    entry({ role: "toolResult", toolName: "bash", content: line }),
    entry({ role: "assistant", content: [{ type: "toolCall", name: "bash", arguments: { command: `echo\n${line}` } }] }),
    entry({ role: "toolResult", toolName: "bash", toolCallId: "c2", content: `${line}12` }),
  ];
  for (const candidate of earlier) {
    const readers = withHostReaders({ pi: storedSessionReader(coreReaders.pi, async () => [candidate, output("c2")]) });
    const found = await findChatPlace(place, context, readers);
    assert.ok("excerpt" in found);
    assert.equal(found.excerpt.marked, 1);
    assert.deepEqual(found.excerpt.messages[1], { who: "tool", text: line, call: "c2" });
  }
});
