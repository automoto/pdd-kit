/**
 * The compact line (§5.7 of the /pdd-graph design), on plain values, proven with LemmaScript: the eight milestones as
 * marks on one line, the hooks above the stations moves went back to, the label of the station the run is at, and the
 * stage names below. compact-rules.ts decides every column and row, and this file places the pieces of text there.
 * compact-drawing.ts reads progressGroups' items into these values and turns the pieces into rows of spans.
 *
 * A piece has a row, a column, a text and a tone. A piece with no text draws nothing: each slot of the line, the
 * label, the stage row and each station's hook has its piece, drawn or not, so every slot keeps its index.
 *
 * The label is built here too, from the station's short name and the checklist's words, by pure functions the
 * drawing's own definition calls: a loop or a call into another file would keep lsc from writing it as one.
 */
import { compactColumn, hookGlyph, hookRowCount, hookRows, lineGlyph, lineMarkOf, pitchFor, runStation, stageOf, stagesShown } from "./compact-rules.ts";
import { milestoneShortName } from "./marks.ts";

/** A piece of text the compact line places: its row from the top, its column, its text and how it is painted. */
export interface CompactPiece { row: number; col: number; text: string; tone: string }

/**
 * The compact line's pieces. The hooks take the top `hookRows` rows, and the line, the label and the stage names the
 * three rows below them. `line` holds a lead slot, then each station's mark followed by the three slots of the gap to
 * the next station, then a trail slot: 31 pieces. `label` holds the name and the words, `stages` Plan, Prove and Ship,
 * and `hooks` three slots for each station: its left bracket, its hook and its right bracket.
 */
export interface CompactDrawing { rows: number; hookRows: number; line: CompactPiece[]; label: CompactPiece[]; stages: CompactPiece[]; hooks: CompactPiece[] }

/** The digit `d`, 0 to 9, as a character, and "" for any other number. */
//@ pure
export function digitChar(d: number): string {
  // Note: the ten decimal digits.
  //@ ensures \result === (d === 0 ? "0" : d === 1 ? "1" : d === 2 ? "2" : d === 3 ? "3" : d === 4 ? "4" : d === 5 ? "5" : d === 6 ? "6" : d === 7 ? "7" : d === 8 ? "8" : d === 9 ? "9" : "")
  return d === 0 ? "0" : d === 1 ? "1" : d === 2 ? "2" : d === 3 ? "3" : d === 4 ? "4" : d === 5 ? "5" : d === 6 ? "6" : d === 7 ? "7" : d === 8 ? "8" : d === 9 ? "9" : "";
}

/** How many tens `n`, 0 to 99, holds. */
//@ pure
export function tensOf(n: number): number {
  // Note: the tens digit.
  //@ ensures n >= 0 && n <= 99 ==> 10 * \result <= n && n < 10 * \result + 10
  return n < 10 ? 0 : n < 20 ? 1 : n < 30 ? 2 : n < 40 ? 3 : n < 50 ? 4 : n < 60 ? 5 : n < 70 ? 6 : n < 80 ? 7 : n < 90 ? 8 : 9;
}

/** A count's decimal digits, as a hook reads them: the count written in base ten. */
//@ pure
export function digitsOf(n: number): string {
  // A count from 0 to 99 reads as its decimal digits
  //@ ensures n >= 0 && n <= 9 ==> \result === digitChar(n)
  //@ ensures n >= 10 && n <= 99 ==> \result === digitChar(tensOf(n)) + digitChar(n - 10 * tensOf(n))
  return `${n}`;
}

/** Whether the character `c` is one the compact line measures one column wide: printable ASCII, or "×". */
//@ pure
export function plainChar(c: string): boolean {
  // Note: the characters of the line's words, each one column and one code unit, so JavaScript and Lean count them alike.
  //@ ensures \result <==> ((c >= " " && c <= "~") || c === "×")
  return (c >= " " && c <= "~") || c === "×";
}

/** A status in the checklist's words, as the first of a station's words names it: done, now, to do or stopped. */
//@ pure
export function statusWord(status: "done" | "now" | "to-do" | "stopped"): string {
  // Note: the checklist's status words.
  //@ ensures \result === (status === "done" ? "done" : status === "now" ? "now" : status === "to-do" ? "to do" : "stopped")
  return status === "done" ? "done" : status === "now" ? "now" : status === "to-do" ? "to do" : "stopped";
}

