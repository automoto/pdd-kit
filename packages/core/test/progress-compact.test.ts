import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { compactRows } from "../src/progress/compact-drawing.ts";
import { compactDrawing } from "../src/progress/compact.ts";
import { progressGraph } from "../src/progress/graph.ts";
import type { ProgressRecord } from "../src/progress/progress-record.ts";
import { progressGroups, progressNowNext, progressTitle, statusWords, type ProgressGroup, type RenderStyle, type Span } from "../src/progress/render.ts";
import { graphPanelRows, graphViewRows, panelChecklist, panelCues, panelRows, progressPanel, type PanelContent } from "../src/progress/view.ts";
import { columnsOf, fitColumns } from "../src/progress/columns.ts";
import { labelFor } from "../src/progress/compact.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { eventually } from "./support/eventually.ts";
import { temporary } from "./support/hermetic.ts";

type History = ProgressRecord["plans"][number]["history"];
const entry = (step: string, at: string, extra: { try?: number } = {}) => ({ step, at: `2026-12-15T${at}:00Z`, ...extra }) as History[number];
const reviewed: History = [
  entry("plan.intent", "13:10"), entry("plan.backend", "13:20"), entry("plan.spec", "13:30"), entry("plan.check", "13:40"),
  entry("plan.review", "13:50", { try: 1 }), entry("plan.spec", "14:02"), entry("plan.check", "14:10"), entry("plan.review", "14:20", { try: 2 }),
];
const toSecurity: History = [
  ...reviewed, entry("plan.write", "14:40"), entry("plan.intent-review", "14:50"), entry("plan.ready", "15:00"), entry("approved", "15:05"),
  entry("prove.implement", "15:30"), entry("prove.attack", "16:00", { try: 1 }), entry("prove.repair", "16:10"), entry("prove.attack", "16:20", { try: 2 }),
];
const backToContracts: History = [
  ...toSecurity, entry("prove.repair", "16:30"), entry("plan.spec", "16:40"), entry("plan.check", "16:45"), entry("plan.review", "16:50", { try: 1 }),
  entry("plan.write", "17:00"), entry("plan.intent-review", "17:05"), entry("plan.ready", "17:10"), entry("approved", "17:12"),
  entry("prove.implement", "17:30"), entry("prove.attack", "17:50", { try: 1 }),
];
const round = (n: number, at: string): History => [entry("plan.spec", at), entry("plan.check", at), entry("plan.review", at, { try: n })];
const manyMoves: History = [
  entry("plan.intent", "09:00"), ...round(1, "09:10"), ...round(2, "09:30"), ...round(3, "09:50"), ...round(4, "10:10"), ...round(5, "10:30"),
  entry("plan.write", "10:40"), entry("plan.intent-review", "10:50"), entry("plan.write", "11:00"), entry("plan.intent-review", "11:10"), entry("plan.ready", "11:20"),
  entry("plan.intent", "11:30"), ...round(1, "11:40"), entry("plan.write", "12:00"), entry("plan.intent-review", "12:10"), entry("plan.ready", "12:20"), entry("approved", "12:30"),
  entry("prove.implement", "13:00"), entry("prove.attack", "13:30", { try: 1 }), entry("proved", "13:40"), entry("ship.build", "13:50"), entry("ship.ci", "14:00"),
  ...round(1, "14:20"), entry("plan.write", "14:40"), entry("plan.intent-review", "14:45"), entry("plan.ready", "14:50"), entry("approved", "14:55"), entry("prove.implement", "15:10"),
];
type Plan = ProgressRecord["plans"][number];
const plan = (step: Plan["step"], history: History, tries: Plan["tries"], extra: Partial<Plan> = {}): Plan => ({ slug: "refunds", step, tries, backends: ["verus"], history, ...extra });
const record = (...plans: Plan[]): ProgressRecord => ({
  version: 1, setup: [{ backend: "verus", step: "setup.ready", at: "2026-12-15T13:00:00Z" }], active: { kind: "plan", slug: "refunds" }, plans,
});

/** The design's states (§5.5 and §5.7): A at 31% on the reviewers' second try, B at 81% on security testing after a move back at 16:40. */
const stateA = record(plan("plan.review", reviewed, { review: 2, attack: 0 }));
const stateB = record(plan("prove.attack", backToContracts, { review: 1, attack: 1 }));
/** Security testing blocked the run after two tries and a repair. */
const stopped = record(plan("blocked", [...toSecurity, entry("blocked", "16:35")], { review: 2, attack: 2 }, { note: "the gateway's rounding isn't in the contracts" }));
/** The plan shipped. */
const finished = record(plan("ship.done", [...backToContracts, entry("proved", "18:10"), entry("ship.build", "18:20"), entry("ship.ci", "18:30"), entry("ship.done", "18:40")], { review: 1, attack: 1 }));
/** Many moves back: four from the reviewers (one folds), one from approval to the start, and a return from Ship to the contracts. */
const many = record(plan("prove.implement", manyMoves, { review: 1, attack: 0 }));
/** Two plans: ledger shipped, refunds in focus at state A. */
const twoPlans = record({ ...finished.plans[0]!, slug: "ledger" }, stateA.plans[0]!);
const states = { stateA, stateB, stopped, finished, many, twoPlans };

