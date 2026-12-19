import "./support/setup.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { ts } from "ts-morph";

import { metroInput, metroRows } from "../src/progress/metro.ts";
import { layoutCandidate, mapTexts, metroCompose, metroLayout, metroMap, noStation, textCommand, type MapStation } from "../src/progress/metro-map.ts";
import { columnsOf } from "../src/progress/columns.ts";
import { parseRecord } from "../src/progress/progress-record.ts";
import type { ProgressRecord } from "../src/progress/progress-record.ts";
import { milestoneShortNames, progressGroups, type ProgressGroup, type RenderStyle, type Span } from "../src/progress/render.ts";

const entry = (step: string, at: string, extra: { try?: number } = {}) => ({ step, at, ...extra }) as ProgressRecord["plans"][number]["history"][number];
const reviewed = [
  entry("plan.intent", "2026-12-15T13:10:00Z"), entry("plan.backend", "2026-12-15T13:20:00Z"), entry("plan.spec", "2026-12-15T13:30:00Z"),
  entry("plan.check", "2026-12-15T13:40:00Z"), entry("plan.review", "2026-12-15T13:50:00Z", { try: 1 }), entry("plan.spec", "2026-12-15T14:02:00Z"),
  entry("plan.check", "2026-12-15T14:10:00Z"), entry("plan.review", "2026-12-15T14:20:00Z", { try: 2 }),
];
const proving = [
  entry("plan.write", "2026-12-15T14:40:00Z"), entry("plan.intent-review", "2026-12-15T14:50:00Z"), entry("plan.ready", "2026-12-15T15:00:00Z"),
  entry("approved", "2026-12-15T15:05:00Z"), entry("prove.implement", "2026-12-15T15:30:00Z"), entry("prove.attack", "2026-12-15T16:00:00Z", { try: 1 }),
  entry("prove.repair", "2026-12-15T16:10:00Z"), entry("prove.attack", "2026-12-15T16:20:00Z", { try: 2 }), entry("prove.repair", "2026-12-15T16:30:00Z"),
  entry("plan.spec", "2026-12-15T16:40:00Z"), entry("plan.check", "2026-12-15T16:45:00Z"), entry("plan.review", "2026-12-15T16:50:00Z", { try: 1 }),
  entry("plan.write", "2026-12-15T17:00:00Z"), entry("plan.intent-review", "2026-12-15T17:05:00Z"), entry("plan.ready", "2026-12-15T17:10:00Z"),
  entry("approved", "2026-12-15T17:12:00Z"), entry("prove.implement", "2026-12-15T17:30:00Z"), entry("prove.attack", "2026-12-15T17:50:00Z", { try: 1 }),
];
const record = (step: "plan.review" | "prove.attack", history: ProgressRecord["plans"][number]["history"], tries: { review: number; attack: number }): ProgressRecord => ({
  version: 1, setup: [{ backend: "verus", step: "setup.ready", at: "2026-12-15T13:00:00Z" }], active: { kind: "plan", slug: "refunds" },
  plans: [{ slug: "refunds", step, tries, backends: ["verus"], history }],
});

/** State A of the design, at 31%: the reviewers sent the contracts back at 14:02 and are on try 2 of 5. */
const stateA = record("plan.review", reviewed, { review: 2, attack: 0 });
/** State B of the design, at 81%: security testing sent the run back to the contracts at 16:40, and it is on security try 1 of 10. */
const stateB = record("prove.attack", [...reviewed, ...proving], { review: 1, attack: 1 });

const planGroups = (progress: ProgressRecord): ProgressGroup[] => progressGroups(progress).filter(group => group.total !== undefined);
const keyed = (groups: readonly ProgressGroup[]) => groups.flatMap(group => group.items).filter(item => item.key !== undefined);
const securityJump = keyed(planGroups(stateB)).find(item => item.jump?.from === 6)!.key!;
const text = (rows: readonly Span[][]) => rows.map(row => row.map(span => span.text).join(""));
const draw = (progress: ProgressRecord, selected: string | undefined, width: number, style: RenderStyle = {}) =>
  text(metroRows({ groups: planGroups(progress), ...selected === undefined ? {} : { selected } }, width, style));
const selectedSpans = (rows: readonly Span[][]) => rows.flatMap((row, line) => {
  let x = 0;
  return row.flatMap(span => {
    const at = x;
    x += [...span.text].length;
    return span.tone === "selected" ? [{ line, x: at, text: span.text }] : [];
  });
});

// The drawings below fill a panel at 104, 84, 64 and 44 terminal columns. The panel's box takes 4 of them.

test("at a 104-column terminal the map holds all eight stations on one row", () => {
  assert.deepEqual(draw(stateA, "plan:refunds:2", 100), [
    "  ● Plan  2 of 5 done                                         ○ Prove  0 of 2 done    ○ Ship",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━●┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○",
    "  intent      contracts   reviewers   plan        approval    code+proof  security    ship",
    "              redone ×1   ⟲ 2 of 5                                        ⟲ up to 10",
    "                                                                          may stop",
  ]);
});

test("a jump back across one row is a side track, the most recent nearest the line, and each track runs down to its stations", () => {
  assert.deepEqual(draw(stateB, securityJump, 100), [
    "  ✓ Plan  5 of 5 done                                         ● Prove  1 of 2 done    ○ Ship",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "              ┣━━━━━━━━━━━╋━━━━━━━━━━━━━ ↩ 16:40 ━━━━━━━━━━━━━━━━━━━━━━━━━┓",
    "              ▼           ┃                                               ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━●┄┄┄┄┄┄┄┄┄┄┄○",
    "  intent      contracts   reviewers   plan        approval    code+proof  security    ship",
    "              redone ×2                                                   ⟲ 1 of 10",
    "                                                                          may stop",
  ]);
});

