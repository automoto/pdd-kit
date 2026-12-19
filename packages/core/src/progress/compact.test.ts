import assert from "node:assert/strict";
import { test } from "node:test";
import { compactDrawing, statusWord, countAt, cutMark, digitChar, digitsOf, flagAt, hookRowAt, joinAll, labelFor, lineRun, pickWords, pieceAt, plainChar, statusAt, stringAt, tensOf, wordsIn } from "./compact.ts";
import { hookGlyph, hookRowCount, hookRows, isRunAt, lineGlyph, lineMarkOf, pitchFor, runStation, stageOf, stagesShown } from "./compact-rules.ts";
import { milestoneShortName } from "./marks.ts";

// The compact line's proof tests. Each goes through the contracts alone: compact.ts's drawing and label, and the rules'
// contracts they name. The helpers come first, because lsc declares an imported function where the file first calls it,
// and a contract can only name what is declared before it. State A is the design's: the reviewers on their second try
// after one move back to the contracts.

// pdd_spot: Reading past an array's end gives to do, 0, nothing, false, -1 and an empty piece.
//@ ensures \result === true
export function spotReadPastEnd(): boolean {
  return statusAt(["done"], 1) === "to-do" && countAt([2], 1) === 0 && stringAt(["2"], 1) === "" && !flagAt([true], 1) && hookRowAt([0], 1) === -1 && pieceAt([], 0).text === "" && pickWords([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"]], 2).length === 1;
}

// pdd_spot: The tens digit of 57 is 5.
//@ ensures \result === "5"
export function spotTens(): string {
  return digitChar(tensOf(57));
}

// pdd_spot: A count reads as its decimal digits.
//@ ensures \result === "42"
export function spotDigits(): string {
  return digitsOf(42);
}

// pdd_spot: Printable ASCII and "×" are plain; a wide character is not.
//@ ensures \result === true
export function spotPlainText(): boolean {
  return plainChar("×") && plainChar("~") && plainChar(" ") && !plainChar("界");
}

// pdd_spot: A station's words start with its status in the checklist's words: to do.
//@ ensures \result === "to do"
export function spotStatusWord(): string {
  return statusWord("to-do");
}

// pdd_spot: The checklist's words join with a comma and a space.
//@ ensures \result === "now, try 2 of 5"
export function spotJoinWords(): string {
  return joinAll(["now", "try 2 of 5"]);
}

// pdd_spot: The words follow a name after a space, in parentheses.
//@ ensures \result === " (now)"
export function spotWordsInParentheses(): string {
  return wordsIn(["now"]);
}

// pdd_spot: In ASCII a cut name ends in a dot.
//@ ensures \result === "."
export function spotCutMarkAscii(): string {
  return cutMark(true);
}

// pdd_spot: With room for all of them, the label keeps every word.
//@ ensures \result === " (now, try 2 of 5)"
export function spotLabelKeepsWords(): string {
  return labelFor("reviewers", ["now", "try 2 of 5"], 30, false).tail;
}

// pdd_spot: Without room for all of them, the label drops words from the end.
//@ ensures \result === " (now)"
export function spotLabelDropsWords(): string {
  return labelFor("reviewers", ["now", "try 2 of 5"], 18, false).tail;
}

// pdd_spot: A name longer than its room is cut to it, ending in an ellipsis.
//@ ensures \result === "secur…"
export function spotLabelCut(): string {
  return labelFor("security", ["stopped"], 6, false).head;
}

// pdd_spot: Words that fit the room exactly stay.
//@ ensures \result === " (now)"
export function spotLabelExactFit(): string {
  return labelFor("intent", ["now"], 12, false).tail;
}

// pdd_spot: The line's glyphs: stopped in ASCII, a reached and an unreached column, the ASCII hook and a dotted run.
//@ ensures \result === "!━-<-x┄┄"
export function spotGlyphs(): string {
  return lineMarkOf("stopped", true) + lineGlyph(true, false) + lineGlyph(false, true) + hookGlyph(true) + lineRun(false, false).slice(0, 2);
}

// pdd_spot: State A at 40 columns: the gap is 4, the run is at the reviewers in Plan, one hook row, and Ship's name shows.
//@ ensures \result === true
export function spotStateALayout(): boolean {
  return pitchFor(40) === 4 && runStation(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"]) === 2 && stageOf(2) === 0 && isRunAt("now") && milestoneShortName(2) === "reviewers" && hookRowCount(hookRows([0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], 4, 40)) === 1 && stagesShown(4, 40, 0).ship;
}

// pdd_spot: A milestone done is a check mark.
//@ ensures \result === "✓"
export function spotDoneMark(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 1).text;
}

// pdd_spot: In ASCII the milestone under way is a star.
//@ ensures \result === "*"
export function spotNowMarkAscii(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, true, true).line, 9).text;
}

