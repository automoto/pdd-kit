import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { applyClaim, emptyRecord, progressFile, type HistoryEntry, type ProgressRecord } from "../src/progress/progress-record.ts";
import { focusPlan, leanText, progressBar, progressChecklist, progressGroups, progressLine, progressNowNext, progressPercent, progressTitle, terminalStyle, timeRank, type Tone } from "../src/progress/render.ts";
import { columnsOf } from "../src/progress/watch.ts";
import { graphDrawings, graphPanelRows, panelRows, progressDisplay, progressViewAt } from "../src/progress/view.ts";
import { eventually } from "./support/eventually.ts";
import { mermaidGraph, progressGraph } from "../src/progress/graph.ts";
import type { PlanStep } from "../src/progress/progress-rules.ts";
import { transitionRefusal } from "../src/progress/step-rules.ts";

const at = "2026-12-11T10:00:00.000Z";
const planAt = (slug: string, step: NonNullable<ProgressRecord["plans"][number]["step"]>, extra: Partial<ProgressRecord["plans"][number]> = {}): ProgressRecord => ({
  version: 1, setup: [], active: { kind: "plan", slug },
  plans: [{ slug, step, tries: { review: 0, attack: 0 }, backends: ["verus"], history: [{ step, at }], ...extra }],
});
const reviewing = () => applyClaim(applyClaim(emptyRecord(), { target: { kind: "setup", backend: "verus" }, step: "setup.ready" }, at), { target: { kind: "plan", slug: "refunds" }, step: "plan.review", try: 2 }, at);
const blocked = () => applyClaim(planAt("refunds", "prove.attack"), { target: { kind: "plan", slug: "refunds" }, step: "blocked", note: "the spec needs a decision" }, at);
const tags = (tone: Tone, text: string) => `<${tone}>${text}</${tone}>`;
const untagged = (text: string) => text.replace(/<\/?(?:done|now|to-do|stopped|attention|strong|muted)>/g, "");
const plainHost = { measure: (text: string) => [...text].length, fit: (text: string, width: number) => [...text].slice(0, width).join("") };

test("the checklist opens on what is happening now and next, then names each step's status in words beside its mark", () => {
  assert.deepEqual(progressChecklist(reviewing(), { verus: "Verus" }), [
    "refunds · 31% done",
    "Now:  Reviewers are checking the contracts (try 2 of 5)",
    "Next: Write the plan",
    "",
    "✓ Set up                                     done",
    "  ✓ Verus                                    done",
    "● Plan                                       2 of 5 done",
    "  ✓ What it should do, and how to check it   done",
    "  ✓ Contracts written and checked            done",
    "  ● Reviewers agree with the contracts       now, try 2 of 5",
    "  ○ Plan written for you to read             to do",
    "  ○ You approve the plan                     to do",
    "○ Prove                                      0 of 2 done",
    "  ○ Code and its proof                       to do",
    "  ○ Proof passes security testing            to do",
    "○ Ship                                       0 of 1 done",
    "  ○ Build and CI check the proof             to do",
  ]);
});

test("a note's control characters and line breaks reach no surface as they are: each is written as \\u{…}, so a note can't drive the terminal or add a line", () => {
  const note = "red \u001b[31mtext\u0007, a CSI \u009b2J,\nthen a line it never had";
  const shown = "red \\u{1b}[31mtext\\u{7}, a CSI \\u{9b}2J,\\u{a}then a line it never had";
  const stopped = applyClaim(planAt("refunds", "prove.attack"), { target: { kind: "plan", slug: "refunds" }, step: "blocked", note }, at);
  assert.equal(progressLine(stopped), `⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · Blocked: ${shown}`);
  assert.equal(progressNowNext(stopped).now, `Blocked: ${shown}`);
  const failed = applyClaim(planAt("refunds", "prove.attack"), { target: { kind: "plan", slug: "refunds" }, step: "failed", note }, at);
  assert.equal(progressNowNext(failed).now, `Couldn't prove it: ${shown}`);
  const quick = applyClaim(emptyRecord(), { target: { kind: "quick" }, step: "quick.checking", note }, at);
  assert.equal(progressLine(quick), `⊢ PDD · quick check · ${shown}`);
  assert.equal(progressNowNext(quick).now, `Quick check: ${shown}`);
  assert.ok(progressGroups(quick).some(group => group.items.some(item => item.label === shown)), JSON.stringify(progressGroups(quick)));
  for (const lines of [progressChecklist(stopped), progressChecklist(stopped, {}, { width: 40 }), progressChecklist(quick)]) {
    assert.ok(lines.every(line => !/[\u0000-\u001f\u0080-\u009f]/.test(line)), JSON.stringify(lines));
  }
});

test("a stopped run says so in words, and the status line keeps its stop mark and percentage", () => {
  const lines = progressChecklist(blocked());
  assert.equal(lines[1], "Now:  Blocked: the spec needs a decision");
  assert.ok(lines.includes("✗ Prove                                      1 of 2 done"), lines.join("\n"));
  assert.ok(lines.includes("  ✗ Proof passes security testing            stopped"), lines.join("\n"));
  assert.equal(progressLine(blocked()), "⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · Blocked: the spec needs a decision");
});

test("a status line too wide for its width drops what comes next, then the bar, and only then cuts its words", () => {
  const record = reviewing();
  assert.equal(progressLine(record), "⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan");
  assert.equal(progressLine(record, {}, 82), "⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5)");
  assert.equal(progressLine(record, {}, 80), "⊢ PDD refunds 31% · Reviewers are checking the contracts (try 2 of 5)");
  assert.equal(progressLine(record, {}, 30), "⊢ PDD refunds 31% · Reviewers…");
  assert.equal(progressLine(blocked(), {}, 40), "⊢ PDD refunds ✗ 81% · Blocked: the spec…", "the stop mark outlasts the bar");
  assert.equal(progressLine(planAt("refunds", "plan.ready"), {}, 20), "⊢ PDD refunds 56% ·…");
});

test("in a narrow terminal the checklist keeps every status word whole, moves a step's tries below it, and shortens labels", () => {
  const lines = progressChecklist(reviewing(), { verus: "Verus" }, { width: 40 });
  assert.deepEqual(lines, [
    "refunds · 31% done",
    "Now:  Reviewers are checking the",
    "      contracts (try 2 of 5)",
    "Next: Write the plan",
    "",
    "✓ Set up                     done",
    "  ✓ Verus                    done",
    "● Plan                       2 of 5 done",
    "  ✓ What it should do, and…  done",
    "  ✓ Contracts written and …  done",
    "  ● Reviewers agree with t…  now",
    "      try 2 of 5",
    "  ○ Plan written for you t…  to do",
    "  ○ You approve the plan     to do",
    "○ Prove                      0 of 2 done",
    "  ○ Code and its proof       to do",
    "  ○ Proof passes security …  to do",
    "○ Ship                       0 of 1 done",
    "  ○ Build and CI check the…  to do",
  ]);
  assert.ok(progressChecklist(reviewing(), {}, { width: 80 }).every(line => [...line].length <= 80));
});