test("at 84 columns the line turns down at the right edge and the next row runs right to left", () => {
  assert.deepEqual(draw(stateA, "plan:refunds:2", 80), [
    "  ● Plan  2 of 5 done                                         ○ Prove",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━●┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄╮",
    "  intent      contracts   reviewers   plan        approval    code+proof ┊",
    "              redone ×1   ⟲ 2 of 5                                       ┊",
    "                                                                         ┊",
    "                                                  ○ Ship  0 of 1 done    ┊",
    "                                                  ○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄╯",
    "                                                  ship        security",
    "                                                              ⟲ up to 10",
    "                                                              may stop",
  ]);
});

test("a jump back between rows is a stub above the station it left, naming where it went", () => {
  assert.deepEqual(draw(stateB, securityJump, 80), [
    "  ✓ Plan  5 of 5 done",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━┓",
    "  intent      contracts   reviewers   plan        approval    ┃",
    "              redone ×2                                       ┃",
    "                                                              ┃",
    "                          ○ Ship  0 of 1 done     ● Prove     ┃",
    "                                      ↩ to contracts · 16:40  ┃",
    "                                      ┃                       ┃",
    "                          ○◀┄┄┄┄┄┄┄┄┄┄●◀━━━━━━━━━━✓◀━━━━━━━━━━┛",
    "                          ship        security    code+proof",
    "                                      ⟲ 1 of 10",
    "                                      may stop",
  ]);
});

test("at 64 columns each row holds four stations", () => {
  assert.deepEqual(draw(stateA, "plan:refunds:2", 60), [
    "  ● Plan  2 of 5 done",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━●┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄╮",
    "  intent      contracts   reviewers   plan     ┊",
    "              redone ×1   ⟲ 2 of 5             ┊",
    "                                               ┊",
    "  ○ Ship  0 of 1 done     ○ Prove              ┊",
    "  ○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄╯",
    "  ship        security    code+proof  approval",
    "              ⟲ up to 10",
    "              may stop",
  ]);
  assert.deepEqual(draw(stateB, securityJump, 60), [
    "  ✓ Plan  5 of 5 done",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━┓",
    "  intent      contracts   reviewers   plan     ┃",
    "              redone ×2                        ┃",
    "                                               ┃",
    "  ○ Ship  0 of 1 done     ● Prove              ┃",
    "              ↩ to contracts · 16:40           ┃",
    "              ┃                                ┃",
    "  ○◀┄┄┄┄┄┄┄┄┄┄●◀━━━━━━━━━━✓◀━━━━━━━━━━✓◀━━━━━━━┛",
    "  ship        security    code+proof  approval",
    "              ⟲ 1 of 10",
    "              may stop",
  ]);
});

test("at 44 columns each row holds three stations, and the third row turns at the left edge", () => {
  assert.deepEqual(draw(stateA, "plan:refunds:2", 40), [
    "  ● Plan  2 of 5 done",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━●┄┄┄┄┄┄┄┄┄┄╮",
    "  intent      contracts   reviewers  ┊",
    "              redone ×1   ⟲ 2 of 5   ┊",
    "                                     ┊",
    "  ○ Prove  0 of 2 done               ┊",
    "╭┄○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄╯",
    "┊ code+proof  approval    plan",
    "┊",
    "┊             ○ Ship  0 of 1 done",
    "╰▶○┄┄┄┄┄┄┄┄┄┄┄○",
    "  security    ship",
    "  ⟲ up to 10",
    "  may stop",
  ]);
  assert.deepEqual(draw(stateB, securityJump, 40), [
    "  ✓ Plan  5 of 5 done",
    "              ┏━ ↩ 14:02 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━┓",
    "  intent      contracts   reviewers ┃",
    "              redone ×2             ┃",
    "                                    ┃",
    "  ● Prove  1 of 2 done              ┃",
    "┏━✓◀━━━━━━━━━━✓◀━━━━━━━━━━✓◀━━━━━━━━┛",
    "┃ code+proof  approval    plan",
    "┃",
    "┃             ○ Ship  0 of 1 done",
    "┃ ↩ to contracts · 16:40",
    "┃ ┃",
    "┗▶●┄┄┄┄┄┄┄┄┄┄┄○",
    "  security    ship",
    "  ⟲ 1 of 10",
    "  may stop",
  ]);
});

test("in ASCII only the symbols change, and a running loop says its try in words", () => {
  assert.deepEqual(draw(stateB, securityJump, 60, { ascii: true }), [
    "  [x] Plan  5 of 5 done",
    "              += <-14:02 =+",
    "              v           |",
    "  x===========x===========x===========x========+",
    "  intent      contracts   reviewers   plan     |",
    "              redone x2                        |",
    "                                               |",
    "  [ ] Ship  0 of 1 done   [>] Prove            |",
    "              <- to contracts - 16:40          |",
    "              |                                |",
    "  o<----------*<==========x<==========x<=======+",
    "  ship        security    code+proof  approval",
    "              try 1 of 10",
    "              may stop",
  ]);
  assert.deepEqual(draw(stateA, "plan:refunds:2", 40, { ascii: true }), [
    "  [>] Plan  2 of 5 done",
    "              += <-14:02 =+",
    "              v           |",
    "  x===========x===========*----------+",
    "  intent      contracts   reviewers  :",
    "              redone x1   try 2 of 5 :",
    "                                     :",
    "  [ ] Prove  0 of 2 done             :",
    "+-o<----------o<----------o<---------+",
    ": code+proof  approval    plan",
    ":",
    ":             [ ] Ship  0 of 1 done",
    "+>o-----------o",
    "  security    ship",
    "  up to 10",
    "  may stop",
  ]);
});