const titles = { verus: "Verus" };
const plainHost = { measure: (text: string) => [...text].length, fit: (text: string, width: number) => [...text].slice(0, width).join("") };
const contentOf = (progress: ProgressRecord): PanelContent => {
  const { now, next, tone } = progressNowNext(progress, titles);
  const plans = progress.plans.length > 1 ? { plans: progress.plans.map(entry => ({ slug: entry.slug, status: entry.step === "ship.done" ? "done" as const : "now" as const })), plan: "refunds" } : {};
  return { heading: progressTitle(progress)!, now, ...tone === undefined ? {} : { nowTone: tone }, ...next === undefined ? {} : { next }, groups: progressGroups(progress, titles), ...plans };
};
const planGroups = (progress: ProgressRecord): ProgressGroup[] => progressGroups(progress, titles).filter(group => group.total !== undefined);
const keysOf = (progress: ProgressRecord) => planGroups(progress).flatMap(group => group.items).flatMap(item => item.key === undefined ? [] : [item.key]);
const text = (rows: readonly Span[][]) => rows.map(row => row.map(span => span.text).join(""));
const draw = (progress: ProgressRecord, width: number, style: RenderStyle = {}, selected?: string) =>
  text(compactRows({ groups: planGroups(progress), ...selected === undefined ? {} : { selected } }, width, style));
const colour: RenderStyle = { paint: (_tone, span) => span };
const moveAt = (progress: ProgressRecord, clock: string) => keysOf(progress).find(key => key.includes(`T${clock}`))!;

test("the compact line widens with the room: pitch 2 at 20 columns, 2 at 27, 3 at 28 and 5 at 48 (§5.7)", () => {
  assert.deepEqual(draw(stateA, 20), ["    ↩×1", "  ✓━✓━●┄○┄○┄○┄○┄○", "      reviewers", "  Plan      Prove"]);
  assert.deepEqual(draw(stateA, 27), ["    ↩×1", "  ✓━✓━●┄○┄○┄○┄○┄○", "      reviewers (now)", "  Plan      Prove"]);
  assert.deepEqual(draw(stateA, 28), ["     ↩×1", "  ✓━━✓━━●┄┄○┄┄○┄┄○┄┄○┄┄○", "        reviewers (now)", "  Plan           Prove Ship"]);
  assert.deepEqual(draw(stateA, 48), [
    "        ↩×1",
    "  ✓━━━━━✓━━━━━●┄┄┄┄┄○┄┄┄┄┄○┄┄┄┄┄○┄┄┄┄┄○┄┄┄┄┄○",
    "              reviewers (now, try 2 of 5)",
    "  Plan                          Prove       Ship",
  ]);
});

test("a stopped run and a finished one, in Unicode and in ASCII, at 36 columns (§5.7)", () => {
  assert.deepEqual(draw(stopped, 36), ["      ↩×1", "  ✓━━━✓━━━✓━━━✓━━━✓━━━✓━━━✗┄┄┄○", "                          security", "  Plan                Prove   Ship"]);
  assert.deepEqual(draw(stopped, 36, { ascii: true }), ["      <-x1", "  x===x===x===x===x===x===!---o", "                          security", "  Plan                Prove   Ship"]);
  assert.deepEqual(draw(finished, 36), ["      ↩×2", "  ✓━━━✓━━━✓━━━✓━━━✓━━━✓━━━✓━━━✓", "                              ship", "  Plan                Prove   Ship"]);
});

test("hooks count every move back into a station, and two that would touch stack one row up (§5.7)", () => {
  assert.deepEqual(draw(many, 26), ["    ↩×5", "  ↩×1", "  ✓━✓━✓━✓━✓━●┄○┄○", "            code+proof", "  Plan      Prove"]);
  assert.deepEqual(draw(many, 56), [
    "  ↩×1    ↩×5",
    "  ✓━━━━━━✓━━━━━━✓━━━━━━✓━━━━━━✓━━━━━━●┄┄┄┄┄┄○┄┄┄┄┄┄○",
    "                                     code+proof (now)",
    "  Plan                               Prove         Ship",
  ]);
});