test("a wide quick note and a stopped step with a chat link fit narrow checklists", () => {
  const quick = applyClaim(emptyRecord(), { target: { kind: "quick" }, step: "quick.checking", note: "核对退款金额与汇率" }, at);
  const stopped = blocked();
  stopped.plans[0]!.history.at(-1)!.chat = { at, marker: "pk1234abcd", sessions: [{ agent: "pi", session: "abc" }] };
  for (const record of [quick, stopped]) {
    const lines = progressChecklist(record, {}, { width: 18, decisions: [], footnote: true });
    assert.ok(lines.every(line => columnsOf(line) <= 18), lines.join("\n"));
    if (record === stopped) {
      assert.match(lines.join("\n"), /stopped/);
      assert.match(lines.join("\n"), /chat #\d+/);
    }
  }
});

test("a label with only room for an ellipsis keeps the status in its column", () => {
  const record = planAt("refunds", "plan.intent");
  const ascii = { ascii: true };
  assert.ok(progressChecklist(record, {}, { width: 18 }).includes("  ● …  now"));
  for (const [width, dots] of [[20, "."], [21, ".."], [22, "..."]] as const) {
    const lines = progressChecklist(record, {}, { width, style: ascii });
    assert.ok(lines.includes(`  [>] ${dots}  now`), lines.join("\n"));
    assert.ok(lines.every(line => line.length <= width));
  }
  assert.equal(progressLine(record, {}, 1), "…");
  assert.equal(progressLine(record, {}, 2, ascii), "..");
});

test("a terminal that can't show the marks gets ASCII ones, in the checklist, the bar and the line's prefix", () => {
  const ascii = { ascii: true };
  const lines = progressChecklist(blocked(), {}, { style: ascii });
  assert.ok(lines.includes("[x] Plan                                       5 of 5 done"), lines.join("\n"));
  assert.ok(lines.includes("  [!] Proof passes security testing            stopped"), lines.join("\n"));
  assert.ok(lines.includes("  [ ] Build and CI check the proof             to do"), lines.join("\n"));
  assert.equal(lines[0], "refunds - 81% done");
  assert.ok([...lines, ...progressChecklist(reviewing(), {}, { width: 40, style: ascii })].every(line => /^[\x20-\x7e]*$/.test(line)), "nothing but printable ASCII, even cut to fit");
  assert.equal(progressLine(blocked(), {}, undefined, ascii), "PDD refunds ##########-- [!] 81% - Blocked: the spec needs a decision");
  assert.equal(progressLine(blocked(), {}, 30, ascii), "PDD refunds [!] 81% - Block...");
  assert.equal(progressBar("plan.review", ascii), "####-------- 31%");
});

test("colour only repeats what the marks and words say: the current step leads, what's to do recedes, and without colour the text is the same", () => {
  const plain = progressChecklist(reviewing(), { verus: "Verus" });
  const painted = progressChecklist(reviewing(), { verus: "Verus" }, { style: { paint: tags } });
  assert.deepEqual(painted.map(untagged), plain);
  assert.ok(painted.includes("  <now>●</now> <strong>Reviewers agree with the contracts</strong>       <now>now</now><now>, try 2 of 5</now>"), painted.join("\n"));
  assert.ok(painted.includes("  <to-do>○</to-do> <muted>You approve the plan</muted>                     <to-do>to do</to-do>"), painted.join("\n"));
  assert.ok(painted.includes("  <done>✓</done> Verus                                    <done>done</done>"), painted.join("\n"));
});

test("what waits on the person stands out: the line paints that phrase alone, and the checklist's Now paints it the same", () => {
  const style = { paint: tags };
  const waiting = planAt("refunds", "plan.ready");
  const line = progressLine(waiting, {}, undefined, style);
  assert.equal(line, "⊢ PDD refunds ▓▓▓▓▓▓▓░░░░░ 56% · <attention>Waiting for you: approve the plan to start proving (plans/refunds.md)</attention>");
  assert.equal(untagged(line), progressLine(waiting), "the painted line says the same as the plain one");
  assert.equal(progressLine(blocked(), {}, undefined, style), "⊢ PDD refunds ▓▓▓▓▓▓▓▓▓▓░░ ✗ 81% · <stopped>Blocked: the spec needs a decision</stopped>");
  assert.equal(progressLine(planAt("refunds", "plan.spec"), {}, undefined, style), progressLine(planAt("refunds", "plan.spec")), "work under way stays plain");
  assert.ok(!progressLine(waiting, {}, 40, style).includes("<"), "a line cut to fit stays plain, so no colour ends inside a cut word");
  assert.equal(progressNowNext(waiting).tone, "attention");
  assert.ok(progressChecklist(waiting, {}, { style }).includes("<strong>Now:  </strong><attention>Waiting for you: approve the plan to start proving (plans/refunds.md)</attention>"));
  const panel = panelRows({ heading: "refunds · 56%", now: "Waiting for you: approve the plan", nowTone: "attention", groups: progressGroups(waiting) }, 100, { ...plainHost, paint: tags });
  assert.ok(panel.some(row => row.includes("<attention>Waiting for you: approve the plan</attention>")), panel.join("\n"));
});

test("on an ASCII terminal the line's every middle dot becomes a dash, a note's in the now phrase too, painted or not", () => {
  const note = applyClaim(planAt("refunds", "prove.attack"), { target: { kind: "plan", slug: "refunds" }, step: "blocked", note: "the spec · needs a decision" }, at);
  assert.equal(progressLine(note, {}, undefined, { ascii: true }), "PDD refunds ##########-- [!] 81% - Blocked: the spec - needs a decision");
  assert.equal(progressLine(note, {}, undefined, { ascii: true, paint: tags }), "PDD refunds ##########-- [!] 81% - <stopped>Blocked: the spec - needs a decision</stopped>");
});

test("the terminal decides the style: plain text off a terminal, no colour with NO_COLOR or TERM=dumb, ASCII off UTF-8", () => {
  const utf8 = { TERM: "xterm-256color", LANG: "en_US.UTF-8" };
  assert.deepEqual(terminalStyle(utf8, false), {});
  const coloured = terminalStyle(utf8, true);
  assert.equal(coloured.ascii, undefined);
  assert.equal(coloured.paint?.("done", "done"), "\x1b[32mdone\x1b[39m");
  assert.deepEqual(terminalStyle({ ...utf8, NO_COLOR: "1" }, true), {});
  assert.deepEqual(terminalStyle({ TERM: "dumb", LANG: "en_US.UTF-8" }, true), { ascii: true });
  const latin = terminalStyle({ TERM: "xterm", LANG: "C" }, true);
  assert.equal(latin.ascii, true);
  assert.ok(latin.paint !== undefined, "an ASCII terminal still gets colour");
  assert.equal(terminalStyle({ TERM: "xterm", LANG: "C", LC_ALL: "C.UTF-8" }, true).ascii, undefined, "LC_ALL wins over LANG");
});

test("the graph names the selection wherever it is: setup and quick check rows keep the checklist's pointer at the top, and an answered question gets a row under the drawing", () => {
  const words = (line: string) => line.replace(/[│]/g, "").trim().replace(/\s+/g, " ");
  const pointed = (lines: string[]) => lines.filter(line => line.includes("▸")).map(words);
  const record = reviewing();
  const content = { heading: progressTitle(record), ...progressNowNext(record, { verus: "Verus" }), groups: progressGroups(record, { verus: "Verus" }), decisions: [{ title: "Mode", text: "fast" }] };
  const named = (selected: string) => pointed(graphPanelRows(content, 100, plainHost, selected, "metro"));
  assert.deepEqual(named("setup:verus"), ["▸ ✓ Verus done"]);
  assert.deepEqual(named("plan:refunds:2"), ["▸ ● Reviewers agree with the contracts now, try 2 of 5"]);
  assert.deepEqual(named("decision:0:Mode"), ["▸ Mode"]);
  for (const selected of ["setup:verus", "plan:refunds:2", "decision:0:Mode"]) {
    assert.deepEqual(named(selected), pointed(panelRows(content, 100, plainHost, selected)), `the graph names ${selected} as the checklist does`);
  }
  const quick: ProgressRecord = { version: 1, setup: [], plans: [], active: { kind: "quick" }, quick: { step: "quick.checking", at, note: "first" } };
  assert.deepEqual(pointed(graphPanelRows({ ...progressNowNext(quick), groups: progressGroups(quick) }, 100, plainHost, "quick", "metro")), ["▸ ● first now"]);
});

test("an open fold says how many earlier moves back it folds again, in the singular for one", () => {
  const history = (moves: number) => [{ step: "plan.spec" as const, at }, ...Array.from({ length: moves }, () => [{ step: "plan.review" as const, at }, { step: "plan.spec" as const, at }]).flat()];
  const fold = (moves: number, open: boolean) => progressGroups(planAt("refunds", "plan.spec", { history: history(moves) }), {}, { expanded: new Set(open ? ["fold:plan:refunds:2"] : []) })
    .flatMap(group => group.items).filter(item => item.folded !== undefined).map(item => item.label);
  assert.deepEqual(fold(4, false), ["1 earlier move back"]);
  assert.deepEqual(fold(4, true), ["fold the earlier move back"]);
  assert.deepEqual(fold(5, false), ["2 earlier moves back"]);
  assert.deepEqual(fold(5, true), ["fold the 2 earlier moves back"]);
});

test("the panel boxes now, next, the stages and the footnote under a title with the plan and how far it is, and the cue to close it in its bottom edge", () => {
  let record = applyClaim(emptyRecord(), { target: { kind: "setup", backend: "verus" }, step: "setup.ready" }, at);
  record = { ...record, plans: [{ slug: "refundable", step: "prove.attack", tries: { review: 0, attack: 1 }, backends: ["verus"], history: [{ step: "prove.attack", at }] }], active: { kind: "plan", slug: "refundable" } };
  const content = { heading: progressTitle(record), ...progressNowNext(record, { verus: "Verus" }), groups: progressGroups(record, { verus: "Verus" }) };
  assert.deepEqual(panelRows(content, 100, plainHost), [
    "╭─ PDD Kit · refundable · 81% ──────────────────────────────────╮",
    "│ Now:  Security testing (try 1 of 10)                          │",
    "│ Next: Fix what it finds, or finish                            │",
    "│                                                               │",
    "│ ✓ Set up                                     done             │",
    "│   ✓ Verus                                    done             │",
    "│ ✓ Plan                                       5 of 5 done      │",
    "│   ✓ What it should do, and how to check it   done             │",
    "│   ✓ Contracts written and checked            done             │",
    "│   ✓ Reviewers agree with the contracts       done             │",
    "│   ✓ Plan written for you to read             done             │",
    "│   ✓ You approve the plan                     done             │",
    "│ ● Prove                                      1 of 2 done      │",
    "│   ✓ Code and its proof                       done             │",
    "│   ● Proof passes security testing            now, try 1 of 10 │",
    "│ ○ Ship                                       0 of 1 done      │",
    "│   ○ Build and CI check the proof             to do            │",
    "│                                                               │",
    "│ Recorded by pdd-kit on this machine. CI's trust gate decides  │",
    "│ what's proven.                                                │",
    "╰─ ↑↓ choose · Enter open · Esc close ──────────────────────────╯",
  ]);
  const narrow = panelRows(content, 44, plainHost);
  assert.ok(narrow.every(line => plainHost.measure(line) <= 44), "no line is wider than the screen");
  assert.ok(narrow.includes("│   ● Proof passes security …  now         │"), narrow.join("\n"));
  assert.ok(narrow.includes("│       try 1 of 10                        │"), "a try that doesn't fit beside its step goes on a line of its own");
  assert.deepEqual(narrow.slice(-3, -1), ["│ Recorded by pdd-kit on this machine.     │", "│ CI's trust gate decides what's proven.   │"], "the footnote wraps to the panel; it never widens it");
  assert.equal(panelRows({ groups: [] }, 80, plainHost)[1], "│ No verification in progress in this project. │");
  const painted = panelRows(content, 100, { ...plainHost, measure: text => [...untagged(text)].length, paint: tags });
  assert.equal(painted[0], "╭─ <strong>PDD Kit · refundable · 81%</strong> ──────────────────────────────────╮");
  assert.equal(painted.at(-1), "╰─<muted> ↑↓ choose · Enter open · Esc close </muted>──────────────────────────╯");
});

test("a plan's percentage counts each of its eight milestones the same, the current one half, and tries not at all", () => {
  assert.equal(progressPercent(undefined), 0);
  assert.equal(progressPercent("plan.intent"), 6);
  assert.equal(progressPercent("plan.review"), 31);
  assert.equal(progressPercent("approved"), 63);
  assert.equal(progressPercent("prove.attack"), 81);
  assert.equal(progressPercent("proved"), 88);
  assert.equal(progressPercent("ship.done"), 100);
  assert.equal(progressBar("ship.done"), "▓▓▓▓▓▓▓▓▓▓▓▓ 100%");
  assert.equal(progressBar("failed"), "▓▓▓▓▓▓▓▓▓▓░░ ✗ 81%");
  const record = applyClaim(planAt("refunds", "plan.review"), { target: { kind: "plan", slug: "refunds" }, step: "plan.review", try: 4 }, at);
  assert.equal(progressTitle(record), "refunds · 31%");
});

async function projectWith(t: TestContext, record: ProgressRecord) {
  const root = temporary("pdd-kit-progress-");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify(record));
  return root;
}

