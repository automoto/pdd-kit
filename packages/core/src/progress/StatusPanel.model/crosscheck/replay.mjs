import { pinnedTools, temporary } from "../../../../test/support/hermetic.ts";
import "../../../../test/support/setup.ts";
import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { setImmediate as turn } from "node:timers/promises";
import atomic from "../../../../../../apps/atomic-extension/index.ts";
import pi from "../../../../../../apps/pi-extension/index.ts";
import { spawnProgramSync, thisNode } from "../../../program-launch.ts";
import { tlaJar } from "../../../backends/tla/pins.ts";

// The model names the lines of progressPanel it translates, and each line it tags src: is in view.ts as it stands.
const model = await readFile(join(import.meta.dirname, "../StatusPanel.tla"), "utf8");
const code = (await readFile(join(import.meta.dirname, "../../view.ts"), "utf8")).split("\n");
const first = code.findIndex(line => line.startsWith("export function progressPanel(")) + 1;
const last = code.findIndex((line, index) => index >= first && line === "}") + 1;
assert.ok(first > 0 && last > first);
assert.ok(model.includes(`progressPanel in packages/core/src/progress/view.ts:${first}-${last}.`), `StatusPanel.tla names other lines than view.ts:${first}-${last}`);
for (const [, line] of model.matchAll(/\\\* src: (.*)$/gm)) assert.ok(code.some(text => text.includes(line)), `view.ts has no line ${line}`);

const count = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(count) && count >= 0);
let seed = 1;
for (const c of process.env.PDD_SEED ?? "1") seed = (Math.imul(31, seed) + c.charCodeAt(0)) >>> 0;
const pick = choices => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return choices[(seed >>> 16) % choices.length];
};
const at = "2026-12-12T09:00:00.000Z";
// jump5 is the move back with a place. The contracts step holds its entry, so it links to the same place.
const markers = { first: "pk1234abcd", second: "pk1234abce", answer: "pk1234abcf", jump5: "pk1234abd0" };
const link = (agent, row) => `[chat, 12 Dec 09:00 UTC](pdd-chat:${markers[row]}?at=2026-12-12T09%3A00%3A00.000Z&${agent}=synthetic)`;
const entry = row => ({ type: "message", message: { role: "toolResult", toolCallId: "r", toolName: "bash", content: [{ type: "text", text: `Chat mark: ${markers[row]}` }] } });
const bytes = { up: "\x1b[A", down: "\x1b[B", enter: "\r", esc: "\x1b", p: "p", tab: "\t", j: "j", k: "k", q: "q", g: "g" };
const names = { j: "down", k: "up", q: "esc" };
const labels = { old: "What it should do, and how to check it", plan: "Contracts written and checked", review: "Reviewers agree with the contracts", write: "Plan written for you to read", ready: "You approve the plan", answer: "Mode", answer2: "Size", first: "first", second: "second" };
// Move back k goes from the reviewers to the contracts 2k minutes after 09:00. Its row says "back to the contracts" and that time.
const moves = n => Array.from({ length: n }, (_, k) => `jump${k + 1}`);
const clock = jump => `09:${String(2 * Number(jump.slice(4))).padStart(2, "0")}`;
const movesIn = rows => rows.filter(row => row.startsWith("jump")).length && Math.max(...rows.filter(row => row.startsWith("jump")).map(row => Number(row.slice(4))));
// In two, move back k from the approval to the plan comes 10 + 2k minutes after 09:00. Its row says "back to the plan" and that time.
const backs = Array.from({ length: 5 }, (_, k) => `back${k + 1}`);
const backClock = back => `09:${String(10 + 2 * Number(back.slice(4))).padStart(2, "0")}`;
const nameOf = (line, below = "") => line.includes("back to the contracts")
  ? moves(5).find(jump => line.includes(clock(jump)) || below.includes(`${clock(jump)} UTC`))
  : line.includes("back to the plan") ? backs.find(back => line.includes(backClock(back)) || below.includes(`${backClock(back)} UTC`))
  : line.includes("earlier move") ? (/\b2 earlier moves/.test(line) ? "fold2" : "fold") : Object.keys(labels).find(name => line.includes(labels[name]));

