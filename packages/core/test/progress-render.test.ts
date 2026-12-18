import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { applyClaim, emptyRecord, progressFile, type ProgressRecord } from "../src/progress/progress-record.ts";
import { progressBar, progressChecklist, progressGroups, progressLine, progressNowNext, progressPercent, progressTitle, terminalStyle, type Tone } from "../src/progress/render.ts";
import { columnsOf } from "../src/progress/watch.ts";
import { panelRows, progressDisplay, progressViewAt } from "../src/progress/view.ts";
import { eventually } from "./support/eventually.ts";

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