/** A plan whose reviewers sent the contracts back four times: the oldest move back folds into "+1 earlier". */
const folding = (() => {
  const history = [entry("plan.intent", "2026-12-15T13:10:00Z"), entry("plan.backend", "2026-12-15T13:20:00Z")];
  for (let round = 1; round <= 5; round++) {
    history.push(entry("plan.spec", `2026-12-15T1${3 + round}:00:00Z`), entry("plan.check", `2026-12-15T1${3 + round}:10:00Z`), entry("plan.review", `2026-12-15T1${3 + round}:20:00Z`, { try: round }));
  }
  return record("plan.review", history, { review: 5, attack: 0 });
})();

test("a station's oldest moves back fold into one selectable \"+N earlier\" above its side tracks", () => {
  const fold = keyed(planGroups(folding)).find(item => item.folded !== undefined)!.key!;
  assert.deepEqual(draw(folding, fold, 100).slice(0, 8), [
    "  ● Plan  2 of 5 done                                         ○ Prove  0 of 2 done    ○ Ship",
    "                          +1 earlier",
    "              ┏━ ↩ 16:00 ━┓",
    "              ▼           ┃",
    "              ┣━ ↩ 17:00 ━┫",
    "              ▼           ┃",
    "              ┣━ ↩ 18:00 ━┫",
    "              ▼           ┃",
  ]);
  assert.deepEqual(selectedSpans(metroRows({ groups: planGroups(folding), selected: fold }, 100, {})), [{ line: 1, x: 26, text: "+1 earlier" }]);
});

const states = [stateA, stateB, folding];
const styles: RenderStyle[] = [{}, { ascii: true }];

test("every line of the map fits its width, at every width from 1 to 120, in Unicode and ASCII", () => {
  for (const progress of states) {
    for (const style of styles) {
      for (let width = 1; width <= 120; width++) {
        for (const line of draw(progress, undefined, width, style)) assert.ok([...line].length <= width, `${[...line].length} > ${width}: ${line}`);
      }
    }
  }
});

test("each selectable item is drawn exactly once, and only the selected one has the selected tone", () => {
  for (const progress of states) {
    const groups = planGroups(progress);
    for (const style of styles) {
      for (let width = 1; width <= 120; width++) {
        assert.deepEqual(selectedSpans(metroRows({ groups }, width, style)), []);
        for (const item of keyed(groups)) {
          const shown = selectedSpans(metroRows({ groups, selected: item.key! }, width, style));
          assert.equal(shown.length, 1, `${item.key} at ${width}`);
          if (item.milestone !== undefined && width >= 15) assert.equal(shown[0]!.text, milestoneShortNames[item.milestone]);
        }
      }
    }
  }
});

test("reading the rows in snake order names the stations in milestone order, each once", () => {
  const names = new Set<string>(milestoneShortNames);
  for (const progress of states) {
    for (const style of styles) {
      for (let width = 15; width <= 120; width++) {
        const lines = draw(progress, undefined, width, style);
        const read: string[] = [];
        lines.forEach((line, index) => {
          const words = line.replace(/^[┃┊|:]|[┃┊|:]$/g, "").trim().split(/\s{2,}/);
          if (words.length === 0 || !words.every(word => names.has(word))) return;
          const leftward = /[◀<]/.test(lines[index - 1]!);
          read.push(...leftward ? words.reverse() : words);
        });
        assert.deepEqual(read, [...milestoneShortNames], `at ${width}`);
      }
    }
  }
});

test("colour goes on marks and travelled lines; labels are plain when done, bold when now and dim when to do", () => {
  const rows = metroRows({ groups: planGroups(stateA) }, 100, {});
  const toneOf = (text: string) => rows.flat().find(span => span.text === text)?.tone;
  assert.equal(toneOf("intent"), undefined);
  assert.equal(toneOf("reviewers"), "strong");
  assert.equal(toneOf("plan"), "muted");
  assert.equal(toneOf("●"), "now");
  assert.equal(rows.flat().find(span => span.text.startsWith("✓━━━"))?.tone, "done");
  assert.equal(rows.flat().find(span => span.text.startsWith("┄┄┄"))?.tone, "muted");
  assert.equal(toneOf("redone ×1"), "muted");
  assert.equal(toneOf("⟲ 2 of 5"), "now");
});

