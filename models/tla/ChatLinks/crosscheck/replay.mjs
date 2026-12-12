import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { chatLinkSpans, chatReference, parseChatReference } from "../../../../packages/core/src/progress/chat-place.ts";
import { decisionsIn } from "../../../../packages/core/src/progress/decisions.ts";
import { applyClaim, emptyRecord, parseRecord, RecordUnreadable } from "../../../../packages/core/src/progress/progress-record.ts";

const root = resolve(import.meta.dirname, "../../../..");
const cases = Number(process.env.PDD_CASES ?? 100);
assert(Number.isSafeInteger(cases) && cases >= 0);
let state = 2166136261;
for (const c of process.env.PDD_SEED ?? "648") state = Math.imul(state ^ c.charCodeAt(0), 16777619);
function pick(values) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return values[Math.floor(state / 2 ** 32 * values.length)];
}
const word = make => Array.from({ length: pick([0, 1, 2, 3]) }, make);
const atoms = [["[", "x", "A", ")"], ["[", "x", "B", ")"], ["[", "X", ")"], ["[", "63", "A", ")"],
  ["[", "64", "B", ")"], ["A", ")"], ["[", "B", " ", ")"], ["["], [" "]];
const links = (tokens, answer) => ({ kind: "links", args: { tokens, answer } });
const round = args => ({ kind: "round", args });
const parse = args => ({ kind: "parse", args });
const record = args => ({ kind: "record", args });
const edges = [
  round([]), round([["codex", "c:1", "y"], ["pi", "", ""]]), round([["pi", "", "y"], ["pi", "s", ""]]),
  parse([["pi", "call", "s"]]), parse([["codex", "", "s"], ["pi", "", ""], ["codex", "call", "y"]]),
  parse([["pi", "", "s"], ["pi", "call", "c:1"], ["pi", "call", "y"]]), parse([["pi", "", ".."]]),
  links(["[", "63", "A", ")", "[", "64", "B", ")"], false), links(["[", "B", " ", ")", "[", "A"], false),
  links(["[", "x", "A", ")", "[", "x", "B", ")", "[", "X", ")"], true), links(["[", "X", ")"], true),
  record([["setup", "A"], ["setup", "-"], ["quick", "X"], ["done", "-"]]),
  record([["plan", "A"], ["plan", "X"], ["plan", "B"]]), record([["quick", "-"], ["quick", "B"]]),
];
function generate() {
  const agent = () => pick(["pi", "codex"]);
  switch (pick(["round", "parse", "links", "record"])) {
    case "round": return round(word(() => [agent(), pick(["", "s", "c:1"]), pick(["", "y"])]));
    case "parse": return parse(word(() => pick([
      [agent(), pick(["", "call"]), pick(["", "s", "y", ".."])], ["pi", "other", "s"], ["other", "", "s"],
    ])));
    case "links": return links(word(() => pick(atoms)).flat(), pick([false, true]));
    case "record": return record(word(() => {
      const kind = pick(["plan", "setup", "quick", "done"]);
      return [kind, kind === "done" ? "-" : pick(["A", "B", "X", "-"])];
    }));
  }
}