test("an idle footer clears five seconds after the recorded completion, even after a resize, without hiding the checklist", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(at) + 3_000 });
  const root = await projectWith(t, planAt("refunds", "ship.done"));
  const terminal = Object.assign(new EventEmitter(), { columns: 120 });
  const display = progressDisplay(terminal);
  t.after(display.stop);
  const status: (string | undefined)[] = [];
  await display.start(root, { setStatus: (_key, text) => status.push(text) });
  assert.match(status[0]!, /▓ 100% · Done/);
  t.mock.timers.tick(1_000);
  terminal.columns = 38;
  terminal.emit("resize");
  await eventually(() => status.length === 2, { signal: t.signal });
  t.mock.timers.tick(999);
  assert.match(status.at(-1)!, /refunds 100% · Done/);
  t.mock.timers.tick(1);
  await eventually(() => status.at(-1) === undefined, { signal: t.signal });
  assert.equal((await progressViewAt(root))?.checklist[0], "refunds · 100% done");
});

test("the completion timer reads a newer active plan even before the watcher reports it", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(at) });
  const done = planAt("refunds", "ship.done");
  const root = await projectWith(t, done);
  const display = progressDisplay();
  t.after(display.stop);
  const status: (string | undefined)[] = [];
  await display.start(root, { setStatus: (_key, text) => status.push(text) });
  t.mock.timers.tick(4_999);
  const started = applyClaim(done, { target: { kind: "plan", slug: "pricing" }, step: "plan.intent" }, new Date().toISOString());
  await writeFile(progressFile(root), JSON.stringify(started));
  t.mock.timers.tick(1);
  await eventually(() => status.length > 1, { signal: t.signal });
  assert.match(status[1]!, /pricing \(2 of 2\).*6%/, "the old timer never clears the new plan, even briefly");
});

test("a second completion with identical text gets its own deadline, not the first completion's", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(at) });
  const done = planAt("refunds", "ship.done");
  const root = await projectWith(t, done);
  const display = progressDisplay();
  t.after(display.stop);
  const status: (string | undefined)[] = [];
  await display.start(root, { setStatus: (_key, text) => status.push(text) });
  t.mock.timers.tick(3_000);
  const again = applyClaim(done, { target: { kind: "plan", slug: "refunds" }, step: "ship.done" }, new Date().toISOString());
  await writeFile(progressFile(root), JSON.stringify(again));
  await display.refresh();
  t.mock.timers.tick(4_999);
  assert.match(status.at(-1)!, /100% · Done/);
  t.mock.timers.tick(1);
  await eventually(() => status.at(-1) === undefined, { signal: t.signal });
  assert.equal(status.length, 2, "one completed line and one clear");
});

test("switching projects or stopping the display retires the old completion and any redraw in flight", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(at) });
  const first = await projectWith(t, planAt("refunds", "ship.done"));
  const second = await projectWith(t, planAt("pricing", "plan.ready"));
  const display = progressDisplay();
  t.after(display.stop);
  const status: (string | undefined)[] = [];
  const surface = { setStatus: (_key: string, text: string | undefined) => status.push(text) };
  await display.start(first, surface);
  t.mock.timers.tick(5_000);
  await display.start(second, surface);
  assert.match(status.at(-1)!, /pricing .*Waiting for you/);
  await display.start(first, surface);
  assert.equal(status.at(-1), undefined, "reopening a finished project does not revive its bar");
  await writeFile(progressFile(first), JSON.stringify(planAt("refunds", "plan.spec")));
  const pending = display.refresh();
  display.stop();
  await pending;
  assert.equal(status.at(-1), undefined, "a delayed read after shutdown cannot redraw");
});

test("a moved project requests a reload until the host reports the new folder, then follows its record", async t => {
  const root = await projectWith(t, planAt("refunds", "plan.spec"));
  const moved = `${root}-renamed`;
  t.after(() => rm(moved, { recursive: true, force: true }));
  const display = progressDisplay();
  t.after(display.stop);
  const status: (string | undefined)[] = [];
  await display.start(root, { setStatus: (_key, text) => status.push(text) });
  assert.match(status.at(-1)!, /refunds/);
  await rename(root, moved);
  await eventually(() => status.length > 1, { signal: t.signal });
  assert.match(status.at(-1)!, /Reload.*project folder/);
  await mkdir(join(root, ".pdd-kit", "state"), { recursive: true });
  await writeFile(progressFile(root), JSON.stringify(planAt("other", "plan.ready")));
  await display.refresh(root);
  assert.match(status.at(-1)!, /Reload/);
  await display.refresh(moved);
  assert.match(status.at(-1)!, /refunds.*Writing/);
  await writeFile(progressFile(moved), JSON.stringify(planAt("billing", "plan.check")));
  await eventually(() => status.at(-1)?.includes("billing"), { signal: t.signal });
  assert.ok(status.every(text => !text?.includes("other")));
});