// pdd_spot: A milestone to do is an open circle.
//@ ensures \result === "○"
export function spotToDoMark(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 13).text;
}

// pdd_spot: A stopped milestone is a cross.
//@ ensures \result === "✗"
export function spotStoppedMark(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "stopped", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["stopped"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 25).text;
}

// pdd_spot: The line into a milestone reached is solid.
//@ ensures \result === "━"
export function spotSolidGap(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 2).text;
}

// pdd_spot: The line into a milestone to do is dotted.
//@ ensures \result === "┄"
export function spotDottedGap(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 10).text;
}

// pdd_spot: At a gap of 4 the gap's middle is one column of the line.
//@ ensures \result === "━"
export function spotGapMiddle(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 3).text;
}

// pdd_spot: Without colour the selected mark stands between brackets.
//@ ensures \result === "[]"
export function spotSelectedBrackets(): string {
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 2, [false, false, false, false, false, false, false, false], 40, false, false).line, 8).text + pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 2, [false, false, false, false, false, false, false, false], 40, false, false).line, 10).text;
}

// pdd_spot: The contracts, moved back to once, have the hook ↩×1.
//@ ensures \result === "↩×1"
export function spotHookText(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 4).text;
}

// pdd_spot: The contracts' hook stands at their column, 6.
//@ ensures \result === 6
export function spotHookColumn(): number {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 4).col;
}

// pdd_spot: No move went back to intent, so it has no hook.
//@ ensures \result === ""
export function spotNoHookIntent(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 1).text;
}

// pdd_spot: At 20 columns two touching hooks stack: the contracts' goes on the top row.
//@ ensures \result === 0
export function spotHooksStack(): number {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [1, 1, 0, 0, 0, 0, 0, 0], ["1", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).hooks, 4).row;
}

// pdd_spot: A hook holding the selected move back is in the selected tone.
//@ ensures \result === "selected"
export function spotChosenHookTone(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, true, false, false, false, false, false, false], 40, false, true).hooks, 4).tone;
}

// pdd_spot: Without colour the selected hook stands between brackets.
//@ ensures \result === "[]"
export function spotChosenHookBrackets(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, true, false, false, false, false, false, false], 40, false, false).hooks, 3).text + pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, true, false, false, false, false, false, false], 40, false, false).hooks, 5).text;
}

// pdd_spot: With no move back the drawing is the line, the label and the stage names.
//@ ensures \result === 3
export function spotNoHooksNoRows(): number {
  const none = -1;
  return compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).rows;
}

// pdd_spot: At 40 columns the label keeps the reviewers' words.
//@ ensures \result === " (now, try 2 of 5)"
export function spotLabelWords(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 1).text;
}

// pdd_spot: At 24 columns the label keeps only the words that fit.
//@ ensures \result === " (now)"
export function spotLabelWordsDropped(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 24, false, true).label, 1).text;
}

// pdd_spot: At 20 columns a run stopped at security cuts its name at the edge.
//@ ensures \result === "secur…"
export function spotLabelCutAtEdge(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "stopped", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["stopped"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).label, 0).text;
}

