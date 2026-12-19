import assert from "node:assert/strict";
import { test } from "node:test";

import { flowRows } from "../src/progress/flow.ts";
import { clockOf, milestoneShortNames, progressGroups, statusMark, type ProgressGroup, type ProgressItem, type RenderStyle, type Span } from "../src/progress/render.ts";
import type { HistoryEntry, ProgressRecord } from "../src/progress/progress-record.ts";

const entry = (step: string, at: string, tried?: number) => ({ step, at, ...tried === undefined ? {} : { try: tried } }) as HistoryEntry;
const record = (step: string, history: HistoryEntry[], extra: object = {}): ProgressRecord => ({
  version: 1, setup: [], active: { kind: "plan", slug: "refunds" },
  plans: [{ slug: "refunds", step, tries: { review: 1, attack: 1 }, backends: ["verus"], history, ...extra }],
} as ProgressRecord);

// State A, at 31%: the reviewers sent the contracts back at 14:02 and are on try 2 of 5.
const reviewed = [
  entry("plan.intent", "2026-12-15T13:10:00Z"), entry("plan.backend", "2026-12-15T13:20:00Z"), entry("plan.spec", "2026-12-15T13:30:00Z"),
  entry("plan.check", "2026-12-15T13:40:00Z"), entry("plan.review", "2026-12-15T13:50:00Z", 1), entry("plan.spec", "2026-12-15T14:02:00Z"),
  entry("plan.check", "2026-12-15T14:10:00Z"), entry("plan.review", "2026-12-15T14:20:00Z", 2),
];
const stateA = record("plan.review", reviewed, { tries: { review: 2, attack: 0 } });

// State B, at 81%: security testing changed a contract at 16:40, the run went back through review and approval, and it
// is on security try 1 of 10.
const stateB = record("prove.attack", [
  ...reviewed,
  entry("plan.write", "2026-12-15T14:40:00Z"), entry("plan.intent-review", "2026-12-15T14:50:00Z"), entry("plan.ready", "2026-12-15T15:00:00Z"),
  entry("approved", "2026-12-15T15:05:00Z"), entry("prove.implement", "2026-12-15T15:30:00Z"), entry("prove.attack", "2026-12-15T16:00:00Z", 1),
  entry("prove.repair", "2026-12-15T16:10:00Z"), entry("prove.attack", "2026-12-15T16:20:00Z", 2), entry("prove.repair", "2026-12-15T16:30:00Z"),
  entry("plan.spec", "2026-12-15T16:40:00Z"), entry("plan.check", "2026-12-15T16:45:00Z"), entry("plan.review", "2026-12-15T16:50:00Z", 1),
  entry("plan.write", "2026-12-15T17:00:00Z"), entry("plan.intent-review", "2026-12-15T17:05:00Z"), entry("plan.ready", "2026-12-15T17:10:00Z"),
  entry("approved", "2026-12-15T17:12:00Z"), entry("prove.implement", "2026-12-15T17:30:00Z"), entry("prove.attack", "2026-12-15T17:50:00Z", 1),
]);

// A run with four boxes jumped back to, a fold, jumps from security and ship, and security stopped as blocked.
function busyHistory(): HistoryEntry[] {
  const steps: HistoryEntry[] = [];
  const add = (...names: string[]) => {
    for (const name of names) {
      const [step, tried] = name.split("#");
      steps.push(entry(step!, new Date(Date.UTC(2026, 11, 15, 9, steps.length)).toISOString(), tried === undefined ? undefined : Number(tried)));
    }
  };
  add("plan.intent", "plan.backend");
  for (let tried = 1; tried <= 5; tried++) add("plan.spec", "plan.check", `plan.review#${tried}`);
  add("plan.write", "plan.intent-review", "plan.ready", "plan.write", "plan.intent-review", "plan.ready", "approved", "prove.implement", "prove.attack#1",
    "plan.intent", "plan.spec", "plan.check", "plan.review#1", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack#1", "prove.repair",
    "prove.attack#2", "prove.implement", "prove.attack#1", "proved", "ship.build", "plan.spec", "plan.check", "plan.review#1", "plan.write", "plan.ready",
    "approved", "prove.implement", "prove.attack#1", "prove.repair", "prove.attack#2", "blocked");
  return steps;
}
const busy = record("blocked", busyHistory(), { note: "the spec needs a decision", tries: { review: 1, attack: 2 } });