/** A plan whose history is the given steps, a minute apart from 10:00, each loop step on its first try. */
const steps = (...names: string[]) => {
  const history = names.map((step, minute) => entry(step, `2026-12-15T10:${String(minute).padStart(2, "0")}:00Z`, step === "plan.review" || step === "prove.attack" ? { try: 1 } : {}));
  return { ...record(names.at(-1) as "prove.attack", history, { review: 1, attack: 1 }), setup: [] };
};
const finished = ["plan.intent", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack"];
/** The reviewers sent the contracts back five times: three side tracks on one row, and "+2 earlier" for the oldest two. */
const manyReviews = steps(finished[0]!, finished[1]!, ...Array.from({ length: 5 }, () => ["plan.review", "plan.spec"]).flat(), ...finished.slice(2));
const clocks = (lines: readonly string[]) => lines.join("\n").match(/\d\d:\d\d/g);

test("at the narrowest widths every station keeps its mark in a column the width shows", () => {
  const marks = new Set(["✓", "●", "○", "✗"]);
  for (const progress of [stateA, stateB, manyReviews]) {
    for (let width = 1; width <= 5; width++) {
      // A station's line is the one above its label; a stage tag's line, above a station's, has no label under it.
      const lines = draw(progress, undefined, width);
      const stationLines = lines.filter((line, k) => !/[A-Za-z…]/.test(line) && /[A-Za-z…]/.test(lines[k + 1] ?? ""));
      assert.equal(stationLines.flatMap(line => [...line]).filter(char => marks.has(char)).length, 8, `at ${width}`);
    }
  }
  assert.deepEqual(draw(stateA, "plan:refunds:2", 2).slice(0, 6), ["●", "✓", "i…", "", "✓", "c…"]);
});

test("stacked side tracks on one row each run down to the stations they join", () => {
  assert.deepEqual(draw(manyReviews, undefined, 40), [
    "  ✓ Plan  5 of 5 done",
    "                          +2 earlier",
    "              ┏━ ↩ 10:07 ━┓",
    "              ▼           ┃",
    "              ┣━ ↩ 10:09 ━┫",
    "              ▼           ┃",
    "              ┣━ ↩ 10:11 ━┫",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━┓",
    "  intent      contracts   reviewers  ┃",
    "              redone ×5   ⟲ 1 try    ┃",
    "                                     ┃",
    "  ● Prove  1 of 2 done               ┃",
    "┏━✓◀━━━━━━━━━━✓◀━━━━━━━━━━✓◀━━━━━━━━━┛",
    "┃ code+proof  approval    plan",
    "┃",
    "┃             ○ Ship  0 of 1 done",
    "┗▶●┄┄┄┄┄┄┄┄┄┄┄○",
    "  security    ship",
    "  ⟲ 1 of 10",
    "  may stop",
  ]);
});

test("moves back keep the history's order when the clock was set back between them", () => {
  const rolledBack = structuredClone(manyReviews);
  const history = rolledBack.plans[0]!.history;
  history[7]!.at = "2026-12-15T12:50:00Z";
  history[9]!.at = "2026-12-15T12:40:00Z";
  history[11]!.at = "2026-12-15T12:30:00Z";
  const listed = keyed(planGroups(rolledBack)).flatMap(item => item.jump === undefined ? [] : [item.jump.at.slice(11, 16)]);
  assert.deepEqual(listed, ["12:50", "12:40", "12:30"]);
  assert.deepEqual(clocks(draw(rolledBack, undefined, 100)), listed);
});

test("a station's stub and its side track stack in the history's order, both reaching the station", () => {
  const mixed = steps(...finished, "plan.spec", ...finished.slice(2), "prove.implement", "prove.attack");
  assert.deepEqual(clocks(draw(mixed, undefined, 52)), ["10:08", "10:15"]);
  assert.deepEqual(draw(mixed, undefined, 52), [
    "  ✓ Plan  5 of 5 done",
    "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━┓",
    "  intent      contracts   reviewers   plan     ┃",
    "              redone ×1                        ┃",
    "                                               ┃",
    "  ○ Ship  0 of 1 done     ● Prove              ┃",
    "              ↩ to contracts · 10:08           ┃",
    "              ┃                                ┃",
    "              ┣━ ↩ 10:15 ━┓                    ┃",
    "              ┃           ▼                    ┃",
    "  ○◀┄┄┄┄┄┄┄┄┄┄●◀━━━━━━━━━━✓◀━━━━━━━━━━✓◀━━━━━━━┛",
    "  ship        security    code+proof  approval",
    "              ⟲ 1 of 10   redone ×1",
    "              may stop",
  ]);
});

/** The second round of review's fixtures: steps a minute apart from 15:00, or counting back from 15:59. */
const reviewRecord = (names: readonly (string | { step: string; minute: number; try: number })[], reverse = false) => {
  const history = names.map((name, k) => typeof name === "string"
    ? entry(name, `2026-12-15T15:${String(reverse ? 59 - k : k).padStart(2, "0")}:00Z`)
    : entry(name.step, `2026-12-15T15:${String(name.minute).padStart(2, "0")}:00Z`, { try: name.try }));
  return { ...record(history.at(-1)!.step as "prove.attack", history, { review: 1, attack: 1 }), setup: [] };
};
const shipReturn = reviewRecord([...finished, "prove.repair", "prove.attack", "proved", "ship.build", "ship.done", "plan.spec", "plan.review", "plan.intent"]);
const mixedMoves = reviewRecord([...finished, "plan.intent", ...finished.slice(1), "plan.spec", ...finished.slice(2), "prove.implement", "prove.attack", "blocked", "plan.spec", "plan.review", "plan.spec"]);
/** The third round of review's record: moves back from approval, code+proof, security and Ship, each a minute apart from 00:10. */
const movesFromFour = (() => {
  const names = ["plan.intent", "plan.spec", "plan.review", "plan.write", "plan.ready", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", "plan.intent", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", "proved", "ship.build", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", "prove.repair", "prove.attack", "prove.repair", "prove.attack", "proved", "ship.build", "ship.ci"];
  let attack = 0;
  const history = names.map((step, k) => {
    if (step === "plan.write" || step === "plan.intent") attack = 0;
    const tries = step === "plan.review" ? { try: 1 } : step === "prove.attack" ? { try: ++attack } : {};
    return entry(step, `2026-12-12T00:${String(10 + k).padStart(2, "0")}:00Z`, tries);
  });
  const progress = { ...record("prove.attack", history, { review: 2, attack: 3 }), setup: [] };
  progress.plans[0]!.step = "ship.ci";
  return progress;
})();
const reviewFixtures: [string, ProgressRecord, ReadonlySet<string> | undefined][] = [
  ["state A", stateA, undefined], ["state B", stateB, undefined], ["a fold", folding, undefined], ["many reviews", manyReviews, undefined],
  ["many reviews, the clock counting back", reviewRecord(["plan.intent", "plan.spec", ...Array.from({ length: 12 }, () => ["plan.review", "plan.spec"]).flat(), "plan.review"], true), undefined],
  ["many reviews, the fold open", reviewRecord(["plan.intent", "plan.spec", ...Array.from({ length: 12 }, () => ["plan.review", "plan.spec"]).flat(), "plan.review"], true), new Set(["fold:plan:refunds:2"])],
  ["a return from Ship", shipReturn, undefined], ["mixed moves", mixedMoves, undefined],
  ["moves back from four stations", movesFromFour, undefined],
  ["stopped", reviewRecord([...finished, "prove.repair", "prove.attack", "failed"]), undefined],
  ["a restarted loop", reviewRecord(["plan.intent", "plan.spec", { step: "plan.review", minute: 2, try: 1 }, { step: "plan.review", minute: 3, try: 2 }, "plan.spec", { step: "plan.review", minute: 5, try: 1 }, "plan.write"]), undefined],
];
const fixtureGroups = (progress: ProgressRecord, expanded: ReadonlySet<string> | undefined) => progressGroups(progress, {}, expanded === undefined ? {} : { expanded }).filter(group => group.total !== undefined);

test("a stub below a side track starts past the track's lines down, so every line reaches its station unbroken", () => {
  assert.deepEqual(text(metroRows({ groups: planGroups(mixedMoves) }, 56, {})), [
    "  ● Plan  1 of 5 done",
    "              ┏━ ↩ 15:28 ━┓",
    "              ▼           ┃",
    "  ✓━━━━━━━━━━━●┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄○┄┄┄┄┄┄┄┄┄┄┄┄┄┄╮",
    "  intent      contracts   reviewers   plan           ┊",
    "  redone ×1   redone ×3   ⟲ up to 5                  ┊",
    "                                                     ┊",
    "  ○ Ship  0 of 1 done     ○ Prove  0 of 2 done       ┊",
    "              +1 earlier                             ┊",
    "              ↩ to contracts · 15:16                 ┊",
    "              ┃                                      ┊",
    "              ┣━ ↩ 15:23 ━┓                          ┊",
    "              ┃           ▼                          ┊",
    "              ┣━━━━━━━━━━━╋━ ↩ to contracts · 15:26  ┊",
    "              ┃           ┃                          ┊",
    "  ○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄┄○◀┄┄┄┄┄┄┄┄┄┄┄┄┄╯",
    "  ship        security    code+proof  approval",
    "              ⟲ up to 10  redone ×1",
    "              may stop",
  ]);
});

test("ASCII changes only the symbols: at every width both styles draw the same lines, with each item in the same place", () => {
  for (const [name, progress, expanded] of reviewFixtures) {
    const groups = fixtureGroups(progress, expanded);
    for (let width = 1; width <= 120; width++) {
      assert.equal(metroRows({ groups }, width, {}).length, metroRows({ groups }, width, { ascii: true }).length, `${name} at ${width}`);
      for (const item of keyed(groups)) {
        const unicodeAt = selectedSpans(metroRows({ groups, selected: item.key! }, width, {})).map(({ line, x }) => [line, x]);
        const asciiAt = selectedSpans(metroRows({ groups, selected: item.key! }, width, { ascii: true })).map(({ line, x }) => [line, x]);
        assert.deepEqual(asciiAt, unicodeAt, `${name}, ${item.key} at ${width}`);
      }
    }
  }
  const labelLines = (style: RenderStyle) => text(metroRows({ groups: planGroups(shipReturn) }, 35, style)).flatMap((line, at) => (milestoneShortNames as readonly string[]).includes(line.replace(/^[┃┊|:]|[┃┊|:]$/g, "").trim()) ? [at] : []);
  assert.deepEqual(labelLines({ ascii: true }), labelLines({}));
  assert.equal(labelLines({}).length, 8);
});

test("no label, note, tag, stub or line is drawn over another, and no line runs into text, at any width in either style", () => {
  for (const [name, progress, expanded] of reviewFixtures) {
    const groups = fixtureGroups(progress, expanded);
    for (const style of styles) {
      for (let width = 1; width <= 120; width++) {
        for (const selected of [undefined, ...keyed(groups).map(item => item.key!)]) {
          assert.doesNotThrow(() => metroRows({ groups, ...selected === undefined ? {} : { selected } }, width, style), `${name} at ${width}${style.ascii ? " in ASCII" : ""}`);
        }
      }
    }
  }
});

test("on a right-to-left row, a station's stub starts past the lines down from the stations before it", () => {
  assert.deepEqual(text(metroRows({ groups: planGroups(movesFromFour) }, 63, { ascii: true })), [
    "  [x] Plan  5 of 5 done",
    "  x===========x===========x==============+",
    "  intent      contracts   reviewers      |",
    "  redone x1   redone x2                  |",
    "                                         |",
    "  [x] Prove  2 of 2 done                 |",
    "              <- to contracts - 00:15    |",
    "              |                          |",
    "  +===========+= <- to contracts - 00:21 |",
    "  |           |                          |",
    "+=x<==========x<==========x<=============+",
    "| code+proof  approval    plan",
    "|                         redone x1",
    "|",
    "|             [>] Ship  0 of 1 done",
    "| <- to intent - 00:28",
    "| |",
    "| |           <- to plan - 00:38",
    "| |           |",
    "+>x===========*",
    "  security    ship",
    "  3 tries",
    "  2 repairs",
  ]);
  for (const [progress, width] of [[stateA, 37], [movesFromFour, 62], [movesFromFour, 38]] as const) {
    assert.equal(metroRows({ groups: planGroups(progress) }, width, { ascii: true }).length, metroRows({ groups: planGroups(progress) }, width, {}).length);
  }
});


test("a width that isn't a safe integer draws nothing, and the widest safe width draws the map whole", () => {
  for (const width of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2.5, -0.5, 2 ** 53, -(2 ** 53)]) {
    for (const style of styles) assert.deepEqual(metroRows({ groups: planGroups(stateB), selected: securityJump }, width, style), [], `at ${width}`);
  }
  assert.deepEqual(draw(stateB, securityJump, Number.MAX_SAFE_INTEGER), draw(stateB, securityJump, 120));
});

test("the longest real history draws, every fold open, at every width in both styles", () => {
  // Forty rounds through every step to Ship, each sent back to a different earlier step: every station but intent
  // has moves back, and every fold is open, so every move back of the history is drawn.
  const full = [...finished, "proved", "ship.build", "ship.ci"];
  const targets = ["plan.intent", "plan.spec", "plan.write", "prove.implement"];
  const names: string[] = [];
  for (let round = 0; round < 40; round++) names.push(...full, targets[round % targets.length]!);
  names.push(...full);
  const start = Date.UTC(2026, 11, 1);
  const history = names.map((step, k) => entry(step, new Date(start + k * 60_000).toISOString(), step === "plan.review" || step === "prove.attack" ? { try: 1 } : {}));
  const progress = { ...record("prove.attack", history, { review: 1, attack: 1 }), setup: [] };
  progress.plans[0]!.step = "ship.ci";
  const expanded = new Set(Array.from({ length: 8 }, (_, milestone) => `fold:plan:refunds:${milestone}`));
  const groups = progressGroups(progress, {}, { expanded }).filter(group => group.total !== undefined);
  const moves = groups.flatMap(group => group.items).filter(item => item.jump !== undefined).length;
  assert.ok(moves >= 40, `${moves} moves back`);
  for (const style of styles) {
    for (let width = 1; width <= 120; width++) {
      for (const line of text(metroRows({ groups }, width, style))) assert.ok([...line].length <= width, `${[...line].length} > ${width}: ${line}`);
    }
  }
});

// Regressions for metro review round 1's reproducers.

const twoStations = [
  { milestone: 0, status: "done", mark: "✓", label: "intent", key: "k0" },
  { milestone: 1, status: "now", mark: "●", label: "contracts", key: "k1" },
] as const;
const planOf = (items: readonly object[], label = "Plan") => ({ groups: [{ label, status: "now", mark: "●", done: 1, total: 2, items }] }) as unknown as Parameters<typeof metroRows>[0];
const mapStation = (milestone: number, status: MapStation["status"]): MapStation => ({ milestone, status, selected: false, tries: "", cap: 0, redone: 0, repairs: 0 });

test("a jump to a milestone below 0 is left out, not drawn as a fold", () => {
  const jump = { status: "done", mark: "↩", label: "back", jump: { from: 1, to: -1, at: "2026-12-15T14:02:00Z" }, key: "j1" };
  assert.deepEqual(text(metroRows(planOf([...twoStations, jump]), 40, {})), ["  ● Plan  1 of 2 done", "  ✓━━━━━━━━━━━●", "  intent      contracts"]);
});

test("a jump back to its own station draws as a stub above it", () => {
  const jump = { status: "done", mark: "↩", label: "self", jump: { from: 1, to: 1, at: "2026-12-15T14:02:00Z" }, key: "j1" };
  assert.deepEqual(text(metroRows(planOf([...twoStations, jump]), 40, {})), [
    "  ● Plan  1 of 2 done", "              ↩ to contracts · 14:02", "              ┃", "  ✓━━━━━━━━━━━●", "  intent      contracts",
  ]);
});

test("below 5 columns each station has its own row, even with no label", () => {
  const stations = [mapStation(8, "done"), mapStation(8, "now")];
  const layout = metroLayout(stations, [], [], 4);
  assert.deepEqual([layout.narrow, layout.perRow, layout.stationRow], [true, 1, [0, 1]]);
  assert.equal(metroMap(stations, [], [], 4, false).overlap, false);
});

test("the adapter hands the map its moves in their stations' order", () => {
  const froms = metroInput({ groups: planGroups(mixedMoves) }).moves.map(move => move.from);
  assert.ok(froms.length >= 4, `${froms.length} moves`);
  assert.deepEqual(froms, [...froms].sort((a, b) => a - b));
});

test("a character outside the Basic Multilingual Plane, or a wide one, is drawn as U+FFFD, and no row is wider than its width", () => {
  const rocket = { groups: [{ label: "🚀Plan", status: "done", mark: "✓", done: 1, total: 1, items: [twoStations[0]] }] } as unknown as Parameters<typeof metroRows>[0];
  for (let width = 1; width <= 40; width++) {
    for (const line of text(metroRows(rocket, width, {}))) assert.doesNotMatch(line, /[\ud800-\udfff]/u);
  }
  const wide = planOf([{ milestone: 2, status: "now", mark: "●", label: "rev", tries: "界界界界", key: "k2" }]);
  const rows = text(metroRows(wide, 10, {}));
  assert.equal(rows.at(-1), "  ⟲ \ufffd\ufffd\ufffd\ufffd");
  for (const line of rows) assert.ok(columnsOf(line) <= 10, line);
});

test("no control character reaches a row: a stage name's and a loop's are drawn as spaces", () => {
  const dirty = planOf([{ milestone: 2, status: "now", mark: "●", label: "rev", tries: "try 1\nof 5", key: "k2" }], "Plan\x1b[31m");
  assert.deepEqual(text(metroRows(dirty, 40, {})), ["  ● Plan […", "  ●", "  reviewers", "  ⟲ 1 of 5"]);
});

test("when two items share the selected key, only the first is drawn selected", () => {
  const both = { ...planOf([{ ...twoStations[0], key: "dup" }, { ...twoStations[1], key: "dup" }]), selected: "dup" };
  assert.deepEqual(metroRows(both, 40, {}).flat().filter(span => span.tone === "selected"), [{ text: "intent", tone: "selected" }]);
});

test("two texts on the same cells overlap, even when their characters are the same", () => {
  assert.equal(metroCompose([textCommand(0, 0, "label", "mmmmm"), textCommand(0, 0, "label", "mmmmm")], 1, 5, false, noStation).overlap, true);
});

test("a failed run's track is solid up to its stopped station, and its tags take no rows of their own at width 1", () => {
  const steps = ["plan.intent", "plan.backend", "plan.spec", "plan.check", "plan.review", "plan.write", "plan.intent-review", "plan.ready", "approved", "prove.implement", "prove.attack", "failed"];
  const history = steps.map((step, k) => ({ step, at: new Date(Date.UTC(2026, 11, 15, 10, k)).toISOString(), ...(step === "plan.review" || step === "prove.attack" ? { try: 1 } : {}) }));
  const failed = parseRecord(JSON.stringify({ version: 1, setup: [], plans: [{ slug: "metro-test", tries: { review: 1, attack: 1 }, backends: [], step: "failed", history }], active: { kind: "plan", slug: "metro-test" } }), "failed.json");
  const groups = progressGroups(failed);
  assert.equal(text(metroRows({ groups }, 100, {}))[1], "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✓━━━━━━━━━━━✗┄┄┄┄┄┄┄┄┄┄┄○");
  assert.equal(metroRows({ groups }, 1, {}).length, 26);
});

// Regressions for metro review round 2's reproducers.

const mapItem = (milestone: number, more: object = {}) => ({ milestone, mark: "✓", label: "unused", status: "done", key: `k${milestone}`, ...more });
const mapContent = (items: readonly object[], selected?: string, group: object = {}) =>
  ({ groups: [{ label: "Plan", mark: "✓", status: "done", items, ...group }], ...selected === undefined ? {} : { selected } }) as unknown as Parameters<typeof metroRows>[0];
const finishedRun = (() => {
  const names = ["plan.intent", "plan.backend", "plan.spec", "plan.check", "plan.review", "plan.write", "plan.intent-review", "plan.ready", "approved", "prove.implement", "prove.attack", "proved", "ship.build", "ship.ci", "ship.done"];
  const history = names.map((step, k) => ({ step, at: new Date(Date.UTC(2026, 11, 15, 10, k)).toISOString(), ...(step === "plan.review" || step === "prove.attack" ? { try: 1 } : {}) }));
  return { groups: progressGroups(parseRecord(JSON.stringify({ version: 1, setup: [], plans: [{ slug: "metro-test", tries: { review: 1, attack: 1 }, backends: [], step: "ship.done", history }], active: { kind: "plan", slug: "metro-test" } }), "finished.json")) };
})();

test("one repair is drawn in the singular, and more in the plural", () => {
  assert.deepEqual(text(metroRows(mapContent([mapItem(6, { repairs: 1 })]), 40, {})), ["  ✓", "  security", "  ⇄ 1 repair"]);
  assert.deepEqual(text(metroRows(mapContent([mapItem(6, { repairs: 2 })]), 40, {})), ["  ✓", "  security", "  ⇄ 2 repairs"]);
});

test("the turn into a row the run reached is done down to its last connector", () => {
  const legs = metroRows(finishedRun, 60, {}).flat().filter(span => span.text === "┃");
  assert.equal(legs.length, 3);
  assert.ok(legs.every(span => span.tone === "done"), JSON.stringify(legs));
});

test("a stage tag keeps the same words in ASCII as in Unicode, at every width", () => {
  assert.deepEqual([text(metroRows(finishedRun, 8, {}))[0], text(metroRows(finishedRun, 8, { ascii: true }))[0]], ["  ✓", "  [x]"]);
  assert.deepEqual([text(metroRows(finishedRun, 10, {}))[0], text(metroRows(finishedRun, 10, { ascii: true }))[0]], ["  ✓ P…", "  [x] P."]);
  for (let width = 1; width <= 120; width++) {
    // The words after each tag's mark, with a cut shown as "~": a mark too wide for its room has no words after it.
    const words = (line: string) => [...line.matchAll(/(?:\[.\]|[✓●○✗]) (\S+(?: \S+)*)/gu)].map(match => match[1]!.replace(/[….]$/u, "~"));
    assert.deepEqual(words(text(metroRows(finishedRun, width, { ascii: true }))[0]!), words(text(metroRows(finishedRun, width, {}))[0]!), `width ${width}`);
  }
});

test("a jump leaves the station its source names, and one whose source has no station is left out with its selection", () => {
  const jump = { key: "jump", mark: "✓", label: "unused", status: "done", jump: { from: 1, to: 0, at: "2026-12-15T14:02:00Z" } };
  const content = mapContent([mapItem(0), mapItem(1), mapItem(2), jump], "jump");
  assert.deepEqual(metroInput(content).moves.map(move => [move.from, move.to]), [[1, 0]]);
  assert.deepEqual(text(metroRows(content, 40, {})), ["  ┏━ ↩ 14:02 ━┓", "  ▼           ┃", "  ✓━━━━━━━━━━━✓━━━━━━━━━━━✓", "  intent      contracts   reviewers"]);
  const stray = mapContent([mapItem(0), mapItem(1), { ...jump, jump: { from: 5, to: 0, at: "2026-12-15T14:02:00Z" } }], "jump");
  assert.deepEqual(metroInput(stray).moves, []);
  assert.deepEqual(metroRows(stray, 40, {}).flat().filter(span => span.tone === "selected"), []);
});

test("a lone UTF-16 half in a stage name or a loop's tries is drawn as U+FFFD", () => {
  const rows = text(metroRows(mapContent([mapItem(2, { tries: "\uD800" })], undefined, { total: 1, done: 1, label: "\uDFFF" }), 40, {}));
  assert.deepEqual(rows, ["  ✓ \ufffd", "  ✓", "  reviewers", "  ⟲ \ufffd"]);
});

// The proof shows the layout's flags pick its stations a row and that the choice it takes fits; this checks it takes
// the largest choice that fits: no larger choice whose texts end before the width was skipped.
test("the layout takes the most stations a row whose texts fit, at every width from 1 to 200", () => {
  const records = [stateA, stateB, folding, manyReviews, shipReturn, mixedMoves];
  for (const progress of records) {
    const { stations, moves, tags } = metroInput({ groups: planGroups(progress) });
    for (let width = 1; width <= 200; width++) {
      const layout = metroLayout(stations, moves, tags, width);
      if (layout.narrow) continue;
      const uni = mapTexts(stations, moves, tags, width, false);
      const asc = mapTexts(stations, moves, tags, width, true);
      for (const larger of [8, 6, 5, 4, 3, 2].filter(choice => choice > layout.perRow)) {
        const candidate = layoutCandidate(stations, moves, tags, uni, asc, width, larger, false);
        assert.ok(candidate.turn + 1 > width, `width ${width}: ${larger} a row fits, but the layout took ${layout.perRow}`);
      }
    }
  }
});

test("a line down that meets a text where no text may end reports an overlap", () => {
  const down = { kind: "down" as const, x: 2, y: 0, text: "", tones: "", to: 1, track: false, selected: false };
  const drawing = metroCompose([textCommand(2, 0, "X", "m"), down], 1, 6, false, noStation);
  assert.equal(drawing.cells[0]![2], "X");
  assert.equal(drawing.overlap, true);
});

// The recursive lookups are spec functions that contracts name: no code that runs calls them, only their own
// definitions do, so no list or text is too long for the stack.
test("only clauses and the spec functions themselves call the recursive lookups", () => {
  const recursive = new Set(["numberFrom", "numberAt", "textFrom", "textAt", "flagFrom", "flagAt", "repeated", "stationLine", "tagFrom", "nextTagFrom", "rowFrom", "rowAt", "ownersFrom", "ownersAt", "blankAt", "cellAt", "ownerAt", "selectedFrom", "selectedMoveFrom", "commandFrom", "commandAt", "reachedFrom", "reachedAt", "moveIsStub", "segmentText", "crossesAt"]);
  const file = fileURLToPath(new URL("../src/progress/metro-map.ts", import.meta.url));
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const callers: string[] = [];
  const visit = (node: ts.Node, inside: string | undefined) => {
    const name = ts.isFunctionDeclaration(node) && node.name !== undefined ? node.name.text : inside;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && recursive.has(node.expression.text) && !recursive.has(name ?? "")) {
      callers.push(`${name ?? "the module"} calls ${node.expression.text}`);
    }
    ts.forEachChild(node, child => visit(child, name));
  };
  visit(source, undefined);
  assert.deepEqual(callers, []);
});