// pdd_spot: A finished run is labelled at ship.
//@ ensures \result === "ship"
export function spotFinishedLabel(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "done", "done"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 0).text;
}

// pdd_spot: At 20 columns Ship's name would touch Prove's, so a run in Plan leaves it out.
//@ ensures \result === ""
export function spotShipLeftOut(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).stages, 2).text;
}

// pdd_spot: The stage the run is under way in is in the strong tone.
//@ ensures \result === "strong"
export function spotStrongStage(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).stages, 0).tone;
}

// pdd_spot: With nothing selected the reviewers' mark keeps its own tone.
//@ ensures \result === "now"
export function spotNothingSelected(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 9).tone;
}

// pdd_spot: The selected mark is in the selected tone.
//@ ensures \result === "selected"
export function spotSelectedMarkTone(): string {
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 2, [false, false, false, false, false, false, false, false], 40, false, true).line, 9).tone;
}

// pdd_spot: At 20 columns a count of 99 at security keeps its hook, whole.
//@ ensures \result === "↩×99"
export function spotHook99(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 99, 0], ["0", "0", "0", "0", "0", "0", "99", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).hooks, 19).text;
}

// pdd_spot: A finished run's stage, Ship, is the bold one.
//@ ensures \result === "strong"
export function spotFinishedStage(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "done", "done"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"]], none, [false, false, false, false, false, false, false, false], 40, false, true).stages, 2).tone;
}

// pdd_spot: From 22 columns a run stopped at security names it whole.
//@ ensures \result === "security"
export function spotWholeNameAt22(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "stopped", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["stopped"], ["to do"]], none, [false, false, false, false, false, false, false, false], 22, false, true).label, 0).text;
}

// pdd_spot: With a station selected, no hook is in the selected tone.
//@ ensures \result === "done"
export function spotStationSelectedNoHook(): string {
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 1, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 4).tone;
}