test("removing only the progress record clears the footer without asking to reload", async t => {
  const root = await projectWith(t, reviewing());
  const display = progressDisplay();
  t.after(display.stop);
  const status: (string | undefined)[] = [];
  await display.start(root, { setStatus: (_key, text) => status.push(text) });
  await rm(progressFile(root));
  await display.refresh();
  assert.equal(status.at(-1), undefined);
});

test("a display fits the status line to its terminal's width, and fits it again when the terminal is resized", async t => {
  const root = await projectWith(t, reviewing());
  const terminal = Object.assign(new EventEmitter(), { columns: 120 });
  const status: (string | undefined)[] = [];
  let drawn: () => void = () => {};
  const display = progressDisplay(terminal);
  t.after(() => display.stop());
  await display.start(root, { setStatus: (_key, text) => { status.push(text); drawn(); } });
  assert.equal(status.at(-1), "⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan");
  const redrawn = new Promise<void>(done => void (drawn = done));
  terminal.columns = 80;
  terminal.emit("resize");
  await redrawn;
  assert.equal(status.at(-1), "⊢ PDD refunds 31% · Reviewers are checking the contracts (try 2 of 5)");
  display.stop();
  assert.equal(terminal.listenerCount("resize"), 0, "a stopped display stops listening");
});

test("a display stopped, or started again, while it is still finding the project starts nothing for the first start", async t => {
  const first = await projectWith(t, reviewing());
  const second = await projectWith(t, reviewing());
  const terminal = Object.assign(new EventEmitter(), { columns: 120 });
  const display = progressDisplay(terminal);
  t.after(() => display.stop());

  const stopped: (string | undefined)[] = [];
  const starting = display.start(first, { setStatus: (_key, text) => void stopped.push(text) });
  display.stop();
  await starting;
  assert.deepEqual(stopped, [], "a display stopped before it found the project draws nothing");
  assert.equal(terminal.listenerCount("resize"), 0, "and listens for nothing");

  const replaced: (string | undefined)[] = [];
  const shown: (string | undefined)[] = [];
  await Promise.all([
    display.start(first, { setStatus: (_key, text) => void replaced.push(text) }),
    display.start(second, { setStatus: (_key, text) => void shown.push(text) }),
  ]);
  assert.deepEqual(replaced, [], "a start that a later start replaced draws nothing");
  assert.equal(shown.at(-1), "⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan");
  assert.equal(terminal.listenerCount("resize"), 1, "only the start that stands listens for a resize");
});

test("a finished loop shows its last round's tries, even one after a restart, and nothing for a single clean try", () => {
  const step = (name: string, extra: Record<string, unknown> = {}) => ({ step: name, at, ...extra });
  const finished = (history: ReturnType<typeof step>[]) => progressGroups(planAt("refunds", "plan.write", { history: history as never })).flatMap(group => group.items).find(item => item.milestone === 2)!;
  const restarted = finished([step("plan.intent"), step("plan.spec"), step("plan.review", { try: 1 }), step("plan.review", { try: 2 }), step("plan.review", { try: 3 }), step("plan.spec"), step("plan.review", { try: 1 }), step("plan.write")]);
  assert.equal(restarted.tries, "1 try");
  const twice = finished([step("plan.intent"), step("plan.spec"), step("plan.review", { try: 1 }), step("plan.review", { try: 2 }), step("plan.write")]);
  assert.equal(twice.tries, "2 tries");
  const once = finished([step("plan.intent"), step("plan.spec"), step("plan.review", { try: 1 }), step("plan.write")]);
  assert.equal(once.tries, undefined);
});

test("a plan with no recorded steps has nothing to choose in the graph view, so it names no selection and no keys for one", () => {
  const record: ProgressRecord = { ...emptyRecord(), plans: [{ slug: "refunds", tries: { review: 0, attack: 0 }, backends: [], history: [] }], active: { kind: "plan", slug: "refunds" } };
  const content = { ...progressNowNext(record), groups: progressGroups(record) };
  for (const drawing of ["metro", "flow"] as const) {
    const lines = graphPanelRows(content, 70, plainHost, undefined, drawing);
    assert.equal(lines.filter(line => line.includes("▸")).length, 0, drawing);
    assert.match(lines.at(-1)!, /g checklist · Esc close/);
    assert.doesNotMatch(lines.at(-1)!, /choose|Enter open/);
  }
  const empty = graphPanelRows({ groups: [] }, 70, plainHost, undefined, "metro");
  assert.ok(empty.some(line => line.includes("No verification in progress")));
  assert.match(empty.at(-1)!, /g checklist · Esc close/);
});

test("the panel's lines never run past the width, down to one column, in both views and both styles", () => {
  const content = { ...progressNowNext(reviewing()), heading: "refunds · 31%", groups: progressGroups(reviewing()) };
  for (const ascii of [false, true]) {
    const host = { ...plainHost, ascii };
    for (let width = 1; width <= 200; width++) {
      const drawn = [panelRows(content, width, host), panelRows({ groups: [] }, width, host), graphPanelRows(content, width, host, undefined, "metro"), graphPanelRows(content, width, host, undefined, "flow"), graphPanelRows({ groups: [] }, width, host, undefined, "flow")];
      for (const lines of drawn) for (const line of lines) assert.ok([...line].length <= width, `${width} ${ascii}: ${line}`);
    }
  }
});

test("a drawing whose layout faults leaves the graph view showing the checklist, not an error in the agent's screen", () => {
  const drawings = graphDrawings as Record<string, unknown>;
  for (const drawing of ["metro", "flow"] as const) {
    const real = drawings[drawing];
    drawings[drawing] = () => { throw new Error(`${drawing}: two parts overlap`); };
    try {
      const content = { ...progressNowNext(reviewing()), groups: progressGroups(reviewing()) };
      const lines = graphPanelRows(content, 80, plainHost, "plan:refunds:2", drawing);
      assert.ok(lines.some(line => line.includes("Reviewers agree with the contracts")), drawing);
      assert.match(lines.at(-1)!, /g checklist/);
    } finally {
      drawings[drawing] = real;
    }
  }
});

test("a fold offers no chat, since Enter only opens it, and the graph names a selected move back's chat as the checklist does", () => {
  const pointed = (lines: string[]) => lines.filter(line => line.includes("▸")).map(line => line.replace(/[│]/g, "").trim().replace(/\s+/g, " "));
  const place = { marker: "pk00000001", at, sessions: [{ agent: "atomic" as const, session: "a1" }] };
  const history = [{ step: "plan.spec" as const, at }, ...Array.from({ length: 4 }, () => [{ step: "plan.review" as const, at, chat: place }, { step: "plan.spec" as const, at, chat: place }]).flat()];
  const record = planAt("refunds", "plan.spec", { history });
  const content = { ...progressNowNext(record), groups: progressGroups(record) };
  const fold = panelRows(content, 100, plainHost).find(line => line.includes("earlier move back"))!;
  assert.doesNotMatch(fold, /chat/);
  const jump = content.groups.flatMap(group => group.items).find(item => item.jump !== undefined)!.key!;
  const listed = pointed(panelRows(content, 100, plainHost, jump));
  assert.match(listed[0]!, /chat/);
  for (const drawing of ["metro", "flow"] as const) assert.deepEqual(pointed(graphPanelRows(content, 100, plainHost, jump, drawing)), listed, drawing);
});

