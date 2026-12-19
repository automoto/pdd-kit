import assert from "node:assert/strict";
import { test } from "node:test";
import { mermaidChart, mermaidLabel, spotApprovalAnswersYes, spotApprovalDiamond, spotClockCleaned, spotDoneToDone, spotDuplicateMilestone, spotDoneToStopped, spotDottedAhead, spotEditBack, spotLabelCleaned, spotLabelKeeps, spotLabelSyntaxGone, spotKeptBetweenPhantoms, spotMoveBack, spotNoPhantomStation, spotNoPhantomTarget, spotNoStations, spotOneStation, spotOnlyMovesBack, spotRedoneBox, spotReviewersDiamond, spotSecurityWayOut, spotSolidProven, spotSparseInOrder, spotStoppedSecurity, spotTwoStations } from "./mermaid.ts";

// The proof tests are in mermaid.ts, beside the helpers their contracts name; these run them and refute their wrong twins.
test("spotReviewersDiamond", () => assert.equal(spotReviewersDiamond(), "  m2{\"● reviewers? · try 2 of 5\"}:::now"));
test("spotApprovalDiamond", () => assert.equal(spotApprovalDiamond(), "  m4{\"○ approval?\"}:::todo"));
test("spotRedoneBox", () => assert.equal(spotRedoneBox(), "  m1([\"✓ contracts · redone ×2\"]):::done"));
test("spotStoppedSecurity", () => assert.equal(spotStoppedSecurity(), "  m6{\"✗ security? · try 3 of 10\"}:::stopped"));
test("spotDottedAhead", () => assert.equal(spotDottedAhead(), "  m2{\"● reviewers? · try 2 of 5\"}:::now -.->|yes| m3([\"○ plan\"]):::todo"));
test("spotApprovalAnswersYes", () => assert.equal(spotApprovalAnswersYes(), "  m4{\"● approval?\"}:::now -.->|yes| m5([\"○ code+proof\"]):::todo"));
test("spotSolidProven", () => assert.equal(spotSolidProven(), "  m6{\"✓ security? · 2 tries\"}:::done -->|proven| m7([\"● ship\"]):::now"));
test("spotDoneToDone", () => assert.equal(spotDoneToDone(), "  m0([\"✓ intent\"]):::done --> m1([\"✓ contracts\"]):::done"));
test("spotDoneToStopped", () => assert.equal(spotDoneToStopped(), "  m5([\"✓ code+proof\"]):::done --> m6{\"✗ security? · try 3 of 10\"}:::stopped"));
test("spotMoveBack", () => assert.equal(spotMoveBack(), "  m2 ==>|\"no · ↩ 14:02\"| m1"));
test("spotEditBack", () => assert.equal(spotEditBack(), "  m6 ==>|\"edit · ↩ 16:40\"| m1"));
test("spotClockCleaned", () => assert.equal(spotClockCleaned(), "  m1 ==>|\"edit · ↩ 14:02 m0 evil pwn\"| m0"));
test("spotLabelCleaned", () => assert.equal(spotLabelCleaned(), "a b c"));
test("spotLabelSyntaxGone", () => assert.equal(spotLabelSyntaxGone(), "a b c d e f g h i j k l m n o p"));
test("spotLabelKeeps", () => assert.equal(spotLabelKeeps(), "✓ é·x+y"));
test("spotTwoStations", () => assert.deepEqual(spotTwoStations(), [
  "flowchart LR",
  "  m0([\"✓ intent\"]):::done --> m1([\"● contracts · redone ×1\"]):::now",
  "  m1 ==>|\"edit · ↩ 14:02\"| m0",
  "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37",
  "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px",
  "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e",
  "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3",
]));
test("spotOneStation", () => assert.deepEqual(spotOneStation(), [
  "flowchart LR",
  "  m0([\"● intent\"]):::now",
  "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37",
  "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px",
  "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e",
  "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3",
]));
test("spotNoStations", () => assert.deepEqual(spotNoStations(), []));
test("spotNoPhantomStation", () => assert.deepEqual(spotNoPhantomStation().length, 6));
test("spotDuplicateMilestone", () => assert.equal(spotDuplicateMilestone(), false));
test("spotSparseInOrder", () => assert.equal(spotSparseInOrder(), true));
test("spotOnlyMovesBack", () => assert.deepEqual(spotOnlyMovesBack().slice(1, 3), ["  m0([\"✓ intent · redone ×1\"]):::done --> m1([\"● contracts\"]):::now", "  m1 ==>|\"edit · ↩ 14:03\"| m0"]));
test("spotOnlyMovesBack draws seven lines", () => assert.equal(spotOnlyMovesBack().length, 7));
test("spotNoPhantomTarget", () => assert.deepEqual(spotNoPhantomTarget().length, 6));
test("spotKeptBetweenPhantoms", () => assert.deepEqual(spotKeptBetweenPhantoms().slice(0, 3), [
  "flowchart LR",
  "  m0([\"✓ intent\"]):::done --> m1([\"● contracts · redone ×1\"]):::now",
  "  m1 ==>|\"edit · ↩ 14:05\"| m0",
]));
test("spotSecurityWayOut", () => assert.deepEqual(spotSecurityWayOut(), [
  "flowchart LR",
  "  m5([\"✓ code+proof\"]):::done --> m6{\"● security?\"}:::now",
  "  m6 -.->|blocked or failed| x([\"stops\"]):::todo",
  "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37",
  "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px",
  "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e",
  "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3",
]));

