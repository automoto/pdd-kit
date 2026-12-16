import { pinnedTools, temporary } from "../../../../packages/core/test/support/hermetic.ts";
import "../../../../packages/core/test/support/setup.ts";
import assert from "node:assert/strict";
import { copyFile, mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { setImmediate as turn } from "node:timers/promises";
import atomic from "../../../../apps/atomic-extension/index.ts";
import pi from "../../../../apps/pi-extension/index.ts";
import { spawnProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { tlaJar } from "../../../../packages/core/src/backends/tla/pins.ts";

const count = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(count) && count >= 0);
let seed = 1;
for (const c of process.env.PDD_SEED ?? "1") seed = (Math.imul(31, seed) + c.charCodeAt(0)) >>> 0;
const pick = choices => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return choices[(seed >>> 16) % choices.length];
};
const at = "2026-12-12T09:00:00.000Z";
const markers = { first: "pk1234abcd", second: "pk1234abce", answer: "pk1234abcf" };
const link = (agent, row) => `[chat, 12 Dec 09:00 UTC](pdd-chat:${markers[row]}?at=2026-12-12T09%3A00%3A00.000Z&${agent}=synthetic)`;
const entry = row => ({ type: "message", message: { role: "toolResult", toolCallId: "r", toolName: "bash", content: [{ type: "text", text: `Chat mark: ${markers[row]}` }] } });
const bytes = { up: "\x1b[A", down: "\x1b[B", enter: "\r", esc: "\x1b", p: "p", j: "j", k: "k", q: "q" };
const names = { j: "down", k: "up", q: "esc" };
const labels = { old: "What it should do, and how to check it", plan: "Contracts written and checked", answer: "Mode", first: "first", second: "second" };

async function record(cwd, agent, rows) {
  const folder = join(cwd, ".pdd-kit", "state");
  const plans = join(cwd, "plans");
  await mkdir(folder, { recursive: true });
  await mkdir(plans, { recursive: true });
  const data = { version: 1, setup: [], plans: [] };
  const [row] = rows;
  if (row === "first" || row === "second") {
    data.active = { kind: "quick" };
    data.quick = { step: "quick.checking", at, note: row, chat: { at, marker: markers[row], sessions: [{ agent, session: "synthetic" }] } };
  } else if (rows.length) {
    data.active = { kind: "plan", slug: "demo" };
    const history = rows.filter(t => t !== "answer").map(t => ({ step: t === "old" ? "plan.intent" : "plan.spec", at }));
    data.plans.push({ slug: "demo", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history });
    const answer = rows.includes("answer") ? `- **Mode.** **Answer:** fast. ${link(agent, "answer")}\n` : "";
    await writeFile(join(plans, "demo.md"), `Status: draft\n\n## Decisions\n\n${answer}`);
  }
  await writeFile(join(folder, "next"), JSON.stringify(data));
  await rename(join(folder, "next"), join(folder, "progress.json"));
}

function status(extension) {
  let command;
  extension({ on() {}, registerTool() {}, registerMcpServer() {}, registerCommand(name, value) { if (name === "pdd-status") command = value; } });
  return command.handler;
}
const handlers = { atomic: status(atomic), pi: status(pi) };
process.env.TERM = "xterm-256color";
process.env.LANG = "en_US.UTF-8";
process.env.PI_CODING_AGENT_SESSION_DIR = temporary("panel-pi-");
await writeFile(join(process.env.PI_CODING_AGENT_SESSION_DIR, "test_synthetic.jsonl"), `${JSON.stringify(entry("answer"))}\n`);