/** What ends a cut name: … in Unicode, and . in ASCII. */
//@ pure
export function cutMark(ascii: boolean): string {
  // Note: one column in both styles.
  //@ ensures \result === (ascii ? "." : "…")
  //@ ensures \result.length === 1
  return ascii ? "." : "…";
}

/** The words joined with commas, as the checklist's right column joins them. */
//@ pure
export function joinAll(words: string[]): string {
  // Note: no words join to nothing, one word is itself, and more are the words before the last, a comma and the last.
  //@ ensures words.length === 0 ==> \result === ""
  //@ ensures words.length === 1 ==> \result === words[0]
  //@ ensures words.length >= 2 ==> \result === joinAll(words.slice(0, words.length - 1)) + ", " + words[words.length - 1]
  //@ decreases words.length
  if (words.length <= 1) return words.length === 1 ? words[0]! : "";
  return joinAll(words.slice(0, words.length - 1)) + ", " + words[words.length - 1]!;
}

/** The words in parentheses after a name, as the label shows them, or nothing for none. */
//@ pure
export function wordsIn(words: string[]): string {
  // Note: a space, then the words joined in parentheses.
  //@ ensures \result === (words.length === 0 ? "" : " (" + joinAll(words) + ")")
  return words.length === 0 ? "" : " (" + joinAll(words) + ")";
}

/** The first `kept` words, or fewer, dropped from the end until they fit after `name` in `room` columns. */
//@ pure
export function tailFor(name: string, words: string[], room: number, kept: number): string {
  //@ type kept nat
  //@ decreases kept
  if (kept === 0) return "";
  return name.length + wordsIn(words.slice(0, kept)).length <= room ? wordsIn(words.slice(0, kept)) : tailFor(name, words, room, kept - 1);
}

/** A label: its name, and the words after it. */
export interface LabelText { head: string; tail: string }

/**
 * The label of the station the run is at, `room` columns from its column to the edge: its short name, then as many of
 * the checklist's words as fit, dropped from the end. When even the name doesn't fit, it is cut, ending in an ellipsis.
 */
//@ pure
export function labelFor(name: string, words: string[], room: number, ascii: boolean): LabelText {
  //@ requires room >= 1
  // Note: plain text, so a column, a character and a code unit are one thing, and at most four words.
  //@ requires forall(i: nat, i < name.length ==> plainChar(name.slice(i, i + 1)))
  //@ requires words.length <= 4 && forall(j: nat, j < words.length ==> forall(i: nat, i < words[j].length ==> plainChar(words[j].slice(i, i + 1))))
  // The label fits from its station's column to the edge
  //@ ensures \result.head.length + \result.tail.length <= room
  // The label starts with the station's whole short name when it fits, and words follow only then
  //@ ensures name.length <= room ==> \result.head === name
  //@ ensures name.length > room ==> \result.tail === "" && \result.head === name.slice(0, room - 1) + cutMark(ascii)
  // The words after the name are the checklist's first words for the station, as many as fit, in parentheses
  //@ ensures name.length <= room ==> exists(m: nat, m <= words.length && \result.tail === wordsIn(words.slice(0, m)) && (m === words.length || name.length + wordsIn(words.slice(0, m + 1)).length > room))
  return name.length > room ? { head: name.slice(0, room - 1) + cutMark(ascii), tail: "" } : { head: name, tail: tailFor(name, words, room, words.length) };
}

/** Piece `i` of `pieces`, and an empty piece past its end. The contracts read the slots with it. */
//@ pure
export function pieceAt(pieces: CompactPiece[], i: number): CompactPiece {
  // Note: the piece at i, and an empty one outside the array.
  //@ ensures i >= 0 && i < pieces.length ==> \result === pieces[i]
  //@ ensures !(i >= 0 && i < pieces.length) ==> \result.text === ""
  return i >= 0 && i < pieces.length ? pieces[i]! : { row: 0, col: 0, text: "", tone: "plain" };
}