async function record(cwd, agent, rows, multiple = false) {
  const folder = join(cwd, ".pdd-kit", "state");
  const plans = join(cwd, "plans");
  await mkdir(folder, { recursive: true });
  await mkdir(plans, { recursive: true });
  const data = { version: 1, setup: [], plans: [] };
  const [row] = rows;
  if (rows.includes("review")) {
    data.active = { kind: "plan", slug: "demo" };
    const chat = { at, marker: markers.jump5, sessions: [{ agent, session: "synthetic" }] };
    const approvals = rows.includes("fold2") ? ["plan.review", "plan.write", ...backs.flatMap(() => ["plan.ready", "plan.write"])] : [];
    const history = ["plan.spec", ...moves(movesIn(rows)).flatMap(() => ["plan.review", "plan.spec"]), ...approvals].map((step, k) => ({ step, at: `2026-12-12T09:${String(k).padStart(2, "0")}:00.000Z`, ...k === 10 && rows.includes("jump5") ? { chat } : {} }));
    data.plans.push({ slug: "demo", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history });
    await writeFile(join(plans, "demo.md"), "Status: draft\n\n## Decisions\n\n");
  } else if (row === "first" || row === "second") {
    data.active = { kind: "quick" };
    data.quick = { step: "quick.checking", at, note: row, chat: { at, marker: markers[row], sessions: [{ agent, session: "synthetic" }] } };
  } else if (rows.length) {
    data.active = { kind: "plan", slug: "demo" };
    const history = rows.filter(t => !t.startsWith("answer")).map(t => ({ step: t === "old" ? "plan.intent" : "plan.spec", at }));
    data.plans.push({ slug: "demo", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history });
    // answer2 is a second answered question, without a link to the chat.
    const answers = `${rows.includes("answer") ? `- **Mode.** **Answer:** fast. ${link(agent, "answer")}\n` : ""}${rows.includes("answer2") ? "- **Size.** **Answer:** small.\n" : ""}`;
    await writeFile(join(plans, "demo.md"), `Status: draft\n\n## Decisions\n\n${answers}`);
  }
  if (multiple) {
    for (const slug of ["beta", "gamma"]) data.plans.push({ ...data.plans[0], slug });
  }
  await writeFile(join(folder, "next"), JSON.stringify(data));
  await rename(join(folder, "next"), join(folder, "progress.json"));
}

function commands(extension) {
  const named = {};
  extension({ on() {}, registerTool() {}, registerMcpServer() {}, registerCommand(name, value) { named[name] = value.handler; } });
  return { checklist: named["pdd-status"], graph: named["pdd-graph"] };
}
const handlers = { atomic: commands(atomic), pi: commands(pi) };
process.env.TERM = "xterm-256color";
process.env.LANG = "en_US.UTF-8";
process.env.PI_CODING_AGENT_SESSION_DIR = temporary("panel-pi-");
await writeFile(join(process.env.PI_CODING_AGENT_SESSION_DIR, "test_synthetic.jsonl"), `${JSON.stringify(entry("answer"))}\n${JSON.stringify(entry("jump5"))}\n`);