test("a move back's key names its entry, so a record that replaces that entry never hands its selection to another move", () => {
  const history = (second: string) => [{ step: "plan.spec" as const, at }, { step: "plan.review" as const, at }, { step: "plan.spec" as const, at: second }];
  const keyOf = (second: string) => progressGroups(planAt("refunds", "plan.spec", { history: history(second) })).flatMap(group => group.items).find(item => item.jump !== undefined)!.key!;
  assert.notEqual(keyOf("2026-12-15T12:04:00.000Z"), keyOf("2026-12-15T12:06:00.000Z"));
  assert.equal(keyOf("2026-12-15T12:04:00.000Z"), keyOf("2026-12-15T12:04:00.000Z"));
  const second = "2026-12-15T12:04:00.000Z";
  const keysOf = (history: ProgressRecord["plans"][number]["history"]) => progressGroups(planAt("refunds", "plan.write", { history })).flatMap(group => group.items).filter(item => item.jump !== undefined).map(item => `${item.label} ${item.key}`);
  const toContracts = [{ step: "plan.spec" as const, at }, { step: "plan.review" as const, at }, { step: "plan.spec" as const, at: second }, { step: "plan.review" as const, at: second }, { step: "plan.write" as const, at: second }];
  const toPlan = [{ step: "plan.spec" as const, at }, { step: "plan.review" as const, at }, { step: "plan.write" as const, at }, { step: "plan.ready" as const, at }, { step: "plan.write" as const, at: second }];
  assert.notDeepEqual(keysOf(toContracts).map(line => line.split(" ").at(-1)), keysOf(toPlan).map(line => line.split(" ").at(-1)), "a move replaced by another at the same place and time gets another key");
  assert.deepEqual(keysOf([{ step: "plan.intent" as const, at }, ...toContracts]), keysOf(toContracts), "an entry added earlier leaves a move's key as it was");
});

test("a finished loop recorded once at a later try shows that try", () => {
  const finished = progressGroups(planAt("refunds", "plan.write", { history: [{ step: "plan.intent", at }, { step: "plan.spec", at }, { step: "plan.review", at, try: 4 }, { step: "plan.write", at }] })).flatMap(group => group.items).find(item => item.milestone === 2)!;
  assert.equal(finished.tries, "4 tries");
});

test("the graph view names a linked answered question's chat, as the checklist does", () => {
  const place = { marker: "pk00000002", at, sessions: [{ agent: "atomic" as const, session: "a1" }] };
  const record = reviewing();
  const content = { ...progressNowNext(record), groups: progressGroups(record), decisions: [{ title: "Mode", text: "fast", place }] };
  const selected = "decision:0:Mode";
  const named = (lines: string[]) => lines.filter(line => line.includes("▸")).map(line => line.replace(/[│]/g, "").trim().replace(/\s+/g, " "));
  assert.match(named(panelRows(content, 100, plainHost, selected))[0]!, /chat/);
  for (const drawing of ["metro", "flow"] as const) assert.deepEqual(named(graphPanelRows(content, 100, plainHost, selected, drawing)), named(panelRows(content, 100, plainHost, selected)), drawing);
});

test("the graph ends with the record note whenever there is progress, even with no plan to draw", () => {
  const setupOnly = applyClaim(emptyRecord(), { target: { kind: "setup", backend: "verus" }, step: "setup.ready" }, at);
  const quick: ProgressRecord = { version: 1, setup: [], plans: [], active: { kind: "quick" }, quick: { step: "quick.checking", at, note: "first" } };
  for (const record of [setupOnly, quick]) {
    const content = { ...progressNowNext(record), groups: progressGroups(record) };
    for (const drawing of ["metro", "flow"] as const) {
      assert.ok(graphPanelRows(content, 100, plainHost, undefined, drawing).some(line => line.includes("Recorded by pdd-kit")), drawing);
      assert.ok(progressGraph(record, {}, { drawing, width: 100 }).some(line => line.includes("Recorded by pdd-kit")), drawing);
    }
  }
});

test("the graph box is wide enough for its selected row, as the checklist's is", () => {
  const record = reviewing();
  const title = "Choose whether the panel keeps both candidate drawings or only the metro map";
  const content = { ...progressNowNext(record), groups: progressGroups(record), decisions: [{ title, text: "both" }] };
  for (const drawing of ["metro", "flow"] as const) {
    assert.ok(graphPanelRows(content, 120, plainHost, "decision:0:" + title, drawing).some(line => line.includes(`▸ ${title}`)), drawing);
    assert.ok(graphPanelRows(content, 120, plainHost, "plan:refunds:2", drawing).some(line => /▸ ● Reviewers agree with the contracts +now, try 2 of 5/.test(line)), drawing);
  }
});

test("the graph view never leaves two blank lines in a row", () => {
  const setup = applyClaim(planAt("refunds", "plan.review", { history: [{ step: "plan.intent", at }, { step: "plan.spec", at }, { step: "plan.review", at, try: 1 }] }), { target: { kind: "setup", backend: "verus" }, step: "setup.ready" }, at);
  const content = { ...progressNowNext(setup), groups: progressGroups(setup) };
  for (const drawing of ["metro", "flow"] as const) {
    for (const selected of [undefined, "setup:verus", "plan:refunds:2"]) {
      const inner = graphPanelRows(content, 100, plainHost, selected, drawing).map(line => line.replace(/[│ ]/g, ""));
      assert.ok(!inner.some((line, k) => line === "" && inner[k + 1] === ""), `${drawing} ${selected}: ${inner.join("|")}`);
    }
  }
});

test("both views keep a linked row's chat cue for a title in wide characters", () => {
  const place = { marker: "pk00000003", at, sessions: [{ agent: "atomic" as const, session: "a1" }] };
  const title = "設計".repeat(16);
  const record = reviewing();
  const content = { ...progressNowNext(record), groups: progressGroups(record), decisions: [{ title, text: "both", place }] };
  const wide = { measure: (text: string) => [...text].reduce((sum, char) => sum + (char.codePointAt(0)! >= 0x2e80 ? 2 : 1), 0), fit: (text: string, width: number) => { let out = ""; let used = 0; for (const char of text) { const w = char.codePointAt(0)! >= 0x2e80 ? 2 : 1; if (used + w > width) break; out += char; used += w; } return out; } };
  const selected = `decision:0:${title}`;
  for (const lines of [panelRows(content, 80, wide, selected), graphPanelRows(content, 80, wide, selected, "metro"), graphPanelRows(content, 80, wide, selected, "flow")]) {
    assert.match(lines.find(line => line.includes("▸"))!, /chat/);
    for (const line of lines) assert.ok(wide.measure(line) <= 80, line);
  }
});

test("a move back's key names its steps, so a different move at the same time never takes over its key, and no recorded time can make it a fold's", () => {
  const same = "2026-12-15T12:04:00.000Z";
  const keysOf = (history: ProgressRecord["plans"][number]["history"]) => progressGroups(planAt("refunds", "plan.write", { history })).flatMap(group => group.items).filter(item => item.jump !== undefined).map(item => item.key!);
  const toSpec = [{ step: "plan.spec" as const, at }, { step: "plan.check" as const, at }, { step: "plan.review" as const, at }, { step: "plan.spec" as const, at: same }, { step: "plan.write" as const, at }];
  const toCheck = [{ step: "plan.spec" as const, at }, { step: "plan.check" as const, at }, { step: "plan.review" as const, at }, { step: "plan.check" as const, at: same }, { step: "plan.write" as const, at }];
  assert.notDeepEqual(keysOf(toSpec), keysOf(toCheck), "a replaced move at the same time gets another key");
  const both = [{ step: "plan.spec" as const, at }, { step: "plan.check" as const, at }, { step: "plan.review" as const, at }, { step: "plan.check" as const, at: same }, { step: "plan.review" as const, at }, { step: "plan.spec" as const, at: same }, { step: "plan.write" as const, at }];
  assert.ok(keysOf(both).includes(keysOf(toSpec)[0]!), "a different move added earlier at the same time leaves the original's key");
  const forged = keysOf([{ step: "plan.spec" as const, at }, { step: "plan.review" as const, at }, { step: "plan.spec" as const, at: "older:fold:stamp" }, { step: "plan.write" as const, at }]);
  assert.ok(forged.every(key => key.startsWith("jump:")), forged.join(" "));
});