// The reviewers' attack: five moves back from the reviewers to the contracts, so three are shown and two fold.
const steps = ["plan.intent", "plan.spec", ...Array.from({ length: 5 }, () => ["plan.review", "plan.spec"]).flat(), "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack"];
const many = { ...record("prove.attack", steps.map((step, k) => entry(step, `2026-12-15T12:${String(k).padStart(2, "0")}:00Z`, step === "plan.review" || step === "prove.attack" ? 1 : undefined))), plans: [] } as ProgressRecord;
many.plans.push({ slug: "many", step: "prove.attack", tries: { review: 1, attack: 1 }, backends: [], history: steps.map((step, k) => entry(step, `2026-12-15T12:${String(k).padStart(2, "0")}:00Z`, step === "plan.review" || step === "prove.attack" ? 1 : undefined)) });
many.active = { kind: "plan", slug: "many" };
const jumpAt = (state: ProgressRecord, at: string) => progressGroups(state).flatMap(group => group.items).find(item => item.jump?.at === at)!.key!;
const selectedMany = jumpAt(many, "2026-12-15T12:09:00Z");

// Two moves back out of security in the same minute, one to the contracts and one to the code and its proof.
const sameMinuteSteps: [string, string][] = [
  ["plan.intent", "15:00:00"], ["plan.spec", "15:01:00"], ["plan.review", "15:02:00"], ["plan.write", "15:03:00"], ["plan.ready", "15:04:00"],
  ["approved", "15:05:00"], ["prove.implement", "15:06:00"], ["prove.attack", "15:10:00"], ["plan.spec", "15:16:00"], ["plan.review", "15:16:10"],
  ["plan.write", "15:16:20"], ["plan.ready", "15:16:25"], ["approved", "15:16:30"], ["prove.implement", "15:16:35"], ["prove.attack", "15:16:40"],
  ["prove.implement", "15:16:50"], ["prove.attack", "15:17:00"],
];
const sameMinute = record("prove.attack", sameMinuteSteps.map(([step, time]) => entry(step, `2026-12-15T${time}Z`, step === "plan.review" || step === "prove.attack" ? 1 : undefined)));
const selectedSameMinute = jumpAt(sameMinute, "2026-12-15T15:16:50Z");