// pdd_spot: A run under way at intent names it with its own status's words.
//@ ensures \result === " (now)"
export function spotRunAtIntent(): string {
  const none = -1;
  return pieceAt(compactDrawing(["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["now"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 1).text;
}

// pdd_spot: The label of a milestone under way is in the strong tone.
//@ ensures \result === "strong"
export function spotLabelTone(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 0).tone;
}

test("spotReadPastEnd", () => assert.equal(spotReadPastEnd(), true));
test("spotTens", () => assert.equal(spotTens(), "5"));
test("spotDigits", () => assert.equal(spotDigits(), "42"));
test("spotPlainText", () => assert.equal(spotPlainText(), true));
test("spotStatusWord", () => assert.equal(spotStatusWord(), "to do"));
test("spotJoinWords", () => assert.equal(spotJoinWords(), "now, try 2 of 5"));
test("spotWordsInParentheses", () => assert.equal(spotWordsInParentheses(), " (now)"));
test("spotCutMarkAscii", () => assert.equal(spotCutMarkAscii(), "."));
test("spotLabelKeepsWords", () => assert.equal(spotLabelKeepsWords(), " (now, try 2 of 5)"));
test("spotLabelDropsWords", () => assert.equal(spotLabelDropsWords(), " (now)"));
test("spotLabelCut", () => assert.equal(spotLabelCut(), "secur…"));
test("spotLabelExactFit", () => assert.equal(spotLabelExactFit(), " (now)"));
test("spotGlyphs", () => assert.equal(spotGlyphs(), "!━-<-x┄┄"));
test("spotStateALayout", () => assert.equal(spotStateALayout(), true));
test("spotDoneMark", () => assert.equal(spotDoneMark(), "✓"));
test("spotNowMarkAscii", () => assert.equal(spotNowMarkAscii(), "*"));
test("spotToDoMark", () => assert.equal(spotToDoMark(), "○"));
test("spotStoppedMark", () => assert.equal(spotStoppedMark(), "✗"));
test("spotSolidGap", () => assert.equal(spotSolidGap(), "━"));
test("spotDottedGap", () => assert.equal(spotDottedGap(), "┄"));
test("spotGapMiddle", () => assert.equal(spotGapMiddle(), "━"));
test("spotSelectedBrackets", () => assert.equal(spotSelectedBrackets(), "[]"));
test("spotHookText", () => assert.equal(spotHookText(), "↩×1"));
test("spotHookColumn", () => assert.equal(spotHookColumn(), 6));
test("spotNoHookIntent", () => assert.equal(spotNoHookIntent(), ""));
test("spotHooksStack", () => assert.equal(spotHooksStack(), 0));
test("spotChosenHookTone", () => assert.equal(spotChosenHookTone(), "selected"));
test("spotChosenHookBrackets", () => assert.equal(spotChosenHookBrackets(), "[]"));
test("spotNoHooksNoRows", () => assert.equal(spotNoHooksNoRows(), 3));
test("spotLabelWords", () => assert.equal(spotLabelWords(), " (now, try 2 of 5)"));
test("spotLabelWordsDropped", () => assert.equal(spotLabelWordsDropped(), " (now)"));
test("spotLabelCutAtEdge", () => assert.equal(spotLabelCutAtEdge(), "secur…"));
test("spotFinishedLabel", () => assert.equal(spotFinishedLabel(), "ship"));
test("spotShipLeftOut", () => assert.equal(spotShipLeftOut(), ""));
test("spotStrongStage", () => assert.equal(spotStrongStage(), "strong"));
test("spotNothingSelected", () => assert.equal(spotNothingSelected(), "now"));
test("spotSelectedMarkTone", () => assert.equal(spotSelectedMarkTone(), "selected"));
test("spotHook99", () => assert.equal(spotHook99(), "↩×99"));
test("spotFinishedStage", () => assert.equal(spotFinishedStage(), "strong"));
test("spotWholeNameAt22", () => assert.equal(spotWholeNameAt22(), "security"));
test("spotStationSelectedNoHook", () => assert.equal(spotStationSelectedNoHook(), "done"));
test("spotRunAtIntent", () => assert.equal(spotRunAtIntent(), " (now)"));
test("spotLabelTone", () => assert.equal(spotLabelTone(), "strong"));

// pdd_refute: read_past_end_repeats_the_last
//@ skip
//@ ensures \result === false
export function refuteReadPastEnd(): boolean {
  return statusAt(["done"], 1) === "to-do" && countAt([2], 1) === 0 && stringAt(["2"], 1) === "" && !flagAt([true], 1) && hookRowAt([0], 1) === -1 && pieceAt([], 0).text === "" && pickWords([["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"]], 2).length === 1;
}

// pdd_refute: tens_counted_up
//@ skip
//@ ensures \result === "6"
export function refuteTens(): string {
  return digitChar(tensOf(57));
}

// pdd_refute: digits_reversed
//@ skip
//@ ensures \result === "24"
export function refuteDigits(): string {
  return digitsOf(42);
}

// pdd_refute: wide_character_plain
//@ skip
//@ ensures \result === false
export function refutePlainText(): boolean {
  return plainChar("×") && plainChar("~") && plainChar(" ") && !plainChar("界");
}

// pdd_refute: status_word_hyphenated
//@ skip
//@ ensures \result === "to-do"
export function refuteStatusWord(): string {
  return statusWord("to-do");
}

// pdd_refute: words_joined_without_comma
//@ skip
//@ ensures \result === "now try 2 of 5"
export function refuteJoinWords(): string {
  return joinAll(["now", "try 2 of 5"]);
}

// pdd_refute: words_without_space
//@ skip
//@ ensures \result === "(now)"
export function refuteWordsInParentheses(): string {
  return wordsIn(["now"]);
}

// pdd_refute: ascii_cut_keeps_ellipsis
//@ skip
//@ ensures \result === "…"
export function refuteCutMarkAscii(): string {
  return cutMark(true);
}

// pdd_refute: words_dropped_with_room
//@ skip
//@ ensures \result === " (now)"
export function refuteLabelKeepsWords(): string {
  return labelFor("reviewers", ["now", "try 2 of 5"], 30, false).tail;
}

// pdd_refute: words_past_the_room
//@ skip
//@ ensures \result === " (now, try 2 of 5)"
export function refuteLabelDropsWords(): string {
  return labelFor("reviewers", ["now", "try 2 of 5"], 18, false).tail;
}

// pdd_refute: cut_label_passes_its_room
//@ skip
//@ ensures \result === "securi…"
export function refuteLabelCut(): string {
  return labelFor("security", ["stopped"], 6, false).head;
}

// pdd_refute: exact_fit_dropped
//@ skip
//@ ensures \result === ""
export function refuteLabelExactFit(): string {
  return labelFor("intent", ["now"], 12, false).tail;
}

// pdd_refute: glyphs_swapped
//@ skip
//@ ensures \result === "!┄=<-x┄┄"
export function refuteGlyphs(): string {
  return lineMarkOf("stopped", true) + lineGlyph(true, false) + lineGlyph(false, true) + hookGlyph(true) + lineRun(false, false).slice(0, 2);
}

// pdd_refute: state_a_laid_out_otherwise
//@ skip
//@ ensures \result === false
export function refuteStateALayout(): boolean {
  return pitchFor(40) === 4 && runStation(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"]) === 2 && stageOf(2) === 0 && isRunAt("now") && milestoneShortName(2) === "reviewers" && hookRowCount(hookRows([0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], 4, 40)) === 1 && stagesShown(4, 40, 0).ship;
}

// pdd_refute: done_drawn_as_now
//@ skip
//@ ensures \result === "●"
export function refuteDoneMark(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 1).text;
}

// pdd_refute: ascii_keeps_unicode_marks
//@ skip
//@ ensures \result === "●"
export function refuteNowMarkAscii(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, true, true).line, 9).text;
}