test("show --format mermaid draws the plan as a Mermaid flow chart: a node per milestone, diamonds for the decisions, each move back with its time", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const record: ProgressRecord = {
    version: 1, setup: [{ backend: "verus", step: "setup.ready", at: time("09:00") }], active: { kind: "plan", slug: "refunds" },
    plans: [{ slug: "refunds", step: "plan.review", tries: { review: 2, attack: 0 }, backends: ["verus"], history: [
      { step: "plan.intent", at: time("09:10") }, { step: "plan.backend", at: time("09:20") }, { step: "plan.spec", at: time("09:30") },
      { step: "plan.check", at: time("09:40") }, { step: "plan.review", at: time("13:50"), try: 1 }, { step: "plan.spec", at: time("14:02") },
      { step: "plan.check", at: time("14:10") }, { step: "plan.review", at: time("14:30"), try: 2 },
    ] }],
  };
  assert.equal(mermaidGraph(record, { verus: "Verus" }), [
    "flowchart LR",
    "  m0([\"✓ intent\"]):::done --> m1([\"✓ contracts · redone ×1\"]):::done",
    "  m1([\"✓ contracts · redone ×1\"]):::done --> m2{\"● reviewers? · try 2 of 5\"}:::now",
    "  m2{\"● reviewers? · try 2 of 5\"}:::now -.->|yes| m3([\"○ plan\"]):::todo",
    "  m3([\"○ plan\"]):::todo -.-> m4{\"○ approval?\"}:::todo",
    "  m4{\"○ approval?\"}:::todo -.->|yes| m5([\"○ code+proof\"]):::todo",
    "  m5([\"○ code+proof\"]):::todo -.-> m6{\"○ security?\"}:::todo",
    "  m6{\"○ security?\"}:::todo -.->|proven| m7([\"○ ship\"]):::todo",
    "  m6 -.->|blocked or failed| x([\"stops\"]):::todo",
    "  m2 ==>|\"no · ↩ 14:02\"| m1",
    "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37",
    "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px",
    "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e",
    "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3",
  ].join("\n"));
  assert.equal(mermaidGraph({ version: 1, setup: [], plans: [] }), undefined, "a record with no plan has no chart");
  assert.equal(mermaidGraph({ ...record, active: { kind: "quick" }, quick: { step: "quick.checking", at: time("15:00") } }), undefined, "an inline check has no chart");
});

test("the chart and the checklist draw the same plan: a quick entry with no inline check draws the plan in both, and a plan the record can't count in neither", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const plan = { slug: "refunds", step: "ship.done" as const, tries: { review: 0, attack: 0 }, backends: ["verus"], history: [{ step: "ship.done" as const, at: time("10:00") }] };
  const setup = [{ backend: "verus", step: "setup.ready" as const, at: time("09:00") }];
  const quickWithout: ProgressRecord = { version: 1, setup, active: { kind: "quick" }, plans: [plan] };
  assert.deepEqual(progressGroups(quickWithout).map(group => group.label), ["Set up", "Plan", "Prove", "Ship"]);
  assert.ok(mermaidGraph(quickWithout)?.startsWith("flowchart LR\n"), "a quick entry with no inline check still draws the plan, as the checklist does");
  const uncounted: ProgressRecord = { version: 1, setup, active: { kind: "plan", slug: "refunds" }, plans: [{ ...plan, tries: { review: Number.NaN, attack: 0 } }] };
  assert.deepEqual(progressGroups(uncounted).map(group => group.label), ["Set up"], "a plan whose tries aren't whole counts draws no plan, and the setup stays");
  assert.equal(mermaidGraph(uncounted), undefined, "and no chart, rather than one with no stations");
});

test("a finished loop counts its tries since the plan last went back into planning: after approval, or from proving, and never on a refused move", () => {
  const time = (minute: number) => new Date(Date.UTC(2026, 11, 16, 9, minute)).toISOString();
  const plan = (step: PlanStep, names: string[]): ProgressRecord => {
    const history: HistoryEntry[] = names.map((name, k) => {
      const [recorded, tried] = name.split("#");
      return { step: recorded as PlanStep, at: time(k), ...tried === undefined ? {} : { try: Number(tried) } };
    });
    return { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step, tries: { review: 0, attack: 0 }, backends: [], history }] };
  };
  const triesOf = (record: ProgressRecord, milestone: number) => progressGroups(record).flatMap(group => group.items).find(item => item.milestone === milestone)!;
  const reviewed = ["plan.intent", "plan.backend", "plan.spec", "plan.check", "plan.review#1", "plan.spec", "plan.review#2", "plan.write", "plan.ready", "approved"];
  assert.equal(triesOf(plan("plan.write", [...reviewed, "plan.spec", "plan.review#1", "plan.write"]), 2).tries, undefined, "approved, then back to the contracts and one clean review");
  assert.equal(triesOf(plan("plan.write", [...reviewed, "plan.spec", "plan.write"]), 2).tries, undefined, "approved, then back to the contracts with no review yet");
  assert.equal(triesOf(plan("prove.attack", [...reviewed, "prove.implement", "prove.attack#1"]), 2).tries, "2 tries", "approved, then on into proving");
  const refused = plan("proved", ["plan.spec", "plan.review#1", "plan.review#2", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack#1", "prove.repair", "prove.attack#2", "approved", "prove.implement", "proved"]);
  assert.equal(transitionRefusal("prove.attack", "approved") !== "", true, "the rules refuse prove.attack → approved");
  assert.equal(triesOf(refused, 2).tries, "2 tries", "a refused move back to approval starts no review round");
  assert.equal(triesOf(refused, 6).tries, "2 tries", "nor a security round");
  assert.equal(triesOf(refused, 6).repairs, 1, "and keeps the round's repair");
});

test("show --format mermaid draws every move back, the folded ones too: five moves back from the reviewers make five edges", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const history: HistoryEntry[] = [{ step: "plan.intent", at: time("09:00") }, { step: "plan.backend", at: time("09:01") }];
  for (let n = 0; n < 5; n++) history.push({ step: "plan.spec", at: time(`1${n}:00`) }, { step: "plan.review", at: time(`1${n}:30`), try: n + 1 });
  history.push({ step: "plan.spec", at: time("15:00") });
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 5, attack: 0 }, backends: [], history }] };
  const edges = (mermaidGraph(record) ?? "").split("\n").filter(line => line.includes("==>"));
  assert.deepEqual(edges, [
    "  m2 ==>|\"no · ↩ 11:00\"| m1",
    "  m2 ==>|\"no · ↩ 12:00\"| m1",
    "  m2 ==>|\"no · ↩ 13:00\"| m1",
    "  m2 ==>|\"no · ↩ 14:00\"| m1",
    "  m2 ==>|\"no · ↩ 15:00\"| m1",
  ]);
  assert.equal(progressGroups(record)[0]!.items.filter(item => item.jump !== undefined).length, 3, "the checklist still folds the two oldest");
});

test("show --format mermaid draws all five moves back from shipping to the contracts, the two the checklist folds included", () => {
  const history: HistoryEntry[] = [{ step: "plan.spec", at: "2026-12-15T13:00:00.000Z" }];
  for (let n = 0; n < 5; n++) {
    for (const step of ["plan.ready", "approved", "prove.implement", "proved", "ship.build"] as const) history.push({ step, at: `2026-12-15T13:${n}${history.length % 10}:00.000Z` });
    history.push({ step: "plan.spec", at: `2026-12-15T14:0${n}:00.000Z` });
  }
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history }] };
  const edges = (mermaidGraph(record) ?? "").split("\n").filter(line => line.includes("==>"));
  assert.deepEqual(edges, [0, 1, 2, 3, 4].map(n => `  m7 ==>|"edit · ↩ 14:0${n}"| m1`));
});

test("an item opens the recorded steps it names at their places in the whole history, a quick entry between them included, with their chats", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const chat = { marker: "pk1", at: time("12:00"), sessions: [{ agent: "pi" as const, session: "s1" }] };
  const history: HistoryEntry[] = [
    { step: "plan.intent", at: time("09:00") }, { step: "plan.spec", at: time("09:10") }, { step: "plan.review", at: time("09:20"), try: 1 },
    { step: "quick.checking", at: time("09:25") }, { step: "plan.spec", at: time("09:30"), chat }, { step: "plan.check", at: time("09:40") },
  ];
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.check", tries: { review: 1, attack: 0 }, backends: [], history }] };
  const items = progressGroups(record)[0]!.items;
  const move = items.find(item => item.jump !== undefined)!;
  assert.deepEqual(move.entries, [history[4]], "the move back opens plan.spec, the step it moved to, with its chat");
  assert.equal(move.jump?.at, history[4]!.at, "the move back shows the time of the step it moved to, read at its place in the whole history");
  assert.notEqual(move.jump?.at, history[3]!.at, "not the time of the entry at its place among the plan steps alone");
  assert.deepEqual(items.find(item => item.milestone === 1)!.entries, [history[1], history[4], history[5]]);
  assert.deepEqual(items.find(item => item.milestone === 2)!.entries, [history[2]]);
});