async function trace(agent, rows, script, view) {
  const cwd = temporary("panel-project-");
  await record(cwd, agent, rows, script.includes("tab"));
  let current = rows;
  const reads = [], targets = [], pastes = [], log = [];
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
  const opened = handlers[agent][view]("", { cwd, hasUI: true, ui, sessionManager: { getSessionStore: () => store } });
  // The contracts step of a list with jump5 is its own recording, with jump5's place. Only two has a second fold, the one that folds two moves.
  const named = row => row === "plan" && current.includes("jump5") ? "contracts" : row === "fold2" && !current.includes("fold2") ? "fold" : row;
  function observe() {
    assert.ok(closes <= 1 && pastes.length <= 1);
    const pasted = pastes.length ? Object.keys(markers).find(row => link(agent, row) === pastes[0]) : "";
    assert.notEqual(pasted, undefined, pastes[0]);
    if (closes) return ["", "", "", true, pasted, ""];
    const lines = panel.render(120);
    const text = lines.join("\n");
    const cues = lines.at(-1);
    if (!cues.includes("Esc back")) {
      // The bottom edge names the other view; a checklist with nothing to open names only Esc.
      const shownView = cues.includes("g checklist") ? "graph" : "checklist";
      assert.ok(cues.includes("g graph") || cues.includes("g checklist") || text.includes("No verification in progress"), text);
      const pointer = lines.find(line => line.includes("▸"));
      if (pointer === undefined) {
        // Only a panel with nothing to choose has no pointer, and both views then say so and name the other view's key.
        assert.ok(text.includes("No verification in progress") && (cues.includes("g graph") || cues.includes("g checklist")), text);
        return ["", "", "none", false, pasted, shownView, ""];
      }
      const row = named(nameOf(pointer));
      assert.ok(row, pointer);
      const plan = lines[0].includes("gamma") ? "c" : lines[0].includes("beta") ? "b" : lines[0].includes("demo") ? "a" : "";
      return [["first", "second"].includes(row) ? "quick" : row === "contracts" ? "plan" : row, "", "none", false, pasted, shownView, plan];
    }
    const row = named(nameOf(lines[1], lines[2]));
    assert.ok(row, text);
    const chat = text.includes("Reading the chat") ? "loading" : text.includes("this step") ? "found" : "unreachable";
    if (chat === "found") assert.ok(text.includes(`Chat mark: ${markers[row === "contracts" ? "jump5" : row]}`), text);
    if (chat === "unreachable") assert.match(text, /before pdd-kit kept links|doesn't hold this mark|isn't on this machine/);
    return ["", row, chat, false, pasted, ""];
  }
  const see = (kind, arg = 0) => log.push([[kind, arg], observe()]);
  try {
    await ready;
    see("load", rows);
    for (const action of script) {
      if (Array.isArray(action)) {
        const next = redraw.promise;
        current = action;
        await record(cwd, agent, action);
        await next;
        see("load", current);
      } else if (action === "loaded") {
        await redraw.promise;
        see("load", current);
      } else if (action === "start") {
        await start.promise;
        log.push([["import", reads.length], []]);
        see("root", reads.length);
        targets[reads.length - 1] = log.at(-1)[1][1];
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
        // The preview also redraws when its step's files load, so wait for the render that shows the chat.
        while (observe()[2] === "loading") await redraw.promise;
        log.push([["import", 1], []], [["root", 1], []]);
        see("found", 1);
      } else if (action === "cancelled") {
        await import("../../chat-find.ts");
        await turn();
        assert.equal(reads.length, 0);
        see("import", 1);
      } else if (typeof action === "number") {
        const id = Math.abs(action);
        reads[id - 1].resolve({ entries: action > 0 ? [entry(targets[id - 1] ?? "first")] : [] });
        await turn();
        see(action > 0 ? "found" : "unreachable", id);
      } else if (action === "close") {
        while (closes === 0) {
          panel.handleInput(bytes.q);
          see("esc");
        }
      } else if (action === "enter?" && current.includes("jump5") && ["plan", "jump5"].includes(observe()[0])) {
        // Generated scripts open no linked row of a list with moves back: its read would finish at no chosen time.
      } else if ((action === "enter" || action === "enter?") && ["fold", "fold2"].includes(observe()[0])) {
        // Enter on the fold opens or folds its moves back. The model shows the record the reload it starts reads.
        const next = redraw.promise;
        panel.handleInput(bytes.enter);
        see("enter");
        await next;
        see("load", current);
      } else {
        const key = action === "enter?" ? "enter" : action;
        panel.handleInput(bytes[key]);
        see(names[key] ?? key);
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
const four = ["plan", "review", "fold", "jump2", "jump3", "jump4"];
const five = ["contracts", "review", "fold", "jump3", "jump4", "jump5"];
const two = ["plan", "review", "fold", "jump2", "jump3", "jump4", "write", "ready", "fold2", "back3", "back4", "back5"];
const ups = Array(6).fill("k"), downs = Array(8).fill("j");
const overlap = ["enter", "start", "esc", "enter", "start"];
const edges = [
  ["atomic", ["plan"], ["tab", "tab", "loaded", "g", "tab", "loaded", "esc"]],
  ["pi", ["plan"], ["tab", "loaded", "g", "tab", "tab", "loaded", "q"], "graph"],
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
  ["atomic", ["plan"], [["answer", "answer2"], "down", "up", "g", "down", "q"]],
  ["pi", ["answer", "answer2"], ["down", "enter", "p", "esc", "q"], "graph"],
  ["atomic", four, ["down", "enter", "down", "enter", "esc", "up", "enter", "g", "esc"]],
  ["pi", four, ["j", "j", five, "g", "enter", "g", "esc", "g", "q"]],
  ["pi", ["plan", "answer"], ["down", "g", "enter", "pi-result", "esc", "g", "q"], "graph"],
  ["pi", four, ["k", "j", "j", "enter", "g", "enter", "esc"], "graph"],
  ["atomic", ["first"], ["g", "g", "q"], "graph"],
  ["atomic", [], ["g", "g", "esc"], "graph"],
  ["atomic", five, ["down", "down", "down", "down", "enter", "start", 1, "p"]],
  ["pi", five, ["j", "j", "j", "j", "enter", "pi-result", "esc", "g", "enter", "p"], "graph"],
  ["atomic", five, ["down", "enter", "j", "j", "j", "j", "j", "enter", "start", 1, "esc", "k", "k", "k", "k", "k", "k", "k", "enter", "esc", "q"]],
  ["atomic", two, ["down", "enter", ...ups, "enter", ...downs, "q"]],
  ["pi", two, ["down", "enter", ...ups, "enter", ...downs, "enter", "esc", "up", "q"], "graph"],
];
const generated = Array.from({ length: count }, () => [pick(["atomic", "pi"]), pick([both, four, five, two]), [
  ...Array.from({ length: 10 }, () => pick(["j", "k", "up", "down", "g", "enter?"])), "enter?", "p", "close",
], pick(["checklist", "graph"])]);
const logs = [], opened = [];
for (const [agent, rows, script, view = "checklist"] of [...edges, ...generated]) {
  const deadline = setTimeout(() => { throw Error(`Timed out on ${agent} ${JSON.stringify(script)}`); }, 10000);
  try { logs.push(await trace(agent, rows, script, view)); } finally { clearTimeout(deadline); }
  opened.push(view);
}

const here = import.meta.dirname;
const root = resolve(here, "../../../../../..");
const scratch = temporary("panel-tlc-");
await mkdir(dirname(tlaJar()), { recursive: true });
await copyFile(tlaJar(pinnedTools), tlaJar());
await copyFile(join(here, "../StatusPanel.tla"), join(scratch, "StatusPanel.tla"));
await copyFile(join(here, "TraceStatusPanel.tla"), join(scratch, "TraceStatusPanel.tla"));
await writeFile(join(scratch, "TraceStatusPanel.cfg"), "SPECIFICATION Replay\nCONSTANT MaxReads = 2\nCONSTANT Plans <- ThreePlans\nCONSTANT Records <- AllRecords\nINVARIANT TraceAgrees\nCHECK_DEADLOCK TRUE\n");
const tla = value => Array.isArray(value) ? `<<${value.map(tla).join(", ")}>>` : typeof value === "boolean" ? String(value).toUpperCase() : JSON.stringify(value);
await writeFile(join(scratch, "Recorded.tla"), `---- MODULE Recorded ----\nOpened == ${tla(opened)}\nTraces == <<\n${logs.map(tla).join(",\n")}\n>>\n====\n`);
const result = spawnProgramSync(thisNode, [join(root, "bin/pdd-kit.mjs"), "tool", "tla", "tlc", join(scratch, "TraceStatusPanel.tla")], { cwd: scratch, encoding: "utf8" });
const expected = logs.reduce((n, log) => n + log.length + 1, 0);
if (result.status !== 0 || !result.stdout.startsWith(`PASS: TLC explored all ${expected} distinct reachable states `)) {
  console.error(`${result.stdout}\n${result.stderr}\nExpected ${expected} trace states. No complete replay.`);
  process.exit(result.status === 125 ? 125 : 1);
}
console.log(result.stdout.split("\n")[0]);
console.log(JSON.stringify({ cases: count, edge_cases: edges.length, disagreements: 0, replayed: logs.length, examples: [] }));