test("without colour, square brackets go round the selected mark or hook, and nothing else moves (§5.7)", () => {
  assert.deepEqual(draw(stateB, 36, {}, "plan:refunds:2"), ["      ↩×2", "  ✓━━━✓━━[✓]━━✓━━━✓━━━✓━━━●┄┄┄○", "                          security", "  Plan                Prove   Ship"]);
  assert.deepEqual(draw(stateB, 36, {}, moveAt(stateB, "14:02")), ["     [↩×2]", "  ✓━━━✓━━━✓━━━✓━━━✓━━━✓━━━●┄┄┄○", "                          security", "  Plan                Prove   Ship"]);
  assert.deepEqual(draw(stateB, 36, { ascii: true }, "plan:refunds:6"), ["      <-x2", "  x===x===x===x===x===x==[*]--o", "                          security", "  Plan                Prove   Ship"]);
  assert.deepEqual(draw(many, 26, {}, keysOf(many).find(key => key.startsWith("fold:"))), ["   [↩×5]", "  ↩×1", "  ✓━✓━✓━✓━✓━●┄○┄○", "            code+proof", "  Plan      Prove"]);
  const coloured = compactRows({ groups: planGroups(stateB), selected: "plan:refunds:2" }, 36, colour);
  assert.deepEqual(text(coloured), ["      ↩×2", "  ✓━━━✓━━━✓━━━✓━━━✓━━━✓━━━●┄┄┄○", "                          security", "  Plan                Prove   Ship"]);
  assert.deepEqual(coloured.flat().filter(span => span.tone === "selected").map(span => span.text), ["✓"]);
});

test("the compact box in the panel leaves out the record note, at 40 columns without colour (§5.7)", () => {
  assert.deepEqual(graphViewRows(contentOf(stateA), 40, plainHost, "plan:refunds:2", "metro", 24), [
    "╭─ PDD Kit · refunds · 31% ────────────╮",
    "│ Now:  Reviewers are checking the     │",
    "│       contracts (try 2 of 5)         │",
    "│ Next: Write the plan                 │",
    "│                                      │",
    "│ ✓ Set up    done                     │",
    "│   ✓ Verus   done                     │",
    "│                                      │",
    "│       ↩×1                            │",
    "│   ✓━━━✓━━[●]┄┄○┄┄┄○┄┄┄○┄┄┄○┄┄┄○      │",
    "│           reviewers (now)            │",
    "│   Plan                Prove   Ship   │",
    "│                                      │",
    "│ ▸ ● Reviewers agree with the         │",
    "│     contracts  now, try 2 of 5       │",
    "╰─ ↑↓ choose · g checklist · Esc close ╯",
  ]);
});

test("the selected item is named in full under every drawing, at every width from 24 columns: a label that doesn't fit wraps under itself (§5.4)", () => {
  const named = (lines: readonly string[]) => {
    const at = lines.findIndex(line => /^[│|] [▸>] /.test(line));
    const below = lines.slice(at, lines.findIndex((line, index) => index > at && /^[│|] *[│|]$|^[╰+]/.test(line)));
    // The words split before their tries drop the comma between them, as the checklist's own tries line does.
    return { lines: below, text: below.map(line => line.slice(2, -1).trim()).join(" ").replace(/,/g, "").replace(/ +/g, " ") };
  };
  let checked = 0;
  for (const progress of Object.values(states)) for (const key of keysOf(progress)) for (const ascii of [false, true]) {
    const host = { ...plainHost, ...ascii ? { ascii } : {} };
    const whole = named(graphPanelRows(contentOf(progress), 200, host, key, "compact")).text;
    for (const drawing of ["compact", "metro", "flow"] as const) for (let width = 24; width <= 120; width++) {
      const lines = graphPanelRows(contentOf(progress), width, host, key, drawing);
      const shown = named(lines);
      assert.ok(shown.lines.every(line => !line.includes("…") && !line.includes("...")), `${drawing} ${width} ${key}: ${shown.lines.join(" / ")}`);
      assert.equal(shown.text, whole, `${drawing} ${width} ${key}`);
      assert.ok(lines.every(line => [...line].length <= width), `${drawing} ${width} ${key}`);
      checked++;
    }
  }
  assert.ok(checked > 10_000);
});

test("a Now line keeps its tries on one line when it wraps (§5.4)", () => {
  const nowLines = (lines: readonly string[]) => lines.slice(1, lines.findIndex(line => line.includes("Next:")));
  for (const width of [24, 26, 28, 30, 32, 36]) {
    assert.ok(nowLines(graphPanelRows(contentOf(stateA), width, plainHost, "plan:refunds:2", "compact")).some(line => line.includes("(try 2 of 5)")), `A ${width}`);
    assert.ok(nowLines(graphPanelRows(contentOf(stateB), width, plainHost, "plan:refunds:6", "compact")).some(line => line.includes("(try 1 of 10)")), `B ${width}`);
  }
  assert.deepEqual(nowLines(graphPanelRows(contentOf(stateA), 24, plainHost, "plan:refunds:2", "compact")), [
    "│ Now:  Reviewers are  │",
    "│       checking the   │",
    "│       contracts      │",
    "│       (try 2 of 5)   │",
  ]);
});

