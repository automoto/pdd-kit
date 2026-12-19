import { setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { registry } from "../src/backends/registry.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { parseChatReference } from "../src/progress/chat-place.ts";
import { coreReaders, findChatPlace } from "../src/progress/chat-find.ts";
import type { ChatFound } from "../src/progress/chat-readers/reader.ts";
import { previewFound, previewSpans, previewOf, unreachableWords, wrapText } from "../src/progress/chat-preview.ts";
import { decisionsIn, planDecisions } from "../src/progress/decisions.ts";
import { progressFile, readProgress } from "../src/progress/progress-record.ts";
import { panelCues, progressPanel, previewRows, type PanelKey } from "../src/progress/view.ts";
import { eventually } from "./support/eventually.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const native = { skip: needsNativeAddon };

/** The agents' own session variables, cleared so a test's place names only the agent it sets. */
const noAgents = Object.fromEntries(["ATOMIC_SESSION_ID", "PI_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "COPILOT_AGENT_SESSION_ID", "CODEX_THREAD_ID", "CODEX_SESSION_ID", "CODEX_TOOL_CALL_ID", "FACTORY_SESSION_ID", "KIRO_SESSION_ID", "GEMINI_CLI", "AMP_THREAD_ID", "PDD_KIT_OPENCODE_SESSION", "PDD_KIT_OPENCODE_CALL", "OPENCODE_SESSION_ID", "PI_CODING_AGENT_SESSION_DIR"].map(name => [name, undefined]));

async function project(t: TestContext): Promise<string> {
  const root = temporary("pdd-kit-chat-links-");
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  return root;
}

async function progress(root: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const [name, ...rest] = args;
  const code = await runTool("progress", name, [...rest, ...name === "ref" ? [] : ["--project", root]], { out: text => void out.push(text), err: text => void err.push(text) }, new AbortController().signal, registry);
  return { code, out: out.join(""), err: err.join("") };
}

const entry = (message: Record<string, unknown>) => JSON.stringify({ type: "message", id: "e1", parentId: null, timestamp: "2026-12-12T01:34:00.000Z", message });

/** A Pi session `session` whose chat holds each of `markers` in a command's output, after the person's answer to a question. */
async function piChat(t: TestContext, session: string, markers: readonly string[]): Promise<void> {
  const sessions = temporary("pdd-kit-chat-pi-");
  t.after(() => rm(sessions, { recursive: true, force: true }));
  setVariables(t, { PI_CODING_AGENT_SESSION_DIR: sessions });
  const folder = join(sessions, "--work--");
  await mkdir(folder, { recursive: true });
  const lines = [
    JSON.stringify({ type: "session", version: 4, id: session, createdAt: "2026-12-12T01:30:00.000Z", cwd: "/work" }),
    entry({ role: "assistant", content: [{ type: "toolCall", id: "q", name: "ask_user_question", arguments: { questions: [{ question: "Keep a cut line's colour?", options: [{ label: "Paint what survives" }, { label: "Plain" }] }] } }], timestamp: 1 }),
    entry({ role: "toolResult", toolCallId: "q", toolName: "ask_user_question", content: [{ type: "text", text: "Paint what survives" }], isError: false, timestamp: 2 }),
    ...markers.map(marker => entry({ role: "toolResult", toolCallId: "r", toolName: "bash", content: [{ type: "text", text: `⊢ PDD refunds\nChat mark: ${marker}` }], isError: false, timestamp: 3 })),
  ];
  await writeFile(join(folder, `2026-12-12T01-30-00-000Z_${session}.jsonl`), `${lines.join("\n")}\n`);
}

test("record keeps where each step happened in the chat, and prints the mark it keeps", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  const recorded = await progress(root, "record", "refunds", "plan.intent");
  assert.equal(recorded.code, 0, recorded.err);
  const mark = /Chat mark: (pk[0-9a-f]{8})\n$/.exec(recorded.out)?.[1];
  assert.ok(mark, recorded.out);
  const [step] = (await readProgress(root)).plans[0]!.history;
  assert.deepEqual(step!.chat, { marker: mark, at: step!.at, sessions: [{ agent: "pi", session: "p1" }] });
  const record = JSON.parse(await readFile(progressFile(root), "utf8"));
  record.plans[0].history[0].chat.sessions[0].session = "../../etc";
  await writeFile(progressFile(root), JSON.stringify(record));
  assert.equal((await progress(root, "show")).code, 1, "a place pdd-kit didn't write makes the record unread, as any field would");
});

test("ref prints a Markdown link to here and now that reads back as the place, and takes no arguments", async t => {
  setVariables(t, { ...noAgents, CLAUDE_CODE_SESSION_ID: "3d72b1c0" });
  const root = await project(t);
  const printed = await progress(root, "ref");
  assert.equal(printed.code, 0);
  const link = /^\[chat, \d{1,2} [A-Z][a-z]{2} \d\d:\d\d UTC\]\((pdd-chat:[^)]+)\)\n$/.exec(printed.out);
  assert.ok(link, printed.out);
  assert.deepEqual(parseChatReference(link[1]!)?.sessions, [{ agent: "claude", session: "3d72b1c0" }]);
  assert.equal((await progress(root, "ref", "extra")).code, 2);
});

test("a plan's answered questions come back in order, with their links and without them in their words", () => {
  const markdown = [
    "Status: draft",
    "",
    "## Questions and answers",
    "",
    "- **Whether a cut status line keeps its colour.** The question offered two options. **Answer:** paint what",
    "  survives. [chat, 11 Dec 20:41 UTC](pdd-chat:pk3c91e07a?at=2026-12-11T20%3A41%3A07.000Z&atomic=01a26286)",
    "- **Wide characters.** **Answer:** count characters.",
    "",
    "## Assumed decisions",
    "",
    "- **Forward means a later milestone.** The bar may fall.",
  ].join("\n");
  const decisions = decisionsIn(markdown);
  assert.deepEqual(decisions.map(decision => decision.title), ["Whether a cut status line keeps its colour", "Wide characters"]);
  assert.equal(decisions[0]!.text, "The question offered two options. **Answer:** paint what survives.");
  assert.deepEqual(decisions[0]!.place?.sessions, [{ agent: "atomic", session: "01a26286" }]);
  assert.equal(decisions[1]!.place, undefined);
  const flood = `- **Long.** **Answer:** x ${"](pdd-chat:".repeat(20000)}${"\t".repeat(20000)}${"**a".repeat(20000)}`;
  assert.equal(decisionsIn(flood).length, 1, "a list built to slow a backtracking pattern down reads in one pass");
  assert.ok(previewOf({ kind: "decision", key: "f", decision: decisionsIn(flood)[0]! }).card[0]!.length > 0);
  assert.deepEqual(previewOf({ kind: "decision", key: "d", decision: decisions[0]! }).card, ["The question offered two options. Answer: paint what survives."], "the card shows the answer's words without Markdown's bold marks");
});

test("show --links lists the answered questions, numbers each row that opens, and says chat only beside a link", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  const key = "orders/Refunds/round_up";
  await progress(root, "record", key, "plan.intent");
  await mkdir(join(root, "plans", "orders", "Refunds"), { recursive: true });
  await writeFile(join(root, "plans", `${key}.md`), [
    "Status: draft", "# Refunds Specification", "# Summary", "- **Example.** **Answer:** ignored.",
    "## Decisions", "- **Rounding.** **Answer:** half up.", "```", "- **Example.** **Answer:** ignored.", "```",
    "# Entrypoints", "- **Example.** **Answer:** ignored.",
  ].join("\r\n"));
  await writeFile(join(root, "outside.md"), "## Decisions\n\n- **Wrong.** **Answer:** no.\n");
  assert.deepEqual(await planDecisions(root, "../outside"), []);
  const shown = await progress(root, "show", "--format", "checklist", "--links");
  assert.equal(shown.code, 0, shown.err);
  assert.match(shown.out, /● What it should do, and how to check it\s+now · chat #1\n/);
  assert.match(shown.out, /\nDecisions\s+1 answered\n  Rounding\s+#2\n/);
  assert.doesNotMatch((await progress(root, "show", "--format", "checklist")).out, /Decisions|chat|#1/, "without --links the checklist is as before");
  const json = await progress(root, "show", "--format", "json", "--links");
  assert.equal(json.code, 0, json.err);
  const { opens } = JSON.parse(json.out);
  assert.deepEqual(opens.map(({ digest, ...row }: { digest: string }) => row), [
    { number: 1, kind: "step", label: "What it should do, and how to check it", chat: true },
    { number: 2, kind: "decision", label: "Rounding", chat: false },
  ]);
  for (const { number, label, digest } of opens) {
    assert.match(digest, /^[0-9a-f]{64}$/);
    const opened = await progress(root, "open", String(number), "--expect", digest);
    assert.equal(opened.code, 0, opened.err);
    assert.equal(opened.out.split("\n")[0], label);
  }
  assert.equal(JSON.parse((await progress(root, "show", "--format", "json")).out).opens, undefined);
  await progress(root, "record", key, "plan.backend", "--backend", "verus");
  assert.equal((await progress(root, "record", key, "plan.spec")).code, 0);
  const changed = await progress(root, "open", "2", "--expect", opens[1].digest);
  assert.equal(changed.code, 1);
  assert.equal(changed.out, "");
  assert.match(changed.err, /changed/);
  assert.equal((await progress(root, "open", "1", "--expect", "bad")).code, 2);
});

test("a quick check hides the plan's percentage and decisions until the plan is shown again", native, async t => {
  setVariables(t, noAgents);
  const root = await project(t);
  await mkdir(join(root, "plans"));
  await writeFile(join(root, "plans", "refunds.md"), "## Decisions\n\n- **Rounding.** **Answer:** half up.\n");
  const show = async () => {
    const { percent, opens } = JSON.parse((await progress(root, "show", "--format", "json", "--links")).out);
    return { percent, opens };
  };
  assert.equal((await progress(root, "record", "refunds", "plan.intent")).code, 0);
  const plan = await show();
  assert.equal(plan.percent, 6);
  assert.equal(plan.opens[1].label, "Rounding");

  assert.equal((await progress(root, "record", "--quick", "quick.checking", "--note", "checking clamp")).code, 0);
  const quick = await show();
  assert.equal(quick.percent, null);
  assert.deepEqual(quick.opens.map((row: { label: string }) => row.label), ["checking clamp"]);
  assert.match((await progress(root, "open", "2")).err, /There is no number 2/);

  assert.equal((await progress(root, "record", "--quick", "quick.done")).code, 0);
  assert.deepEqual(await show(), plan);
});

test("open prints the card and the chat around its mark, or why it can't, and refuses a number it doesn't have", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  const recorded = await progress(root, "record", "refunds", "plan.intent");
  const mark = /Chat mark: (pk[0-9a-f]{8})/.exec(recorded.out)![1]!;
  await piChat(t, "p1", [mark]);
  const opened = await progress(root, "open", "1", "--width", "60");
  assert.equal(opened.code, 0, opened.err);
  const lines = opened.out.split("\n");
  assert.equal(lines[0], "What it should do, and how to check it");
  assert.equal(lines[1], "Files", opened.out);
  assert.ok(lines.indexOf("Files") < lines.indexOf("Recorded"), opened.out);
  assert.ok(lines.some(line => /^Worked out what it should do · \d+ [A-Z][a-z]{2} \d\d:\d\d UTC$/.test(line)), opened.out);
  assert.ok(lines.includes("In Pi, session p1"), opened.out);
  assert.ok(lines.includes("  Asked: Keep a cut line's colour? (Paint what survives /"), opened.out);
  assert.ok(lines.includes("You · 00:00"), opened.out);
  assert.ok(lines.includes("  Answered: Paint what survives"), opened.out);
  assert.ok(lines.includes("Tool · 00:00 · this step"), opened.out);
  const narrow = await progress(root, "open", "1", "--width", "16");
  assert.equal(narrow.code, 0, narrow.err);
  assert.ok(narrow.out.split("\n").every(line => [...line].length <= 16), narrow.out);
  assert.match(narrow.out, /^What it should\ndo, and how to\ncheck it\n/);
  assert.match(narrow.out, /Tool · 00:00\nthis step\n/);
  assert.equal((await progress(root, "open", "9")).code, 1);
  assert.equal((await progress(root, "open", "nine")).code, 2);
  setVariables(t, { PI_SESSION_ID: "gone" });
  await progress(root, "record", "refunds", "plan.backend", "--backend", "verus");
  const missing = await progress(root, "open", "1", "--width", "200");
  assert.match(missing.out, /Pi's chat isn't on this machine\. It may have been deleted or moved\.\n/);
  assert.match(missing.out, /\nPi, session gone\. To reopen it: pi --session gone\n/);
});

test("a step recorded before pdd-kit kept links opens on its card and says so; a place with no agent says so too", async () => {
  const preview = previewOf({ kind: "step", key: "k", label: "Contracts written and checked", entries: [{ step: "plan.spec", at: "2026-12-11T19:13:29.000Z" }] });
  assert.deepEqual(previewSpans(preview, 80).map(spans => spans.map(span => span.text).join("")), [
    "Contracts written and checked",
    "Wrote the contracts · 11 Dec 19:13 UTC",
    "",
    "This step was recorded before pdd-kit kept links to the chat.",
  ]);
  assert.deepEqual(await findChatPlace({ marker: "pk00000000", at: "2026-12-11T19:13:29.000Z", sessions: [] }, { home: "/nowhere", env: {}, budget: { files: 1, bytes: 1 } }), { unreachable: { kind: "no-agent" } });
  assert.equal(unreachableWords({ kind: "online", agent: "amp" }), "Amp keeps its chats online, so pdd-kit can't read this one.");
});

test("each reader names how to reopen its session, and Amp's chat is out of reach on this machine", async () => {
  assert.deepEqual(await coreReaders.amp.find({ agent: "amp", session: "T-1" }, { marker: "pk00000000", at: "2026-12-11T19:13:29.000Z", sessions: [] }, { home: "/nowhere", env: {}, budget: { files: 1, bytes: 1 } }), { unreachable: { kind: "online", agent: "amp", session: "T-1" } });
  const place = { marker: "pk00000000", at: "2026-12-11T19:13:29.000Z", sessions: [{ agent: "amp" as const, session: "T-1" }] };
  const shown = previewFound({ title: "t", card: [], place, chat: { state: "loading" } }, { unreachable: { kind: "online", agent: "amp", session: "T-1" } }, coreReaders);
  assert.deepEqual(shown.chat, { state: "unreachable", why: "Amp keeps its chats online, so pdd-kit can't read this one.", known: ["Time: 11 Dec 19:13 UTC", "Amp, session T-1. To reopen it: amp threads continue T-1"] });
  for (const reader of Object.values(coreReaders)) assert.ok(reader.resume("s1")?.includes("s1"), reader.agent);
});

test("preview headings wrap at terminal columns without detaching accents or splitting emoji", () => {
  const title = "responsabilite\u0301";
  const headings = (title: string, width: number) => previewSpans({ title, card: [], chat: { state: "none" } }, width)
    .slice(0, -1).map(line => line.map(span => span.text).join(""));
  assert.deepEqual(headings(title, 14), [title]);
  assert.deepEqual(headings("核对退款金额与汇率", 16), ["核对退款金额与汇", "率"]);
  assert.deepEqual(headings("a👩‍💻b", 3), ["a👩‍💻", "b"]);
  assert.deepEqual(headings("a界b", 1), ["a", "…", "b"]);
});

test("a preview wraps long words and lines to its width, and shows a chat's control characters as text", () => {
  assert.deepEqual(wrapText("a bb ccc", 4), ["a bb", "ccc"]);
  assert.deepEqual(wrapText("abcdefghij", 4), ["abcd", "efgh", "ij"]);
  assert.deepEqual(wrapText("a𐐀b", 1), ["a", "𐐀", "b"]);
  assert.deepEqual(wrapText("ab", -3), ["a", "b"]);
  assert.deepEqual(wrapText("one\ntwo", 10), ["one", "two"]);
  const shown = previewSpans({ title: "t", card: [], chat: { state: "found", agent: "Pi", messages: [{ who: "agent", text: "\x1b[31mred" }], marked: 0 } }, 40);
  assert.ok(shown.some(spans => spans.some(span => span.text === "  \\u{1b}[31mred")), JSON.stringify(shown));
  const tiny = previewSpans({ title: "t", card: [], chat: { state: "found", agent: "Pi", messages: [{ who: "agent", text: "ok" }], marked: 0 } }, 1);
  assert.deepEqual(tiny.slice(-2).map(row => row[0]?.text), ["o", "k"]);
});

const plainHost = { measure: (text: string) => [...text].length, fit: (text: string, width: number) => [...text].slice(0, width).join("") };
const keys: Record<string, PanelKey> = { "\x1b[A": "up", "\x1b[B": "down", "\r": "open", "\x1b[5~": "page-up", "\x1b[6~": "page-down" };

test("the panel's pointer moves over the steps that open, Enter opens a step's chat, Esc goes back, and p puts its link in the prompt", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  const first = /Chat mark: (pk[0-9a-f]{8})/.exec((await progress(root, "record", "refunds", "plan.intent")).out)![1]!;
  const second = /Chat mark: (pk[0-9a-f]{8})/.exec((await progress(root, "record", "refunds", "plan.spec")).out)![1]!;
  await piChat(t, "p1", [first, second]);
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let closed = false;
  const prompt: string[] = [];
  let next = rendered();
  const panel = progressPanel(root, { ...plainHost, ascii: false, requestRender: () => wake(), close: () => void (closed = true), isClose: data => data === "\x1b", keyOf: data => keys[data], rows: () => 30, putInPrompt: text => void prompt.push(text) });
  t.after(() => panel.dispose());
  await next;
  const list = panel.render(90);
  assert.ok(list.some(line => line.includes("▸ ● Contracts written and checked") && line.includes("now · chat")), list.join("\n"));
  assert.ok(list.at(-1)!.includes(panelCues.checklist.join(" · ")), list.at(-1));
  assert.equal(panel.handleInput("\x1b[A"), true);
  assert.ok(panel.render(90).some(line => line.includes("▸ ✓ What it should do, and how to check it")));
  assert.equal(panel.handleInput("\x1b[B"), true);
  next = rendered();
  assert.equal(panel.handleInput("\r"), true);
  await next;
  const preview = await eventually(() => {
    const lines = panel.render(90);
    return lines.some(line => line.includes("Tool · 00:00 · this step")) ? lines : undefined;
  }, { signal: t.signal });
  assert.ok(preview.some(line => line.includes("Contracts written and checked")), preview.join("\n"));
  assert.ok(preview.some(line => line.includes("Tool · 00:00 · this step")), preview.join("\n"));
  assert.ok(preview.at(-1)!.includes(panelCues.preview.join(" · ")), preview.at(-1));
  assert.equal(panel.handleInput("\x1b"), true, "Esc goes back to the list");
  assert.equal(closed, false);
  assert.ok(panel.render(90).some(line => line.includes("▸ ● Contracts written and checked")));
  panel.handleInput("\r");
  assert.equal(panel.handleInput("p"), true);
  assert.equal(closed, true);
  assert.equal(prompt.length, 1);
  assert.equal(parseChatReference(/\((pdd-chat:[^)]+)\)$/.exec(prompt[0]!)![1]!)?.marker, second);
});