// A label of any length is cleaned in one pass: the old regular expressions took 20,000 characters, and so does the loop.
test("mermaidLabel cleans a 20,000-character label", () => {
  const long = "a".repeat(20_000);
  assert.equal(mermaidLabel(long), long);
  assert.equal(mermaidLabel(` ${"ab \n".repeat(20_000)}`), Array.from({ length: 20_000 }, () => "ab").join(" "));
  assert.equal(mermaidChart([{ milestone: 1, status: "now", tries: "x".repeat(30_000), redone: 0 }], [])[1], `  m1([\"● contracts · ${"x".repeat(30_000)}\"]):::now`);
});

// mermaidLabel cleans as the regular expressions it replaced did, on every character of the Basic Multilingual Plane
// and on strings built from the characters that matter: lsc's Lean reads a string as its characters, so the proof says
// what JavaScript does only for such strings.
test("mermaidLabel cleans as the regular expressions did", () => {
  const before = (text: string) => text.replace(/["\r\n\\[\]{}()<>|#;]/g, " ").replace(/\s+/g, " ").trim();
  for (let code = 0; code < 0x10000; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const c = String.fromCharCode(code);
    for (const text of [c, `a${c}b`, ` ${c} `]) assert.equal(mermaidLabel(text), before(text), `U+${code.toString(16)}`);
  }
  const parts = [" ", "\t", "\n", "\r", "\u00a0", "\u2003", "\ufeff", "\"", "[", "}", "|", "#", ";", "a", "✓", "·", "×", "↩", "z9"];
  let seed = 7;
  for (let round = 0; round < 20000; round++) {
    let text = "";
    const length = round % 12;
    for (let at = 0; at < length; at++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      text += parts[seed % parts.length]!;
    }
    assert.equal(mermaidLabel(text), before(text), JSON.stringify(text));
  }
});

// pdd_refute: decision_drawn_as_box
//@ skip
//@ ensures \result === "  m2([\"● reviewers? · try 2 of 5\"]):::now"
export function refuteReviewersDiamond(): string {
  return spotReviewersDiamond();
}

// pdd_refute: approval_drawn_as_box
//@ skip
//@ ensures \result === "  m4([\"○ approval?\"]):::todo"
export function refuteApprovalDiamond(): string {
  return spotApprovalDiamond();
}

// pdd_refute: redone_count_dropped
//@ skip
//@ ensures \result === "  m1([\"✓ contracts\"]):::done"
export function refuteRedoneBox(): string {
  return spotRedoneBox();
}

// pdd_refute: stopped_drawn_as_now
//@ skip
//@ ensures \result === "  m6{\"✗ security? · try 3 of 10\"}:::now"
export function refuteStoppedSecurity(): string {
  return spotStoppedSecurity();
}

// pdd_refute: step_ahead_drawn_solid
//@ skip
//@ ensures \result === "  m2{\"● reviewers? · try 2 of 5\"}:::now -->|yes| m3([\"○ plan\"]):::todo"
export function refuteDottedAhead(): string {
  return spotDottedAhead();
}

// pdd_refute: approval_answers_nothing
//@ skip
//@ ensures \result === "  m4{\"● approval?\"}:::now -.-> m5([\"○ code+proof\"]):::todo"
export function refuteApprovalAnswersYes(): string {
  return spotApprovalAnswersYes();
}

// pdd_refute: security_answers_yes
//@ skip
//@ ensures \result === "  m6{\"✓ security? · 2 tries\"}:::done -->|yes| m7([\"● ship\"]):::now"
export function refuteSolidProven(): string {
  return spotSolidProven();
}

// pdd_refute: done_step_drawn_dotted
//@ skip
//@ ensures \result === "  m0([\"✓ intent\"]):::done -.-> m1([\"✓ contracts\"]):::done"
export function refuteDoneToDone(): string {
  return spotDoneToDone();
}

// pdd_refute: stopped_step_drawn_dotted
//@ skip
//@ ensures \result === "  m5([\"✓ code+proof\"]):::done -.-> m6{\"✗ security? · try 3 of 10\"}:::stopped"
export function refuteDoneToStopped(): string {
  return spotDoneToStopped();
}

// pdd_refute: move_back_without_its_answer
//@ skip
//@ ensures \result === "  m2 ==>|\"↩ 14:02\"| m1"
export function refuteMoveBack(): string {
  return spotMoveBack();
}

// pdd_refute: security_move_back_answers_no
//@ skip
//@ ensures \result === "  m6 ==>|\"no · ↩ 16:40\"| m1"
export function refuteEditBack(): string {
  return spotEditBack();
}

// pdd_refute: clock_left_raw
//@ skip
//@ ensures \result === "  m1 ==>|\"edit · ↩ 14:02\"| m0\n  evil[\"pwn\"| m0"
export function refuteClockCleaned(): string {
  return spotClockCleaned();
}

// pdd_refute: label_keeps_quotes
//@ skip
//@ ensures \result === "a \"b\" [c]"
export function refuteLabelCleaned(): string {
  return spotLabelCleaned();
}

// pdd_refute: label_drops_what_it_should_keep
//@ skip
//@ ensures \result === ""
export function refuteLabelKeeps(): string {
  return spotLabelKeeps();
}

// pdd_refute: way_out_without_security
//@ skip
//@ ensures \result[2] === "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
export function refuteTwoStations(): string[] {
  return spotTwoStations();
}

// pdd_refute: lone_station_draws_a_way_out
//@ skip
//@ ensures \result.length === 7
export function refuteOneStation(): string[] {
  return spotOneStation();
}

// pdd_refute: no_stations_still_draw_the_way_out
//@ skip
//@ ensures \result.length === 7
export function refuteNoStations(): string[] {
  return spotNoStations();
}

// pdd_refute: hash_kept_in_a_label
//@ skip
//@ ensures \result === "a b c d e f g h i j k l m n#o p"
export function refuteLabelSyntaxGone(): string {
  return spotLabelSyntaxGone();
}

// pdd_refute: security_drawn_without_its_way_out
//@ skip
//@ ensures \result.length === 6
export function refuteSecurityWayOut(): string[] {
  return spotSecurityWayOut();
}

// pdd_refute: phantom_station_drawn
//@ skip
//@ ensures \result.length === 7
export function refuteNoPhantomStation(): string[] {
  return spotNoPhantomStation();
}

// pdd_refute: phantom_move_drawn_first
//@ skip
//@ ensures \result[2] === "  m6 ==>|\"edit · ↩ 14:02\"| m0"
export function refuteKeptBetweenPhantoms(): string[] {
  return spotKeptBetweenPhantoms();
}

// pdd_refute: phantom_target_drawn
//@ skip
//@ ensures \result.length === 7
export function refuteNoPhantomTarget(): string[] {
  return spotNoPhantomTarget();
}

// pdd_refute: duplicate_milestone_in_order
//@ skip
//@ ensures \result === true
export function refuteDuplicateMilestone(): boolean {
  return spotDuplicateMilestone();
}

// pdd_refute: sparse_stations_refused
//@ skip
//@ ensures \result === false
export function refuteSparseInOrder(): boolean {
  return spotSparseInOrder();
}

// pdd_refute: forward_move_drawn
//@ skip
//@ ensures \result[2] === "  m0 ==>|\"edit · ↩ 14:02\"| m1"
export function refuteOnlyMovesBack(): string[] {
  return spotOnlyMovesBack();
}

// pdd_refute: self_move_drawn
//@ skip
//@ ensures \result.length === 8
export function refuteOnlyMovesBackCount(): string[] {
  return spotOnlyMovesBack();
}