test("each state's compact line fits every width from 1 to 120, in both styles, with and without colour, for every selection", () => {
  let drawings = 0;
  for (const [name, progress] of Object.entries(states)) {
    const groups = planGroups(progress);
    for (let width = 1; width <= 120; width++) for (const ascii of [false, true]) for (const painted of [false, true]) for (const selected of [undefined, ...keysOf(progress)]) {
      const rows = text(compactRows({ groups, ...selected === undefined ? {} : { selected } }, width, { ...ascii ? { ascii } : {}, ...painted ? colour : {} }));
      for (const row of rows) assert.ok([...row].length <= width, `${name} ${width} ${ascii} ${painted} ${selected}: ${row}`);
      drawings++;
    }
  }
  assert.ok(drawings > 20000);
});

test("no two of the core's pieces on one row overlap, whatever the width, style, colour or selection", () => {
  for (const progress of Object.values(states)) {
    const stations = planGroups(progress).flatMap(group => group.items).filter(item => item.milestone !== undefined);
    const statuses = stations.map(item => item.status);
    const redone = stations.map(item => item.redone ?? 0);
    for (let width = 20; width <= 120; width++) for (const ascii of [false, true]) for (const painted of [false, true]) for (let selected = -1; selected < 8; selected++) {
      // The core's requirements: each station's words start with its status, and a selected station chooses no hook.
      const drawn = compactDrawing(statuses, redone, redone.map(String), stations.map(item => [statusWords[item.status]]), selected, stations.map((_, k) => selected < 0 && k === 1), width, ascii, painted);
      const pieces = [...drawn.hooks, ...drawn.line, ...drawn.label, ...drawn.stages].filter(piece => piece.text !== "");
      for (const one of pieces) for (const other of pieces) {
        if (one === other || one.row !== other.row) continue;
        assert.ok(one.col + [...one.text].length <= other.col || other.col + [...other.text].length <= one.col, `${width}: ${JSON.stringify(one)} ${JSON.stringify(other)}`);
      }
    }
  }
});

test("the panel shows the chosen drawing when its whole box fits, else compact, else the checklist below 24 columns (§5.7)", () => {
  const shown = (progress: ProgressRecord, width: number, rows: number, drawing: "metro" | "flow" = "metro") => {
    const lines = graphViewRows(contentOf(progress), width, plainHost, "plan:refunds:2", drawing, rows);
    if (lines.some(line => line.includes("Recorded by pdd-kit"))) return lines.some(line => line.includes("━") || line.includes("┄")) ? drawing : "checklist";
    return "compact";
  };
  for (const width of [24, 30, 40, 60]) assert.equal(shown(stateA, width, 24), "compact", `${width}`);
  assert.equal(shown(stateA, 24, 60), "compact");
  for (const width of [30, 40, 60]) assert.equal(shown(stateA, width, 60), "metro", `${width}`);
  for (const width of [24, 30, 40, 60]) assert.equal(shown(stateA, width, 60, "flow"), "flow", `${width}`);
  assert.equal(shown(stateA, 23, 60), "checklist");
  assert.equal(shown(stateA, 100, 18), "compact");
  assert.equal(shown(stateA, 100, 30), "metro");
});

test("the measured compact boxes: 20 and 19 rows at 24 and 30 columns in state A, 19 and 17 in state B, and at most 21 in every run measured", () => {
  const rowsOf = (progress: ProgressRecord, width: number, selected?: string) => graphPanelRows(contentOf(progress), width, plainHost, selected, "compact").length;
  assert.deepEqual([24, 30, 40, 60].map(width => rowsOf(stateA, width, "plan:refunds:2")), [20, 19, 16, 14]);
  assert.deepEqual([24, 30, 40, 60].map(width => rowsOf(stateB, width, moveAt(stateB, "16:40"))), [19, 17, 14, 14]);
  for (const progress of Object.values(states)) for (let width = 24; width <= 120; width++) for (const selected of [undefined, ...keysOf(progress)]) {
    assert.ok(rowsOf(progress, width, selected) <= 21, `${width} ${selected}`);
  }
});

test("the selection never switches the drawing: the fit test reads the tallest box any selection gives", () => {
  const content = contentOf(stateA);
  for (const width of [40, 60, 80, 100, 120]) for (let rows = 10; rows <= 60; rows++) {
    const kinds = panelChecklist(content).flatMap(row => row.open === undefined ? [] : [row.open.key]).map(key => graphViewRows(content, width, plainHost, key, "metro", rows).some(line => line.includes("Recorded by pdd-kit")));
    assert.equal(new Set(kinds).size, 1, `${width}×${rows}`);
  }
});