// Regressions for metro review round 3's reproducers.

const tenthAttack = (() => {
  const names: (string | [string, number])[] = ["plan.intent", "plan.backend", "plan.spec", "plan.check", ["plan.review", 1], "plan.write", "plan.intent-review", "plan.ready", "approved", "prove.implement"];
  for (let k = 1; k <= 10; k++) names.push(["prove.attack", k], ...(k < 10 ? ["prove.repair"] : []));
  const history = names.map((name, k) => ({ step: typeof name === "string" ? name : name[0], at: new Date(Date.UTC(2026, 11, 15, 10, k)).toISOString(), ...(typeof name === "string" ? {} : { try: name[1] }) }));
  return { groups: progressGroups(parseRecord(JSON.stringify({ version: 1, setup: [], plans: [{ slug: "metro-test", tries: { review: 1, attack: 10 }, backends: [], step: "prove.attack", history }], active: { kind: "plan", slug: "metro-test" } }), "tenth.json")) };
})();

test("the tenth security try keeps the same words in ASCII as in Unicode, cut at the same point", () => {
  const notes = (style: RenderStyle) => text(metroRows(tenthAttack, 100, style)).slice(3).map(line => line.trim());
  assert.deepEqual(notes({}), ["⟲ 10 of …", "⇄ 9 repairs", "may stop"]);
  assert.deepEqual(notes({ ascii: true }), ["try 10 of .", "9 repairs", "may stop"]);
});