test("a plan whose tries graph-rules.ts can't count is drawn as no plan, the setup kept: an unsafe recorded try or tries count", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const setup = [{ backend: "verus", step: "setup.ready" as const, at: time("09:00") }];
  const record = (history: HistoryEntry[], attack = 0): ProgressRecord => ({
    version: 1, setup, active: { kind: "plan", slug: "refunds" },
    plans: [{ slug: "refunds", step: "plan.review", tries: { review: 1, attack }, backends: [], history }],
  });
  const good: HistoryEntry[] = [{ step: "plan.spec", at: time("10:00") }, { step: "plan.review", at: time("10:30"), try: 1 }];
  assert.deepEqual(progressGroups(record(good)).map(group => group.label), ["Set up", "Plan", "Prove", "Ship"]);
  for (const bad of [record([good[0]!, { ...good[1]!, try: 1.5 }]), record([good[0]!, { ...good[1]!, try: Number.NaN }]), record(good, Number.NaN), record(good, 2 ** 53)]) {
    assert.deepEqual(progressGroups(bad).map(group => group.label), ["Set up"], JSON.stringify(bad.plans[0]));
    assert.equal(mermaidGraph(bad), undefined);
  }
});

test("text with a lone half of a surrogate pair never hides a plan: times, slugs and backends reach graph-rules.ts whole, and the items show the record's own text", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const odd = `${time("10:20")}\uD800`;
  const history: HistoryEntry[] = [{ step: "plan.spec", at: "\uDC00" }, { step: "plan.review", at: time("10:10"), try: 1 }, { step: "plan.spec", at: odd }];
  const slug = "ref\uD800unds";
  const record: ProgressRecord = {
    version: 1, setup: [{ backend: "ver\uDC00us", step: "setup.ready", at: time("09:00") }], active: { kind: "plan", slug },
    plans: [{ slug, step: "plan.spec", tries: { review: 1, attack: 0 }, backends: [], history }],
  };
  const groups = progressGroups(record);
  assert.deepEqual(groups.map(group => group.label), ["Set up", "Plan", "Prove", "Ship"]);
  const items = groups.flatMap(group => group.items);
  assert.ok(items.every(item => item.key === undefined || item.key.isWellFormed()), "every key graph-rules.ts builds is well-formed text");
  const move = items.find(item => item.jump !== undefined)!;
  assert.equal(move.jump!.at, odd, "the move shows its own recorded time");
  assert.deepEqual(move.entries, [history[2]]);
  assert.ok(mermaidGraph(record)?.includes("m2 ==>"), "and the chart draws it");
  const keys = new Set(progressGroups({ ...record, plans: [{ ...record.plans[0]!, history: [...history.slice(0, 2), { step: "plan.spec", at: `${time("10:20")}\uDBFF` }] }] })
    .flatMap(group => group.items).flatMap(item => item.jump === undefined ? [] : [item.key]));
  assert.ok(!keys.has(move.key), "two times that differ only in their lone half give the move different keys");
  assert.equal(leanText("a\\u{d800}"), "a\\\\u{d800}");
  assert.notEqual(leanText("a\uD800"), leanText("a\\ud800"), "the text graph-rules.ts reads keeps every two texts apart");
});

test("a label only shown takes a lone half as U+FFFD: a backend's title and the inline check's note", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const record: ProgressRecord = { version: 1, setup: [{ backend: "verus", step: "setup.ready", at: time("09:00") }], active: { kind: "quick" }, quick: { step: "quick.checking", at: time("10:00"), note: "check\uD800it" }, plans: [] };
  const groups = progressGroups(record, { verus: "Ver\uD800us" });
  assert.equal(groups[0]!.items[0]!.label, "Ver\uFFFDus");
  assert.equal(groups[1]!.items[0]!.label, "check\uFFFDit");
});

test("each backend's setup row opens its own recorded step and chat", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const chat = (marker: string) => ({ marker, at: time("09:30"), sessions: [{ agent: "pi" as const, session: marker }] });
  const setup = [
    { backend: "verus", step: "setup.ready" as const, at: time("09:00"), chat: chat("pk-verus") },
    { backend: "lemmascript", step: "setup.install" as const, at: time("09:10"), chat: chat("pk-lemma") },
  ];
  const record: ProgressRecord = { version: 1, setup, plans: [] };
  const rows = progressGroups(record, { verus: "Verus", lemmascript: "LemmaScript" })[0]!.items;
  assert.deepEqual(rows.map(row => row.entries?.map(recorded => recorded.chat?.marker)), [["pk-verus"], ["pk-lemma"]]);
  assert.deepEqual(rows.map(row => row.key), ["setup:verus", "setup:lemmascript"]);
});

test("a review recorded without a try counts as try 1: two of them show 1 try", () => {
  const time = (minute: number) => new Date(Date.UTC(2026, 11, 16, 9, minute)).toISOString();
  const history: HistoryEntry[] = [{ step: "plan.spec", at: time(0) }, { step: "plan.review", at: time(1) }, { step: "plan.review", at: time(2) }, { step: "plan.write", at: time(3) }];
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.write", tries: { review: 0, attack: 0 }, backends: [], history }] };
  assert.equal(progressGroups(record).flatMap(group => group.items).find(item => item.milestone === 2)!.tries, "1 try");
});

test("only plan steps move a plan: an inline check recorded in a plan's history doesn't make it the one that moved last", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const plan = (slug: string, history: HistoryEntry[]) => ({ slug, step: "plan.spec" as const, tries: { review: 0, attack: 0 }, backends: [], history });
  const alpha = plan("alpha", [{ step: "plan.spec", at: time("14:02") }]);
  const beta = plan("beta", [{ step: "plan.spec", at: time("14:04") }]);
  assert.equal(focusPlan({ version: 1, setup: [], plans: [alpha, beta] })?.slug, "beta");
  const checked = plan("alpha", [...alpha.history, { step: "quick.done", at: time("14:05") }]);
  assert.equal(focusPlan({ version: 1, setup: [], plans: [checked, beta] })?.slug, "beta");
  const unmoved = plan("alpha", [{ step: "quick.done", at: time("14:09") }]);
  assert.equal(focusPlan({ version: 1, setup: [], plans: [unmoved, beta] })?.slug, "beta", "a history with no plan step is no move");
});

test("show --format mermaid prints each move back's own time, with an inline check recorded before it in the plan's history", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const history: HistoryEntry[] = [
    { step: "plan.intent", at: time("09:00") }, { step: "quick.checking", at: time("09:05") }, { step: "plan.spec", at: time("09:10") },
    { step: "plan.review", at: time("09:20"), try: 1 }, { step: "plan.spec", at: time("09:30") },
  ];
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 1, attack: 0 }, backends: [], history }] };
  assert.deepEqual((mermaidGraph(record) ?? "").split("\n").filter(line => line.includes("==>")), ["  m2 ==>|\"no · ↩ 09:30\"| m1"]);
});

test("an opened fold's key that isn't well-formed never reaches graph-rules.ts, and a well-formed one goes in as it is", () => {
  // graph-rules.ts takes Lean strings, which hold no lone half of a surrogate pair; the keys it is handed show only here.
  const rules = new URL("../src/progress/graph-rules.ts", import.meta.url).href;
  const render = new URL("../src/progress/render.ts", import.meta.url).href;
  const script = `
    import { mock } from "node:test";
    const real = await import(${JSON.stringify(rules)});
    const seen = [];
    mock.module(${JSON.stringify(rules)}, { exports: { ...real, progressGroupsOf: (...args) => { seen.push(args.at(-1)); return real.progressGroupsOf(...args); } } });
    const { progressGroups } = await import(${JSON.stringify(render)});
    const record = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history: [{ step: "plan.spec", at: "2026-12-16T09:00:00.000Z" }] }] };
    progressGroups(record, {}, { expanded: new Set(["fold:plan:refunds:2", "fold:plan:refunds:2\\uD800", "fold:plan:a\\\\ud800:1"]) });
    process.stdout.write(JSON.stringify(seen));`;
  const ran = spawnSync(process.execPath, ["--no-warnings", "--experimental-test-module-mocks", "--input-type=module", "-e", script], { encoding: "utf8", timeout: 60_000 });
  assert.equal(ran.status, 0, ran.stderr);
  assert.deepEqual(JSON.parse(ran.stdout), [["fold:plan:refunds:2", "fold:plan:a\\ud800:1"]]);
});