/** Ten columns of the line between two stations, solid once the next is reached and dotted before: the middle of a gap is its first columns. */
//@ pure
export function lineRun(reached: boolean, ascii: boolean): string {
  // Note: ━ and ┄ in Unicode, = and - in ASCII, ten times over; a gap's middle is at most 12 − 3 columns.
  //@ ensures \result === (reached ? (ascii ? "==========" : "━━━━━━━━━━") : (ascii ? "----------" : "┄┄┄┄┄┄┄┄┄┄"))
  return reached ? (ascii ? "==========" : "━━━━━━━━━━") : (ascii ? "----------" : "┄┄┄┄┄┄┄┄┄┄");
}

/** The column of a gap's slot after station `k`'s mark: 1 its first column, 2 its middle, 3 its last. */
//@ pure
export function gapColumn(k: number, slot: number, pitch: number): number {
  // Note: at the narrowest gap of 2, the gap has one column, so the middle and the last slot are empty and stand at the next mark.
  //@ ensures \result === (slot === 1 ? 2 + pitch * k + 1 : slot === 2 ? 2 + pitch * k + 2 : pitch >= 3 ? 2 + pitch * k + pitch - 1 : 2 + pitch * k + 2)
  if (slot === 1) return compactColumn(k, pitch) + 1;
  if (slot === 2) return compactColumn(k, pitch) + 2;
  return pitch >= 3 ? compactColumn(k, pitch) + pitch - 1 : compactColumn(k, pitch) + 2;
}

/** Status `k` of `statuses`, and to do past its end. */
//@ pure
export function statusAt(statuses: ("done" | "now" | "to-do" | "stopped")[], k: number): "done" | "now" | "to-do" | "stopped" {
  // Note: the status at k, and to do outside the array.
  //@ ensures \result === (k >= 0 && k < statuses.length ? statuses[k] : "to-do")
  return k >= 0 && k < statuses.length ? statuses[k]! : "to-do";
}

/** The status of station `k` of eight, read at a literal index, and to do past the eighth. */
//@ pure
export function pickStatus(statuses: ("done" | "now" | "to-do" | "stopped")[], k: number): "done" | "now" | "to-do" | "stopped" {
  if (statuses.length !== 8) return "to-do";
  return k === 0 ? statuses[0]! : k === 1 ? statuses[1]! : k === 2 ? statuses[2]! : k === 3 ? statuses[3]! : k === 4 ? statuses[4]! : k === 5 ? statuses[5]! : k === 6 ? statuses[6]! : k === 7 ? statuses[7]! : "to-do";
}

/** The checklist's words for station `k` of eight, read at a literal index, and none past the eighth. */
//@ pure
export function pickWords(words: string[][], k: number): string[] {
  // Note: the words at k, for each of the eight.
  //@ ensures words.length === 8 && k >= 0 && k < 8 ==> \result === words[k]
  if (words.length !== 8) return [];
  return k === 0 ? words[0]! : k === 1 ? words[1]! : k === 2 ? words[2]! : k === 3 ? words[3]! : k === 4 ? words[4]! : k === 5 ? words[5]! : k === 6 ? words[6]! : k === 7 ? words[7]! : [];
}

/** Station `k`'s mark on the line, in its status's tone, or reverse video when it is selected. */
//@ pure
export function markPiece(statuses: ("done" | "now" | "to-do" | "stopped")[], k: number, row: number, pitch: number, selected: number, ascii: boolean): CompactPiece {
  //@ type k nat
  return { row: row, col: compactColumn(k, pitch), text: lineMarkOf(statusAt(statuses, k), ascii), tone: selected === k ? "selected" : statusAt(statuses, k) };
}

/**
 * Slot `slot` (1 to 3) of the gap after station `k`'s mark: the line, solid once station k + 1 is reached and dotted
 * before. Without colour, the first column holds station k's right bracket when it is selected, and the last column
 * station k + 1's left bracket, or the one column of a gap of 2.
 */