// The same run stopped in security as blocked, and as failed.
const stoppedAs = (outcome: "blocked" | "failed") => {
  const history = ["plan.intent", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", outcome];
  return record(outcome, history.map((step, k) => entry(step, `2026-12-15T12:${String(k).padStart(2, "0")}:00Z`, step === "plan.review" || step === "prove.attack" ? 1 : undefined)), { note: "the spec needs a decision" });
};

const groupsOf = (state: ProgressRecord) => progressGroups(state);
const text = (rows: Span[][]) => rows.map(row => row.map(span => span.text).join(""));
const draw = (state: ProgressRecord, selected: string, width: number, style: RenderStyle = {}) => flowRows({ groups: groupsOf(state), selected }, width, style);
const selectedA = "plan:refunds:2";
const selectedB = jumpAt(stateB, stateB.plans[0]!.history[17]!.at);
const selectedBusy = "fold:plan:refunds:2";

const expected: Record<string, string[]> = {
  A104: [
    "● Plan                     [ ✓ intent ]",
    "                                 │",
    "        ┌────────────────▶[ ✓ contracts ]  redone ×1",
    "        │                        │",
    "        │                < ● reviewers? >  ⟲ 2 of 5",
    "        └─ no: ↩ 14:02 ──────────┤",
    "                                 ┊ yes",
    "                            [ ○ plan ]",
    "                                 ┊",
    "                          < ○ approval? >",
    "                                 ┊ yes",
    "○ Prove                  [ ○ code+proof ]",
    "                                 ┊",
    "                          < ○ security? >◀┄┄┄┄┄┐",
    "                                 ├┄ repair ┄┄┄┄┘",
    "              blocked · stop ◀┄┄┄┼┄┄┄▶ failed · stop",
    "                                 ┊ proven",
    "○ Ship                      [ ○ ship ]",
  ],
  A84: [
    "● Plan                     [ ✓ intent ]",
    "                                 │",
    "        ┌────────────────▶[ ✓ contracts ]  redone ×1",
    "        │                        │",
    "        │                < ● reviewers? >  ⟲ 2 of 5",
    "        └─ no: ↩ 14:02 ──────────┤",
    "                                 ┊ yes",
    "                            [ ○ plan ]",
    "                                 ┊",
    "                          < ○ approval? >",
    "                                 ┊ yes",
    "○ Prove                  [ ○ code+proof ]",
    "                                 ┊",
    "                          < ○ security? >◀┄┄┄┄┄┐",
    "                                 ├┄ repair ┄┄┄┄┘",
    "              blocked · stop ◀┄┄┄┼┄┄┄▶ failed · stop",
    "                                 ┊ proven",
    "○ Ship                      [ ○ ship ]",
  ],
  A64: [
    "● Plan                 [ ✓ intent ]",
    "                             │",
    "        ┌────────────▶[ ✓ contracts ]  redone ×1",
    "        │                    │",
    "        │            < ● reviewers? >  ⟲ 2 of 5",
    "        └─ no: ↩ 14:02 ──────┤",
    "                             ┊ yes",
    "                        [ ○ plan ]",
    "                             ┊",
    "                      < ○ approval? >",
    "                             ┊ yes",
    "○ Prove              [ ○ code+proof ]",
    "                             ┊",
    "                      < ○ security? >◀┄┄┄┄┄┐",
    "                             ├┄ repair ┄┄┄┄┘",
    "                             ├┄▶ blocked · stop",
    "                             ├┄▶ failed · stop",
    "                             ┊ proven",
    "○ Ship                  [ ○ ship ]",
  ],
  A44: [
    "● Plan",
    "[ ✓ intent ]",
    "│",
    "[ ✓ contracts ]",
    "redone ×1",
    "│",
    "< ● reviewers? >",
    "⟲ 2 of 5",
    "├─ no ─▶ ↩ 14:02 to contracts",
    "┊ yes",
    "[ ○ plan ]",
    "┊",
    "< ○ approval? >",
    "┊ yes",
    "○ Prove",
    "[ ○ code+proof ]",
    "┊",
    "< ○ security? >",
    "├┄ repair ┄▶ try again",
    "├┄ blocked ┄▶ stop",
    "├┄ failed ┄▶ stop",
    "┊ proven",
    "○ Ship",
    "[ ○ ship ]",
  ],
  B104: [
    "✓ Plan                     [ ✓ intent ]",
    "                                 │",
    "        ┌────────────────▶[ ✓ contracts ]  redone ×2",
    "        │                        │",
    "        │                < ✓ reviewers? >",
    "        ├─ no: ↩ 14:02 ──────────┤",
    "        │                        │ yes",
    "        │                   [ ✓ plan ]",
    "        │                        │",
    "        │                 < ✓ approval? >",
    "        │                        │ yes",
    "● Prove │                [ ✓ code+proof ]",
    "        │                        │",
    "        │                 < ● security? >◀┄┄┄┄┄┐ try 1 of 10",
    "        └─ edit: ↩ 16:40 ────────┤             ┊",
    "                                 ├┄ repair ┄┄┄┄┘",
    "              blocked · stop ◀┄┄┄┼┄┄┄▶ failed · stop",
    "                                 ┊ proven",
    "○ Ship                      [ ○ ship ]",
  ],
  B84: [
    "✓ Plan                     [ ✓ intent ]",
    "                                 │",
    "        ┌────────────────▶[ ✓ contracts ]  redone ×2",
    "        │                        │",
    "        │                < ✓ reviewers? >",
    "        ├─ no: ↩ 14:02 ──────────┤",
    "        │                        │ yes",
    "        │                   [ ✓ plan ]",
    "        │                        │",
    "        │                 < ✓ approval? >",
    "        │                        │ yes",
    "● Prove │                [ ✓ code+proof ]",
    "        │                        │",
    "        │                 < ● security? >◀┄┄┄┄┄┐ try 1 of 10",
    "        └─ edit: ↩ 16:40 ────────┤             ┊",
    "                                 ├┄ repair ┄┄┄┄┘",
    "              blocked · stop ◀┄┄┄┼┄┄┄▶ failed · stop",
    "                                 ┊ proven",
    "○ Ship                      [ ○ ship ]",
  ],
  B64: [
    "✓ Plan                 [ ✓ intent ]",
    "                             │",
    "        ┌────────────▶[ ✓ contracts ]  redone ×2",
    "        │                    │",
    "        │            < ✓ reviewers? >",
    "        ├─ no: ↩ 14:02 ──────┤",
    "        │                    │ yes",
    "        │               [ ✓ plan ]",
    "        │                    │",
    "        │             < ✓ approval? >",
    "        │                    │ yes",
    "● Prove │            [ ✓ code+proof ]",
    "        │                    │",
    "        │             < ● security? >◀┄┄┄┄┄┐ try 1 of 10",
    "        └─ edit: ↩ 16:40 ────┤             ┊",
    "                             ├┄ repair ┄┄┄┄┘",
    "                             ├┄▶ blocked · stop",
    "                             ├┄▶ failed · stop",
    "                             ┊ proven",
    "○ Ship                  [ ○ ship ]",
  ],
  B44: [
    "✓ Plan",
    "[ ✓ intent ]",
    "│",
    "[ ✓ contracts ]",
    "redone ×2",
    "│",
    "< ✓ reviewers? >",
    "├─ no ─▶ ↩ 14:02 to contracts",
    "│ yes",
    "[ ✓ plan ]",
    "│",
    "< ✓ approval? >",
    "│ yes",
    "● Prove",
    "[ ✓ code+proof ]",
    "│",
    "< ● security? >",
    "try 1 of 10",
    "├─ edit ─▶ ↩ 16:40 to contracts",
    "├┄ repair ┄▶ try again",
    "├┄ blocked ┄▶ stop",
    "├┄ failed ┄▶ stop",
    "┊ proven",
    "○ Ship",
    "[ ○ ship ]",
  ],
  B84ascii: [
    "[x] Plan                    [ [x] intent ]",
    "                                   |",
    "          +===============>[ [x] contracts ]  redone x2",
    "          |                        |",
    "          |               < [x] reviewers? >",
    "          += no: <- 14:02 =========+",
    "          |                        | yes",
    "          |                  [ [x] plan ]",
    "          |                        |",
    "          |                < [x] approval? >",
    "          |                        | yes",
    "[>] Prove |               [ [x] code+proof ]",
    "          |                        |",
    "          |                < [>] security? ><....+ try 1 of 10",
    "          += edit: <- 16:40 =======+             :",
    "                                   +. repair ....+",
    "                blocked - stop <...+...> failed - stop",
    "                                   : proven",
    "[ ] Ship                     [ [ ] ship ]",
  ],

  busy84: [
    "✓ Plan  ┌─────────────────▶[ ✓ intent ]  redone ×1",
    "        │                        │",
    "        │ ┌──────────────▶[ ✓ contracts ]  redone ×5",
    "        │ │                      │",
    "        │ │              < ✓ reviewers? >",
    "        │ │      +1 earlier      │",
    "        │ ├───── no: ↩ 09:08 ────┤",
    "        │ ├───── no: ↩ 09:11 ────┤",
    "        │ ├───── no: ↩ 09:14 ────┤",
    "        │ │                      │ yes",
    "        │ │ ┌──────────────▶[ ✓ plan ]  redone ×1",
    "        │ │ │                    │",
    "        │ │ │             < ✓ approval? >",
    "        │ │ └─── no: ↩ 09:20 ────┤",
    "        │ │                      │ yes",
    "✗ Prove │ │   ┌─────────▶[ ✓ code+proof ]  redone ×1",
    "        │ │   │                  │",
    "        │ │   │           < ✗ security? >◀─────┐",
    "        └─┼───┼─ edit: ↩ 09:26 ──┤             │",
    "          │   └─ edit: ↩ 09:37 ──┤             │",
    "          │                      ├─ 1 repair ──┘",
    "          │                      ├─▶ blocked · stop",
    "          │                      ├┄▶ failed · stop",
    "          │                      ┊ proven",
    "○ Ship    │                 [ ○ ship ]",
    "          └───── edit: ↩ 09:41 ──┘",
  ],
  busy44: [
    "✓ Plan",
    "[ ✓ intent ]",
    "redone ×1",
    "│",
    "[ ✓ contracts ]",
    "redone ×5",
    "│",
    "< ✓ reviewers? >",
    "├─ +1 earlier",
    "├─ no ─▶ ↩ 09:08 to contracts",
    "├─ no ─▶ ↩ 09:11 to contracts",
    "├─ no ─▶ ↩ 09:14 to contracts",
    "│ yes",
    "[ ✓ plan ]",
    "redone ×1",
    "│",
    "< ✓ approval? >",
    "├─ no ─▶ ↩ 09:20 to plan",
    "│ yes",
    "✗ Prove",
    "[ ✓ code+proof ]",
    "redone ×1",
    "│",
    "< ✗ security? >",
    "├─ edit ─▶ ↩ 09:26 to intent",
    "├─ edit ─▶ ↩ 09:37 to code+proof",
    "├─ 1 repair ─▶ try again",
    "├─ blocked ─▶ stop",
    "├┄ failed ┄▶ stop",
    "┊ proven",
    "○ Ship",
    "[ ○ ship ]",
    "└─ edit ─▶ ↩ 09:41 to contracts",
  ],

  many57: [
    "✓ Plan",
    "[ ✓ intent ]",
    "│",
    "[ ✓ contracts ]",
    "redone ×5",
    "│",
    "< ✓ reviewers? >",
    "1 try",
    "├─ +2 earlier",
    "├─ no ─▶ ↩ 12:07 to contracts",
    "├─ no ─▶ ↩ 12:09 to contracts",
    "├─ no ─▶ ↩ 12:11 to contracts",
    "│ yes",
    "[ ✓ plan ]",
    "│",
    "< ✓ approval? >",
    "│ yes",
    "● Prove",
    "[ ✓ code+proof ]",
    "│",
    "< ● security? >",
    "try 1 of 10",
    "├┄ repair ┄▶ try again",
    "├┄ blocked ┄▶ stop",
    "├┄ failed ┄▶ stop",
    "┊ proven",
    "○ Ship",
    "[ ○ ship ]",
  ],
  many57ascii: [
    "[x] Plan",
    "[ [x] intent ]",
    "|",
    "[ [x] contracts ]",
    "redone x5",
    "|",
    "< [x] reviewers? >",
    "1 try",
    "+= +2 earlier",
    "+= no => <- 12:07 to contracts",
    "+= no => <- 12:09 to contracts",
    "+= no => <- 12:11 to contracts",
    "| yes",
    "[ [x] plan ]",
    "|",
    "< [x] approval? >",
    "| yes",
    "[>] Prove",
    "[ [x] code+proof ]",
    "|",
    "< [>] security? >",
    "try 1 of 10",
    "+. repair .> try again",
    "+. blocked .> stop",
    "+. failed .> stop",
    ": proven",
    "[ ] Ship",
    "[ [ ] ship ]",
  ],
  many16: [
    "✓ Plan",
    "[ ✓ intent ]",
    "│",
    "✓ contracts",
    "redone ×5",
    "│",
    "✓ reviewers?",
    "1 try",
    "├─ +2 earlier",
    "contracts 12:07",
    "contracts 12:09",
    "contracts 12:11",
    "│ yes",
    "[ ✓ plan ]",
    "│",
    "✓ approval?",
    "│ yes",
    "● Prove",
    "✓ code+proof",
    "│",
    "● security?",
    "try 1 of 10",
    "repair: retry",
    "├ blocked: stop",
    "├ failed: stop",
    "┊ proven",
    "○ Ship",
    "[ ○ ship ]",
  ],
  many16ascii: [
    "[x] Plan",
    "[ [x] intent ]",
    "|",
    "[x] contracts",
    "redone x5",
    "|",
    "[x] reviewers?",
    "1 try",
    "+= +2 earlier",
    "contracts 12:07",
    "contracts 12:09",
    "contracts 12:11",
    "| yes",
    "[ [x] plan ]",
    "|",
    "[x] approval?",
    "| yes",
    "[>] Prove",
    "[x] code+proof",
    "|",
    "[>] security?",
    "try 1 of 10",
    "repair: retry",
    "+ blocked: stop",
    "+ failed: stop",
    ": proven",
    "[ ] Ship",
    "[ [ ] ship ]",
  ],
  many1: [
    "✓",
    "✓",
    "│",
    "✓",
    "r",
    "│",
    "✓",
    "1",
    "+",
    "c",
    "c",
    "c",
    "│",
    "✓",
    "│",
    "✓",
    "│",
    "●",
    "✓",
    "│",
    "●",
    "t",
    "r",
    "b",
    "f",
    "┊",
    "○",
    "○",
  ],
  many1ascii: [
    "x",
    "x",
    "|",
    "x",
    "r",
    "|",
    "x",
    "1",
    "+",
    "c",
    "c",
    "c",
    "|",
    "x",
    "|",
    "x",
    "|",
    "*",
    "x",
    "|",
    "*",
    "t",
    "r",
    "b",
    "f",
    ":",
    "o",
    "o",
  ],
};

for (const [name, state, selected] of [["A", stateA, selectedA], ["B", stateB, selectedB]] as const) {
  for (const width of [104, 84, 64, 44]) {
    test(`state ${name} at ${width} columns draws the flow chart the design shows`, () => {
      assert.deepEqual(text(draw(state, selected, width)), expected[`${name}${width}`]);
    });
  }
}

test("in ASCII, the flow chart swaps only the symbols", () => {
  assert.deepEqual(text(draw(stateB, selectedB, 84, { ascii: true })), expected.B84ascii);
});

test("return lines into four boxes cross where they must, and a run blocked in security takes its blocked exit", () => {
  assert.deepEqual(text(draw(busy, selectedBusy, 84)), expected.busy84);
  assert.deepEqual(text(draw(busy, selectedBusy, 44)), expected.busy44);
});

for (const width of [57, 16, 1]) {
  test(`at ${width} columns the same run takes the same layout in Unicode and ASCII, each box keeping its mark`, () => {
    assert.deepEqual(text(draw(many, selectedMany, width)), expected[`many${width}`]);
    assert.deepEqual(text(draw(many, selectedMany, width, { ascii: true })), expected[`many${width}ascii`]);
  });
}

const states = [["A", stateA, selectedA], ["B", stateB, selectedB], ["busy", busy, selectedBusy], ["many", many, selectedMany]] as const;
const styles = [["Unicode", {}], ["ASCII", { ascii: true }]] as const;

test("no row is wider than the width, at every width from 1 to 120, in Unicode and ASCII", () => {
  for (const [name, state, selected] of states) {
    for (const [styleName, style] of styles) {
      for (let width = 1; width <= 120; width++) {
        for (const row of text(draw(state, selected, width, style))) {
          assert.ok([...row].length <= width, `${name} ${styleName} ${width}: ${row}`);
          if (style === styles[1][1]) assert.match(row, /^[\x20-\x7e]*$/, `${name} ASCII ${width}: ${row}`);
        }
      }
    }
  }
});

/** Each row's kind of line: what a row draws with its symbols, the same in both styles. */
const lineKinds = (rows: string[], ascii: boolean) => rows.map(row => [...row].map(ch => /[ ]/.test(ch) ? " " : ascii ? (/[|:+=.<>\-]/.test(ch) ? "-" : "a") : (/[│┊├┤┼┌└┐┘─┄▶◀·]/.test(ch) ? "-" : "a")).join("").replace(/a+/g, "a").replace(/-+/g, "-"));

test("at every width the ASCII chart has the rows of the Unicode chart, with its return lines or its branches alike", () => {
  for (const [name, state, selected] of states) {
    for (let width = 1; width <= 120; width++) {
      const unicode = text(draw(state, selected, width));
      const ascii = text(draw(state, selected, width, { ascii: true }));
      assert.equal(ascii.length, unicode.length, `${name} ${width}: row count`);
      const railed = (rows: string[]) => rows.some(row => /[┌+][─=]+[▶>]/.test(row));
      assert.equal(railed(ascii), railed(unicode), `${name} ${width}: return lines in one style only`);
      if (width >= 40) assert.deepEqual(lineKinds(ascii, true).map(kind => kind === "" ? "" : "row"), lineKinds(unicode, false).map(kind => kind === "" ? "" : "row"), `${name} ${width}`);
    }
  }
});

/** The text that names an item in the chart: a box's mark and name, a jump's time, or a fold's count. */
function anchor(item: ProgressItem, style: RenderStyle): string {
  if (item.jump !== undefined) return clockOf(item.jump.at);
  if (item.folded !== undefined) return `+${item.folded} earlier`;
  const question = item.milestone === 2 || item.milestone === 4 || item.milestone === 6;
  return `${statusMark(item.status, style)} ${milestoneShortNames[item.milestone!]}${question ? "?" : ""}`;
}

const keyed = (groups: readonly ProgressGroup[]) => groups.flatMap(group => group.items).filter(item => item.key !== undefined);
const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("each item that has a key is drawn exactly once, in the order progressGroups lists them", () => {
  for (const [name, state, selected] of states) {
    for (const [, style] of styles) {
      for (let width = 40; width <= 120; width++) {
        const rows = text(draw(state, selected, width, style));
        const places = keyed(groupsOf(state)).map(item => {
          const found = rows.flatMap((row, y) => [...row.matchAll(new RegExp(escaped(anchor(item, style)), "g"))].map(match => [y, match.index] as const));
          assert.equal(found.length, 1, `${name} ${width}: ${anchor(item, style)} drawn ${found.length} times`);
          return found[0]!;
        });
        for (let k = 1; k < places.length; k++) {
          const [before, after] = [places[k - 1]!, places[k]!];
          assert.ok(before[0] < after[0] || (before[0] === after[0] && before[1] < after[1]), `${name} ${width}: item ${k} out of order`);
        }
      }
    }
  }
});

test("a narrow branch keeps the box it went back to before its time: its whole name from 16 columns, its time from 9", () => {
  for (const [name, state, selected] of states) {
    const jumps = keyed(groupsOf(state)).filter(item => item.jump !== undefined);
    for (const [styleName, style] of styles) {
      for (let width = 9; width <= 56; width++) {
        const rows = text(draw(state, selected, width, style));
        for (const jump of jumps) {
          const row = rows.filter(shown => shown.includes(clockOf(jump.jump!.at)));
          assert.equal(row.length, 1, `${name} ${styleName} ${width}: ${clockOf(jump.jump!.at)}`);
          if (width >= 16) assert.ok(row[0]!.includes(milestoneShortNames[jump.jump!.to]!), `${name} ${styleName} ${width}: ${row[0]}`);
        }
      }
    }
  }
});

test("branches to different boxes read differently at every width from 3 to 120, in both styles, even in the same minute", () => {
  for (const [name, state] of [...states, ["same minute", sameMinute, selectedSameMinute]] as const) {
    const jumps = keyed(groupsOf(state)).filter(item => item.jump !== undefined);
    for (const [styleName, style] of styles) {
      for (let width = 1; width <= 120; width++) {
        const rows = text(draw(state, "", width, style));
        const rowOf = (jump: ProgressItem) => draw(state, jump.key!, width, style).findIndex(row => row.some(piece => piece.tone === "selected"));
        const shown = jumps.map(jump => ({ to: jump.jump!.to, row: rows[rowOf(jump)]! }));
        if (width < 3) continue;
        for (const one of shown) {
          for (const other of shown) {
            if (one.to !== other.to) assert.notEqual(one.row, other.row, `${name} ${styleName} ${width}: ${one.row}`);
          }
        }
      }
    }
  }
});

test("without colour, a run blocked in security and one that failed there draw different charts at every width, in both styles", () => {
  for (const [styleName, style] of styles) {
    for (let width = 1; width <= 120; width++) {
      const [blocked, failed] = [text(draw(stoppedAs("blocked"), "", width, style)), text(draw(stoppedAs("failed"), "", width, style))];
      assert.notDeepEqual(blocked, failed, `${styleName} ${width}`);
    }
  }
  assert.deepEqual(text(draw(stoppedAs("blocked"), "", 16)).slice(-5, -3), ["✗ blocked: stop", "├ failed: stop"]);
  assert.deepEqual(text(draw(stoppedAs("failed"), "", 16)).slice(-5, -3), ["├ blocked: stop", "✗ failed: stop"]);
  assert.deepEqual(text(draw(stoppedAs("failed"), "", 16, { ascii: true })).slice(-5, -3), ["+ blocked: stop", "[!] failed: stop"]);
  assert.deepEqual(text(draw(stoppedAs("blocked"), "", 44)).slice(-5, -3), ["├─ blocked ─▶ stop", "├┄ failed ┄▶ stop"]);
  const unrecorded = (outcome: "blocked" | "failed") => record(outcome, [], { note: "the spec needs a decision" });
  for (const [styleName, style] of styles) {
    for (let width = 1; width <= 120; width++) assert.notDeepEqual(text(draw(unrecorded("blocked"), "", width, style)), text(draw(unrecorded("failed"), "", width, style)), `no history, ${styleName} ${width}`);
  }
});

test("two moves back in the same minute name their boxes first when the room is tight", () => {
  for (const ascii of [false, true]) {
    const rows = (width: number) => text(draw(sameMinute, selectedSameMinute, width, { ascii }));
    assert.deepEqual(rows(9).filter(row => row.includes("15:16")), ["con 15:16", "cod 15:16"]);
    assert.deepEqual(rows(16).filter(row => row.includes("15:16")), ["contracts 15:16", "code+proof 15:16"]);
    assert.deepEqual(rows(3).filter(row => row === "con" || row === "cod"), ["con", "cod"]);
  }
});

test("at every width, in both styles, each box keeps its mark and the selected item shows as selected", () => {
  const narrow: Readonly<Record<string, string>> = { done: "x", now: "*", "to-do": "o", stopped: "!" };
  for (const [name, state, selected] of states) {
    const boxes = groupsOf(state).flatMap(group => group.items).filter(item => item.milestone !== undefined);
    for (const [styleName, style] of styles) {
      for (let width = 1; width <= 120; width++) {
        const rows = draw(state, selected, width, style);
        const chosen = rows.flat().filter(piece => piece.tone === "selected");
        assert.equal(chosen.length, 1, `${name} ${styleName} ${width}: ${JSON.stringify(chosen)}`);
        assert.notEqual(chosen[0]!.text.trim(), "", `${name} ${styleName} ${width}`);
        if (width >= 57) continue;
        const leading = text(rows).map(row => /^\[.\](?: |$)/.test(row) ? row.slice(0, 3) : /^(?:[[<] )?(\[.\]|.)/u.exec(row)?.[1] ?? "");
        let next = 0;
        for (const mark of leading) if (next < boxes.length && [statusMark(boxes[next]!.status, style), narrow[boxes[next]!.status]].includes(mark)) next++;
        assert.equal(next, boxes.length, `${name} ${styleName} ${width}: ${next} of ${boxes.length} boxes keep their marks`);
      }
    }
  }
});

test("the selected item's label, and only it, has the tone selected", () => {
  const cases = [[stateA, selectedA, "reviewers?"], [stateB, selectedB, "↩ 16:40"], [busy, selectedBusy, "+1 earlier"]] as const;
  for (const [state, selected, label] of cases) {
    for (const width of [104, 64, 44]) {
      const chosen = draw(state, selected, width).flat().filter(span => span.tone === "selected");
      assert.deepEqual(chosen, [{ text: label, tone: "selected" }], `${label} at ${width}`);
    }
  }
});

test("colour goes on marks, travelled lines and status words; labels are plain when done, strong now, muted to do", () => {
  const rows = draw(stateA, "", 84);
  assert.deepEqual(rows[0], [
    { text: "●", tone: "now" }, { text: " " }, { text: "Plan", tone: "strong" }, { text: " ".repeat(21) },
    { text: "[ ", tone: "muted" }, { text: "✓", tone: "done" }, { text: " intent" }, { text: " ]", tone: "muted" },
  ]);
  assert.deepEqual(rows[4], [
    { text: " ".repeat(8) }, { text: "│", tone: "done" }, { text: " ".repeat(16) }, { text: "< ●", tone: "now" }, { text: " " },
    { text: "reviewers?", tone: "strong" }, { text: " >", tone: "now" }, { text: "  " }, { text: "⟲ 2 of 5", tone: "now" },
  ]);
  assert.deepEqual(rows[5], [{ text: " ".repeat(8) }, { text: "└─ no: ↩ 14:02 ──────────┤", tone: "done" }]);
  assert.deepEqual(rows[6], [{ text: " ".repeat(33) }, { text: "┊ yes", tone: "muted" }]);
  assert.deepEqual(rows[7], [{ text: " ".repeat(28) }, { text: "[ ", tone: "muted" }, { text: "○", tone: "to-do" }, { text: " " }, { text: "plan ]", tone: "muted" }]);
});

test("a width that isn't a whole number of columns of at least one draws nothing; any safe width from 70 on draws the chart for 70", () => {
  for (const [styleName, style] of styles) {
    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2.5, 0, -3, 2 ** 53, -(2 ** 53)]) {
      assert.deepEqual(draw(stateB, selectedB, width, style), [], `${styleName} ${width}`);
    }
    for (const width of [10 ** 15, Number.MAX_SAFE_INTEGER]) {
      assert.deepEqual(draw(stateB, selectedB, width, style), draw(stateB, selectedB, 120, style), `${styleName} ${width}`);
    }
  }
});

test("a plan with no milestones draws nothing", () => {
  assert.deepEqual(flowRows({ groups: [] }, 80, {}), []);
});