test("--drawing compact forces the compact line, and the printed compact graph keeps the record note", () => {
  const forced = graphViewRows(contentOf(stateA), 120, plainHost, undefined, "compact", 60);
  assert.ok(forced.some(line => line.includes("✓━━━━━━━━━━━✓━━━━━━━━━━━●")));
  assert.ok(!forced.some(line => line.includes("Recorded by pdd-kit")));
  const printed = progressGraph(stateA, titles, { width: 40, drawing: "compact" });
  assert.ok(printed.includes("  ✓━━━✓━━━●┄┄┄○┄┄┄○┄┄┄○┄┄┄○┄┄┄○"));
  assert.ok(printed.some(line => line.includes("Recorded by pdd-kit")));
});

test("a narrow box keeps the percentage in its title and the view switch in its bottom edge", () => {
  const content = contentOf(stateA);
  for (const lines of [graphViewRows(content, 24, plainHost, "plan:refunds:2", "metro", 24), panelRows(content, 24, plainHost, "plan:refunds:2", ["↑↓ choose", "Enter open", "g graph", "Esc close"])]) {
    assert.match(lines[0]!, /31%/);
    assert.match(lines.at(-1)!, /g (checklist|graph) · Esc/);
    for (const line of lines) assert.ok([...line].length <= 24, line);
  }
  assert.equal(graphViewRows(content, 24, plainHost, "plan:refunds:2", "metro", 24)[0], "╭─ refunds · 31% ──────╮");
  assert.equal(graphViewRows(content, 24, plainHost, "plan:refunds:2", "metro", 24).at(-1), "╰─ g checklist · Esc ──╯");
});

// Review round 1's findings, each a regression through the real panel or the compact line's adapter.

const asciiHost = { ...plainHost, ascii: true };
const clocksOf = (progress: ProgressRecord) => planGroups(progress).flatMap(group => group.items).flatMap(item => item.jump === undefined ? [] : [item.jump.at.slice(11, 16)]);
/** The panel's rows from its first row to its bottom edge, joined: the panel as text. */
const shownText = (lines: readonly string[]) => lines.join("\n");

test("the switch rule measures the drawing in the style it is drawn in: a full drawing shows every move's time whole (§5.7)", () => {
  for (const [name, progress] of Object.entries({ stateA, stateB })) for (const host of [plainHost, asciiHost]) for (const chosen of ["metro", "flow"] as const) {
    const content = contentOf(progress);
    for (let width = 24; width <= 80; width++) for (const rows of [24, 40, 60, 80]) {
      const shown = graphViewRows(content, width, host, undefined, chosen, rows);
      if (shown.join("\n") !== graphPanelRows(content, width, host, undefined, chosen).join("\n")) continue;
      for (const clock of clocksOf(progress)) assert.ok(shownText(shown).includes(clock), `${name} ${chosen} ${host === asciiHost ? "ascii" : "unicode"} ${width}×${rows}: ${clock}\n${shownText(shown)}`);
      assert.ok(!shownText(shown).includes("…"), `${name} ${chosen} ${width}×${rows}`);
    }
  }
  // The case review round 1 found: in ASCII the metro map's stub cuts "14:02" at 30 columns, so the compact line shows.
  assert.deepEqual(graphViewRows(contentOf(stateA), 30, asciiHost, undefined, "metro", 60), graphPanelRows(contentOf(stateA), 30, asciiHost, undefined, "compact"));
  assert.deepEqual(graphViewRows(contentOf(stateA), 30, plainHost, undefined, "metro", 60), graphPanelRows(contentOf(stateA), 30, plainHost, undefined, "metro"));
});