async function trace(agent, rows, script) {
  const cwd = temporary("panel-project-");
  await record(cwd, agent, rows);
  const reads = [], pastes = [], log = [];
  let redraw = Promise.withResolvers(), start = Promise.withResolvers();
  let panel, closes = 0;
  const store = { load(session) {
    assert.equal(session, "synthetic");
    const read = Promise.withResolvers();
    reads.push(read);
    start.resolve();
    start = Promise.withResolvers();
    return read.promise;
  } };
  const ui = {
    pasteToEditor(text) { pastes.push(text); },
    custom(factory, options) {
      assert.equal(options.overlay, true);
      return new Promise(done => {
        const tui = { terminal: { rows: 36 }, requestRender() { redraw.resolve(); redraw = Promise.withResolvers(); } };
        panel = factory(tui, { bold: text => text, fg: (_, text) => text }, {}, () => { closes++; done(); });
      });
    },
  };
  const ready = redraw.promise;
  const opened = handlers[agent]("", { cwd, hasUI: true, ui, sessionManager: { getSessionStore: () => store } });
  function observe() {
    assert.ok(closes <= 1 && pastes.length <= 1);
    const pasted = pastes.length ? Object.keys(markers).find(row => link(agent, row) === pastes[0]) : "";
    assert.notEqual(pasted, undefined, pastes[0]);
    if (closes) return ["", "", "", true, pasted];
    const lines = panel.render(120);
    const pointer = lines.find(line => line.includes("▸"));
    const label = pointer ?? lines[1];
    const row = Object.keys(labels).find(name => label.includes(labels[name]));
    if (pointer) {
      assert.ok(row, pointer);
      return [["first", "second"].includes(row) ? "quick" : row, "", "none", false, pasted];
    }
    if (label.includes("No verification in progress")) return ["", "", "none", false, pasted];
    assert.ok(row, lines.join("\n"));
    const text = lines.join("\n");
    const chat = text.includes("Reading the chat") ? "loading" : text.includes("this step") ? "found" : "unreachable";
    if (chat === "found") assert.ok(text.includes(`Chat mark: ${markers[row]}`), text);
    if (chat === "unreachable") assert.match(text, /before pdd-kit kept links|doesn't hold this mark|isn't on this machine/);
    return ["", row, chat, false, pasted];
  }
  const see = (kind, arg = 0) => log.push([[kind, arg], observe()]);
  try {
    await ready;
    see("load", rows);
    for (const action of script) {
      if (Array.isArray(action)) {
        const next = redraw.promise;
        await record(cwd, agent, action);
        await next;
        see("load", action);
      } else if (action === "start") {
        await start.promise;
        log.push([["import", reads.length], []]);
        see("root", reads.length);
      } else if (action === "restarted") {
        await start.promise;
        await turn();
        assert.equal(reads.length, 1);
        log.push([["import", 1], []], [["import", 2], []]);
        see("root", 2);
        reads[0].resolve({ entries: [entry("first")] });
        await turn();
        see("found", 2);
      } else if (action === "pi-result") {
        await redraw.promise;
        log.push([["import", 1], []], [["root", 1], []]);
        see("found", 1);
      } else if (action === "cancelled") {
        await import("../../../../packages/core/src/progress/chat-find.ts");
        await turn();
        assert.equal(reads.length, 0);
        see("import", 1);
      } else if (typeof action === "number") {
        const id = Math.abs(action);
        reads[id - 1].resolve({ entries: action > 0 ? [entry("first")] : [] });
        await turn();
        see(action > 0 ? "found" : "unreachable", id);
      } else {
        panel.handleInput(bytes[action]);
        see(names[action] ?? action);
      }
    }
    assert.equal(closes, 1);
    await opened;
    return log;
  } finally {
    panel.dispose();
  }
}

const both = ["old", "plan"];
const overlap = ["enter", "start", "esc", "enter", "start"];
const edges = [
  ["atomic", ["first"], ["enter", "esc", "cancelled", "esc"]],
  ["atomic", ["first"], ["enter", "esc", "enter", "restarted", "p"]],
  ["atomic", ["first"], [...overlap, "enter", -1, 2, "p"]],
  ["atomic", ["first"], [...overlap, 2, -1, "esc", "enter", "p"]],
  ["atomic", ["first"], ["enter", "start", 1, "esc", ["second"], "enter", "p"]],
  ["atomic", ["first"], ["enter", "start", ["second"], "p", 1]],
  ["pi", ["plan", "answer"], ["j", ["old", "plan", "answer"], "enter", "pi-result", "p"]],
  ["pi", ["old", "plan", "answer"], ["up", "down", "down", "up", "esc"]],
  ["pi", ["answer"], ["enter", "pi-result", "p"]],
  ["pi", both, ["up", "enter", "p", "down", "esc", "q"]],
  ["pi", [], ["enter", "j", "p", "esc"]],
];
const generated = Array.from({ length: count }, () => [pick(["atomic", "pi"]), both, [
  ...Array.from({ length: 10 }, () => pick(["j", "k", "up", "down"])), "enter", "p", "esc", "q",
]]);
const logs = [];
for (const [agent, rows, script] of [...edges, ...generated]) {
  const deadline = setTimeout(() => { throw Error(`Timed out on ${agent} ${JSON.stringify(script)}`); }, 10000);
  try { logs.push(await trace(agent, rows, script)); } finally { clearTimeout(deadline); }
}

const here = import.meta.dirname;
const root = resolve(here, "../../../..");
const scratch = temporary("panel-tlc-");
await mkdir(dirname(tlaJar()), { recursive: true });
await copyFile(tlaJar(pinnedTools), tlaJar());
await copyFile(join(here, "../StatusPanel.tla"), join(scratch, "StatusPanel.tla"));
await copyFile(join(here, "TraceStatusPanel.tla"), join(scratch, "TraceStatusPanel.tla"));
await writeFile(join(scratch, "TraceStatusPanel.cfg"), "SPECIFICATION Replay\nCONSTANT MaxReads = 2\nINVARIANT TraceAgrees\nCHECK_DEADLOCK TRUE\n");
const tla = value => Array.isArray(value) ? `<<${value.map(tla).join(", ")}>>` : typeof value === "boolean" ? String(value).toUpperCase() : JSON.stringify(value);
await writeFile(join(scratch, "Recorded.tla"), `---- MODULE Recorded ----\nTraces == <<\n${logs.map(tla).join(",\n")}\n>>\n====\n`);
const result = spawnProgramSync(thisNode, [join(root, "bin/pdd-kit.mjs"), "tool", "tla", "tlc", join(scratch, "TraceStatusPanel.tla")], { cwd: scratch, encoding: "utf8" });
const expected = logs.reduce((n, log) => n + log.length + 1, 0);
if (result.status !== 0 || !result.stdout.startsWith(`PASS: TLC explored all ${expected} distinct reachable states `)) {
  console.error(`${result.stdout}\n${result.stderr}\nExpected ${expected} trace states. No complete replay.`);
  process.exit(result.status === 125 ? 125 : 1);
}
console.log(result.stdout.split("\n")[0]);
console.log(JSON.stringify({ cases: count, edge_cases: edges.length, disagreements: 0, replayed: logs.length, examples: [] }));
