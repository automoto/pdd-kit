import type { GraphContent, GraphRows } from "./graph-view.ts";
import { compactDrawing, digitsOf, type CompactPiece } from "./compact.ts";
import { isPlanStep, milestoneOf } from "./progress-rules.ts";
import { statusWords, type ProgressItem, type Span, type StepStatus, type Tone } from "./render.ts";


/**
 * The compact line (§5.7 of the /pdd-graph design) as rows of spans: the adapter around compact.ts, whose proven core
 * decides every row, column and text. This file only reads progressGroups' items into the core's plain values (each
 * milestone's status, how often it was redone, the checklist's words for it, the selection) and writes the core's pieces
 * into rows, each piece at its column. It makes no layout decision of its own.
 */

/** The width the core draws at: its narrowest whole line. A narrower drawing is that line cut at the width. */
const narrowest = 20;

/** The largest count a hook draws. */
const maxCount = 99;

/**
 * `text` with only the characters the compact line measures one column each: printable ASCII and "×". A control
 * character is left out, and any other character becomes "?", so no word can move the terminal's cursor or take two columns.
 */
function plainText(text: string): string {
  let out = "";
  for (const char of text) out += (char >= " " && char <= "~") || char === "×" ? char : char < " " || (char >= "\u007f" && char <= "\u009f") ? "" : "?";
  return out;
}

/** The checklist's words for a milestone, as its right column shows them: its status, then its tries, redos and repairs. */
function wordsOf(item: ProgressItem, ascii: boolean): string[] {
  const words = [statusWords[item.status]];
  if (item.tries !== undefined && plainText(item.tries) !== "") words.push(plainText(item.tries));
  if (item.redone !== undefined && item.redone > 0) words.push(`redone ${ascii ? "x" : "×"}${item.redone}`);
  if (item.repairs !== undefined && item.repairs > 0) words.push(`${item.repairs} repair${item.repairs === 1 ? "" : "s"}`);
  return words;
}

/** The milestones a selected move back, or "+N earlier" fold, went back to: the hooks that show the selection. */
function chosenTargets(item: ProgressItem | undefined): boolean[] {
  const chosen = Array.from({ length: 8 }, () => false);
  if (item?.jump !== undefined && item.jump.to >= 0 && item.jump.to < 8) chosen[item.jump.to] = true;
  if (item?.folded !== undefined) for (const entry of item.entries ?? []) {
    if (!isPlanStep(entry.step)) continue;
    const to = milestoneOf(entry.step);
    if (to >= 0 && to < 8) chosen[to] = true;
  }
  return chosen;
}

/** A piece's tone as a span's: the core's tones are the spans' own names, and its "plain" is a span with no tone. */
const toneOf = (tone: string): Tone | undefined => tone === "plain" ? undefined : tone as Tone;

/** The core's pieces written into rows of spans: each piece at its column, blanks between them, and no blank at a row's end. */
function rowsOf(rows: number, pieces: readonly CompactPiece[], width: number): Span[][] {
  const lines: Span[][] = Array.from({ length: rows }, () => []);
  const ends = Array.from({ length: rows }, () => 0);
  const placed = pieces.filter(piece => piece.text !== "" && piece.row >= 0 && piece.row < rows).sort((one, other) => one.row - other.row || one.col - other.col);
  for (const piece of placed) {
    const line = lines[piece.row]!;
    const room = width - piece.col;
    if (room <= 0) continue;
    // The core proves no two pieces overlap; a piece that would is a fault, which the panel shows as the checklist.
    if (piece.col < ends[piece.row]!) throw new Error("compact line: two pieces overlap");
    if (piece.col > ends[piece.row]!) line.push({ text: " ".repeat(piece.col - ends[piece.row]!) });
    const text = [...piece.text].slice(0, room).join("");
    const tone = toneOf(piece.tone);
    line.push(tone === undefined ? { text } : { text, tone });
    ends[piece.row] = piece.col + [...text].length;
  }
  return lines;
}

/**
 * The compact line: one mark for each milestone, the hooks above the stations moves went back to, the station the run is
 * at named under it, and the stage names. Below 20 columns it is the 20-column line cut at the width.
 */
export const compactRows: GraphRows = (content: GraphContent, width: number, style) => {
  if (!Number.isSafeInteger(width) || width < 1) return [];
  const items = content.groups.flatMap(group => group.items);
  const stations = items.filter(item => item.milestone !== undefined);
  if (stations.length !== 8 || stations.some((item, index) => item.milestone !== index)) return [];
  const ascii = style.ascii === true;
  const redone = stations.map(item => item.redone ?? 0);
  if (redone.some(count => !Number.isSafeInteger(count) || count < 0)) return [];
  // The line draws counts up to 99, so every hook fits; a larger count is a fault, and the panel shows the checklist,
  // which names the count in words. Nothing moves back to ship, so its count is 0.
  if (redone.some(count => count > maxCount) || redone[7] !== 0) throw new Error(`compact line: a step was redone more than ${maxCount} times`);
  const statuses: StepStatus[] = stations.map(item => item.status);
  // One item is selected: the first with the key, as the panel's row that names the selection finds it. A station shows
  // it on its mark, and a move back or fold on its hooks.
  const item = content.selected === undefined ? undefined : items.find(entry => entry.key === content.selected);
  const selected = item?.milestone !== undefined ? stations.indexOf(item) : -1;
  const chosen = selected >= 0 ? Array.from({ length: 8 }, () => false) : chosenTargets(item);
  const drawWidth = width < narrowest ? narrowest : width;
  if (!Number.isSafeInteger(drawWidth)) return [];
  const drawn = compactDrawing(statuses, redone, redone.map(count => Number.isSafeInteger(count) ? digitsOf(count) : ""), stations.map(item => wordsOf(item, ascii)), selected, chosen, drawWidth, ascii, style.paint !== undefined);
  return rowsOf(drawn.rows, [...drawn.hooks, ...drawn.line, ...drawn.label, ...drawn.stages], width);
};