// pdd_refute: to_do_drawn_as_done
//@ skip
//@ ensures \result === "✓"
export function refuteToDoMark(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 13).text;
}

// pdd_refute: stopped_drawn_as_now
//@ skip
//@ ensures \result === "●"
export function refuteStoppedMark(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "stopped", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["stopped"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 25).text;
}

// pdd_refute: reached_gap_dotted
//@ skip
//@ ensures \result === "┄"
export function refuteSolidGap(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 2).text;
}

// pdd_refute: gap_ahead_solid
//@ skip
//@ ensures \result === "━"
export function refuteDottedGap(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 10).text;
}

// pdd_refute: gap_middle_too_long
//@ skip
//@ ensures \result === "━━"
export function refuteGapMiddle(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 3).text;
}

// pdd_refute: selected_without_brackets
//@ skip
//@ ensures \result === "━┄"
export function refuteSelectedBrackets(): string {
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 2, [false, false, false, false, false, false, false, false], 40, false, false).line, 8).text + pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 2, [false, false, false, false, false, false, false, false], 40, false, false).line, 10).text;
}

// pdd_refute: hook_counts_twice
//@ skip
//@ ensures \result === "↩×2"
export function refuteHookText(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 4).text;
}

// pdd_refute: hook_one_column_right
//@ skip
//@ ensures \result === 7
export function refuteHookColumn(): number {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 4).col;
}

// pdd_refute: intent_gets_a_hook
//@ skip
//@ ensures \result === "↩×0"
export function refuteNoHookIntent(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 1).text;
}

// pdd_refute: touching_hooks_share_a_row
//@ skip
//@ ensures \result === 1
export function refuteHooksStack(): number {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [1, 1, 0, 0, 0, 0, 0, 0], ["1", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).hooks, 4).row;
}

// pdd_refute: chosen_hook_unmarked
//@ skip
//@ ensures \result === "done"
export function refuteChosenHookTone(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, true, false, false, false, false, false, false], 40, false, true).hooks, 4).tone;
}

// pdd_refute: chosen_hook_without_brackets
//@ skip
//@ ensures \result === ""
export function refuteChosenHookBrackets(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, true, false, false, false, false, false, false], 40, false, false).hooks, 3).text + pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, true, false, false, false, false, false, false], 40, false, false).hooks, 5).text;
}