test("the reviewers' and security testing's folds open alone, and neither counts among its stage's steps", () => {
  const history: HistoryEntry[] = [{ step: "plan.intent", at: "2026-12-16T08:00:00.000Z" }, { step: "plan.spec", at: "2026-12-16T08:01:00.000Z" }];
  let minute = 2;
  const at = () => `2026-12-16T09:${String(minute++).padStart(2, "0")}:00.000Z`;
  for (let n = 0; n < 4; n++) history.push({ step: "plan.review", at: at(), try: n + 1 }, { step: "plan.spec", at: at() });
  for (let n = 0; n < 4; n++) for (const step of ["plan.ready", "approved", "prove.implement", "prove.attack", "plan.spec"] as const) history.push({ step, at: at() });
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history }] };
  const stages = (expanded?: ReadonlySet<string>) => progressGroups(record, {}, expanded === undefined ? {} : { expanded }).filter(group => group.label !== "Ship")
    .map(group => `${group.label} ${group.status} ${group.done} of ${group.total}, folds ${group.items.filter(item => item.folded !== undefined).map(item => item.key).join(" ")}, ${group.items.filter(item => item.jump !== undefined).length} moves back`);
  assert.deepEqual(stages(), ["Plan now 1 of 5, folds fold:plan:refunds:2, 3 moves back", "Prove to-do 0 of 2, folds fold:plan:refunds:6, 3 moves back"]);
  assert.deepEqual(stages(new Set(["fold:plan:refunds:2"])), ["Plan now 1 of 5, folds fold:plan:refunds:2, 4 moves back", "Prove to-do 0 of 2, folds fold:plan:refunds:6, 3 moves back"]);
  assert.deepEqual(stages(new Set(["fold:plan:refunds:6"])), ["Plan now 1 of 5, folds fold:plan:refunds:2, 3 moves back", "Prove to-do 0 of 2, folds fold:plan:refunds:6, 4 moves back"]);
});

test("show --format mermaid draws each finished loop's tries: two tries at the reviewers and two at security testing", () => {
  const time = (hm: string) => `2026-12-17T${hm}:00.000Z`;
  const steps: [string, string, number?][] = [
    ["plan.spec", "14:00"], ["plan.review", "14:01", 1], ["plan.review", "14:02", 2], ["plan.write", "14:03"], ["plan.ready", "14:04"], ["approved", "14:05"],
    ["prove.implement", "14:06"], ["prove.attack", "14:07", 1], ["prove.repair", "14:08"], ["prove.attack", "14:09", 2], ["proved", "14:10"],
  ];
  const history = steps.map(([step, at, tries]) => ({ step, at: time(at), ...tries === undefined ? {} : { try: tries } })) as HistoryEntry[];
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "proved", tries: { review: 0, attack: 0 }, backends: [], history }] };
  const nodes = (mermaidGraph(record) ?? "").split("\n").filter(line => /^ {2}m[0-7]\{/.test(line)).map(line => line.split(/ -(?:->|\.->)/)[0]!.trim());
  assert.deepEqual(nodes, ["m2{\"✓ reviewers? · 2 tries\"}:::done", "m4{\"✓ approval?\"}:::done", "m6{\"✓ security? · 2 tries\"}:::done"]);
});

test("show --format mermaid lists moves back from several milestones in the order the history records them, each with its own time, and leaves a refused move out", () => {
  const time = (hm: string) => `2026-12-16T${hm}:00.000Z`;
  const steps = [
    ["plan.intent", "13:00"], ["plan.spec", "13:01"], ["plan.ready", "13:02"], ["approved", "13:03"], ["prove.implement", "13:04"], ["prove.attack", "13:05"],
    ["plan.spec", "14:00"], ["plan.review", "14:01"], ["plan.spec", "14:05"], ["plan.ready", "14:06"], ["approved", "14:07"], ["prove.implement", "14:08"],
    ["prove.attack", "14:09"], ["approved", "14:10"], ["prove.implement", "14:11"], ["prove.attack", "14:12"], ["plan.spec", "14:15"],
  ] as const;
  const history: HistoryEntry[] = steps.map(([step, at]) => step === "plan.review" ? { step, at: time(at), try: 1 } : { step, at: time(at) });
  const chart = (entries: HistoryEntry[]) => {
    const drawn = mermaidGraph({ version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 1, attack: 0 }, backends: [], history: entries }] });
    assert.ok(drawn?.startsWith("flowchart LR\n"), "the plan draws a chart");
    return (drawn ?? "").split("\n").filter(line => line.includes("==>"));
  };
  assert.deepEqual(chart(history), ["  m6 ==>|\"edit · ↩ 14:00\"| m1", "  m2 ==>|\"no · ↩ 14:05\"| m1", "  m6 ==>|\"edit · ↩ 14:15\"| m1"],
    "security testing, then the reviewers, then security testing again; the refused prove.attack to approved at 14:10 draws nothing");
  assert.deepEqual(chart(history.slice(9, 15)), [], "a record whose only move back is refused draws no move back");
});

test("show --format mermaid draws all five moves back from security testing to the contracts", () => {
  const history: HistoryEntry[] = [{ step: "plan.spec", at: "2026-12-15T13:00:00.000Z" }];
  for (let n = 0; n < 5; n++) {
    for (const step of ["plan.ready", "approved", "prove.implement", "prove.attack"] as const) history.push({ step, at: `2026-12-15T13:${n}${history.length % 10}:00.000Z` });
    history.push({ step: "plan.spec", at: `2026-12-15T14:0${n}:00.000Z` });
  }
  const record: ProgressRecord = { version: 1, setup: [], active: { kind: "plan", slug: "refunds" }, plans: [{ slug: "refunds", step: "plan.spec", tries: { review: 0, attack: 0 }, backends: [], history }] };
  const edges = (mermaidGraph(record) ?? "").split("\n").filter(line => line.includes("==>"));
  assert.deepEqual(edges, [0, 1, 2, 3, 4].map(n => `  m6 ==>|"edit · ↩ 14:0${n}"| m1`));
});

test("the plan that moved last is chosen by the times of the plans' last steps, and a time that doesn't read ranks below every time that does", () => {
  const entry = (at: string) => ({ step: "plan.intent" as const, at });
  const plan = (slug: string, at: string) => ({ slug, step: "plan.intent" as const, tries: { review: 0, attack: 0 }, backends: [], history: [entry(at)] });
  const record = (...plans: ReturnType<typeof plan>[]): ProgressRecord => ({ version: 1, setup: [], plans });
  assert.equal(focusPlan(record(plan("a", "2026-12-16T10:00:00.000Z"), plan("b", "2026-12-16T09:00:00.000Z")))?.slug, "a");
  assert.equal(focusPlan(record(plan("a", "2026-12-16T10:00:00.000Z"), plan("b", "2026-12-16T11:00:00+02:00")))?.slug, "a", "an offset time is read as the time it names");
  assert.equal(focusPlan(record(plan("a", "not a time"), plan("b", "2026-12-16T09:00:00.000Z")))?.slug, "b");
  assert.equal(focusPlan(record(plan("a", "not a time"), plan("b", "")))?.slug, "a", "between two times that don't read, the first plan");
  assert.equal(focusPlan(record(plan("a", "\u{10000}"), plan("b", "\uE000")))?.slug, "a", "text outside the Basic Multilingual Plane is no time, not an order of characters");
  assert.equal(focusPlan(record(plan("a", "2026-12-16T10:00:00.000Z"), plan("b", "2026-12-16T10:00:00.000Z")))?.slug, "a", "a tie keeps the first plan");
  assert.equal(timeRank("2026-12-16T10:00:00.000Z"), Date.UTC(2026, 11, 16, 10));
  assert.equal(timeRank("not a time"), Number.MIN_SAFE_INTEGER);
});