//@ pure
export function gapPiece(statuses: ("done" | "now" | "to-do" | "stopped")[], k: number, slot: number, row: number, pitch: number, selected: number, ascii: boolean, colour: boolean): CompactPiece {
  //@ type k nat
  const reached = statusAt(statuses, k + 1) !== "to-do";
  const glyph = lineGlyph(reached, ascii);
  const tone = reached ? "done" : "muted";
  const col = gapColumn(k, slot, pitch);
  if (slot === 1) {
    if (!colour && selected === k) return { row: row, col: col, text: "]", tone: "plain" };
    if (!colour && pitch < 3 && selected === k + 1) return { row: row, col: col, text: "[", tone: "plain" };
    return { row: row, col: col, text: glyph, tone: tone };
  }
  if (slot === 2) return { row: row, col: col, text: pitch >= 3 ? lineRun(reached, ascii).slice(0, pitch - 3) : "", tone: tone };
  if (pitch < 3) return { row: row, col: col, text: "", tone: tone };
  if (!colour && selected === k + 1) return { row: row, col: col, text: "[", tone: "plain" };
  return { row: row, col: col, text: glyph, tone: tone };
}

/** Redone count `k` of `counts`, and 0 past its end. */
//@ pure
export function countAt(counts: number[], k: number): number {
  // Note: the count at k, and 0 outside the array.
  //@ ensures \result === (k >= 0 && k < counts.length ? counts[k] : 0)
  return k >= 0 && k < counts.length ? counts[k]! : 0;
}

/** Text `k` of `texts`, and "" past its end. */
//@ pure
export function stringAt(texts: string[], k: number): string {
  // Note: the text at k, and "" outside the array.
  //@ ensures \result === (k >= 0 && k < texts.length ? texts[k] : "")
  return k >= 0 && k < texts.length ? texts[k]! : "";
}

/** Flag `k` of `flags`, and false past its end. */
//@ pure
export function flagAt(flags: boolean[], k: number): boolean {
  // Note: the flag at k, and false outside the array.
  //@ ensures \result === (k >= 0 && k < flags.length ? flags[k] : false)
  return k >= 0 && k < flags.length ? flags[k]! : false;
}

/** Hook row `k` of `rows`, and -1 past its end. */
//@ pure
export function hookRowAt(rows: number[], k: number): number {
  // Note: the row at k, and -1 outside the array.
  //@ ensures \result === (k >= 0 && k < rows.length ? rows[k] : -1)
  return k >= 0 && k < rows.length ? rows[k]! : -1;
}

/** Station `k`'s hook text: ↩× and its count, or nothing when it has no hook. */
//@ pure
export function hookText(rows: number[], countTexts: string[], k: number, ascii: boolean): string {
  //@ type k nat
  return hookRowAt(rows, k) >= 0 ? hookGlyph(ascii) + stringAt(countTexts, k) : "";
}

/**
 * Slot `slot` (0 to 2) of station `k`'s hook, on its row counted down from the top: the left bracket, the hook, and the
 * right bracket. A station with no hook draws nothing, so its empty slots stand on the line's row. The brackets show only without colour, around a selected hook. A hook is green, or reverse video when
 * selected.
 */
//@ pure
export function hookPiece(rows: number[], countTexts: string[], chosen: boolean[], k: number, slot: number, height: number, pitch: number, ascii: boolean, colour: boolean): CompactPiece {
  //@ type k nat
  const x = compactColumn(k, pitch);
  const row = height - 1 - hookRowAt(rows, k);
  const text = hookText(rows, countTexts, k, ascii);
  const framed = !colour && flagAt(chosen, k) && hookRowAt(rows, k) >= 0;
  if (slot === 0) return { row: row, col: 1 + pitch * k, text: framed ? "[" : "", tone: "plain" };
  if (slot === 1) return { row: row, col: x, text: text, tone: flagAt(chosen, k) ? "selected" : "done" };
  return { row: row, col: x + text.length, text: framed ? "]" : "", tone: "plain" };
}

/** A stage name's piece under its first station, or an empty one when the stage row leaves it out. */
//@ pure
export function stagePiece(name: string, shown: boolean, col: number, row: number, strong: boolean): CompactPiece {
  return { row: row, col: col, text: shown ? name : "", tone: strong ? "strong" : "muted" };
}