const at = "2026-12-12T00:00:00.000Z";
const markers = { A: "pk00000001", B: "pk00000002", X: "x" };
const places = Object.fromEntries(Object.entries(markers).map(([key, marker]) => [key, { marker, at, sessions: [] }]));
const refs = { A: "pdd-chat:pk00000001?at=2026-12-12T00%3A00%3A00.000Z", B: "pdd-chat:pk00000002?at=2026-12-12T00%3A00%3A00.000Z", X: "pdd-chat:x" };
const symbols = { ...Object.fromEntries(Object.entries(refs).map(([k, ref]) => [k, `](${ref}`])), 63: "x".repeat(63), 64: "x".repeat(64) };
function read(reference) {
  const result = parseChatReference(reference);
  if (!result) return { accepted: false, sessions: [] };
  assert.equal(result.at, at);
  assert.equal(result.marker, markers.A);
  return { accepted: true, sessions: result.sessions.map(c => [c.agent, c.session ?? "", c.call ?? ""]) };
}
function write(args) {
  const sessions = args.map(([agent, session, call]) => ({ agent, ...session ? { session } : {}, ...call ? { call } : {} }));
  const reference = chatReference({ ...places.A, sessions });
  assert.equal(reference.split("&")[0], refs.A);
  const pairs = [...new URLSearchParams(reference.split("?")[1])].slice(1).map(([key, value]) => {
    const [agent, part = ""] = key.split(".");
    return [agent, part, value];
  });
  return [pairs, read(reference)];
}
function scan({ tokens, answer }) {
  const text = tokens.map(t => symbols[t] ?? t).join("");
  const spans = chatLinkSpans(text).map(({ start, end, reference }) => ({ start, end, reference: Object.keys(refs).find(k => refs[k] === reference) }));
  const items = decisionsIn(`- **Mode.** ${answer ? "**Answer:** " : ""}blue. ${text}`);
  assert(items.length <= 1);
  return [spans, !items.length ? "omit" : chatTag(items[0])];
}
function chatTag(entry) {
  if (!entry) return "none";
  const chat = entry.place ?? entry.chat;
  if (!chat) return "-";
  const key = Object.keys(markers).find(k => markers[k] === chat.marker);
  assert.deepEqual(chat, places[key]);
  return key;
}
function steps(events) {
  let value = emptyRecord();
  return events.map(([kind, chat]) => {
    const step = { plan: "plan.intent", setup: "setup.install", quick: "quick.checking", done: "quick.done" }[kind];
    const target = kind === "plan" ? { kind, slug: "demo" } : kind === "setup" ? { kind, backend: "tla" } : { kind: "quick" };
    value = applyClaim(value, { target, step, chat: places[chat] }, at);
    const rows = { plan: value.plans[0]?.history.map(chatTag) ?? [], setup: chatTag(value.setup[0]), quick: chatTag(value.quick) };
    try {
      assert.deepEqual(parseRecord(JSON.stringify(value), "synthetic"), value);
      return { rows, readable: true };
    } catch (error) {
      if (!(error instanceof RecordUnreadable)) throw error;
      return { rows, readable: false };
    }
  });
}
function observe({ kind, args }) {
  if (kind === "round") return write(args);
  if (kind === "links") return scan(args);
  if (kind === "record") return steps(args);
  const query = args.map(([agent, part, value]) => `&${agent}${part && `.${part}`}=${value}`).join("");
  return [read(refs.A + query)];
}

function tla(value) {
  if (Array.isArray(value)) return `<<${value.map(tla).join(", ")}>>`;
  if (typeof value === "object") return `[${Object.entries(value).map(([k, v]) => `${k} |-> ${tla(v)}`).join(", ")}]`;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  assert(["number", "string"].includes(typeof value));
  return JSON.stringify(value);
}
const traces = [...edges, ...Array.from({ length: cases }, generate)].map(job => ({ job, expected: observe(job) }));
const scratch = mkdtempSync(join(tmpdir(), "chat-links-"));
try {
  copyFileSync(resolve(import.meta.dirname, "../ChatLinks.tla"), join(scratch, "ChatLinks.tla"));
  const spec = join(scratch, "Replay.tla");
  writeFileSync(spec, `---- MODULE Replay ----
EXTENDS ChatLinks
Data == <<\n${traces.map(tla).join(",\n")}\n>>
VARIABLE row
Start == /\\ row \\in DOMAIN Data /\\ Init({Data[row].job})
Step == /\\ UNCHANGED row /\\ Next
Matches == /\\ Count(job) = Len(Data[row].expected)
           /\\ log = SubSeq(Data[row].expected, 1, Len(log))
====\n`);
  writeFileSync(join(scratch, "Replay.cfg"), "INIT Start\nNEXT Step\nINVARIANT Matches\nCHECK_DEADLOCK TRUE\n");
  const run = spawnProgramSync(thisNode, [join(root, "bin/pdd-kit.mjs"), "tool", "tla", "tlc", spec], { cwd: scratch, encoding: "utf8" });
  const states = traces.reduce((sum, t) => sum + 1 + t.expected.length, 0);
  if (run.error) throw run.error;
  if (run.status !== 0 || !run.stdout.includes(`PASS: TLC explored all ${states} distinct reachable states`)) {
    console.error(`TLC did not confirm all ${states} states.\n${run.stdout}\n${run.stderr}`);
    process.exitCode = run.status === 125 ? 125 : 1;
  } else {
    console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: traces.length, examples: [] }));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
