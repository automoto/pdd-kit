import assert from "node:assert/strict";
import { test } from "node:test";

import { flowChart, type FlowBox, type FlowJump, type Part } from "../src/progress/flow-chart.ts";
import { flowRows } from "../src/progress/flow.ts";
import { progressGroups, type ProgressGroup, type RenderStyle, type Span } from "../src/progress/render.ts";
import type { HistoryEntry, ProgressRecord } from "../src/progress/progress-record.ts";

// Regressions for the flow chart's first review (fr1-gpt and fr1-gemini): each test draws a reviewer's reproducer and
// checks what the chart must do with it.

const at = (k: number) => new Date(Date.UTC(2026, 11, 15, 9, k)).toISOString();
const run = (step: string, names: string[]): ProgressRecord => ({
  version: 1, setup: [], active: { kind: "plan", slug: "p" },
  plans: [{
    slug: "p", step, tries: { review: 1, attack: 1 }, backends: [],
    history: names.map((name, k) => {
      const [stepName, tried] = name.split("#");
      return { step: stepName!, at: at(k), ...tried === undefined ? {} : { try: Number(tried) } } as HistoryEntry;
    }),
  }],
} as ProgressRecord);
const text = (rows: Span[][]) => rows.map(row => row.map(span => span.text).join(""));
const draw = (state: ProgressRecord, width: number, style: RenderStyle = {}, selected?: string) => flowRows({ groups: progressGroups(state), selected }, width, style);
const styles = [["Unicode", {}], ["ASCII", { ascii: true }]] as const;

// Four boxes, two of them jumped back to: the reviewers back to the intent, and the plan back to the contracts.
const crossing = run("plan.write", ["plan.intent", "plan.spec", "plan.review#1", "plan.intent", "plan.spec", "plan.review#2", "plan.write", "plan.spec", "plan.review#3", "plan.write"]);

const box = (milestone: number, status: FlowBox["status"], extra: Partial<FlowBox> = {}): FlowBox =>
  ({ milestone, status, tries: "", redone: 0, repairs: 0, stop: "", stage: "", stageStatus: status, folded: 0, ...extra });
const statuses = (now: number): FlowBox[] => Array.from({ length: 8 }, (_, m) => box(m, m < now ? "done" : m === now ? "now" : "to-do", m === 0 ? { stage: "Plan" } : m === 5 ? { stage: "Prove" } : m === 7 ? { stage: "Ship" } : {}));
const none = { box: -1, fold: -1, jump: -1 };