test("a selected jump whose time doesn't parse still draws its side track's label, in the selected tone", () => {
  const jump = { key: "jump", mark: "✓", label: "unused", status: "done", jump: { from: 1, to: 0, at: "not a time" } };
  const content = mapContent([mapItem(0), mapItem(1), jump], "jump");
  assert.deepEqual(metroRows(content, 100, {}).flat().filter(span => span.tone === "selected"), [{ text: " ↩  ", tone: "selected" }]);
  assert.deepEqual(metroRows(content, 100, { ascii: true }).flat().filter(span => span.tone === "selected"), [{ text: " <- ", tone: "selected" }]);
});

test("a station that isn't one of the eight milestones is left out, with its selection", () => {
  const content = mapContent([mapItem(0), mapItem(8)], "k8");
  assert.equal(metroInput(content).stations.length, 1);
  assert.deepEqual(metroRows(content, 40, {}).flat().filter(span => span.tone === "selected"), []);
});

test("whatever is selected shows at least one character in the selected tone, at every width in either style", () => {
  for (const [name, progress, expanded] of reviewFixtures) {
    const groups = fixtureGroups(progress, expanded);
    for (const item of keyed(groups)) {
      for (const style of styles) {
        for (let width = 1; width <= 120; width++) {
          const shown = metroRows({ groups, selected: item.key! }, width, style).flat().filter(span => span.tone === "selected" && span.text.trim() !== "");
          assert.ok(shown.length > 0, `${name} ${item.key} at ${width}${style.ascii ? " in ASCII" : ""}`);
        }
      }
    }
  }
});

test("a jump back to a milestone with no station on the map is left out, with its selection", () => {
  const jump = { key: "jump", mark: "✓", label: "unused", status: "done", jump: { from: 1, to: 5, at: "2026-12-15T14:02:00Z" } };
  const content = mapContent([mapItem(0), mapItem(1), jump], "jump");
  assert.deepEqual(metroInput(content).moves, []);
  assert.deepEqual(metroRows(content, 40, {}).flat().filter(span => span.tone === "selected"), []);
});