test("a record edited to hold two setup entries for one backend shows the last: the panel selects it and Enter opens its chat", async t => {
  const root = await project(t);
  const chat = (marker: string) => ({ marker, at: "2026-12-16T09:30:00.000Z", sessions: [{ agent: "pi", session: "p1" }] });
  await mkdir(join(progressFile(root), ".."), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify({ version: 1, plans: [], setup: [
    { backend: "verus", step: "setup.install", at: "2026-12-16T09:00:00.000Z", chat: chat("pk11111111") },
    { backend: "verus", step: "setup.ready", at: "2026-12-16T09:10:00.000Z", chat: chat("pk22222222") },
  ] }));
  assert.deepEqual((await readProgress(root)).setup.map(setup => setup.chat?.marker), ["pk22222222"]);
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  const prompt: string[] = [];
  let next = rendered();
  const panel = progressPanel(root, { ...plainHost, ascii: false, requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b", keyOf: data => keys[data], rows: () => 30, putInPrompt: text => void prompt.push(text) });
  t.after(() => panel.dispose());
  await next;
  const list = panel.render(90);
  assert.equal(list.filter(line => line.includes("▸")).length, 1, list.join("\n"));
  next = rendered();
  assert.equal(panel.handleInput("\r"), true);
  await next;
  assert.equal(panel.handleInput("p"), true);
  assert.equal(prompt.length, 1);
  assert.equal(parseChatReference(/\((pdd-chat:[^)]+)\)$/.exec(prompt[0]!)![1]!)?.marker, "pk22222222");
});

test("the preview wraps the whole session id and the ASCII loading message inside its border", () => {
  const session = "11111111-2222-4333-8444-555555555555";
  const card = { title: "A long question about refunds", card: [] };
  const found = previewRows({ ...card, chat: { state: "found", agent: "Pi", session, messages: [], marked: 0 } }, 40, 10, 0, plainHost);
  assert.ok(found.every(line => plainHost.measure(line) <= 40), found.join("\n"));
  assert.ok(found.includes(`│ ${session} │`));
  const loading = previewRows({ ...card, chat: { state: "loading" } }, 21, 10, 0, { ...plainHost, ascii: true });
  assert.ok(loading.every(line => plainHost.measure(line) <= 21), loading.join("\n"));
  assert.ok(loading.some(line => line.includes("Reading the")));
  assert.ok(loading.some(line => line.includes("chat...")));
});

test("a preview scrolls within the rows it has, never past its end, and its cues fit a narrow screen in ASCII", () => {
  const long = { title: "t", card: Array.from({ length: 30 }, (_, index) => `line ${index}`), chat: { state: "loading" as const } };
  const top = previewRows(long, 40, 10, 0, plainHost);
  assert.equal(top.length, 10);
  assert.equal(top[1], `│ t${" ".repeat(35)} │`);
  const end = previewRows(long, 40, 10, 999, plainHost);
  assert.ok(end.some(line => line.includes("Reading the chat…")), end.join("\n"));
  const ascii = previewRows(long, 30, 10, 999, { ...plainHost, ascii: true });
  assert.ok(ascii.every(line => plainHost.measure(line) <= 30), ascii.join("\n"));
  assert.ok(ascii.some(line => line.includes("Reading the chat...")), ascii.join("\n"));
  assert.ok(ascii.at(-1)!.includes("Esc back"), ascii.at(-1));
});

test("Enter then Esc before the chat is read leaves the list as it was, and the late result goes nowhere", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  const mark = /Chat mark: (pk[0-9a-f]{8})/.exec((await progress(root, "record", "refunds", "plan.intent")).out)![1]!;
  await piChat(t, "p1", [mark]);
  const rejected: unknown[] = [];
  const onRejection = (reason: unknown) => void rejected.push(reason);
  process.on("unhandledRejection", onRejection);
  t.after(() => void process.off("unhandledRejection", onRejection));
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let next = rendered();
  const panel = progressPanel(root, { ...plainHost, requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b", keyOf: data => keys[data] });
  t.after(() => panel.dispose());
  await next;
  assert.equal(panel.handleInput("\r"), true);
  assert.equal(panel.handleInput("\x1b"), true);
  const list = panel.render(90);
  await new Promise<void>(done => setImmediate(done));
  await new Promise<void>(done => setImmediate(done));
  await panel.handleInput("j");
  assert.deepEqual(rejected, []);
  assert.deepEqual(panel.render(90).slice(0, 3), list.slice(0, 3), "the list stays open");
  assert.ok(!panel.render(90).some(line => line.includes("this step")), "no preview comes back after Esc");
});

async function panelWithDelayedReads(t: TestContext) {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  await progress(root, "record", "refunds", "plan.intent");
  await progress(root, "record", "refunds", "plan.spec");
  const ready = Promise.withResolvers<void>();
  const reads: PromiseWithResolvers<ChatFound>[] = [];
  const panel = progressPanel(root, {
    ...plainHost, requestRender: ready.resolve, close: () => {}, isClose: data => data === "\x1b", keyOf: data => keys[data],
    readers: { pi: { ...coreReaders.pi, find() {
      const read = Promise.withResolvers<ChatFound>();
      reads.push(read);
      return read.promise;
    } } },
  });
  t.after(() => panel.dispose());
  await ready.promise;
  const settle = () => new Promise<void>(done => setImmediate(done));
  return { panel, reads, settle };
}

test("reopening a preview keeps the newer read in the cache when an earlier read finishes last", native, async t => {
  const { panel, reads, settle } = await panelWithDelayedReads(t);
  panel.handleInput("\r");
  await settle();
  panel.handleInput("\x1b");
  panel.handleInput("\r");
  await settle();
  assert.equal(reads.length, 2);
  reads[1]!.resolve({ excerpt: { agent: "pi", messages: [{ who: "tool", text: "newer result" }], marked: 0 } });
  await settle();
  reads[0]!.resolve({ unreachable: { kind: "marker-not-found", agent: "pi" } });
  await settle();
  assert.match(panel.render(90).join("\n"), /newer result/);
  panel.handleInput("\x1b");
  panel.handleInput("\r");
  assert.match(panel.render(90).join("\n"), /newer result/);
});

test("reopening before the reader loads starts only the new preview's read", native, async t => {
  const { panel, reads, settle } = await panelWithDelayedReads(t);
  panel.handleInput("\r");
  panel.handleInput("\x1b");
  panel.handleInput("\r");
  await settle();
  assert.equal(reads.length, 1);
  reads[0]!.resolve({ excerpt: { agent: "pi", messages: [{ who: "tool", text: "reopened" }], marked: 0 } });
  await settle();
  assert.match(panel.render(90).join("\n"), /reopened/);
});

test("a read that finishes on another row stays cached for its own row", native, async t => {
  const { panel, reads, settle } = await panelWithDelayedReads(t);
  panel.handleInput("\r");
  await settle();
  panel.handleInput("\x1b");
  panel.handleInput("k");
  panel.handleInput("\r");
  await settle();
  assert.equal(reads.length, 2);
  reads[0]!.resolve({ excerpt: { agent: "pi", messages: [{ who: "tool", text: "contracts chat" }], marked: 0 } });
  await settle();
  assert.match(panel.render(90).join("\n"), /Reading the chat/);
  panel.handleInput("\x1b");
  panel.handleInput("j");
  panel.handleInput("\r");
  assert.match(panel.render(90).join("\n"), /contracts chat/);
  reads[1]!.resolve({ unreachable: { kind: "marker-not-found", agent: "pi" } });
  await settle();
  assert.match(panel.render(90).join("\n"), /contracts chat/);
});

test("a step recorded again opens on its new chat, never on the preview of the record it replaced", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const root = await project(t);
  const first = /Chat mark: (pk[0-9a-f]{8})/.exec((await progress(root, "record", "--quick", "quick.checking", "--note", "first")).out)![1]!;
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  const prompt: string[] = [];
  let next = rendered();
  const panel = progressPanel(root, { ...plainHost, requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b", keyOf: data => keys[data], putInPrompt: text => void prompt.push(text) });
  t.after(() => panel.dispose());
  await next;
  next = rendered();
  panel.handleInput("\r");
  await next;
  assert.equal(panel.handleInput("\x1b"), true);
  next = rendered();
  const second = /Chat mark: (pk[0-9a-f]{8})/.exec((await progress(root, "record", "--quick", "quick.checking", "--note", "second")).out)![1]!;
  await next;
  while (!panel.render(90).some(line => line.includes("second"))) {
    next = rendered();
    await next;
  }
  panel.handleInput("\r");
  assert.ok(panel.render(90).some(line => line.includes("Checking: second")), panel.render(90).join("\n"));
  panel.handleInput("p");
  assert.equal(parseChatReference(/\((pdd-chat:[^)]+)\)$/.exec(prompt[0]!)![1]!)?.marker, second);
  assert.notEqual(first, second);
});

test("show --links numbers what opens when no plan is in focus, as open reads it", native, async t => {
  setVariables(t, { ...noAgents, PI_SESSION_ID: "p1" });
  const quick = await project(t);
  await progress(quick, "record", "--quick", "quick.checking", "--note", "first");
  assert.match((await progress(quick, "show", "--format", "checklist", "--links")).out, /first\s+now · chat #1\n/);
  assert.equal((await progress(quick, "open", "1")).code, 0);
  const setup = await project(t);
  await progress(setup, "record", "--setup", "verus", "setup.install");
  assert.match((await progress(setup, "show", "--format", "checklist", "--links")).out, /Verus: installing it\s+now · chat #1\n/);
});

test("a message that only quotes a link is never where it was printed: the reader keeps looking, and a call the place names must match", async t => {
  const sessions = temporary("pdd-kit-chat-quotes-");
  t.after(() => rm(sessions, { recursive: true, force: true }));
  const folder = join(sessions, "--work--");
  await mkdir(folder, { recursive: true });
  const marker = "pk0badc0de";
  const link = `[chat, 12 Dec 01:34 UTC](pdd-chat:${marker}?at=2026-12-12T01%3A34%3A07.000Z&pi=q1)`;
  const chat = (name: string, lines: string[]) => writeFile(join(folder, name), `${lines.join("\n")}\n`);
  const quote = entry({ role: "user", content: `why ${link}?`, timestamp: 1 });
  const output = entry({ role: "toolResult", toolCallId: "call_7", toolName: "bash", content: [{ type: "text", text: link }], isError: false, timestamp: 2 });
  await chat("t_q1.jsonl", [quote, ...Array.from({ length: 300 }, (_, index) => entry({ role: "user", content: `filler ${index}`, timestamp: 1 })), output]);
  const context = () => ({ home: sessions, env: { PI_CODING_AGENT_SESSION_DIR: sessions }, budget: { files: 8, bytes: 64 * 1024 * 1024 } });
  const place = (call?: string) => ({ marker, at: "2026-12-12T01:34:07.000Z", sessions: [{ agent: "pi" as const, session: "q1", ...call === undefined ? {} : { call } }] });
  const found = await coreReaders.pi.find(place().sessions[0]!, place(), context());
  assert.ok("excerpt" in found, JSON.stringify(found));
  assert.equal(found.excerpt.messages[found.excerpt.marked]!.text, link, "the output 300 lines after a quote of it");
  assert.ok("excerpt" in await coreReaders.pi.find(place("call_7").sessions[0]!, place("call_7"), context()));
  assert.deepEqual(await coreReaders.pi.find(place("call_8").sessions[0]!, place("call_8"), context()), { unreachable: { kind: "marker-not-found", agent: "pi", session: "q1" } }, "another call's output isn't this place's");
  await chat("t_q2.jsonl", [quote]);
  assert.deepEqual(await coreReaders.pi.find({ agent: "pi", session: "q2" }, place(), context()), { unreachable: { kind: "marker-not-found", agent: "pi", session: "q2" } }, "a quote alone names no chat");
});

test("outside Atomic, the Atomic reader starts no program and exports no chat: it gives the time and the reopen command", async t => {
  const bin = temporary("pdd-kit-fake-atomic-");
  t.after(() => rm(bin, { recursive: true, force: true }));
  const ran = join(bin, "ran");
  await writeFile(join(bin, "atomic"), `#!/bin/sh\ntouch '${ran}'\n`, { mode: 0o755 });
  await writeFile(join(bin, "atomic.cmd"), `@echo off\r\ntype nul > "${ran}"\r\n`);
  setVariables(t, { PATH: `${bin}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}` });
  const place = { marker: "pk00000001", at: "2026-12-12T01:34:07.000Z", sessions: [{ agent: "atomic" as const, session: "a1" }] };
  const found = await findChatPlace(place, { home: bin, env: process.env, budget: { files: 8, bytes: 64 * 1024 * 1024 } });
  assert.deepEqual(found, { unreachable: { kind: "read-refused", agent: "atomic", session: "a1", reason: "it reads Atomic's chats only inside Atomic, in /pdd-status" } });
  await assert.rejects(readFile(ran), "no atomic program ran");
  assert.deepEqual(previewFound({ title: "t", card: [], place, chat: { state: "loading" } }, found, coreReaders).chat, { state: "unreachable", why: "pdd-kit didn't read Atomic's chat: it reads Atomic's chats only inside Atomic, in /pdd-status.", known: ["Time: 12 Dec 01:34 UTC", "Atomic, session a1. To reopen it: atomic --session a1"] });
});