test("each return line ends in an arrow next to the box it goes back to, and runs unbroken down to its last jump", () => {
  for (const width of [57, 64, 84, 100, 120]) {
    const rows = text(draw(crossing, width));
    let corners = 0;
    rows.forEach((row, r) => {
      for (let col = row.indexOf("┌"); col >= 0; col = row.indexOf("┌", col + 1)) {
        corners++;
        assert.match(row.slice(col), /^┌─*▶[[<]/, `${width} row ${r}: ${row}`);
        let below = r + 1;
        while (below < rows.length && "│├┼".includes(rows[below]![col] ?? " ")) below++;
        assert.equal(rows[below]?.[col], "└", `${width}: the return line from row ${r} column ${col} ends in └\n${rows.join("\n")}`);
      }
    });
    assert.equal(corners, 2, `${width}: two boxes were jumped back to\n${rows.join("\n")}`);
  }
});

test("the repair loop says how many repairs the current round made: none yet, one, or two", () => {
  const security = ["plan.intent", "plan.spec", "plan.review#1", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack#1"];
  const cases = [
    [run("prove.attack", security), "┄ repair ┄"],
    [run("prove.attack", [...security, "prove.repair", "prove.attack#2"]), "─ 1 repair ─"],
    [run("prove.attack", [...security, "prove.repair", "prove.attack#2", "prove.repair", "prove.attack#3"]), "─ 2 repairs ─"],
  ] as const;
  for (const [state, words] of cases) {
    const rows = text(draw(state, 100));
    assert.equal(rows.filter(row => row.includes(words)).length, 1, `${words}\n${rows.join("\n")}`);
  }
});

test("at every width the two styles keep the same parts with the same words, cut alike, and differ only in symbols", () => {
  const boxes = statuses(2).map(b => b.milestone === 1 ? { ...b, redone: 1 } : b.milestone === 2 ? { ...b, tries: "try 2 of 5" } : b);
  const jumps: FlowJump[] = [{ box: 2, from: 2, to: 1, clock: "14:02" }];
  for (const pick of [none, { box: 0, fold: -1, jump: -1 }, { box: -1, fold: -1, jump: 0 }]) {
    for (let width = 1; width <= 120; width++) {
      const chart = flowChart(boxes, jumps, width, pick);
      assert.equal(chart.ascii.length, chart.unicode.length);
      chart.unicode.forEach((row, r) => {
        const ascii = chart.ascii[r]!;
        assert.equal(ascii.length, row.length, `${width} row ${r}`);
        row.forEach((part, p) => {
          const twin = ascii[p]!;
          assert.equal(twin.symbol, part.symbol, `${width} row ${r} part ${p}`);
          assert.equal(twin.tone, part.tone, `${width} row ${r} part ${p}`);
          if (!part.symbol) assert.equal(twin.text, part.text, `${width} row ${r} part ${p}: ${JSON.stringify(row)} ${JSON.stringify(ascii)}`);
        });
      });
    }
  }
});

test("at every width each box's mark keeps its status's tone, unless only the mark is left on the selected box's row to show it", () => {
  const boxes = statuses(3);
  for (let width = 1; width <= 120; width++) {
    const chart = flowChart(boxes, [], width, { box: 0, fold: -1, jump: -1 });
    boxes.forEach((b, k) => {
      const row = chart.unicode[chart.boxRows[k]!]!;
      const mark = row.find((part: Part) => part.box === k);
      assert.ok(mark, `${width}: box ${k} has its mark`);
      if (mark.tone !== b.status) {
        assert.equal(mark.tone, "selected", `${width}: box ${k}`);
        assert.equal(chart.boxRows[k], chart.selectedRow, `${width}: box ${k}`);
        assert.ok(row.every(part => part === mark || part.text === "…"), `${width}: only the mark, cut short, is left on box ${k}'s row: ${JSON.stringify(row)}`);
      }
    });
  }
});

test("a key two items share selects the first of them only", () => {
  const groups = structuredClone(progressGroups(crossing));
  const items = groups.flatMap(group => group.items).filter(item => item.milestone !== undefined);
  items[1]!.key = items[0]!.key;
  for (const [styleName, style] of styles) {
    for (const width of [16, 44, 84]) {
      const chosen = flowRows({ groups, selected: items[0]!.key }, width, style).flat().filter(span => span.tone === "selected");
      assert.equal(chosen.length, 1, `${styleName} ${width}: ${JSON.stringify(chosen)}`);
    }
  }
});

test("groups that aren't a plan the chart can draw draw nothing, rather than a chart that drops or misplaces a part", () => {
  const broken: [string, (groups: ProgressGroup[]) => void][] = [
    ["a jump back to no box", groups => { groups[0]!.items.find(item => item.jump !== undefined)!.jump!.to = -1; }],
    ["a jump to a later box", groups => { groups[0]!.items.find(item => item.jump !== undefined)!.jump!.to = 8; }],
    ["a jump that doesn't leave its box", groups => { groups[0]!.items.find(item => item.jump !== undefined)!.jump!.from = 0; }],
    ["a ninth milestone", groups => { groups.at(-1)!.items.push({ ...groups.at(-1)!.items[0]!, milestone: 8, key: "extra" }); }],
    ["a negative repair count", groups => { groups.flatMap(group => group.items).find(item => item.milestone === 1)!.repairs = -1; }],
    ["an endless redone count", groups => { groups.flatMap(group => group.items).find(item => item.milestone === 1)!.redone = Number.POSITIVE_INFINITY; }],
    ["a jump before the first box", groups => { const jump = groups[0]!.items.find(item => item.jump !== undefined)!; groups[0]!.items.unshift({ ...jump }); }],
    ["two folds after one box", groups => { groups[0]!.items.splice(1, 0, { status: "done", mark: "✓", label: "+1 earlier", folded: 1 }, { status: "done", mark: "✓", label: "+2 earlier", folded: 2 }); }],
  ];
  for (const [name, breakIt] of broken) {
    const groups = structuredClone(progressGroups(crossing));
    breakIt(groups);
    for (const [styleName, style] of styles) {
      assert.deepEqual(flowRows({ groups }, 84, style), [], `${name}, ${styleName}`);
    }
  }
});

test("control characters never reach the chart, and no character is cut in half", () => {
  const groups = structuredClone(progressGroups(crossing));
  groups[0]!.label = "\u001b[31mPlan\nX";
  const astral = structuredClone(progressGroups(crossing));
  astral[0]!.label = "🚀Plan";
  for (const [styleName, style] of styles) {
    for (let width = 1; width <= 120; width++) {
      for (const shown of [groups, astral]) {
        const rows = text(flowRows({ groups: shown }, width, style));
        for (const row of rows) {
          assert.doesNotMatch(row, /[\u0000-\u001f\u007f-\u009f]/, `${styleName} ${width}: ${JSON.stringify(row)}`);
          assert.doesNotMatch(row, /[\uD800-\uDFFF]/, `${styleName} ${width}: ${JSON.stringify(row)}`);
        }
      }
    }
  }
});

test("a long stage name is cut, never drawn over the return line into its box", () => {
  const boxes = statuses(3).map(b => b.milestone === 1 ? { ...b, stage: "Verification", redone: 1 } : b);
  for (const width of [57, 64, 84, 120]) {
    const chart = flowChart(boxes, [{ box: 2, from: 2, to: 1, clock: "14:02" }], width, none);
    assert.equal(chart.wide, true, `${width}`);
    const drawn = chart.unicode[chart.boxRows[1]!]!.reduce((line, part) => line.padEnd(part.col) + part.text, "");
    assert.match(drawn, /┌─*▶\[ ✓ contracts ]/, `${width}: ${drawn}`);
  }
});

test("travelled spine is solid in the done tone, the spine ahead dotted and muted, in the wide chart and the narrow one", () => {
  const security = ["plan.intent", "plan.spec", "plan.review#1", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack#1"];
  for (const width of [44, 64, 84, 104]) {
    const spans = draw(run("prove.attack", security), width).flat();
    const solid = spans.filter(span => /│/.test(span.text));
    const dotted = spans.filter(span => /┊/.test(span.text));
    assert.ok(solid.length > 0 && dotted.length > 0, `${width}`);
    for (const span of solid) assert.equal(span.tone, "done", `${width}: ${JSON.stringify(span)}`);
    for (const span of dotted) assert.equal(span.tone, "muted", `${width}: ${JSON.stringify(span)}`);
  }
});

test("branches back to the reviewers and to the approval read differently at every width, in both styles", () => {
  const jumps: FlowJump[] = [{ box: 6, from: 6, to: 2, clock: "16:40" }, { box: 6, from: 6, to: 4, clock: "16:40" }];
  for (let width = 3; width <= 56; width++) {
    const chart = flowChart(statuses(6), jumps, width, none);
    for (const rows of [chart.unicode, chart.ascii]) {
      const branches = rows.filter((_, r) => chart.kinds[r] === "jump").map(row => row.map(part => part.text).join(""));
      assert.equal(branches.length, 2, `${width}`);
      assert.notEqual(branches[0], branches[1], `${width}: ${JSON.stringify(branches)}`);
    }
  }
});

test("a jump back from the approval answers no, and one from security answers edit", () => {
  const chart = flowChart(statuses(7), [{ box: 4, from: 4, to: 1, clock: "15:00" }, { box: 6, from: 6, to: 1, clock: "16:40" }], 100, none);
  const rows = chart.unicode.map(row => row.map(part => part.text).join(""));
  assert.ok(rows.some(row => row.includes(" no: ↩ 15:00 ")), rows.join("\n"));
  assert.ok(rows.some(row => row.includes(" edit: ↩ 16:40 ")), rows.join("\n"));
});

test("a time as long as the labels' column still leaves its jump joined to the spine", () => {
  const chart = flowChart(statuses(7), [{ box: 6, from: 6, to: 1, clock: "12345678901234567890" }], 120, none);
  const row = chart.unicode.find((_, r) => chart.kinds[r] === "jump")!;
  const drawn = row.reduce((line, part) => line.padEnd(part.col) + part.text, "");
  assert.match(drawn, /└─ edit: ↩ 12345678901234567890 ─*┤/, drawn);
});

test("a plan with 800 moves back draws every one of them within the width", () => {
  const jumps: FlowJump[] = Array.from({ length: 800 }, (_, k) => ({ box: 6, from: 6, to: k % 6, clock: "" }));
  for (const width of [44, 64, 120]) {
    const chart = flowChart(statuses(6), jumps, width, none);
    assert.equal(chart.kinds.filter(kind => kind === "jump").length, 800, `${width}`);
    for (const row of [...chart.unicode, ...chart.ascii]) {
      const end = row.length === 0 ? 0 : row.at(-1)!.col + row.at(-1)!.text.length;
      assert.ok(end <= width, `${width}`);
    }
  }
});