// pdd_refute: empty_hook_row
//@ skip
//@ ensures \result === 4
export function refuteNoHooksNoRows(): number {
  const none = -1;
  return compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).rows;
}

// pdd_refute: label_words_dropped
//@ skip
//@ ensures \result === " (now)"
export function refuteLabelWords(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 1).text;
}

// pdd_refute: label_words_past_the_edge
//@ skip
//@ ensures \result === " (now, try 2 of 5)"
export function refuteLabelWordsDropped(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 24, false, true).label, 1).text;
}

// pdd_refute: label_passes_the_edge
//@ skip
//@ ensures \result === "security"
export function refuteLabelCutAtEdge(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "stopped", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["stopped"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).label, 0).text;
}

// pdd_refute: finished_run_labels_security
//@ skip
//@ ensures \result === "security"
export function refuteFinishedLabel(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "done", "done"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 0).text;
}

// pdd_refute: ship_name_touches_prove
//@ skip
//@ ensures \result === "Ship"
export function refuteShipLeftOut(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).stages, 2).text;
}

// pdd_refute: run_stage_muted
//@ skip
//@ ensures \result === "muted"
export function refuteStrongStage(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).stages, 0).tone;
}

// pdd_refute: unselected_mark_reversed
//@ skip
//@ ensures \result === "selected"
export function refuteNothingSelected(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).line, 9).tone;
}

// pdd_refute: selection_not_shown
//@ skip
//@ ensures \result === "now"
export function refuteSelectedMarkTone(): string {
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 2, [false, false, false, false, false, false, false, false], 40, false, true).line, 9).tone;
}

// pdd_refute: big_count_dropped
//@ skip
//@ ensures \result === ""
export function refuteHook99(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 99, 0], ["0", "0", "0", "0", "0", "0", "99", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 20, false, true).hooks, 19).text;
}

// pdd_refute: finished_stage_muted
//@ skip
//@ ensures \result === "muted"
export function refuteFinishedStage(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "done", "done"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["done"]], none, [false, false, false, false, false, false, false, false], 40, false, true).stages, 2).tone;
}

// pdd_refute: name_cut_at_22
//@ skip
//@ ensures \result === "secur…"
export function refuteWholeNameAt22(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "done", "done", "done", "done", "stopped", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["done"], ["done"], ["done"], ["done"], ["done"], ["done"], ["stopped"], ["to do"]], none, [false, false, false, false, false, false, false, false], 22, false, true).label, 0).text;
}

// pdd_refute: hook_selected_with_station
//@ skip
//@ ensures \result === "selected"
export function refuteStationSelectedNoHook(): string {
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], 1, [false, false, false, false, false, false, false, false], 40, false, true).hooks, 4).tone;
}

// pdd_refute: run_words_stopped
//@ skip
//@ ensures \result === " (stopped)"
export function refuteRunAtIntent(): string {
  const none = -1;
  return pieceAt(compactDrawing(["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["now"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 1).text;
}

// pdd_refute: now_label_plain
//@ skip
//@ ensures \result === "plain"
export function refuteLabelTone(): string {
  const none = -1;
  return pieceAt(compactDrawing(["done", "done", "now", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 1, 0, 0, 0, 0, 0, 0], ["0", "1", "0", "0", "0", "0", "0", "0"], [["done"], ["done", "redone ×1"], ["now", "try 2 of 5"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 0).tone;
}

// pdd_refute: words_of_another_status
//@ skip
//@ ensures \result === " (stopped)"
export function refuteWordsOfAnotherStatus(): string {
  const none = -1;
  return pieceAt(compactDrawing(["now", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do", "to-do"], [0, 0, 0, 0, 0, 0, 0, 0], ["0", "0", "0", "0", "0", "0", "0", "0"], [["stopped"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"], ["to do"]], none, [false, false, false, false, false, false, false, false], 40, false, true).label, 1).text;
}