/**
 * The compact line, `width` columns wide, for the eight milestones' `statuses`, how often each was redone (`redone`,
 * with each count's digits in `redoneTexts`), the checklist's words for each (`words`), the selected station
 * (`selected`, -1 for none) and the stations whose hook holds the selected move back or fold (`chosen`).
 */
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  // The line holds the eight stations once each, in milestone order, at column 2 + pitch × i
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  // No row is wider than the width
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  // Nothing is drawn over another part
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  // A hook stands above station k exactly when a move went back to it and it fits, and it reads ↩× and the count
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  // Exactly one station is labelled: the run's station, from its column, with its whole short name when that fits
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  // The selection moves nothing: every slot's column and row are the same whatever is selected, and only its tone and brackets change
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  // Brackets show only without colour
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  // A hook stands above station m exactly when redone[m] is more than 0
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  // The selection shows once: a selected station's mark, and then no hook
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  // From 22 columns no text is cut: the label starts with the station's whole short name
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  const pitch = pitchFor(width);
  const rows = hookRows(redone, redoneTexts, pitch, width);
  const height = hookRowCount(rows);
  const lineRow = height;
  const runAt = runStation(statuses);
  const x = compactColumn(runAt, pitch);
  const status = pickStatus(statuses, runAt);
  const label = labelFor(milestoneShortName(runAt), pickWords(words, runAt), width - x, ascii);
  const shown = stagesShown(pitch, width, stageOf(runAt));
  const strongStage = stageOf(runAt);
  const leadText = !colour && selected === 0 ? "[" : "";
  const trailText = !colour && selected === 7 ? "]" : "";
  const line: CompactPiece[] = [
    { row: lineRow, col: 1, text: leadText, tone: "plain" },
    markPiece(statuses, 0, lineRow, pitch, selected, ascii), gapPiece(statuses, 0, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 0, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 0, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 1, lineRow, pitch, selected, ascii), gapPiece(statuses, 1, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 1, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 1, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 2, lineRow, pitch, selected, ascii), gapPiece(statuses, 2, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 2, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 2, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 3, lineRow, pitch, selected, ascii), gapPiece(statuses, 3, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 3, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 3, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 4, lineRow, pitch, selected, ascii), gapPiece(statuses, 4, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 4, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 4, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 5, lineRow, pitch, selected, ascii), gapPiece(statuses, 5, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 5, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 5, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 6, lineRow, pitch, selected, ascii), gapPiece(statuses, 6, 1, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 6, 2, lineRow, pitch, selected, ascii, colour), gapPiece(statuses, 6, 3, lineRow, pitch, selected, ascii, colour),
    markPiece(statuses, 7, lineRow, pitch, selected, ascii),
    { row: lineRow, col: compactColumn(7, pitch) + 1, text: trailText, tone: "plain" },
  ];
  const labelPieces: CompactPiece[] = [
    { row: lineRow + 1, col: x, text: label.head, tone: status === "now" ? "strong" : status === "to-do" ? "muted" : "plain" },
    { row: lineRow + 1, col: x + label.head.length, text: label.tail, tone: status === "to-do" ? "muted" : status },
  ];
  const stages: CompactPiece[] = [
    stagePiece("Plan", shown.plan, 2, lineRow + 2, strongStage === 0),
    stagePiece("Prove", shown.prove, compactColumn(5, pitch), lineRow + 2, strongStage === 1),
    stagePiece("Ship", shown.ship, compactColumn(7, pitch), lineRow + 2, strongStage === 2),
  ];
  const hooks: CompactPiece[] = [
    hookPiece(rows, redoneTexts, chosen, 0, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 0, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 0, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 1, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 1, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 1, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 2, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 2, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 2, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 3, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 3, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 3, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 4, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 4, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 4, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 5, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 5, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 5, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 6, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 6, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 6, 2, height, pitch, ascii, colour),
    hookPiece(rows, redoneTexts, chosen, 7, 0, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 7, 1, height, pitch, ascii, colour), hookPiece(rows, redoneTexts, chosen, 7, 2, height, pitch, ascii, colour),
  ];
  return { rows: height + 3, hookRows: height, line: line, label: labelPieces, stages: stages, hooks: hooks };
}