test("a height that isn't a whole number draws what was asked for: compact when forced, else the chosen drawing", () => {
  for (const rows of [Number.NaN, 24.5, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(graphViewRows(contentOf(stateA), 40, plainHost, "plan:refunds:2", "compact", rows), graphPanelRows(contentOf(stateA), 40, plainHost, "plan:refunds:2", "compact"));
    assert.deepEqual(graphViewRows(contentOf(stateA), 40, plainHost, "plan:refunds:2", "metro", rows), graphPanelRows(contentOf(stateA), 40, plainHost, "plan:refunds:2", "metro"));
  }
});

test("a selected answered question, a selected setup row and a stopped step's chat link are named in full from 24 columns (§5.4)", () => {
  const question = "Should duplicate refunds retry after an interrupted request?";
  const withDecision = { ...contentOf(stateA), decisions: [{ title: question, text: "Yes." }] };
  const key = panelChecklist(withDecision).flatMap(row => row.open?.kind === "decision" ? [row.open.key] : [])[0]!;
  const words = (lines: readonly string[]) => lines.map(line => line.slice(2, -2).trim()).join(" ").replace(/ +/g, " ");
  for (const host of [plainHost, asciiHost]) for (let width = 24; width <= 80; width++) {
    const lines = graphPanelRows(withDecision, width, host, key, "compact");
    assert.ok(words(lines).includes(`${host === asciiHost ? ">" : "▸"} ${question}`), `${width}\n${lines.join("\n")}`);
    assert.ok(lines.every(line => [...line].length <= width), `${width}`);
  }
  const lemma = { ...stateA, setup: [{ backend: "lemmascript", step: "setup.ready" as const, at: "2026-12-15T13:00:00Z" }] };
  const lemmaContent = { ...contentOf(lemma), groups: progressGroups(lemma, { lemmascript: "Lean / LemmaScript" }) };
  const setupKey = panelChecklist(lemmaContent).flatMap(row => row.open?.key.startsWith("setup:") ? [row.open.key] : [])[0]!;
  assert.ok(words(graphPanelRows(lemmaContent, 24, plainHost, setupKey, "compact")).includes("Lean / LemmaScript"));
  const chat = { marker: "pk0a1b2c3d", at: "2026-12-15T16:20:00Z", sessions: [{ agent: "atomic" as const, session: "s1" }] };
  const linked = record(plan("blocked", [...toSecurity.slice(0, -1), { ...toSecurity.at(-1)!, chat }, entry("blocked", "16:35")], { review: 2, attack: 2 }));
  for (let width = 24; width <= 40; width++) {
    const lines = graphPanelRows(contentOf(linked), width, asciiHost, "plan:refunds:6", "compact");
    const named = lines.slice(lines.findIndex(line => line.startsWith("| > ")), -1);
    assert.ok(named.every(line => !line.includes("...")), `${width}\n${named.join("\n")}`);
    assert.match(words(named), /stopped/);
    assert.match(words(named), /chat/);
  }
});

test("the compact box keeps the record note when it draws no line, as a record with only setup does", () => {
  const setupOnly: ProgressRecord = { version: 1, setup: [{ backend: "verus", step: "setup.ready", at: "2026-12-15T13:00:00Z" }], plans: [] };
  assert.ok(graphPanelRows(contentOf(setupOnly), 40, plainHost, undefined, "compact").some(line => line.includes("Recorded by pdd-kit")));
});

test("a selected '+N earlier' fold whose moves went back to two steps brackets both hooks", () => {
  const steps = ["plan.intent", "plan.spec", "plan.check", "plan.review", "plan.intent", "plan.spec", "plan.check", "plan.review", ...Array.from({ length: 4 }, () => ["plan.spec", "plan.check", "plan.review"]).flat()];
  const folding = record(plan("plan.review", steps.map((step, index) => entry(step, `1${Math.floor(index / 6)}:${String((index % 6) * 10).padStart(2, "0")}`, step === "plan.review" ? { try: 1 } : {})), { review: 5, attack: 0 }));
  const fold = keysOf(folding).find(key => key.startsWith("fold:"))!;
  const lines = draw(folding, 44, {}, fold);
  assert.ok(lines.some(line => line.includes("[↩×1]")) && lines.some(line => line.includes("[↩×4]")), lines.join("\n"));
});

test("the label names the run's station with its redos and repairs, in the checklist's words", () => {
  const redoing = record(plan("plan.spec", [entry("plan.intent", "13:10"), entry("plan.spec", "13:30"), entry("plan.check", "13:40"), entry("plan.review", "13:50", { try: 1 }), entry("plan.spec", "14:02")], { review: 1, attack: 0 }));
  assert.ok(draw(redoing, 60).some(line => line.includes("contracts (now, redone ×1)")), draw(redoing, 60).join("\n"));
  assert.ok(draw(stopped, 120).some(line => line.includes("security (stopped, 1 repair)")), draw(stopped, 120).join("\n"));
  const groups = planGroups(stateA).map(group => ({ ...group, items: group.items.map(item => item.milestone === 2 ? { ...item, redone: 0, repairs: 0 } : item) }));
  assert.ok(!text(compactRows({ groups }, 80, {})).join("\n").includes("×0"));
});

test("the compact line paints each part in its tone: done, now, to do, stopped, the dim line ahead and the bold label", () => {
  const toned = (progress: ProgressRecord) => compactRows({ groups: planGroups(progress) }, 40, colour).flat().filter(span => span.text.trim() !== "");
  const tonesOf = (progress: ProgressRecord, text: string) => toned(progress).filter(span => span.text.includes(text)).map(span => span.tone);
  assert.deepEqual(tonesOf(stateA, "✓"), ["done", "done"]);
  assert.deepEqual(tonesOf(stateA, "●"), ["now"]);
  assert.ok(tonesOf(stateA, "○").every(tone => tone === "to-do") && tonesOf(stateA, "○").length === 5);
  assert.ok(tonesOf(stateA, "┄").every(tone => tone === "muted"));
  assert.ok(tonesOf(stateA, "━").every(tone => tone === "done"));
  assert.deepEqual(tonesOf(stateA, "reviewers"), ["strong"]);
  assert.deepEqual(tonesOf(stateA, "Plan"), ["strong"]);
  assert.deepEqual(tonesOf(stopped, "✗"), ["stopped"]);
});

test("the compact line draws nothing for stations out of milestone order", () => {
  const groups = planGroups(stateA);
  const swapped = groups.map((group, index) => index === 0 ? { ...group, items: [group.items[1]!, group.items[0]!, ...group.items.slice(2)] } : group);
  assert.deepEqual(compactRows({ groups: swapped }, 40, {}), []);
});

test("on a narrow box the title keeps the percentage and the bottom edge keeps g, then Esc", () => {
  const long = { ...contentOf(stateA), heading: "a-plan-with-a-very-long-name · 31%" };
  const top = graphPanelRows(long, 24, plainHost, undefined, "compact")[0]!;
  assert.match(top, /31%/);
  assert.doesNotMatch(top, /very-long-name/);
  const bottom = (width: number) => panelRows(contentOf(stateA), width, plainHost, undefined, panelCues.graph).at(-1)!;
  assert.match(bottom(24), /g checklist · Esc ─/);
  assert.match(bottom(16), /Esc/);
  assert.doesNotMatch(bottom(16), /g checklist/);
});

test("a step redone 100 times gets the checklist, which names the count; 99 still draws the compact line", () => {
  const loops = (count: number): History => [entry("plan.intent", "09:00"), ...Array.from({ length: count + 1 }, (_, index) => round(1, `1${Math.floor(index / 60) % 10}:${String(index % 60).padStart(2, "0")}`)).flat()];
  const hundred = contentOf(record(plan("plan.review", loops(100), { review: 1, attack: 0 })));
  const shown = graphViewRows(hundred, 40, plainHost, undefined, "metro", 24);
  assert.ok(shown.some(line => line.includes("redone ×100")) && !shown.some(line => line.includes("━")), shown.join("\n"));
  const ninetyNine = contentOf(record(plan("plan.review", loops(99), { review: 1, attack: 0 })));
  assert.ok(graphViewRows(ninetyNine, 40, plainHost, undefined, "metro", 24).some(line => line.includes("↩×99")));
});

test("the words of a step are cleaned of control and wide characters before the compact line draws them", () => {
  const groups = planGroups(stateA).map(group => ({ ...group, items: group.items.map(item => item.milestone === 2 ? { ...item, tries: "界\u001b[31mhi\n" } : item) }));
  const lines = text(compactRows({ groups }, 60, {}));
  assert.ok(lines.every(line => !/[\u0000-\u001f\u007f]/.test(line) && !line.includes("界")), lines.join("\n"));
  assert.ok(lines.some(line => line.includes("reviewers (now, ?[31mhi)")), lines.join("\n"));
});

test("one item shows the selection: a station's key that a move back shares selects the station alone", () => {
  const groups = planGroups(stateA).map(group => ({ ...group, items: group.items.map(item => item.jump !== undefined ? { ...item, key: "plan:refunds:2" } : item) }));
  const lines = text(compactRows({ groups, selected: "plan:refunds:2" }, 40, {}));
  assert.equal(lines.join("\n").split("[").length - 1, 1, lines.join("\n"));
  assert.ok(lines.some(line => line.includes("[●]")) && !lines.some(line => line.includes("[↩")), lines.join("\n"));
});

test("show --drawing compact prints the plan's stages as the checklist lists them when a step was redone more than 99 times", () => {
  const loops: History = [entry("plan.intent", "09:00"), ...Array.from({ length: 101 }, (_, index) => round(1, `1${Math.floor(index / 60) % 10}:${String(index % 60).padStart(2, "0")}`)).flat()];
  const lines = progressGraph(record(plan("plan.review", loops, { review: 1, attack: 0 })), titles, { width: 60, drawing: "compact" });
  assert.ok(lines.some(line => line.includes("redone ×100")) && !lines.some(line => line.includes("↩×")), lines.join("\n"));
});

// Review round 2's findings, through the real panel where they show.

/** A real panel on a project holding `progress` and its plan's answered questions, at the given rows, once it has loaded. */
async function realPanel(progress: ProgressRecord, options: { decisions?: string; drawing?: "metro" | "flow" | "compact"; ascii?: boolean; rows?: () => number }) {
  const project = temporary("pdd-compact-");
  mkdirSync(join(project, ".pdd-kit", "state"), { recursive: true });
  writeFileSync(join(project, ".pdd-kit", "state", "progress.json"), JSON.stringify(progress));
  if (options.decisions !== undefined) {
    mkdirSync(join(project, "plans"), { recursive: true });
    writeFileSync(join(project, "plans", "refunds.md"), `Status: draft\n\n## Decisions\n\n${options.decisions}`);
  }
  let loaded: () => void = () => {};
  const ready = new Promise<void>(done => void (loaded = done));
  const panel = progressPanel(project, { measure: columnsOf, fit: fitColumns, close() {}, isClose: () => false, requestRender: () => loaded(), rows: options.rows ?? (() => 24), view: "graph", drawing: options.drawing ?? "metro", ascii: options.ascii === true });
  await ready;
  return panel;
}

test("a selected question with a long unbroken word is named in full at 24×24, in both styles (§5.4)", async t => {
  for (const ascii of [false, true]) {
    const panel = await realPanel(stateA, { decisions: "- **Can verifyThisVeryLongUnbrokenIdentifier pass?** **Answer:** Yes.\n", ascii });
    try {
      // The answered questions load after the record, and come last, so j reaches the question once they have loaded.
      await eventually(() => {
        panel.handleInput("j");
        return panel.render(24).some(line => /^[│|] [▸>] Can/.test(line));
      }, t);
      const lines = panel.render(24);
      const at = lines.findIndex(line => /^[│|] [▸>] Can/.test(line));
      const named = lines.slice(at, -1).map(line => line.slice(2, -2).trim()).join("");
      assert.ok(at >= 0 && named.includes("verifyThisVeryLongUnbrokenIdentifier") && named.endsWith("pass?"), lines.join("\n"));
      assert.ok(lines.every(line => columnsOf(line) <= 24) && !lines.slice(at).some(line => line.includes("…") || line.includes("...")), lines.join("\n"));
    } finally {
      panel.dispose();
    }
  }
  const groups = planGroups(stateA).map(group => ({ ...group, items: group.items.map(item => item.milestone === 2 ? { ...item, tries: "try 9007199254740991 of 5" } : item) }));
  const lines = graphPanelRows({ ...contentOf(stateA), groups: [...contentOf(stateA).groups.filter(group => group.total === undefined), ...groups] }, 24, plainHost, "plan:refunds:2", "compact");
  assert.ok(lines.map(line => line.slice(2, -2).trim()).join("").includes("try 9007199254740991 of 5"), lines.join("\n"));
});

test("a width or height that isn't a whole number draws the requested drawing in the real panel: metro, flow, or the forced compact line", async () => {
  const shows = (lines: readonly string[], drawing: string) => drawing === "compact"
    ? lines.some(line => line.includes("↩×1")) && !lines.some(line => line.includes("Recorded by pdd-kit"))
    : lines.some(line => line.includes("14:02")) && lines.some(line => line.includes("Recorded by pdd-kit")) && !lines.some(line => line.includes("↩×1"));
  for (const drawing of ["metro", "flow", "compact"] as const) {
    let rows = 60;
    const panel = await realPanel(stateA, { drawing, rows: () => rows });
    try {
      for (const width of [40.5, Number.NaN, Number.POSITIVE_INFINITY]) assert.ok(shows(panel.render(width), drawing), `${drawing} ${width}\n${panel.render(width).join("\n")}`);
      for (const height of [Number.NaN, 2.5, Number.POSITIVE_INFINITY]) {
        rows = height;
        assert.ok(shows(panel.render(60), drawing), `${drawing} rows ${height}\n${panel.render(60).join("\n")}`);
      }
    } finally {
      panel.dispose();
    }
  }
});

test("a key a move back shares with a later station selects the move, on the line and in the row below alike", () => {
  const groups = planGroups(stateA).map(group => ({ ...group, items: group.items.map(item => item.jump !== undefined ? { ...item, key: "plan:refunds:6" } : item) }));
  const content = { ...contentOf(stateA), groups: [...contentOf(stateA).groups.filter(group => group.total === undefined), ...groups] };
  const lines = graphPanelRows(content, 40, plainHost, "plan:refunds:6", "compact");
  assert.ok(lines.some(line => line.includes("[↩×1]")) && !lines.some(line => line.includes("[○]")), lines.join("\n"));
  assert.ok(lines.some(line => line.includes("▸ ↩ back to the contracts")), lines.join("\n"));
});

test("review round 2's three checks: an ASCII hook selection keeps its brackets, intent keeps its own, and words that fit exactly stay", async () => {
  // Through the real panel without colour: select the item the row below names, then read the line.
  const selecting = async (ascii: boolean, width: number, named: RegExp) => {
    const panel = await realPanel(stateA, { ascii });
    try {
      for (let n = 0; n < 40; n++) panel.handleInput("k");
      for (let n = 0; n < 40 && !panel.render(width).some(line => named.test(line)); n++) panel.handleInput("j");
      const lines = panel.render(width);
      assert.ok(lines.some(line => named.test(line)), lines.join("\n"));
      return lines;
    } finally {
      panel.dispose();
    }
  };
  const hook = await selecting(true, 40, /^\| > <- back to the contracts +14:02/);
  assert.ok(hook.some(line => line.includes("[<-x1]")), hook.join("\n"));
  const intent = await selecting(true, 24, /^\| > \[x\] What it should/);
  assert.ok(intent.some(line => line.includes("[x]x=*")), intent.join("\n"));
  const unicode = await selecting(false, 24, /^│ ▸ ✓ What it should/);
  assert.ok(unicode.some(line => line.includes("[✓]✓━●")), unicode.join("\n"));
  assert.equal(labelFor("intent", ["now"], 12, false).tail, " (now)");
});
