/**
 * The flow chart of /pdd-graph, drawn from plain values in LemmaScript's faithful subset: the plan's milestones as boxes
 * on one vertical spine, read top to bottom, each jump back a return line on the left into the box it went back to,
 * security's repair loop on the right and its two stops, or, below 57 columns, each jump a branch under its box that
 * names where it went. flow-rules.ts decides where each part goes; this file puts the parts in rows.
 *
 * Every row is drawn in Unicode and in ASCII at once, part by part: a part is words, the same in both styles, or a
 * symbol, which each style draws its own way. So the two styles have the same rows and the same parts, with the same
 * words, and differ only in their symbols. A row takes a part only at or past its end, and a part that has no room is
 * cut, never dropped.
 *
 * The flow chart is tested, not proven. Its contracts, the lines that start "// @", state what its proof will show,
 * and they are switched off: LemmaScript reads only lines that start with "//" and "@" together. The follow-up that
 * proves them joins them again; until then this file is in no Lean target and the trust gate doesn't check it.
 * flow-rules.ts, whose rules it calls, is proven.
 */
import { armColumn, arrowLength, boxLeft, jumpFill, railColumn, shapeIndex, spineBand, spineColumn, stopsBeside, wideFits } from "./flow-rules.ts";
import { milestoneShortName, statusMarkOf } from "./marks.ts";

/**
 * A milestone as the chart draws it: which it is, where it stands, its tries in words ("" for none), how often it was
 * redone, the repairs of the current round, the stop it ended in ("blocked", "failed", or "" for none), the stage it
 * starts ("" for none) with that stage's status, and how many moves back its "+N earlier" fold folds (0 for none).
 */
export interface FlowBox {
  milestone: number;
  status: "done" | "now" | "to-do" | "stopped";
  tries: string;
  redone: number;
  repairs: number;
  stop: string;
  stage: string;
  stageStatus: "done" | "now" | "to-do" | "stopped";
  folded: number;
}

/** A jump back: the box it left, the milestone it left, the milestone it went back to, and its time as the chart prints it ("" for none). */
export interface FlowJump { box: number; from: number; to: number; clock: string }

/** What is selected: a box's name, a box's "+N earlier" fold, or a jump, by its place; -1 where not, and all -1 for nothing. */
export interface FlowPick { box: number; fold: number; jump: number }

/**
 * A part of a row: its text at its column, its tone ("" for none), the box whose mark it is (-1 for none), and whether
 * it is a symbol, which each style draws its own way, or words, which both styles draw alike.
 */
export interface Part { col: number; text: string; tone: string; box: number; symbol: boolean }

/** A row in both styles: in Unicode and in ASCII, part for part. */
export interface Row2 { u: Part[]; a: Part[] }

/**
 * Where the wide chart puts its labels' column and its spine in a style, how long the left stop is, and what the spine
 * stands clear of: the longest label and half the longest box.
 */
export interface FlowGeometry { free: number; axis: number; leftStop: number; widest: number; half: number }

/**
 * The return lines of the wide chart, for each milestone: how many milestones below it have a return line (`below`,
 * one entry past the last milestone, so `below[8]` counts them all) and the place among the jumps of the last jump into
 * it, or -1 when no jump goes back to it.
 */
export interface FlowRails { below: number[]; last: number[] }

/**
 * The chart in both styles: its rows in Unicode and in ASCII, what each row draws, the row each box's mark is on, the
 * row that shows the selection (-1 for none), whether it is the wide chart with return lines, and that wide chart's
 * rows, columns and return lines, kept whichever chart is drawn.
 */
export interface FlowChart {
  unicode: Part[][];
  ascii: Part[][];
  kinds: string[];
  boxRows: number[];
  selectedRow: number;
  wide: boolean;
  wideU: Part[][];
  wideA: Part[][];
  atU: FlowGeometry;
  atA: FlowGeometry;
  rails: FlowRails;
}

/** The value that marks no box. */
// @ pure
export function noPart(): number {
  // Note: -1, the value of no box.
  // @ ensures \result === -1
  return 0 - 1;
}

/** Where a row ends: its last part's column and length, or 0 for an empty row. */
// @ pure
export function rowEnd(row: Part[]): number {
  // Note: where the row's last part ends, or 0 for an empty row.
  // @ ensures \result === (row.length === 0 ? 0 : row[row.length - 1].col + row[row.length - 1].text.length)
  return row.length === 0 ? 0 : row[row.length - 1]!.col + row[row.length - 1]!.text.length;
}

/** Whether the parts of `row` from part `k` on stand in order, each at or past the end of the one before it. */
// @ pure
export function orderedFrom(row: Part[], k: number): boolean {
  // @ type k nat
  // @ decreases row.length - k
  if (k + 1 >= row.length) return true;
  return row[k]!.col + row[k]!.text.length <= row[k + 1]!.col && orderedFrom(row, k + 1);
}

/** Whether no part of `row` stands over another: its first part at column 0 or later, and each at or past the end of the one before. */
// @ pure
export function ordered(row: Part[]): boolean {
  return (row.length === 0 || row[0]!.col >= 0) && orderedFrom(row, 0);
}

/** Whether two parts are the same part in the two styles: the same tone, box and kind, and the same words unless a symbol. */
// @ pure
export function samePart(p: Part, q: Part): boolean {
  return p.tone === q.tone && p.box === q.box && p.symbol === q.symbol && (p.symbol || p.text === q.text);
}

/** Whether the parts of `u` and `a` from part `k` on are the same parts in the two styles. */
// @ pure
export function pairedFrom(u: Part[], a: Part[], k: number): boolean {
  // @ type k nat
  // @ decreases u.length - k
  if (k >= u.length) return true;
  return k < a.length && samePart(u[k]!, a[k]!) && pairedFrom(u, a, k + 1);
}

/** Whether `u` and `a` are one row in the two styles: as many parts, each the same part. */
// @ pure
export function paired(u: Part[], a: Part[]): boolean {
  return u.length === a.length && pairedFrom(u, a, 0);
}

/** Whether a row in both styles is well formed: in order in each style, and one row in the two. */
// @ pure
export function wellRow(row: Row2): boolean {
  return ordered(row.u) && ordered(row.a) && paired(row.u, row.a);
}

/** Part `p` of `parts`, or an empty part when there is none. */
// @ pure
export function partAt(parts: Part[], p: number): Part {
  if (p >= 0 && p < parts.length) return parts[p]!;
  return { col: 0, text: "", tone: "", box: noPart(), symbol: false };
}

/** Row `r` of `rows`, or an empty row when there is none. */
// @ pure
export function rowAt(rows: Part[][], r: number): Part[] {
  if (r >= 0 && r < rows.length) return rows[r]!;
  const none: Part[] = [];
  return none;
}

/** Whether no part of `parts` from part `k` on is in the selected tone. */
// @ pure
export function quietFrom(parts: Part[], k: number): boolean {
  // @ type k nat
  // @ decreases parts.length - k
  if (k >= parts.length) return true;
  return parts[k]!.tone !== "selected" && quietFrom(parts, k + 1);
}

/** Whether a part of `parts` from part `k` on is in the selected tone. */
// @ pure
export function showsFrom(parts: Part[], k: number): boolean {
  // @ type k nat
  // @ decreases parts.length - k
  if (k >= parts.length) return false;
  return parts[k]!.tone === "selected" || showsFrom(parts, k + 1);
}

/** Half of `len`, rounded down. */
// @ pure
export function halfLength(len: number): number {
  // @ decreases len.toNat
  if (len <= 1) return 0;
  return 1 + halfLength(len - 2);
}

/** A status's mark in a style: ✓ ● ○ ✗, or [x] [>] [ ] [!] in ASCII. */
// @ pure
export function markText(status: string, ascii: boolean): string {
  if (status === "done") return ascii ? "[x]" : "✓";
  if (status === "now") return ascii ? "[>]" : "●";
  if (status === "to-do") return ascii ? "[ ]" : "○";
  return ascii ? "[!]" : "✗";
}

/** Whether `status` is one a step can have. */
// @ pure
export function isStatus(status: string): boolean {
  return status === "done" || status === "now" || status === "to-do" || status === "stopped";
}

/** A milestone's short name, written out: intent, contracts, reviewers, plan, approval, code+proof, security and ship. */
// @ pure
export function shortName(m: number): string {
  if (m === 0) return "intent";
  if (m === 1) return "contracts";
  if (m === 2) return "reviewers";
  if (m === 3) return "plan";
  if (m === 4) return "approval";
  if (m === 5) return "code+proof";
  if (m === 6) return "security";
  if (m === 7) return "ship";
  return "";
}

/** Whether milestone `m` decides something, drawn as a question: the reviewers, the person's approval and security testing. */
// @ pure
export function isQuestion(m: number): boolean {
  // Note: the reviewers, the approval and security testing are the questions.
  // @ ensures \result === (m === 2 || m === 4 || m === 6)
  return m === 2 || m === 4 || m === 6;
}

/** A box's name: its milestone's short name, a question's with a question mark. */
// @ pure
export function boxName(m: number): string {
  return shortName(m) + (m === 2 || m === 4 || m === 6 ? "?" : "");
}

/** The length of a box as the wide chart draws it, `[ ✓ intent ]`, in a style. */
// @ pure
export function boxLength(b: FlowBox, ascii: boolean): number {
  // Note: the brackets and spaces take 5 columns and the mark 1, 3 in ASCII, besides the box's name.
  // @ ensures isStatus(b.status) ==> \result === (ascii ? 8 : 6) + boxName(b.milestone).length
  // @ ensures \result === 2 + markText(b.status, ascii).length + 1 + boxName(b.milestone).length + 2
  return 2 + markText(b.status, ascii).length + 1 + boxName(b.milestone).length + 2;
}

/** The answer a jump back takes out of milestone `m`: no, from a question that can refuse, else an edit. */
// @ pure
export function jumpWord(m: number): string {
  return m === 2 || m === 4 ? "no" : "edit";
}

/** The length of a jump's label on its return line, ` no: ↩ 14:02 `, in a style. */
// @ pure
export function jumpLabelLength(m: number, clock: string, ascii: boolean): number {
  // Note: the answer and a colon between spaces, the arrow back (two columns in ASCII), the time after a space, and a space.
  // @ ensures \result === (m === 2 || m === 4 ? 5 : 7) + (ascii ? 2 : 1) + (clock === "" ? 0 : 1 + clock.length) + 1
  return 1 + jumpWord(m).length + 2 + (ascii ? 2 : 1) + (clock === "" ? 0 : 1 + clock.length) + 1;
}

/** A fold's words: `+2 earlier`. */
// @ pure
export function foldWords(folded: number): string {
  // Note: the count of moves the fold folds, after a plus.
  // @ ensures \result === "+" + folded + " earlier"
  return "+" + folded + " earlier";
}

/** What the repair loop says: repair, or how many repairs the current round made. */
// @ pure
export function repairWords(repairs: number): string {
  // The repair loop says repair until a repair was made, then how many the current round made
  // @ ensures \result === (repairs === 0 ? "repair" : repairs + " repair" + (repairs === 1 ? "" : "s"))
  if (repairs === 0) return "repair";
  return repairs + " repair" + (repairs === 1 ? "" : "s");
}

/** The column of security's loop arm: clear of its box's right end and of its repair words. */
// @ pure
export function armAt(axis: number, right: number, repairs: number): number {
  // No two labels or lines overlap: the arm stands past the box and past the repair words
  // @ ensures \result >= right + 3 && \result >= axis + (" " + repairWords(repairs) + " ").length + 3
  // Note: as close as both allow.
  // @ ensures \result === armColumn(axis, right, (" " + repairWords(repairs) + " ").length > 11 ? (" " + repairWords(repairs) + " ").length : 11)
  // Note: the chart's columns come from lengths, so they are safe integers; any other has no arm past its box.
  return Number.isSafeInteger(axis) && Number.isSafeInteger(right) ? armColumn(axis, right, (" " + repairWords(repairs) + " ").length > 11 ? (" " + repairWords(repairs) + " ").length : 11) : right;
}

/** `row` with the part `text` at column `col` after its parts. */
// @ pure
export function withPart(row: Part[], col: number, text: string, tone: string, box: number, symbol: boolean): Part[] {
  return [...row, { col, text, tone, box, symbol }];
}

/** `row` with the text `text` put at column `col`, at or past its end. */
export function put(row: Part[], col: number, text: string, tone: string, box: number, symbol: boolean): Part[] {
  // @ requires col >= rowEnd(row) && col >= 0
  // Note: the part goes after the row's parts, which stay as they were, and the row then ends where it does.
  // @ ensures \result === withPart(row, col, text, tone, box, symbol)
  // @ ensures \result.length === row.length + 1 && \result[row.length].col === col && \result[row.length].text === text && \result[row.length].tone === tone && \result[row.length].box === box && \result[row.length].symbol === symbol
  // @ ensures forall(k: nat, k < row.length && k < \result.length ==> \result[k] === row[k])
  // @ ensures rowEnd(\result) === col + text.length
  // No two labels or lines overlap
  // @ ensures ordered(row) ==> ordered(\result)
  return [...row, { col, text, tone, box, symbol }];
}

/** `row` with a part put in both styles, at `colU` in Unicode and `colA` in ASCII: words alike in both, or a symbol each style draws its way. */
export function put2(row: Row2, colU: number, colA: number, textU: string, textA: string, tone: string, box: number, symbol: boolean): Row2 {
  // @ requires colU >= rowEnd(row.u) && colU >= 0 && colA >= rowEnd(row.a) && colA >= 0
  // @ requires symbol || textU === textA
  // Note: the part goes after the row's parts in each style, which stay as they were, and the row then ends where it does.
  // @ ensures \result.u === withPart(row.u, colU, textU, tone, box, symbol) && \result.a === withPart(row.a, colA, textA, tone, box, symbol)
  // @ ensures \result.u.length === row.u.length + 1 && \result.u[row.u.length].col === colU && \result.u[row.u.length].text === textU && \result.u[row.u.length].tone === tone && \result.u[row.u.length].box === box && \result.u[row.u.length].symbol === symbol
  // @ ensures \result.a.length === row.a.length + 1 && \result.a[row.a.length].col === colA && \result.a[row.a.length].text === textA && \result.a[row.a.length].tone === tone && \result.a[row.a.length].box === box && \result.a[row.a.length].symbol === symbol
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // @ ensures rowEnd(\result.u) === colU + textU.length && rowEnd(\result.a) === colA + textA.length
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(row) ==> wellRow(\result)
  const u = put(row.u, colU, textU, tone, box, symbol);
  const a = put(row.a, colA, textA, tone, box, symbol);
  return { u, a };
}

/** `row` with words put at its end in both styles. */
export function word2(row: Row2, text: string, tone: string, box: number): Row2 {
  // @ requires wellRow(row)
  // Note: the words go after the row's parts in each style, which stay as they were.
  // @ ensures \result.u === withPart(row.u, rowEnd(row.u), text, tone, box, false) && \result.a === withPart(row.a, rowEnd(row.a), text, tone, box, false)
  // @ ensures \result.u.length === row.u.length + 1 && \result.u[row.u.length].col === rowEnd(row.u) && \result.u[row.u.length].text === text && \result.u[row.u.length].tone === tone && \result.u[row.u.length].box === box && !\result.u[row.u.length].symbol
  // @ ensures \result.a.length === row.a.length + 1
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures rowEnd(\result.u) === rowEnd(row.u) + text.length && rowEnd(\result.a) === rowEnd(row.a) + text.length
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(\result)
  return put2(row, rowEnd(row.u), rowEnd(row.a), text, text, tone, box, false);
}

/** `row` with a symbol put at its end in both styles, `textU` in Unicode and `textA` in ASCII. */
export function symbol2(row: Row2, textU: string, textA: string, tone: string, box: number): Row2 {
  // @ requires wellRow(row)
  // Note: the symbol goes after the row's parts in each style, which stay as they were.
  // @ ensures \result.u === withPart(row.u, rowEnd(row.u), textU, tone, box, true) && \result.a === withPart(row.a, rowEnd(row.a), textA, tone, box, true)
  // @ ensures \result.u.length === row.u.length + 1 && \result.u[row.u.length].col === rowEnd(row.u) && \result.u[row.u.length].text === textU && \result.u[row.u.length].tone === tone && \result.u[row.u.length].box === box && \result.u[row.u.length].symbol
  // @ ensures \result.a.length === row.a.length + 1 && \result.a[row.a.length].col === rowEnd(row.a) && \result.a[row.a.length].text === textA
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // @ ensures rowEnd(\result.u) === rowEnd(row.u) + textU.length && rowEnd(\result.a) === rowEnd(row.a) + textA.length
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(\result)
  return put2(row, rowEnd(row.u), rowEnd(row.a), textU, textA, tone, box, true);
}

/** No parts. */
// @ pure
export function noParts(): Part[] {
  const none: Part[] = [];
  return none;
}

/** A row with nothing in it yet. */
export function emptyRow(): Row2 {
  // Note: no parts, in either style.
  // @ ensures \result.u === noParts() && \result.a === noParts() && wellRow(\result)
  const u: Part[] = [];
  const a: Part[] = [];
  return { u, a };
}

/** Whether `c`, one character, is a control character, which the chart never draws. */
// @ pure
export function isControl(c: string): boolean {
  return c < " " || (c >= "\u007f" && c <= "\u009f");
}

/** `text` without its control characters. */
export function cleanText(text: string): string {
  // @ type k nat
  // Control characters in a label are never drawn
  // @ ensures forall(k: nat, k < \result.length ==> !isControl(\result.slice(k, k + 1)))
  // Note: no longer than the text.
  // @ ensures \result.length <= text.length
  let out = "";
  let k = 0;
  while (k < text.length) {
    // @ invariant k <= text.length
    // @ invariant out.length <= k
    // @ invariant forall(q: nat, q < out.length ==> !isControl(out.slice(q, q + 1)))
    // @ decreases text.length - k
    const c = text.slice(k, k + 1);
    if (!(c < " " || (c >= "\u007f" && c <= "\u009f"))) out = out + c;
    k = k + 1;
  }
  return out;
}

/** `text` without the spaces it ends with. */
export function trimmed(text: string): string {
  // @ type n nat
  // Note: no longer than the text.
  // @ ensures \result.length <= text.length
  let n = text.length;
  while (n > 0 && text.slice(n - 1, n) === " ") {
    // @ invariant n <= text.length
    // @ decreases n
    n = n - 1;
  }
  return text.slice(0, n);
}

/** A symbol of the chart in a style: `name` names it, and ASCII swaps each for plain characters. */
// @ pure
export function glyph(name: string, ascii: boolean): string {
  // Each symbol of the chart, in Unicode and in ASCII
  // @ ensures name === "solid" ==> \result === (ascii ? "=" : "─")
  // @ ensures name === "dotted" ==> \result === (ascii ? "." : "┄")
  // @ ensures name === "up" ==> \result === (ascii ? "|" : "│")
  // @ ensures name === "upDotted" ==> \result === (ascii ? ":" : "┊")
  // @ ensures name === "topLeft" ==> \result === (ascii ? "+" : "┌")
  // @ ensures name === "bottomLeft" ==> \result === (ascii ? "+" : "└")
  // @ ensures name === "tee" ==> \result === (ascii ? "+" : "├")
  // @ ensures name === "teeLeft" ==> \result === (ascii ? "+" : "┤")
  // @ ensures name === "cross" ==> \result === (ascii ? "+" : "┼")
  // @ ensures name === "topRight" ==> \result === (ascii ? "+" : "┐")
  // @ ensures name === "bottomRight" ==> \result === (ascii ? "+" : "┘")
  // @ ensures name === "right" ==> \result === (ascii ? ">" : "▶")
  // @ ensures name === "left" ==> \result === (ascii ? "<" : "◀")
  // @ ensures name === "back" ==> \result === (ascii ? "<-" : "↩")
  // @ ensures name === "dot" ==> \result === (ascii ? "-" : "·")
  // @ ensures name === "times" ==> \result === (ascii ? "x" : "×")
  // @ ensures name === "ellipsis" ==> \result === (ascii ? "..." : "…")
  if (name === "solid") return ascii ? "=" : "─";
  if (name === "dotted") return ascii ? "." : "┄";
  if (name === "up") return ascii ? "|" : "│";
  if (name === "upDotted") return ascii ? ":" : "┊";
  if (name === "topLeft") return ascii ? "+" : "┌";
  if (name === "bottomLeft") return ascii ? "+" : "└";
  if (name === "tee") return ascii ? "+" : "├";
  if (name === "teeLeft") return ascii ? "+" : "┤";
  if (name === "cross") return ascii ? "+" : "┼";
  if (name === "topRight") return ascii ? "+" : "┐";
  if (name === "bottomRight") return ascii ? "+" : "┘";
  if (name === "right") return ascii ? ">" : "▶";
  if (name === "left") return ascii ? "<" : "◀";
  if (name === "back") return ascii ? "<-" : "↩";
  if (name === "dot") return ascii ? "-" : "·";
  if (name === "times") return ascii ? "x" : "×";
  if (name === "ellipsis") return ascii ? "..." : "…";
  return "";
}

/** `glyphText` written `count` times, or nothing for a count of 0 or less. */
export function repeated(glyphText: string, count: number): string {
  // Note: `count` copies, so a one-character symbol gives `count` characters.
  // @ ensures glyphText.length === 1 && count >= 0 ==> \result.length === count
  let out = "";
  let k = 0;
  while (k < count) {
    // @ invariant k >= 0
    // @ invariant glyphText.length === 1 && count >= 0 ==> out.length === k && k <= count
    // @ decreases (count - k).toNat
    out = out + glyphText;
    k = k + 1;
  }
  return out;
}

/** A line `count` characters long in a style: solid where the run went, dotted where it hasn't yet. */
export function line(count: number, solid: boolean, ascii: boolean): string {
  // Note: `count` characters long.
  // @ ensures count >= 0 ==> \result.length === count
  const name = solid ? "solid" : "dotted";
  const one = glyph(name, ascii);
  const out = repeated(one, count);
  return out;
}

/** The answer the spine leads down from milestone `m`, after a space, or nothing. */
// @ pure
export function exitWords(m: number): string {
  // The spine answers yes down from the reviewers and the approval, proven down from security, and nothing elsewhere
  // @ ensures \result === (m === 2 || m === 4 ? " yes" : m === 6 ? " proven" : "")
  if (m === 2 || m === 4) return " yes";
  if (m === 6) return " proven";
  return "";
}

/** The tone of a milestone's name: strong while it is under way, muted while it is to do, else none. */
// @ pure
export function nameTone(status: string): string {
  // A name is bold while under way, dim while to do, and normal ink otherwise
  // @ ensures \result === (status === "now" ? "strong" : status === "to-do" ? "muted" : "")
  if (status === "now") return "strong";
  if (status === "to-do") return "muted";
  return "";
}

/** A mark one column wide, for a row too narrow for `[x]` in ASCII: x, *, o and !. */
// @ pure
export function narrowMark(status: string): string {
  // A one-column ASCII mark for each status
  // @ ensures \result === (status === "done" ? "x" : status === "now" ? "*" : status === "to-do" ? "o" : "!")
  if (status === "done") return "x";
  if (status === "now") return "*";
  if (status === "to-do") return "o";
  return "!";
}

/**
 * A milestone's shortest distinct name: the shortest start of its short name that starts no other, as `con` for the
 * contracts and `cod` for the code and its proof. A narrow branch ends in it, so branches to different boxes differ.
 */
export function shortestName(m: number): string {
  // Branches to different boxes read differently: each milestone's shortest name starts its own short name and no other's
  // @ ensures m >= 0 && m < 8 ==> \result.length >= 1 && shortName(m).slice(0, \result.length) === \result
  // @ ensures m >= 0 && m < 8 ==> forall(o: nat, o < 8 && o !== m ==> shortName(o).slice(0, \result.length) !== \result)
  if (m === 0) return "i";
  if (m === 1) return "con";
  if (m === 2) return "r";
  if (m === 3) return "p";
  if (m === 4) return "a";
  if (m === 5) return "cod";
  if (m === 6) return "se";
  if (m === 7) return "sh";
  return "";
}

/** A box's name, its milestone's short name from marks.ts and a question's question mark. */
export function nameOf(m: number): string {
  // Note: the short name the checklist's rows and the other drawings use, written out.
  // @ ensures \result === boxName(m)
  return (Number.isSafeInteger(m) ? milestoneShortName(m) : "") + (isQuestion(m) ? "?" : "");
}

/** A status's mark in a style, from marks.ts. */
export function markOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // @ requires isStatus(status)
  // Each status has a mark of its own, the one marks.ts gives every drawing
  // @ ensures \result === markText(status, ascii)
  return statusMarkOf(status, ascii);
}

/** The stop the run ended in, when it stopped in this box: blocked, failed, or "" for none. */
// @ pure
export function stoppedIn(b: FlowBox): string {
  // Note: the stop, only when the box stopped.
  // @ ensures \result === (b.status === "stopped" ? b.stop : "")
  return b.status === "stopped" ? b.stop : "";
}

/** Whether the box's name is selected. */
// @ pure
export function boxPicked(pick: FlowPick, i: number): boolean {
  // Note: whether the pick is this box's name.
  // @ ensures \result === (pick.box >= 0 && pick.box === i)
  return pick.box >= 0 && pick.box === i;
}

/**
 * A box as the wide chart draws it, `[ ✓ intent ]` or `< ● reviewers? >`, for box `index` of the chart, put at `colU`
 * and `colA`; its name in the selected tone when `picked`.
 */
export function putBox(row: Row2, colU: number, colA: number, b: FlowBox, index: number, picked: boolean): Row2 {
  // @ requires colU >= rowEnd(row.u) && colU >= 0 && colA >= rowEnd(row.a) && colA >= 0
  // @ requires wellRow(row) && isStatus(b.status)
  // A box is its brackets, its mark, a space, its name and its closing bracket, after the row's parts
  // @ ensures \result.u.length === row.u.length + 5 && \result.a.length === row.a.length + 5
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // @ ensures wellRow(\result) && rowEnd(\result.u) === colU + boxLength(b, false) && rowEnd(\result.a) === colA + boxLength(b, true)
  // A question is drawn in angle brackets, any other step in square brackets, both in the now tone while it is under way and muted otherwise
  // @ ensures partAt(\result.u, row.u.length).text === (b.milestone === 2 || b.milestone === 4 || b.milestone === 6 ? "< " : "[ ") && partAt(\result.u, row.u.length + 4).text === (b.milestone === 2 || b.milestone === 4 || b.milestone === 6 ? " >" : " ]")
  // @ ensures partAt(\result.u, row.u.length).tone === (b.status === "now" ? "now" : "muted") && partAt(\result.u, row.u.length + 4).tone === (b.status === "now" ? "now" : "muted")
  // @ ensures partAt(\result.u, row.u.length).symbol
  // The mark shows the box's status, in its status's tone, two columns into the box, and is the box's mark
  // @ ensures partAt(\result.u, row.u.length + 1).text === markText(b.status, false) && partAt(\result.a, row.a.length + 1).text === markText(b.status, true)
  // @ ensures partAt(\result.u, row.u.length + 1).tone === b.status && partAt(\result.u, row.u.length + 1).box === index && partAt(\result.u, row.u.length + 1).symbol
  // @ ensures partAt(\result.u, row.u.length + 1).col === colU + 2 && partAt(\result.a, row.a.length + 1).col === colA + 2
  // The name is the milestone's short name, a question's with a question mark, selected when picked, else bold when now and dim when to do
  // @ ensures partAt(\result.u, row.u.length + 3).text === boxName(b.milestone)
  // @ ensures partAt(\result.u, row.u.length + 3).tone === (picked ? "selected" : b.status === "now" ? "strong" : b.status === "to-do" ? "muted" : "")
  // Nothing else is selected
  // @ ensures forall(k: nat, k >= row.u.length && k < \result.u.length && k !== row.u.length + 3 ==> \result.u[k].tone !== "selected")
  // No other box's mark
  // @ ensures forall(k: nat, k >= row.u.length && k < \result.u.length && k !== row.u.length + 1 ==> \result.u[k].box === noPart())
  const noItem = noPart();
  const question = isQuestion(b.milestone);
  const bracket = b.status === "now" ? "now" : "muted";
  const open = question ? "< " : "[ ";
  const close = question ? " >" : " ]";
  const markU = markOf(b.status, false);
  const markA = markOf(b.status, true);
  const name = nameOf(b.milestone);
  const statusTone = nameTone(b.status);
  const tone = picked ? "selected" : statusTone;
  let p = put2(row, colU, colA, open, open, bracket, noItem, true);
  p = symbol2(p, markU, markA, b.status, index);
  p = word2(p, " ", "", noItem);
  p = word2(p, name, tone, noItem);
  p = symbol2(p, close, close, bracket, noItem);
  return p;
}

/** A box without its brackets, its mark first, as a narrow row shows it; with `oneColumn`, the mark takes one column in ASCII too. */
export function bareBox(b: FlowBox, index: number, picked: boolean, oneColumn: boolean): Row2 {
  // @ requires isStatus(b.status)
  // The mark first, then a space and the box's name
  // @ ensures \result.u.length === 3 && wellRow(\result)
  // @ ensures \result.u[0].col === 0 && \result.u[0].text === markText(b.status, false) && \result.u[0].tone === b.status && \result.u[0].box === index && \result.u[0].symbol
  // @ ensures \result.a.length === 3 && \result.a[0].col === 0 && \result.a[0].text === (oneColumn ? narrowMark(b.status) : markText(b.status, true))
  // @ ensures \result.u[2].text === boxName(b.milestone) && \result.u[2].tone === (picked ? "selected" : nameTone(b.status))
  // @ ensures \result.u[1].tone !== "selected" && \result.u[1].box === noPart() && \result.u[2].box === noPart() && \result.u[0].tone !== "selected"
  const noItem = noPart();
  const markU = markOf(b.status, false);
  const wideA = markOf(b.status, true);
  const narrowA = narrowMark(b.status);
  const markA = oneColumn ? narrowA : wideA;
  const name = nameOf(b.milestone);
  const statusTone = nameTone(b.status);
  const tone = picked ? "selected" : statusTone;
  let p = emptyRow();
  p = symbol2(p, markU, markA, b.status, index);
  p = word2(p, " ", "", noItem);
  p = word2(p, name, tone, noItem);
  return p;
}

/** A stage's tag, its mark and name, its name cut to `room` characters; with `oneColumn`, the mark takes one column in ASCII too. */
export function stageTag(b: FlowBox, room: number, oneColumn: boolean): Row2 {
  // @ requires isStatus(b.stageStatus) && room >= 0
  // A stage's tag is its mark in its status's tone, a space and its name in bold, cut to the room
  // @ ensures \result.u.length === 3 && wellRow(\result)
  // @ ensures \result.u[0].col === 0 && \result.u[0].text === markText(b.stageStatus, false) && \result.u[0].tone === b.stageStatus && \result.u[0].symbol
  // @ ensures \result.a.length === 3 && \result.a[0].text === (oneColumn ? narrowMark(b.stageStatus) : markText(b.stageStatus, true))
  // @ ensures \result.u[2].text === b.stage.slice(0, room) && \result.u[2].tone === "strong" && \result.u[1].text === " "
  // @ ensures rowEnd(\result.u) === 2 + b.stage.slice(0, room).length && rowEnd(\result.a) === (oneColumn ? 1 : 3) + 1 + b.stage.slice(0, room).length
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].tone !== "selected" && \result.u[k].box === noPart())
  const noItem = noPart();
  const markU = markOf(b.stageStatus, false);
  const wideA = markOf(b.stageStatus, true);
  const narrowA = narrowMark(b.stageStatus);
  const markA = oneColumn ? narrowA : wideA;
  const name = b.stage.slice(0, room);
  let p = emptyRow();
  p = symbol2(p, markU, markA, b.stageStatus, noItem);
  p = word2(p, " ", "", noItem);
  p = word2(p, name, "strong", noItem);
  return p;
}

/** The text of `parts` from part `k` on, one part after another. */
// @ pure
export function textFrom(parts: Part[], k: number): string {
  // @ type k nat
  // @ decreases parts.length - k
  if (k >= parts.length) return "";
  return parts[k]!.text + textFrom(parts, k + 1);
}

/** The words of a box's facts in a style: its tries, counted with ⟲ while a loop is under way, then how often it was redone. */
// @ pure
export function noteText(b: FlowBox, ascii: boolean): string {
  const looped = b.status === "now" && b.milestone !== 6 && b.tries.slice(0, 4) === "try ";
  const tries = b.tries === "" ? "" : looped && !ascii ? "⟲ " + b.tries.slice(4, b.tries.length) : b.tries;
  const redone = b.redone > 0 ? (b.tries === "" ? "" : ", ") + "redone " + (ascii ? "x" : "×") + b.redone : "";
  return tries + redone;
}

/** The facts beside a box: its tries, and how often it was redone; nothing when it has neither. */
export function putNote(row: Row2, b: FlowBox): Row2 {
  // @ requires wellRow(row)
  // @ type k nat
  // A box's facts say its tries, counted with ⟲ while a loop is under way and in words in ASCII, then how often it was redone
  // @ ensures textFrom(\result.u, row.u.length) === noteText(b, false) && textFrom(\result.a, row.a.length) === noteText(b, true)
  // @ ensures wellRow(\result) && \result.u.length >= row.u.length && \result.a.length >= row.a.length
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // The tries are in the now tone while they count, the rest muted
  // @ ensures forall(k: nat, k >= row.u.length && k < \result.u.length ==> (\result.u[k].tone === "now" || \result.u[k].tone === "muted") && \result.u[k].box === noPart())
  // @ ensures b.tries === "" && b.redone <= 0 ==> \result.u.length === row.u.length
  // @ ensures b.tries !== "" || b.redone > 0 ==> \result.u.length > row.u.length
  // @ ensures rowEnd(\result.u) >= rowEnd(row.u) && rowEnd(\result.a) >= rowEnd(row.a)
  const noItem = noPart();
  let p = row;
  if (b.tries !== "") {
    const tone = b.status === "now" ? "now" : "muted";
    if (b.status === "now" && b.milestone !== 6 && b.tries.slice(0, 4) === "try ") {
      const count = b.tries.slice(4, b.tries.length);
      p = symbol2(p, "⟲ ", "try ", tone, noItem);
      p = word2(p, count, tone, noItem);
    } else {
      p = word2(p, b.tries, tone, noItem);
    }
  }
  if (b.redone > 0) {
    if (b.tries !== "") p = word2(p, ", ", "muted", noItem);
    const timesU = glyph("times", false);
    const timesA = glyph("times", true);
    const count = "" + b.redone;
    p = word2(p, "redone ", "muted", noItem);
    p = symbol2(p, timesU, timesA, "muted", noItem);
    p = word2(p, count, "muted", noItem);
  }
  return p;
}

/** A jump's arrow back and its time, or its arrow alone when the record has no time, in `tone`. */
export function putStamp(row: Row2, clock: string, tone: string): Row2 {
  // @ requires wellRow(row)
  // A jump's arrow back, ↩ or <- in ASCII, then its time when it has one, all in its tone
  // @ ensures textFrom(\result.u, row.u.length) === "↩" + (clock === "" ? "" : " " + clock) && textFrom(\result.a, row.a.length) === "<-" + (clock === "" ? "" : " " + clock)
  // @ ensures \result.u.length === row.u.length + (clock === "" ? 1 : 2) && wellRow(\result)
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // @ ensures forall(k: nat, k >= row.u.length && k < \result.u.length ==> \result.u[k].tone === tone && \result.u[k].box === noPart())
  // @ ensures rowEnd(\result.u) === rowEnd(row.u) + 1 + (clock === "" ? 0 : 1 + clock.length) && rowEnd(\result.a) === rowEnd(row.a) + 2 + (clock === "" ? 0 : 1 + clock.length)
  const noItem = noPart();
  const backU = glyph("back", false);
  const backA = glyph("back", true);
  const time = " " + clock;
  let p = symbol2(row, backU, backA, tone, noItem);
  if (clock !== "") p = word2(p, time, tone, noItem);
  return p;
}

/** A jump's label as the wide chart shows it on its return line, ` no: ↩ 14:02 `, out of milestone `m`; selected when picked. */
export function jumpLabel(m: number, clock: string, picked: boolean): Row2 {
  // A jump out of the reviewers or the approval answers no and any other is an edit, then its arrow back and its time
  // @ ensures textFrom(\result.u, 0) === " " + (m === 2 || m === 4 ? "no" : "edit") + ": ↩" + (clock === "" ? "" : " " + clock) + " "
  // @ ensures textFrom(\result.a, 0) === " " + (m === 2 || m === 4 ? "no" : "edit") + ": <-" + (clock === "" ? "" : " " + clock) + " "
  // @ ensures wellRow(\result) && rowEnd(\result.u) === jumpLabelLength(m, clock, false) && rowEnd(\result.a) === jumpLabelLength(m, clock, true)
  // Its arrow and time are selected when it is picked, and nothing else is
  // @ ensures \result.u.length >= 3 && \result.u[1].tone === (picked ? "selected" : "done")
  // @ ensures forall(k: nat, k < \result.u.length ==> (\result.u[k].tone === "selected" ==> picked && k >= 1 && k + 1 < \result.u.length) && (\result.u[k].tone === "done" || \result.u[k].tone === "selected") && \result.u[k].box === noPart())
  const noItem = noPart();
  const word = jumpWord(m);
  const answer = " " + word + ": ";
  const tone = picked ? "selected" : "done";
  let p = emptyRow();
  p = word2(p, answer, "done", noItem);
  p = putStamp(p, clock, tone);
  p = word2(p, " ", "done", noItem);
  return p;
}

/** A fold's label as the wide chart shows it, ` +2 earlier`; selected when picked. */
export function foldLabel(b: FlowBox, picked: boolean): Row2 {
  // A fold's label says how many earlier moves it folds, selected when picked and muted otherwise
  // @ ensures \result.u.length === 2 && \result.u[0].text === " " && \result.u[1].text === "+" + b.folded + " earlier" && \result.u[1].tone === (picked ? "selected" : "muted")
  // @ ensures \result.u[0].tone === "" && \result.u[0].box === noPart() && \result.u[1].box === noPart()
  // @ ensures wellRow(\result) && rowEnd(\result.u) === 1 + foldWords(b.folded).length && rowEnd(\result.a) === 1 + foldWords(b.folded).length
  const noItem = noPart();
  const words = foldWords(b.folded);
  const tone = picked ? "selected" : "muted";
  let p = emptyRow();
  p = word2(p, " ", "", noItem);
  p = word2(p, words, tone, noItem);
  return p;
}

/** `row` with `piece`, whose parts stand from column 0 on, put from `colU` and `colA` on. */
export function putPiece(row: Row2, colU: number, colA: number, piece: Row2): Row2 {
  // @ requires colU >= rowEnd(row.u) && colU >= 0 && colA >= rowEnd(row.a) && colA >= 0
  // @ requires wellRow(row) && wellRow(piece)
  // @ type k nat
  // Note: the piece's parts, moved right by `colU` and `colA`, go after the row's parts, which stay as they were.
  // @ ensures \result.u.length === row.u.length + piece.u.length && \result.a.length === row.a.length + piece.a.length
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // @ ensures forall(k: nat, k < piece.u.length ==> partAt(\result.u, row.u.length + k).col === colU + piece.u[k].col && partAt(\result.u, row.u.length + k).text === piece.u[k].text && partAt(\result.u, row.u.length + k).tone === piece.u[k].tone && partAt(\result.u, row.u.length + k).box === piece.u[k].box && partAt(\result.u, row.u.length + k).symbol === piece.u[k].symbol)
  // @ ensures forall(k: nat, k < piece.a.length ==> partAt(\result.a, row.a.length + k).col === colA + piece.a[k].col && partAt(\result.a, row.a.length + k).text === piece.a[k].text)
  // @ ensures wellRow(\result)
  // @ ensures rowEnd(\result.u) === (piece.u.length === 0 ? rowEnd(row.u) : colU + rowEnd(piece.u)) && rowEnd(\result.a) === (piece.a.length === 0 ? rowEnd(row.a) : colA + rowEnd(piece.a))
  let out = row;
  let k = 0;
  while (k < piece.u.length && k < piece.a.length) {
    // @ invariant k <= piece.u.length && k <= piece.a.length
    // @ invariant out.u.length === row.u.length + k && out.a.length === row.a.length + k
    // @ invariant wellRow(out)
    // @ invariant forall(q: nat, q < row.u.length && q < out.u.length ==> out.u[q] === row.u[q])
    // @ invariant forall(q: nat, q < row.a.length && q < out.a.length ==> out.a[q] === row.a[q])
    // @ invariant forall(q: nat, q < k ==> partAt(out.u, row.u.length + q).col === colU + piece.u[q].col && partAt(out.u, row.u.length + q).text === piece.u[q].text && partAt(out.u, row.u.length + q).tone === piece.u[q].tone && partAt(out.u, row.u.length + q).box === piece.u[q].box && partAt(out.u, row.u.length + q).symbol === piece.u[q].symbol)
    // @ invariant forall(q: nat, q < k ==> partAt(out.a, row.a.length + q).col === colA + piece.a[q].col && partAt(out.a, row.a.length + q).text === piece.a[q].text)
    // @ invariant rowEnd(out.u) === (k === 0 ? rowEnd(row.u) : colU + piece.u[k - 1].col + piece.u[k - 1].text.length)
    // @ invariant rowEnd(out.a) === (k === 0 ? rowEnd(row.a) : colA + piece.a[k - 1].col + piece.a[k - 1].text.length)
    // @ decreases piece.u.length - k
    const pu = piece.u[k]!;
    const pa = piece.a[k]!;
    out = put2(out, colU + pu.col, colA + pa.col, pu.text, pa.text, pu.tone, pu.box, pu.symbol);
    k = k + 1;
  }
  return out;
}

/** The longest of the wide chart's jump and fold labels, in a style. */
export function widestLabel(boxes: FlowBox[], jumps: FlowJump[], ascii: boolean): number {
  // @ type j nat
  // @ type k nat
  // Note: no label is longer.
  // @ ensures \result >= 0
  // @ ensures forall(k: nat, k < boxes.length && boxes[k].folded > 0 ==> 1 + foldWords(boxes[k].folded).length <= \result)
  // @ ensures forall(j: nat, j < jumps.length ==> jumpLabelLength(jumps[j].from, jumps[j].clock, ascii) <= \result)
  let most = 0;
  let k = 0;
  while (k < boxes.length) {
    // @ invariant k <= boxes.length && most >= 0
    // @ invariant forall(q: nat, q < k && boxes[q].folded > 0 ==> 1 + foldWords(boxes[q].folded).length <= most)
    // @ decreases boxes.length - k
    if (boxes[k]!.folded > 0) {
      const words = foldWords(boxes[k]!.folded);
      const len = 1 + words.length;
      if (len > most) most = len;
    }
    k = k + 1;
  }
  let j = 0;
  while (j < jumps.length) {
    // @ invariant j <= jumps.length && most >= 0
    // @ invariant forall(q: nat, q < boxes.length && boxes[q].folded > 0 ==> 1 + foldWords(boxes[q].folded).length <= most)
    // @ invariant forall(q: nat, q < j ==> jumpLabelLength(jumps[q].from, jumps[q].clock, ascii) <= most)
    // @ decreases jumps.length - j
    const len = jumpLabelLength(jumps[j]!.from, jumps[j]!.clock, ascii);
    if (len > most) most = len;
    j = j + 1;
  }
  return most;
}

/** The longest box of the wide chart, in a style. */
export function widestBox(boxes: FlowBox[], ascii: boolean): number {
  // @ type k nat
  // Note: no box is longer.
  // @ ensures \result >= 0 && forall(k: nat, k < boxes.length ==> boxLength(boxes[k], ascii) <= \result)
  let most = 0;
  let k = 0;
  while (k < boxes.length) {
    // @ invariant k <= boxes.length && most >= 0
    // @ invariant forall(q: nat, q < k ==> boxLength(boxes[q], ascii) <= most)
    // @ decreases boxes.length - k
    const len = boxLength(boxes[k]!, ascii);
    if (len > most) most = len;
    k = k + 1;
  }
  return most;
}

/** Whether `rails` is the return lines of some jumps: a count below each milestone that grows by one at each milestone with a line. */
// @ pure
export function railsFit(rails: FlowRails): boolean {
  return rails.below.length === 9 && rails.last.length === 8 && rails.below[0]! === 0;
}

/** The return lines of the wide chart: which milestones the jumps went back to, ranked from the left, and the last jump into each. */
export function railsOf(jumps: FlowJump[]): FlowRails {
  // @ type m nat
  // @ type k nat
  // Each return line stands two columns right of the one before: the count below a milestone grows by one at each milestone with a line
  // @ ensures railsFit(\result)
  // @ ensures forall(t: nat, t < 8 ==> \result.below[t + 1] === \result.below[t] + (\result.last[t] >= 0 ? 1 : 0))
  // Each return line is into a milestone some jump went back to, and runs down to the last jump into it
  // @ ensures forall(t: nat, t < 8 ==> \result.last[t] >= 0 - 1 && \result.last[t] < jumps.length)
  // @ ensures forall(t: nat, t < 8 && \result.last[t] >= 0 ==> jumps[\result.last[t]].to === t)
  // @ ensures forall(t: nat, forall(k: nat, t < 8 && k < jumps.length && jumps[k].to === t ==> k <= \result.last[t]))
  const below: number[] = [0];
  const last: number[] = [];
  let count = 0;
  let m = 0;
  while (m < 8) {
    // @ invariant m <= 8 && last.length === m && below.length === m + 1 && below[0] === 0 && below[m] === count
    // @ invariant forall(t: nat, t < m ==> below[t + 1] === below[t] + (last[t] >= 0 ? 1 : 0))
    // @ invariant forall(t: nat, t < m ==> last[t] >= 0 - 1 && last[t] < jumps.length)
    // @ invariant forall(t: nat, t < m && last[t] >= 0 ==> jumps[last[t]].to === t)
    // @ invariant forall(t: nat, forall(k: nat, t < m && k < jumps.length && jumps[k].to === t ==> k <= last[t]))
    // @ decreases 8 - m
    let at = noPart();
    let k = 0;
    while (k < jumps.length) {
      // @ invariant k <= jumps.length && at >= 0 - 1 && at < k
      // @ invariant at >= 0 ==> jumps[at].to === m
      // @ invariant forall(q: nat, q < k && jumps[q].to === m ==> q <= at)
      // @ decreases jumps.length - k
      if (jumps[k]!.to === m) at = k;
      k = k + 1;
    }
    last.push(at);
    if (at >= 0) count = count + 1;
    below.push(count);
    m = m + 1;
  }
  return { below, last };
}

/** Whether milestone `t` has a return line. */
// @ pure
export function hasRail(rails: FlowRails, t: number): boolean {
  // Note: whether a jump went back to `t`.
  // @ ensures \result === (t >= 0 && t < rails.last.length && rails.last[t] >= 0)
  return t >= 0 && t < rails.last.length && rails.last[t]! >= 0;
}

/** Whether the return line into `t` passes a row `drawn` jumps in: a jump into it is still to come. */
// @ pure
export function railPasses(rails: FlowRails, t: number, drawn: number): boolean {
  // Note: whether a jump into `t` is still to come.
  // @ ensures \result === (t >= 0 && t < rails.last.length && rails.last[t] >= 0 && rails.last[t] >= drawn)
  return hasRail(rails, t) && rails.last[t]! >= drawn;
}

/** How many milestones below `t` have a return line. */
// @ pure
export function belowAt(rails: FlowRails, t: number): number {
  // Note: the count below `t`, or 0 past the counts.
  // @ ensures \result === (t >= 0 && t < rails.below.length ? rails.below[t] : 0)
  return t >= 0 && t < rails.below.length ? rails.below[t]! : 0;
}

/** The column of the return line into `t`, in a style. */
// @ pure
export function railAt(rails: FlowRails, t: number, ascii: boolean): number {
  // Note: the return line's column by how many lines stand left of it.
  // @ ensures \result === railColumn(t >= 0 && t < rails.below.length ? rails.below[t] : 0, ascii)
  const rank = belowAt(rails, t);
  return Number.isSafeInteger(rank) ? railColumn(rank, ascii) : 0;
}

/** Whether the count below each milestone grows by one at each milestone with a return line. */
// @ pure
export function railsGrow(rails: FlowRails): boolean {
  return railsFit(rails) && rails.below[1]! === rails.below[0]! + (rails.last[0]! >= 0 ? 1 : 0) && rails.below[2]! === rails.below[1]! + (rails.last[1]! >= 0 ? 1 : 0) && rails.below[3]! === rails.below[2]! + (rails.last[2]! >= 0 ? 1 : 0) && rails.below[4]! === rails.below[3]! + (rails.last[3]! >= 0 ? 1 : 0) && rails.below[5]! === rails.below[4]! + (rails.last[4]! >= 0 ? 1 : 0) && rails.below[6]! === rails.below[5]! + (rails.last[5]! >= 0 ? 1 : 0) && rails.below[7]! === rails.below[6]! + (rails.last[6]! >= 0 ? 1 : 0) && rails.below[8]! === rails.below[7]! + (rails.last[7]! >= 0 ? 1 : 0);
}

/** `row` with the return lines into milestones below `bound` that pass a row `drawn` jumps in: at their columns, lowest first. */
export function putRails(row: Row2, rails: FlowRails, bound: number, drawn: number): Row2 {
  // @ requires wellRow(row) && railsGrow(rails) && bound >= 0 && bound <= 8
  // @ requires rowEnd(row.u) <= 7 && rowEnd(row.a) <= 9
  // @ type t nat
  // No two labels or lines overlap: the row then ends left of the column of a return line into `bound`
  // @ ensures wellRow(\result) && rowEnd(\result.u) <= 7 + 2 * belowAt(rails, bound) && rowEnd(\result.a) <= 9 + 2 * belowAt(rails, bound)
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k < row.a.length && k < \result.a.length ==> \result.a[k] === row.a[k])
  // Each return line that passes the row stands at its column
  // @ ensures forall(t: nat, t < bound && railPasses(rails, t, drawn) ==> exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, t, false) && \result.u[p].text === "│" && \result.u[p].tone === "done"))
  // A return line is never selected, and is no box's mark
  // @ ensures forall(k: nat, k >= row.u.length && k < \result.u.length ==> \result.u[k].tone === "done" && \result.u[k].box === noPart())
  // @ ensures \result.u.length >= row.u.length
  const noItem = noPart();
  let out = row;
  let t = 0;
  while (t < bound && t < 8) {
    // @ invariant t <= bound && t <= 8 && wellRow(out) && out.u.length >= row.u.length
    // @ invariant rowEnd(out.u) <= 7 + 2 * belowAt(rails, t) && rowEnd(out.a) <= 9 + 2 * belowAt(rails, t)
    // @ invariant forall(q: nat, q < row.u.length && q < out.u.length ==> out.u[q] === row.u[q])
    // @ invariant forall(q: nat, q < row.a.length && q < out.a.length ==> out.a[q] === row.a[q])
    // @ invariant forall(s: nat, s < t && railPasses(rails, s, drawn) ==> exists(p: nat, p < out.u.length && out.u[p].col === railAt(rails, s, false) && out.u[p].text === "│" && out.u[p].tone === "done"))
    // @ invariant forall(q: nat, q >= row.u.length && q < out.u.length ==> out.u[q].tone === "done" && out.u[q].box === noPart())
    // @ decreases 8 - t
    const passes = railPasses(rails, t, drawn);
    if (passes) {
      const colU = railAt(rails, t, false);
      const colA = railAt(rails, t, true);
      const upU = glyph("up", false);
      const upA = glyph("up", true);
      out = put2(out, colU, colA, upU, upA, "done", noItem, true);
    }
    t = t + 1;
  }
  return out;
}

/** Whether `at` is the wide chart's columns at `width` in a style, for its boxes and jumps and return lines. */
// @ pure
export function geometryFits(at: FlowGeometry, rails: FlowRails, width: number, ascii: boolean): boolean {
  const rank = belowAt(rails, 8);
  const band = Number.isSafeInteger(width) ? spineBand(width, ascii) : 0;
  return Number.isSafeInteger(rank) && Number.isSafeInteger(band) && Number.isSafeInteger(at.free) && Number.isSafeInteger(at.widest) && Number.isSafeInteger(at.half)
    && at.free === railColumn(rank, ascii) && at.axis === spineColumn(band, at.free, at.widest, at.half) && at.leftStop === 19;
}

/** Half of `len`, rounded down, with its contract: how far left of the spine a box that long starts. */
export function halfOf(len: number): number {
  // @ requires len >= 0
  // @ type k nat
  // @ type half nat
  // Note: half the length, rounded down.
  // @ ensures \result === halfLength(len) && 2 * \result <= len && len <= 2 * \result + 1
  let half = 0;
  let k = 0;
  while (k + 2 <= len) {
    // @ invariant k === 2 * half && k <= len
    // @ decreases (len - k).toNat
    k = k + 2;
    half = half + 1;
  }
  return half;
}

/** The wide chart's columns at `width` in a style. */
export function geometryOf(boxes: FlowBox[], jumps: FlowJump[], rails: FlowRails, width: number, ascii: boolean): FlowGeometry {
  // The labels start where a return line after the last would stand, and the spine stands clear of every label and box
  // @ ensures geometryFits(\result, rails, width, ascii)
  // @ ensures \result.widest >= 0 && \result.half >= 0
  // @ ensures forall(k: nat, k < boxes.length && boxes[k].folded > 0 ==> 1 + foldWords(boxes[k].folded).length <= \result.widest)
  // @ ensures forall(j: nat, j < jumps.length ==> jumpLabelLength(jumps[j].from, jumps[j].clock, ascii) <= \result.widest)
  // @ ensures forall(k: nat, k < boxes.length ==> halfLength(boxLength(boxes[k], ascii)) <= \result.half)
  // Note: every count and length here is a safe integer, and so is a width flow.ts hands over; any other draws column 0.
  const rank = belowAt(rails, 8);
  const free = Number.isSafeInteger(rank) ? railColumn(rank, ascii) : 0;
  const widest = widestLabel(boxes, jumps, ascii);
  const half = halfOf(widestBox(boxes, ascii));
  const band = Number.isSafeInteger(width) ? spineBand(width, ascii) : 0;
  const axis = Number.isSafeInteger(band) && Number.isSafeInteger(free) && Number.isSafeInteger(widest) && Number.isSafeInteger(half) ? spineColumn(band, free, widest, half) : 0;
  // The left stop, `blocked · stop ◀┄┄┄`, takes 19 columns in either style.
  const leftStop = 19;
  return { free, axis, leftStop, widest, half };
}


/** Where a box of length `len` starts on the spine at `axis`, clear of the labels' column `free`: flow-rules' boxLeft, its precondition checked here. */
export function boxStart(axis: number, len: number, half: number, free: number): number {
  // @ requires 2 * half <= len && len <= 2 * half + 1
  // @ ensures \result === boxLeft(axis, len, half, free) && \result >= free && 2 * (axis - \result) <= len
  return Number.isSafeInteger(axis) && Number.isSafeInteger(len) && Number.isSafeInteger(half) && Number.isSafeInteger(free) ? boxLeft(axis, len, half, free) : free;
}

/** How long the arrow from a return line at `rail` to a box starting at `left` runs: flow-rules' arrowLength, its precondition checked here. */
export function arrowRun(rail: number, left: number): number {
  // @ requires left >= rail + 2
  // Each return line ends at the box its jumps went back to
  // @ ensures rail + 1 + \result + 1 === left && \result >= 0
  return Number.isSafeInteger(rail) && Number.isSafeInteger(left) ? arrowLength(rail, left) : 0;
}

/** How long the line from a jump's label to the spine runs: flow-rules' jumpFill, its precondition checked here. */
export function fillRun(axis: number, free: number, labelLen: number): number {
  // @ requires axis >= free + labelLen + 1
  // @ ensures free + labelLen + \result === axis && \result >= 1
  return Number.isSafeInteger(axis) && Number.isSafeInteger(free) && Number.isSafeInteger(labelLen) ? jumpFill(axis, free, labelLen) : 0;
}

/** The fullest of a row's shapes that fits both styles at `width`, or the last: flow-rules' shapeIndex, its precondition checked here. */
export function shapeChoice(width: number, lengths: number[], asciiLengths: number[]): number {
  // @ requires lengths.length >= 1 && asciiLengths.length === lengths.length
  // @ ensures \result >= 0 && \result < lengths.length
  // @ ensures \result + 1 === lengths.length || (lengths[\result] <= width && asciiLengths[\result] <= width)
  return Number.isSafeInteger(width) ? shapeIndex(width, lengths, asciiLengths) : lengths.length - 1;
}

/**
 * The across part of a jump's row out of milestone `m` into `target`, in a style: from its return line right to the
 * labels' column, crossing each return line that passes the row.
 */
export function acrossText(rails: FlowRails, target: number, m: number, drawn: number, ascii: boolean, last: boolean): string {
  // @ requires railsGrow(rails) && target >= 0 && target < 8
  // Note: it reaches from the target's return line to the labels' column.
  // @ ensures \result.length === 2 + 2 * (belowAt(rails, 8) - belowAt(rails, target + 1))
  const joint = glyph(last ? "bottomLeft" : "tee", ascii);
  const solid = glyph("solid", ascii);
  const cross = glyph("cross", ascii);
  let out = joint + solid;
  let t = target + 1;
  while (t < 8) {
    // @ invariant t >= target + 1 && t <= 8
    // @ invariant out.length === 2 + 2 * (belowAt(rails, t) - belowAt(rails, target + 1))
    // @ decreases (8 - t).toNat
    const lineHere = hasRail(rails, t);
    const crossing = railPasses(rails, t, drawn);
    if (lineHere) out = out + (t <= m && crossing ? cross : solid) + solid;
    t = t + 1;
  }
  return out;
}

/** Where box `b` of the wide chart starts in a style. */
// @ pure
export function boxLeftAt(b: FlowBox, at: FlowGeometry, ascii: boolean): number {
  const len = boxLength(b, ascii);
  const half = halfLength(len);
  return Number.isSafeInteger(at.axis) && Number.isSafeInteger(len) && Number.isSafeInteger(half) && Number.isSafeInteger(at.free) ? boxLeft(at.axis, len, half, at.free) : at.free;
}

/** The column of security's loop arm in a style. */
// @ pure
export function armOf(b: FlowBox, at: FlowGeometry, ascii: boolean): number {
  // Note: the arm of security's loop, past its box.
  // @ ensures \result === armAt(at.axis, boxLeftAt(b, at, ascii) + boxLength(b, ascii), b.repairs)
  return armAt(at.axis, boxLeftAt(b, at, ascii) + boxLength(b, ascii), b.repairs);
}



/** Whether `at` is the wide chart's columns in a style: the labels start where a return line after the last would stand, and the spine stands clear of them. */
// @ pure
export function columnsFit(at: FlowGeometry, rails: FlowRails, ascii: boolean): boolean {
  const rank = belowAt(rails, 8);
  return Number.isSafeInteger(rank) && at.free === railColumn(rank, ascii) && at.axis >= at.free + at.widest + 1 && at.axis >= at.free + at.half && at.widest >= 0 && at.half >= 0 && at.leftStop === 19;
}

/** Whether box `b` stands clear of the spine at `at`: its half and its fold's label fit the room `at` keeps for them. */
// @ pure
export function boxClear(b: FlowBox, at: FlowGeometry, ascii: boolean): boolean {
  return halfLength(boxLength(b, ascii)) <= at.half && (b.folded <= 0 || 1 + foldWords(b.folded).length <= at.widest);
}

/** Whether box `b` is box `i` of a chart: its milestone, a status a step can have, and counts of 0 or more. */
// @ pure
export function boxFits(b: FlowBox, i: number): boolean {
  return b.milestone === i && i >= 0 && i < 8 && isStatus(b.status) && isStatus(b.stageStatus) && b.redone >= 0 && b.repairs >= 0 && b.folded >= 0;
}

/**
 * Box `i`'s own row of the wide chart: its stage's tag, the return lines passing it, the arrow into it, the box,
 * security's loop, and its facts.
 */
export function headRow(b: FlowBox, rails: FlowRails, i: number, drawn: number, picked: boolean, atU: FlowGeometry, atA: FlowGeometry): Row2 {
  // @ requires boxFits(b, i) && railsGrow(rails) && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(\result)
  // The box stands on the spine, clear of the labels: its mark two columns into it
  // @ ensures exists(p: nat, p < \result.u.length && p < \result.a.length && \result.u[p].box === i && \result.u[p].symbol && \result.u[p].text === markText(b.status, false) && \result.u[p].tone === b.status && \result.u[p].col === boxLeftAt(b, atU, false) + 2 && \result.a[p].text === markText(b.status, true) && \result.a[p].col === boxLeftAt(b, atA, true) + 2)
  // Each return line ends at the box its jumps went back to: its arrow runs from its column to the box
  // @ ensures hasRail(rails, i) ==> exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, i, false) && \result.u[p].col + \result.u[p].text.length === boxLeftAt(b, atU, false) && \result.u[p].tone === "done")
  // Each return line into a box above stands at its column
  // @ ensures forall(t: nat, t < i && railPasses(rails, t, drawn) ==> exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, t, false) && \result.u[p].text === "│"))
  // The box's name is selected when it is picked, and nothing else in the row is
  // @ ensures picked ==> showsFrom(\result.u, 0)
  // @ ensures !picked ==> quietFrom(\result.u, 0)
  // @ ensures forall(k: nat, k < \result.u.length && \result.u[k].box !== noPart() ==> \result.u[k].box === i)
  const noItem = noPart();
  const m = b.milestone;
  const lenU = boxLength(b, false);
  const lenA = boxLength(b, true);
  const halfU = halfOf(lenU);
  const halfA = halfOf(lenA);
  const leftU = boxStart(atU.axis, lenU, halfU, atU.free);
  const leftA = boxStart(atA.axis, lenA, halfA, atA.free);
  let head = emptyRow();
  if (b.stage !== "") {
    const tag = stageTag(b, 5, false);
    head = putPiece(head, 0, 0, tag);
  }
  head = putRails(head, rails, m, drawn);
  const target = hasRail(rails, m);
  if (target) {
    const railU = railAt(rails, m, false);
    const railA = railAt(rails, m, true);
    const runU = arrowRun(railU, leftU);
    const runA = arrowRun(railA, leftA);
    const arrowU = glyph("topLeft", false) + repeated(glyph("solid", false), runU) + glyph("right", false);
    const arrowA = glyph("topLeft", true) + repeated(glyph("solid", true), runA) + glyph("right", true);
    head = put2(head, railU, railA, arrowU, arrowA, "done", noItem, true);
  }
  head = putBox(head, leftU, leftA, b, i, picked);
  const rightU = leftU + lenU;
  const rightA = leftA + lenA;
  const armU = armAt(atU.axis, rightU, b.repairs);
  const armA = armAt(atA.axis, rightA, b.repairs);
  if (m === 6) {
    const looped = b.repairs > 0;
    const loopU = glyph("left", false) + line(armU - rightU - 1, looped, false) + glyph("topRight", false);
    const loopA = glyph("left", true) + line(armA - rightA - 1, looped, true) + glyph("topRight", true);
    head = put2(head, rightU, rightA, loopU, loopA, looped ? "done" : "muted", noItem, true);
  }
  if (b.tries !== "" || b.redone > 0) {
    const note = putNote(emptyRow(), b);
    head = putPiece(head, (m === 6 ? armU : rightU) + 2, (m === 6 ? armA : rightA) + 2, note);
  }
  return head;
}

/** Security's loop arm in a row below its box: solid once a repair was made; any other box has none. */
export function putArm(row: Row2, b: FlowBox, atU: FlowGeometry, atA: FlowGeometry, endU: number, endA: number): Row2 {
  // @ requires wellRow(row) && rowEnd(row.u) <= endU && rowEnd(row.a) <= endA && boxFits(b, b.milestone)
  // @ requires endU <= atU.axis + 1 && endA <= atA.axis + 1 && atU.axis >= 0 && atA.axis >= 0
  // Security's loop arm runs down its right, solid once a repair was made and dotted until then
  // @ ensures b.milestone !== 6 ==> \result === row
  // @ ensures b.milestone === 6 ==> \result.u.length === row.u.length + 1 && partAt(\result.u, row.u.length).col === armOf(b, atU, false) && partAt(\result.u, row.u.length).text === (b.repairs > 0 ? "│" : "┊") && partAt(\result.u, row.u.length).tone === (b.repairs > 0 ? "done" : "muted")
  // @ ensures wellRow(\result) && quietFrom(\result.u, row.u.length)
  // @ ensures forall(k: nat, k < row.u.length && k < \result.u.length ==> \result.u[k] === row.u[k])
  // @ ensures forall(k: nat, k >= row.u.length && k < \result.u.length ==> \result.u[k].box === noPart())
  const noItem = noPart();
  if (b.milestone !== 6) return row;
  const name = b.repairs > 0 ? "up" : "upDotted";
  const armU = armOf(b, atU, false);
  const armA = armOf(b, atA, true);
  const lineU = glyph(name, false);
  const lineA = glyph(name, true);
  return put2(row, armU, armA, lineU, lineA, b.repairs > 0 ? "done" : "muted", noItem, true);
}

/** The "+N earlier" fold's row of box `b` of the wide chart, `drawn` jumps in; its label selected when picked. */
export function foldRow(b: FlowBox, rails: FlowRails, drawn: number, picked: boolean, atU: FlowGeometry, atA: FlowGeometry): Row2 {
  // @ requires boxFits(b, b.milestone) && b.folded > 0 && railsGrow(rails) && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // @ requires boxClear(b, atU, false) && boxClear(b, atA, true)
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(\result)
  // The fold's label stands in the labels' column, and the spine runs past it
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col === atU.free + 1 && \result.u[p].text === "+" + b.folded + " earlier")
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col === atU.axis && \result.u[p].text === "│" && \result.u[p].tone === "done")
  // The return lines into the boxes above, and into this one, stand at their columns
  // @ ensures forall(t: nat, t <= b.milestone && railPasses(rails, t, drawn) ==> exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, t, false) && \result.u[p].text === "│"))
  // The fold is selected when it is picked, and nothing else in the row is
  // @ ensures picked ==> showsFrom(\result.u, 0)
  // @ ensures !picked ==> quietFrom(\result.u, 0)
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].box === noPart())
  const noItem = noPart();
  const label = foldLabel(b, picked);
  const upU = glyph("up", false);
  const upA = glyph("up", true);
  let fold = emptyRow();
  fold = putRails(fold, rails, b.milestone + 1, drawn);
  fold = putPiece(fold, atU.free, atA.free, label);
  fold = put2(fold, atU.axis, atA.axis, upU, upA, "done", noItem, true);
  return putArm(fold, b, atU, atA, atU.axis + 1, atA.axis + 1);
}

/** Whether jump `j` of `jumps` is a jump back out of box `b`, `b` being box `i`. */
// @ pure
export function jumpFits(jumps: FlowJump[], j: number, b: FlowBox, i: number): boolean {
  return j >= 0 && j < jumps.length && jumps[j]!.box === i && jumps[j]!.from === b.milestone && jumps[j]!.to >= 0 && jumps[j]!.to < jumps[j]!.from;
}

/** The row of jump `j` back out of box `b` of the wide chart; `last` says it ends the chart; its time selected when picked. */
export function jumpRow(b: FlowBox, i: number, jumps: FlowJump[], rails: FlowRails, j: number, last: boolean, picked: boolean, atU: FlowGeometry, atA: FlowGeometry): Row2 {
  // @ requires boxFits(b, i) && jumpFits(jumps, j, b, i) && railsGrow(rails) && rails.last[jumps[j].to] >= j
  // @ requires columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // @ requires jumpLabelLength(jumps[j].from, jumps[j].clock, false) <= atU.widest && jumpLabelLength(jumps[j].from, jumps[j].clock, true) <= atA.widest
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(\result)
  // The jump leaves its target's return line and runs right to its label, which stands in the labels' column, then on to the spine
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, jumps[j].to, false) && \result.u[p].col + \result.u[p].text.length === atU.free)
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col === atU.free && \result.u[p].text === " " + jumpWord(b.milestone) + ": ")
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col + \result.u[p].text.length === atU.axis + 1 && \result.u[p].tone === "done")
  // The return lines left of its target's stand at their columns
  // @ ensures forall(t: nat, t < jumps[j].to && railPasses(rails, t, j) ==> exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, t, false) && \result.u[p].text === "│"))
  // The jump's time is selected when it is picked, and nothing else in the row is
  // @ ensures picked ==> showsFrom(\result.u, 0)
  // @ ensures !picked ==> quietFrom(\result.u, 0)
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].box === noPart())
  const noItem = noPart();
  const target = jumps[j]!.to;
  const clock = jumps[j]!.clock;
  const label = jumpLabel(b.milestone, clock, picked);
  const ends = rails.last[target]! === j;
  const railU = railAt(rails, target, false);
  const railA = railAt(rails, target, true);
  const acrossU = acrossText(rails, target, b.milestone, j, false, ends);
  const acrossA = acrossText(rails, target, b.milestone, j, true, ends);
  const lenU = jumpLabelLength(b.milestone, clock, false);
  const lenA = jumpLabelLength(b.milestone, clock, true);
  const end = last ? "bottomRight" : "teeLeft";
  const runU = fillRun(atU.axis, atU.free, lenU);
  const runA = fillRun(atA.axis, atA.free, lenA);
  const fillU = repeated(glyph("solid", false), runU) + glyph(end, false);
  const fillA = repeated(glyph("solid", true), runA) + glyph(end, true);
  let jump = emptyRow();
  jump = putRails(jump, rails, target, j);
  jump = put2(jump, railU, railA, acrossU, acrossA, "done", noItem, true);
  jump = putPiece(jump, atU.free, atA.free, label);
  jump = put2(jump, atU.free + lenU, atA.free + lenA, fillU, fillA, "done", noItem, true);
  return putArm(jump, b, atU, atA, atU.axis + 1, atA.axis + 1);
}

/** One of security's stops on a row of its own below the spine, `├─▶ blocked · stop`: solid and in the stopped tone when the run took it. */
export function stopOne(rails: FlowRails, m: number, drawn: number, atU: FlowGeometry, atA: FlowGeometry, outcome: string, taken: boolean): Row2 {
  // @ requires railsGrow(rails) && m >= 0 && m < 8 && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // A stop is its exit off the spine and its outcome, in the stopped tone and solid when the run took it, else muted and dotted
  // @ ensures wellRow(\result) && quietFrom(\result.u, 0)
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col === atU.axis && \result.u[p].text === (taken ? "├─▶" : "├┄▶") && \result.u[p].tone === (taken ? "stopped" : "muted"))
  // @ ensures textFrom(\result.u, \result.u.length - 3) === " " + outcome + " · stop"
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].box === noPart())
  const noItem = noPart();
  const tone = taken ? "stopped" : "muted";
  const exitU = glyph("tee", false) + line(1, taken, false) + glyph("right", false);
  const exitA = glyph("tee", true) + line(1, taken, true) + glyph("right", true);
  const words = " " + outcome + " ";
  const dotU = glyph("dot", false);
  const dotA = glyph("dot", true);
  let row = emptyRow();
  row = putRails(row, rails, m + 1, drawn);
  row = put2(row, atU.axis, atA.axis, exitU, exitA, tone, noItem, true);
  row = word2(row, words, tone, noItem);
  row = symbol2(row, dotU, dotA, tone, noItem);
  return word2(row, " stop", tone, noItem);
}

/** Security's repair loop and its stops in the wide chart, below its jumps, `drawn` jumps in: side by side when `beside`. */
export function stopRows(b: FlowBox, rails: FlowRails, drawn: number, atU: FlowGeometry, atA: FlowGeometry, beside: boolean): Row2[] {
  // @ requires boxFits(b, 6) && railsGrow(rails) && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // @ requires beside ==> atU.axis - atU.leftStop >= atU.free + 1 && atA.axis - atA.leftStop >= atA.free + 1
  // @ type r nat
  // The repair loop, then the stops side by side or one under the other
  // @ ensures \result.length === (beside ? 2 : 3)
  // @ ensures forall(r: nat, r < \result.length ==> wellRow(\result[r]) && quietFrom(\result[r].u, 0))
  // @ ensures forall(r: nat, forall(k: nat, r < \result.length && k < \result[r].u.length ==> \result[r].u[k].box === noPart()))
  // The repair loop says the repairs of the current round, solid once a repair was made and dotted until then, and runs back up to the arm
  // @ ensures \result.length >= 1 && exists(p: nat, p < \result[0].u.length && \result[0].u[p].col === atU.axis && \result[0].u[p].text === (b.repairs > 0 ? "├─" : "├┄") && \result[0].u[p].tone === (b.repairs > 0 ? "done" : "muted"))
  // @ ensures \result.length >= 1 && exists(p: nat, p < \result[0].u.length && \result[0].u[p].text === " " + repairWords(b.repairs) + " ")
  // @ ensures \result.length >= 1 && exists(p: nat, p < \result[0].u.length && \result[0].u[p].col + \result[0].u[p].text.length === armOf(b, atU, false) + 1)
  // The stop the run took is in the stopped tone, the others muted
  // @ ensures \result.length >= 2 && forall(k: nat, k < \result[1].u.length ==> \result[1].u[k].tone === "done" || \result[1].u[k].tone === (stoppedIn(b) === "blocked" ? "stopped" : "muted") || \result[1].u[k].tone === (stoppedIn(b) === "failed" ? "stopped" : "muted") || \result[1].u[k].tone === (stoppedIn(b) === "" ? "muted" : "stopped"))
  const noItem = noPart();
  const looped = b.repairs > 0;
  const loopTone = looped ? "done" : "muted";
  const count = repairWords(b.repairs);
  const words = " " + count + " ";
  const armU = armOf(b, atU, false);
  const armA = armOf(b, atA, true);
  const teeU = glyph("tee", false) + line(1, looped, false);
  const teeA = glyph("tee", true) + line(1, looped, true);
  const backU = line(armU - atU.axis - 2 - words.length, looped, false) + glyph("bottomRight", false);
  const backA = line(armA - atA.axis - 2 - words.length, looped, true) + glyph("bottomRight", true);
  let repair = emptyRow();
  repair = putRails(repair, rails, 7, drawn);
  repair = put2(repair, atU.axis, atA.axis, teeU, teeA, loopTone, noItem, true);
  repair = word2(repair, words, loopTone, noItem);
  repair = symbol2(repair, backU, backA, loopTone, noItem);
  const stop = stoppedIn(b);
  const blockedTone = stop === "blocked" ? "stopped" : "muted";
  const failedTone = stop === "failed" ? "stopped" : "muted";
  if (beside) {
    const dotU = glyph("dot", false);
    const dotA = glyph("dot", true);
    const leftU = glyph("left", false) + line(3, stop === "blocked", false);
    const leftA = glyph("left", true) + line(3, stop === "blocked", true);
    const crossU = glyph("cross", false);
    const crossA = glyph("cross", true);
    const rightU = line(3, stop === "failed", false) + glyph("right", false);
    const rightA = line(3, stop === "failed", true) + glyph("right", true);
    let stops = emptyRow();
    stops = putRails(stops, rails, 7, drawn);
    stops = put2(stops, atU.axis - atU.leftStop, atA.axis - atA.leftStop, "blocked ", "blocked ", blockedTone, noItem, false);
    stops = symbol2(stops, dotU, dotA, blockedTone, noItem);
    stops = word2(stops, " stop ", blockedTone, noItem);
    stops = symbol2(stops, leftU, leftA, blockedTone, noItem);
    stops = symbol2(stops, crossU, crossA, stop === "" ? "muted" : "stopped", noItem);
    stops = symbol2(stops, rightU, rightA, failedTone, noItem);
    stops = word2(stops, " failed ", failedTone, noItem);
    stops = symbol2(stops, dotU, dotA, failedTone, noItem);
    stops = word2(stops, " stop", failedTone, noItem);
    return [repair, stops];
  }
  const blocked = stopOne(rails, 6, drawn, atU, atA, "blocked", stop === "blocked");
  const failed = stopOne(rails, 6, drawn, atU, atA, "failed", stop === "failed");
  return [repair, blocked, failed];
}

/** The spine's row from box `b` down to the next box, `drawn` jumps in: solid once the run reached the next box, with the answer that leads down. */
export function spineRow(b: FlowBox, next: FlowBox, rails: FlowRails, drawn: number, atU: FlowGeometry, atA: FlowGeometry): Row2 {
  // @ requires boxFits(b, b.milestone) && railsGrow(rails) && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // The spine is solid once the run reached the next box and dotted until then, with yes after a question and proven after security
  // @ ensures wellRow(\result) && quietFrom(\result.u, 0)
  // @ ensures exists(p: nat, p < \result.u.length && \result.u[p].col === atU.axis && \result.u[p].text === (next.status !== "to-do" ? "│" : "┊") && \result.u[p].tone === (next.status !== "to-do" ? "done" : "muted") && textFrom(\result.u, p) === (next.status !== "to-do" ? "│" : "┊") + exitWords(b.milestone))
  // @ ensures forall(t: nat, t <= b.milestone && railPasses(rails, t, drawn) ==> exists(p: nat, p < \result.u.length && \result.u[p].col === railAt(rails, t, false) && \result.u[p].text === "│"))
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].box === noPart())
  const noItem = noPart();
  const travelled = next.status !== "to-do";
  const tone = travelled ? "done" : "muted";
  const name = travelled ? "up" : "upDotted";
  const spineU = glyph(name, false);
  const spineA = glyph(name, true);
  const words = exitWords(b.milestone);
  let row = emptyRow();
  row = putRails(row, rails, b.milestone + 1, drawn);
  row = put2(row, atU.axis, atA.axis, spineU, spineA, tone, noItem, true);
  if (words !== "") row = word2(row, words, tone, noItem);
  return row;
}

/** What a chart draws for a box: its rows in both styles, top to bottom, the kind of each, and the row that shows the selection (-1 for none). */
export interface FlowSection { rows: Row2[]; kinds: string[]; picked: number }

/** Whether `pick` selects box `i`'s fold. */
// @ pure
export function foldPicked(pick: FlowPick, i: number): boolean {
  // Note: whether the pick is this box's fold.
  // @ ensures \result === (pick.fold >= 0 && pick.fold === i)
  return pick.fold >= 0 && pick.fold === i;
}

/** Whether `pick` selects jump `j`. */
// @ pure
export function jumpPicked(pick: FlowPick, j: number): boolean {
  // Note: whether the pick is this jump.
  // @ ensures \result === (pick.jump >= 0 && pick.jump === j)
  return pick.jump >= 0 && pick.jump === j;
}

/** Whether `pick` selects something of box `i`'s part of the chart: its name, its fold, or one of its jumps. */
// @ pure
export function pickedIn(pick: FlowPick, boxes: FlowBox[], jumps: FlowJump[], i: number): boolean {
  return boxPicked(pick, i) || (foldPicked(pick, i) && i >= 0 && i < boxes.length && boxes[i]!.folded > 0) || (pick.jump >= 0 && pick.jump < jumps.length && jumps[pick.jump]!.box === i);
}

/** Whether `pick` selects one thing at most: a box's name, a box's fold or a jump. */
// @ pure
export function onePick(pick: FlowPick): boolean {
  return (pick.box < 0 || (pick.fold < 0 && pick.jump < 0)) && (pick.fold < 0 || pick.jump < 0);
}

/** Whether `boxes` and `jumps` are a plan the chart can draw: see flowChart's requires. */
// @ pure
export function jumpOk(boxes: FlowBox[], jumps: FlowJump[], j: number): boolean {
  return j >= 0 && j < jumps.length && jumps[j]!.box >= 0 && jumps[j]!.box < boxes.length && jumps[j]!.from === jumps[j]!.box && jumps[j]!.to >= 0 && jumps[j]!.to < jumps[j]!.from;
}

/** The rows of box `i`'s part of the wide chart, `drawn` jumps in. */
export function wideSection(boxes: FlowBox[], jumps: FlowJump[], rails: FlowRails, i: number, drawn: number, pick: FlowPick, atU: FlowGeometry, atA: FlowGeometry, beside: boolean): FlowSection {
  // @ requires i >= 0 && i < boxes.length && boxFits(boxes[i], i) && boxClear(boxes[i], atU, false) && boxClear(boxes[i], atA, true)
  // @ requires onePick(pick)
  // @ requires i + 1 < boxes.length ==> isStatus(boxes[i + 1].status)
  // @ requires forall(j: nat, j < jumps.length ==> jumpOk(boxes, jumps, j))
  // @ requires forall(j: nat, j < jumps.length ==> rails.last[jumps[j].to] >= j)
  // @ requires forall(j: nat, j < jumps.length ==> jumpLabelLength(jumps[j].from, jumps[j].clock, false) <= atU.widest && jumpLabelLength(jumps[j].from, jumps[j].clock, true) <= atA.widest)
  // @ requires railsGrow(rails) && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // @ requires beside ==> atU.axis - atU.leftStop >= atU.free + 1 && atA.axis - atA.leftStop >= atA.free + 1
  // @ type j nat
  // @ type r nat
  // The box's own row first, then its fold, its jumps, security's loop and stops, and the spine down to the next box
  // @ ensures \result.rows.length >= 1 && \result.kinds.length === \result.rows.length && \result.kinds[0] === "box"
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures forall(r: nat, r < \result.rows.length ==> wellRow(\result.rows[r]))
  // The box stands on the spine, its mark two columns into it, the only box mark of its part
  // @ ensures exists(p: nat, p < \result.rows[0].u.length && p < \result.rows[0].a.length && \result.rows[0].u[p].box === i && \result.rows[0].u[p].symbol && \result.rows[0].u[p].text === markText(boxes[i].status, false) && \result.rows[0].u[p].tone === boxes[i].status && \result.rows[0].u[p].col === boxLeftAt(boxes[i], atU, false) + 2 && \result.rows[0].a[p].text === markText(boxes[i].status, true) && \result.rows[0].a[p].col === boxLeftAt(boxes[i], atA, true) + 2)
  // @ ensures forall(r: nat, forall(k: nat, r < \result.rows.length && k < \result.rows[r].u.length && \result.rows[r].u[k].box !== noPart() ==> r === 0 && \result.rows[r].u[k].box === i))
  // Only the row of what is picked shows the selection, and it does when the pick is in this part
  // @ ensures \result.picked >= 0 - 1 && \result.picked < \result.rows.length
  // @ ensures forall(r: nat, r < \result.rows.length && r !== \result.picked ==> quietFrom(\result.rows[r].u, 0))
  // @ ensures \result.picked >= 0 ==> showsFrom(\result.rows[\result.picked].u, 0)
  // @ ensures \result.picked >= 0 <==> pickedIn(pick, boxes, jumps, i)
  // @ ensures boxPicked(pick, i) ==> \result.picked === 0
  const rows: Row2[] = [];
  const kinds: string[] = [];
  const b = boxes[i]!;
  let picked = noPart();
  const named = boxPicked(pick, i);
  if (named) picked = 0;
  const boxChosen = boxPicked(pick, i);
  const head = headRow(b, rails, i, drawn, boxChosen, atU, atA);
  rows.push(head);
  kinds.push("box");
  if (b.folded > 0) {
    const foldChosen = foldPicked(pick, i);
    if (foldChosen) picked = rows.length;
    const fold = foldRow(b, rails, drawn, foldChosen, atU, atA);
    rows.push(fold);
    kinds.push("fold");
  }
  let lastOfBox = noPart();
  let j = 0;
  while (j < jumps.length) {
    // @ invariant j <= jumps.length && lastOfBox >= 0 - 1 && lastOfBox < j
    // @ decreases jumps.length - j
    if (jumps[j]!.box === i) lastOfBox = j;
    j = j + 1;
  }
  let after = drawn;
  j = 0;
  while (j < jumps.length) {
    // @ invariant j <= jumps.length && kinds.length === rows.length && rows.length >= 1 && kinds[0] === "box"
    // @ invariant forall(r: nat, r < rows.length ==> wellRow(rows[r]))
    // @ invariant picked >= 0 - 1 && picked < rows.length
    // @ invariant forall(r: nat, r < rows.length && r !== picked ==> quietFrom(rows[r].u, 0))
    // @ invariant picked >= 0 ==> showsFrom(rows[picked].u, 0)
    // @ invariant picked >= 0 <==> (boxPicked(pick, i) || (foldPicked(pick, i) && b.folded > 0) || (pick.jump >= 0 && pick.jump < j && jumps[pick.jump].box === i))
    // @ invariant boxPicked(pick, i) ==> picked === 0
    // @ invariant forall(r: nat, forall(k: nat, r >= 1 && r < rows.length && k < rows[r].u.length ==> rows[r].u[k].box === noPart()))
    // @ decreases jumps.length - j
    if (jumps[j]!.box === i) {
      const jumpChosen = jumpPicked(pick, j);
      if (jumpChosen) picked = rows.length;
      const jump = jumpRow(b, i, jumps, rails, j, i + 1 === boxes.length && j === lastOfBox, jumpChosen, atU, atA);
      rows.push(jump);
      kinds.push("jump");
      after = j + 1;
    }
    j = j + 1;
  }
  if (b.milestone === 6) {
    const tail = stopRows(b, rails, after, atU, atA, beside);
    let r = 0;
    while (r < tail.length) {
      // @ invariant r <= tail.length && kinds.length === rows.length && rows.length >= 1 && kinds[0] === "box"
      // @ invariant forall(g: nat, g < rows.length ==> wellRow(rows[g]))
      // @ invariant picked >= 0 - 1 && picked < rows.length
      // @ invariant forall(g: nat, g < rows.length && g !== picked ==> quietFrom(rows[g].u, 0))
      // @ invariant picked >= 0 ==> showsFrom(rows[picked].u, 0)
      // @ invariant forall(g: nat, forall(k: nat, g >= 1 && g < rows.length && k < rows[g].u.length ==> rows[g].u[k].box === noPart()))
      // @ decreases tail.length - r
      rows.push(tail[r]!);
      kinds.push(r === 0 ? "repair" : beside ? "stops" : "stop");
      r = r + 1;
    }
  }
  if (i + 1 < boxes.length) {
    rows.push(spineRow(b, boxes[i + 1]!, rails, after, atU, atA));
    kinds.push("spine");
  }
  return { rows, kinds, picked };
}

/** How many jumps leave the boxes before box `i`. */
export function jumpsBefore(jumps: FlowJump[], i: number): number {
  // @ type k nat
  // Note: no more than there are jumps.
  // @ ensures \result >= 0 && \result <= jumps.length
  let n = 0;
  let k = 0;
  while (k < jumps.length) {
    // @ invariant k <= jumps.length && n >= 0 && n <= k
    // @ decreases jumps.length - k
    if (jumps[k]!.box < i) n = n + 1;
    k = k + 1;
  }
  return n;
}

/** A row of the narrow chart: its shapes in both styles, fullest first, and what it draws. */
export interface FlowShapes { shapes: Row2[]; kind: string }

/** How many jumps leave a box, and the place of the last of them (-1 for none). */
export interface FlowTally { count: number; last: number }

/** A single shape of words, `lead` symbols first when there are any, in `tone`. */
export function leadAndWords(leadU: string, leadA: string, words: string, tone: string): Row2 {
  // Its symbols, then its words, all in its tone
  // @ ensures wellRow(\result) && \result.u.length >= 1
  // @ ensures textFrom(\result.u, 0) === leadU + words && textFrom(\result.a, 0) === leadA + words
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].tone === tone && \result.u[k].box === noPart())
  const noItem = noPart();
  let p = emptyRow();
  if (leadU !== "" || leadA !== "") p = symbol2(p, leadU, leadA, tone, noItem);
  p = word2(p, words, tone, noItem);
  return p;
}

/** A jump's shapes: fullest first, dropping first the answer, then the line, then the arrow and the time, but never the box it went back to. */
export function jumpShapes(m: number, j: FlowJump, joint: string, picked: boolean): Row2[] {
  // @ requires j.to >= 0 && j.to < 8
  // @ type k nat
  // Seven shapes, fullest first, each naming the box the jump went back to
  // @ ensures \result.length === 7 && forall(k: nat, k < \result.length ==> wellRow(\result[k]) && \result[k].u.length >= 1)
  // @ ensures textFrom(\result[0].u, 0) === (joint === "bottomLeft" ? "└" : "├") + "─ " + (m === 2 || m === 4 ? "no" : "edit") + " ─▶ ↩" + (j.clock === "" ? "" : " " + j.clock) + " to " + shortName(j.to)
  // @ ensures textFrom(\result[6].u, 0) === shortestNameOf(j.to)
  // Each can be cut to any width and keep its first part
  // @ ensures forall(k: nat, k < \result.length ==> startsClear(\result[k]))
  // The jump's time, or its arrow, is selected when it is picked, and nothing else is
  // @ ensures forall(k: nat, k < \result.length ==> (picked ==> showsFrom(\result[k].u, 0)) && (!picked ==> quietFrom(\result[k].u, 0)))
  // @ ensures forall(k: nat, forall(p: nat, k < \result.length && p < \result[k].u.length ==> \result[k].u[p].box === noPart()))
  const noItem = noPart();
  const tone = picked ? "selected" : "done";
  const name = Number.isSafeInteger(j.to) ? milestoneShortName(j.to) : "";
  const short = shortestName(j.to);
  const word = jumpWord(m);
  const jointU = glyph(joint, false);
  const jointA = glyph(joint, true);
  const solidU = glyph("solid", false);
  const solidA = glyph("solid", true);
  const rightU = glyph("right", false);
  const rightA = glyph("right", true);
  const backU = glyph("back", false);
  const backA = glyph("back", true);
  const leadU = jointU + solidU;
  const leadA = jointA + solidA;
  const arrowU = solidU + rightU;
  const arrowA = solidA + rightA;
  const answer = " " + word + " ";
  const toName = " to " + name;
  const spacedName = " " + name;
  const nameFirst = name + " ";
  const shortFirst = short + " ";
  let full = emptyRow();
  full = symbol2(full, leadU, leadA, "done", noItem);
  full = word2(full, answer, "done", noItem);
  full = symbol2(full, arrowU, arrowA, "done", noItem);
  full = word2(full, " ", "done", noItem);
  full = putStamp(full, j.clock, tone);
  full = word2(full, toName, "done", noItem);
  let lined = emptyRow();
  lined = symbol2(lined, leadU, leadA, "done", noItem);
  lined = word2(lined, " ", "done", noItem);
  lined = putStamp(lined, j.clock, tone);
  lined = word2(lined, toName, "done", noItem);
  let jointed = emptyRow();
  jointed = symbol2(jointed, jointU, jointA, "done", noItem);
  jointed = word2(jointed, " ", "done", noItem);
  jointed = putStamp(jointed, j.clock, tone);
  jointed = word2(jointed, spacedName, "done", noItem);
  let stamped = emptyRow();
  stamped = putStamp(stamped, j.clock, tone);
  stamped = word2(stamped, spacedName, "done", noItem);
  let named = emptyRow();
  named = word2(named, nameFirst, "done", noItem);
  if (j.clock === "") named = symbol2(named, backU, backA, tone, noItem);
  else named = word2(named, j.clock, tone, noItem);
  let shortened = emptyRow();
  shortened = word2(shortened, shortFirst, "done", noItem);
  if (j.clock === "") shortened = symbol2(shortened, backU, backA, tone, noItem);
  else shortened = word2(shortened, j.clock, tone, noItem);
  let bare = emptyRow();
  bare = word2(bare, short, tone, noItem);
  return [full, lined, jointed, stamped, named, shortened, bare];
}

/** A milestone's shortest distinct name, written out. */
// @ pure
export function shortestNameOf(m: number): string {
  if (m === 0) return "i";
  if (m === 1) return "con";
  if (m === 2) return "r";
  if (m === 3) return "p";
  if (m === 4) return "a";
  if (m === 5) return "cod";
  if (m === 6) return "se";
  if (m === 7) return "sh";
  return "";
}

/** A fold's shapes: on its branch, or alone; its words selected when picked. */
export function foldShapes(b: FlowBox, joint: string, picked: boolean): Row2[] {
  // On its branch, then alone, each saying how many earlier moves it folds
  // @ ensures \result.length === 2 && wellRow(\result[0]) && wellRow(\result[1]) && \result[0].u.length >= 1 && \result[1].u.length >= 1
  // @ ensures textFrom(\result[1].u, 0) === "+" + b.folded + " earlier"
  // Each can be cut to any width and keep its first part
  // @ ensures startsClear(\result[0]) && startsClear(\result[1])
  // @ ensures forall(k: nat, k < 2 ==> (picked ==> showsFrom(\result[k].u, 0)) && (!picked ==> quietFrom(\result[k].u, 0)))
  // @ ensures forall(k: nat, forall(p: nat, k < 2 && p < \result[k].u.length ==> \result[k].u[p].box === noPart()))
  const noItem = noPart();
  const tone = picked ? "selected" : "muted";
  const words = foldWords(b.folded);
  const leadU = glyph(joint, false) + glyph("solid", false);
  const leadA = glyph(joint, true) + glyph("solid", true);
  let branch = emptyRow();
  branch = symbol2(branch, leadU, leadA, "done", noItem);
  branch = word2(branch, " ", "done", noItem);
  branch = word2(branch, words, tone, noItem);
  let alone = emptyRow();
  alone = word2(alone, words, tone, noItem);
  return [branch, alone];
}

/** The repair loop's shapes. */
export function repairShapes(b: FlowBox): Row2[] {
  // @ requires b.repairs >= 0
  // The repair loop says the repairs of the current round, solid once a repair was made and dotted until then
  // @ ensures \result.length === 4 && forall(k: nat, k < 4 ==> wellRow(\result[k]) && \result[k].u.length >= 1 && quietFrom(\result[k].u, 0))
  // @ ensures textFrom(\result[0].u, 0) === "├" + (b.repairs > 0 ? "─" : "┄") + " " + (b.repairs === 0 ? "repair" : b.repairs + " repair" + (b.repairs === 1 ? "" : "s")) + " " + (b.repairs > 0 ? "─" : "┄") + "▶ try again"
  // @ ensures forall(k: nat, forall(p: nat, k < 4 && p < \result[k].u.length ==> \result[k].u[p].tone === (b.repairs > 0 ? "done" : "muted") && \result[k].u[p].box === noPart()))
  const looped = b.repairs > 0;
  const tone = looped ? "done" : "muted";
  const words = repairWords(b.repairs);
  const noItem = noPart();
  const teeU = glyph("tee", false);
  const teeA = glyph("tee", true);
  const leadU = teeU + line(1, looped, false);
  const leadA = teeA + line(1, looped, true);
  const arrowU = line(1, looped, false) + glyph("right", false);
  const arrowA = line(1, looped, true) + glyph("right", true);
  const spaced = " " + words + " ";
  let full = emptyRow();
  full = symbol2(full, leadU, leadA, tone, noItem);
  full = word2(full, spaced, tone, noItem);
  full = symbol2(full, arrowU, arrowA, tone, noItem);
  full = word2(full, " try again", tone, noItem);
  const teed = leadAndWords(teeU, teeA, " " + words + ": try again", tone);
  const again = leadAndWords("", "", words + ": try again", tone);
  const retry = leadAndWords("", "", words + ": retry", tone);
  return [full, teed, again, retry];
}

/** A stop's shapes: the exit the run stopped in is solid where its line has room, and leads with the stopped mark where it hasn't. */
export function stopShapes(b: FlowBox, outcome: string): Row2[] {
  // A stop names its outcome, in the stopped tone and solid when the run took it, else muted and dotted
  // @ ensures \result.length === 4 && forall(k: nat, k < 4 ==> wellRow(\result[k]) && \result[k].u.length >= 1 && quietFrom(\result[k].u, 0))
  // @ ensures textFrom(\result[0].u, 0) === "├" + (stoppedIn(b) === outcome ? "─" : "┄") + " " + outcome + " " + (stoppedIn(b) === outcome ? "─" : "┄") + "▶ stop"
  // @ ensures textFrom(\result[3].u, 0) === (stoppedIn(b) === outcome ? "✗ " : "") + outcome + ": stop"
  // @ ensures forall(k: nat, forall(p: nat, k < 4 && p < \result[k].u.length ==> \result[k].u[p].tone === (stoppedIn(b) === outcome ? "stopped" : "muted") && \result[k].u[p].box === noPart()))
  const stop = stoppedIn(b);
  const taken = stop === outcome;
  const tone = taken ? "stopped" : "muted";
  const noItem = noPart();
  const teeU = glyph("tee", false);
  const teeA = glyph("tee", true);
  const leadU = teeU + line(1, taken, false);
  const leadA = teeA + line(1, taken, true);
  const arrowU = line(1, taken, false) + glyph("right", false);
  const arrowA = line(1, taken, true) + glyph("right", true);
  const stoppedU = markOf("stopped", false);
  const stoppedA = markOf("stopped", true);
  const narrowA = narrowMark("stopped");
  const markU = taken ? stoppedU + " " : "";
  const markA = taken ? stoppedA + " " : "";
  const oneA = taken ? narrowA + " " : "";
  const spaced = " " + outcome + " ";
  let full = emptyRow();
  full = symbol2(full, leadU, leadA, tone, noItem);
  full = word2(full, spaced, tone, noItem);
  full = symbol2(full, arrowU, arrowA, tone, noItem);
  full = word2(full, " stop", tone, noItem);
  const teed = leadAndWords(teeU + " " + markU, teeA + " " + markA, outcome + ": stop", tone);
  const marked = leadAndWords(markU, markA, outcome + ": stop", tone);
  const narrow = leadAndWords(markU, oneA, outcome + ": stop", tone);
  return [full, teed, marked, narrow];
}

/** A stage's tag as a row of the narrow chart: with its mark, then with a one-column mark in ASCII. */
export function stageRow(b: FlowBox): FlowShapes {
  // @ requires isStatus(b.stageStatus)
  // @ type k nat
  // Note: two shapes, and neither shows the selection.
  // @ ensures \result.shapes.length >= 1 && forall(k: nat, k < \result.shapes.length ==> wellRow(\result.shapes[k]) && \result.shapes[k].u.length >= 1)
  // @ ensures forall(k: nat, k < \result.shapes.length ==> (showsFrom(\result.shapes[0].u, 0) ==> showsFrom(\result.shapes[k].u, 0)) && (!showsFrom(\result.shapes[0].u, 0) ==> quietFrom(\result.shapes[k].u, 0)))
  // @ ensures !showsFrom(\result.shapes[0].u, 0)
  const tag = stageTag(b, b.stage.length, false);
  const narrowTag = stageTag(b, b.stage.length, true);
  return { shapes: [tag, narrowTag], kind: "stage" };
}

/** A box as a row of the narrow chart: with its brackets, without them, and with a one-column mark in ASCII. */
export function boxRow(b: FlowBox, i: number, picked: boolean): FlowShapes {
  // @ requires boxFits(b, i)
  // @ type k nat
  // Note: each shape has the box's mark in its status's tone, the narrowest starts with it, and all show the selection when the name is picked.
  // @ ensures \result.shapes.length >= 1 && forall(k: nat, k < \result.shapes.length ==> wellRow(\result.shapes[k]) && \result.shapes[k].u.length >= 1)
  // @ ensures \result.kind === "box"
  // @ ensures \result.shapes.length === 3
  // @ ensures forall(k: nat, k < 3 ==> exists(p: nat, p < \result.shapes[k].u.length && \result.shapes[k].u[p].box === i && \result.shapes[k].u[p].symbol && \result.shapes[k].u[p].tone === b.status))
  // @ ensures \result.shapes[2].u[0].box === i
  // @ ensures \result.shapes[2].u[0].symbol
  // @ ensures \result.shapes[2].u[0].tone === b.status
  // @ ensures forall(k: nat, k < \result.shapes.length ==> startsClear(\result.shapes[k]))
  // @ ensures forall(k: nat, k < \result.shapes.length ==> (showsFrom(\result.shapes[0].u, 0) ==> showsFrom(\result.shapes[k].u, 0)) && (!showsFrom(\result.shapes[0].u, 0) ==> quietFrom(\result.shapes[k].u, 0)))
  // @ ensures showsFrom(\result.shapes[0].u, 0) === picked
  const box = putBox(emptyRow(), 0, 0, b, i, picked);
  const bare = bareBox(b, i, picked, false);
  const narrowBox = bareBox(b, i, picked, true);
  return { shapes: [box, bare, narrowBox], kind: "box" };
}

/** A box's facts as a row of the narrow chart. */
export function noteRow(b: FlowBox): FlowShapes {
  // @ requires b.tries !== "" || b.redone > 0
  // @ type k nat
  // Note: one shape, which doesn't show the selection.
  // @ ensures \result.shapes.length >= 1 && forall(k: nat, k < \result.shapes.length ==> wellRow(\result.shapes[k]) && \result.shapes[k].u.length >= 1)
  // @ ensures forall(k: nat, k < \result.shapes.length ==> (showsFrom(\result.shapes[0].u, 0) ==> showsFrom(\result.shapes[k].u, 0)) && (!showsFrom(\result.shapes[0].u, 0) ==> quietFrom(\result.shapes[k].u, 0)))
  // @ ensures !showsFrom(\result.shapes[0].u, 0)
  const note = putNote(emptyRow(), b);
  return { shapes: [note], kind: "note" };
}

/** A box's "+N earlier" fold as a row of the narrow chart. */
export function foldRowOf(b: FlowBox, joint: string, chosen: boolean): FlowShapes {
  // @ type k nat
  // Note: its shapes show the selection when it is picked.
  // @ ensures \result.shapes.length >= 1 && forall(k: nat, k < \result.shapes.length ==> wellRow(\result.shapes[k]) && \result.shapes[k].u.length >= 1)
  // @ ensures forall(k: nat, k < \result.shapes.length ==> startsClear(\result.shapes[k]))
  // @ ensures forall(k: nat, k < \result.shapes.length ==> (showsFrom(\result.shapes[0].u, 0) ==> showsFrom(\result.shapes[k].u, 0)) && (!showsFrom(\result.shapes[0].u, 0) ==> quietFrom(\result.shapes[k].u, 0)))
  // @ ensures showsFrom(\result.shapes[0].u, 0) === chosen
  const fold = foldShapes(b, joint, chosen);
  return { shapes: fold, kind: "fold" };
}

/** The rows that start box `i`'s part of the narrow chart: its stage's tag when it starts one, the box, its facts, and its fold, and which of them shows the selection. */
export function narrowHead(b: FlowBox, i: number, picked: boolean, joint: string, foldChosen: boolean): FlowShapes[] {
  // @ requires boxFits(b, i) && !(picked && foldChosen)
  // @ type r nat
  // @ type k nat
  // Note: the box's row comes after the stage's tag, and the facts and fold after it.
  // @ ensures \result.length >= 1 + (b.stage !== "" ? 1 : 0)
  // @ ensures forall(r: nat, r < \result.length ==> \result[r].shapes.length >= 1 && forall(k: nat, k < \result[r].shapes.length ==> wellRow(\result[r].shapes[k]) && \result[r].shapes[k].u.length >= 1))
  // @ ensures \result[(b.stage !== "" ? 1 : 0)].kind === "box" && \result[(b.stage !== "" ? 1 : 0)].shapes.length === 3
  // @ ensures forall(k: nat, k < 3 ==> exists(p: nat, p < \result[(b.stage !== "" ? 1 : 0)].shapes[k].u.length && \result[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].box === i && \result[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].symbol && \result[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].tone === b.status))
  // @ ensures \result[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].box === i && \result[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].symbol && \result[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].tone === b.status
  // @ ensures forall(r: nat, forall(k: nat, r < \result.length && k < \result[r].shapes.length && (r === (b.stage !== "" ? 1 : 0) || showsFrom(\result[r].shapes[0].u, 0)) ==> startsClear(\result[r].shapes[k])))
  // @ ensures forall(r: nat, forall(k: nat, r < \result.length && k < \result[r].shapes.length ==> (showsFrom(\result[r].shapes[0].u, 0) ==> showsFrom(\result[r].shapes[k].u, 0)) && (!showsFrom(\result[r].shapes[0].u, 0) ==> quietFrom(\result[r].shapes[k].u, 0))))
  // Note: one row at most shows the selection, and one does when the name or the fold is picked.
  // @ ensures forall(r: nat, forall(q: nat, r < \result.length && q < \result.length && showsFrom(\result[r].shapes[0].u, 0) && showsFrom(\result[q].shapes[0].u, 0) ==> r === q))
  // @ ensures exists(r: nat, r < \result.length && showsFrom(\result[r].shapes[0].u, 0)) <==> (picked || (foldChosen && b.folded > 0))
  const rows: FlowShapes[] = [];
  if (b.stage !== "") rows.push(stageRow(b));
  rows.push(boxRow(b, i, picked));
  if (b.tries !== "" || b.redone > 0) rows.push(noteRow(b));
  if (b.folded > 0) rows.push(foldRowOf(b, joint, foldChosen));
  return rows;
}

/** How many of `jumps` leave box `i`, and the place of the last of them (-1 for none). */
export function jumpTally(jumps: FlowJump[], i: number): FlowTally {
  // @ type j nat
  // Note: the count of the jumps that leave box `i`, and the last of them.
  // @ ensures \result.count >= 0 && \result.last >= 0 - 1 && \result.last < jumps.length
  let count = 0;
  let last = noPart();
  let j = 0;
  while (j < jumps.length) {
    // @ invariant j <= jumps.length && count >= 0 && last >= 0 - 1 && last < j
    // @ decreases jumps.length - j
    if (jumps[j]!.box === i) {
      count = count + 1;
      last = j;
    }
    j = j + 1;
  }
  return { count, last };
}

/** The rows that end box `i`'s part of the narrow chart: security's loop and its stops, and the spine down to the next box. */
export function narrowTail(boxes: FlowBox[], i: number): FlowShapes[] {
  // @ requires i >= 0 && i < boxes.length && boxFits(boxes[i], i)
  // @ requires i + 1 < boxes.length ==> isStatus(boxes[i + 1].status)
  // @ type r nat
  // @ type k nat
  // Note: none of them shows the selection.
  // @ ensures forall(r: nat, r < \result.length ==> \result[r].shapes.length >= 1 && forall(k: nat, k < \result[r].shapes.length ==> wellRow(\result[r].shapes[k]) && \result[r].shapes[k].u.length >= 1 && quietFrom(\result[r].shapes[k].u, 0)))
  const rows: FlowShapes[] = [];
  const b = boxes[i]!;
  if (b.milestone === 6) {
    rows.push({ shapes: repairShapes(b), kind: "repair" });
    rows.push({ shapes: stopShapes(b, "blocked"), kind: "stop" });
    rows.push({ shapes: stopShapes(b, "failed"), kind: "stop" });
  }
  if (i + 1 < boxes.length) {
    const travelled = boxes[i + 1]!.status !== "to-do";
    const spine = travelled ? "up" : "upDotted";
    const spineU = glyph(spine, false);
    const spineA = glyph(spine, true);
    const words = exitWords(b.milestone);
    const down = leadAndWords(spineU, spineA, words, travelled ? "done" : "muted");
    rows.push({ shapes: [down], kind: "spine" });
  }
  return rows;
}

/** The narrow rows of box `i`'s part of the chart, each with its shapes in both styles. */
export function narrowSection(boxes: FlowBox[], jumps: FlowJump[], i: number, pick: FlowPick): FlowShapes[] {
  // @ requires i >= 0 && i < boxes.length && boxFits(boxes[i], i)
  // @ requires onePick(pick)
  // @ requires i + 1 < boxes.length ==> isStatus(boxes[i + 1].status)
  // @ requires forall(j: nat, j < jumps.length ==> jumpOk(boxes, jumps, j))
  // @ type j nat
  // @ type r nat
  // @ type t nat
  // The stage's tag when the box starts one, then the box, its facts, its fold, its jumps, security's loop and stops, and the spine
  // @ ensures \result.length >= 1 + (boxes[i].stage !== "" ? 1 : 0)
  // @ ensures forall(r: nat, r < \result.length ==> \result[r].shapes.length >= 1 && forall(k: nat, k < \result[r].shapes.length ==> wellRow(\result[r].shapes[k]) && \result[r].shapes[k].u.length >= 1))
  // The box's row: with its brackets, without them, and with a one-column mark in ASCII, each with the box's mark first
  // @ ensures \result[boxes[i].stage !== "" ? 1 : 0].kind === "box" && \result[boxes[i].stage !== "" ? 1 : 0].shapes.length === 3
  // Each shape of the box's row, and of the row that shows the selection, can be cut to any width and keep its first part
  // @ ensures forall(r: nat, forall(k: nat, r < \result.length && k < \result[r].shapes.length && (r === (boxes[i].stage !== "" ? 1 : 0) || showsFrom(\result[r].shapes[0].u, 0)) ==> startsClear(\result[r].shapes[k])))
  // Each shape of the box's row has the box's mark in its status's tone, and the narrowest starts with it
  // @ ensures forall(k: nat, k < 3 ==> exists(p: nat, p < \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[k].u.length && \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[k].u[p].box === i && \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[k].u[p].symbol && \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[k].u[p].tone === boxes[i].status))
  // @ ensures \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[2].u[0].box === i && \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[2].u[0].symbol && \result[(boxes[i].stage !== "" ? 1 : 0)].shapes[2].u[0].tone === boxes[i].status
  // A row's shapes all show the selection or none does, one row at most shows it, and one does exactly when the pick is in this part
  // @ ensures forall(r: nat, forall(k: nat, r < \result.length && k < \result[r].shapes.length ==> (showsFrom(\result[r].shapes[0].u, 0) ==> showsFrom(\result[r].shapes[k].u, 0)) && (!showsFrom(\result[r].shapes[0].u, 0) ==> quietFrom(\result[r].shapes[k].u, 0))))
  // @ ensures forall(r: nat, forall(s: nat, r < \result.length && s < \result.length && showsFrom(\result[r].shapes[0].u, 0) && showsFrom(\result[s].shapes[0].u, 0) ==> r === s))
  // @ ensures exists(r: nat, r < \result.length && showsFrom(\result[r].shapes[0].u, 0)) <==> pickedIn(pick, boxes, jumps, i)
  const b = boxes[i]!;
  const last = i + 1 >= boxes.length;
  const tally = jumpTally(jumps, i);
  const picked = boxPicked(pick, i);
  const foldChosen = foldPicked(pick, i);
  const head = narrowHead(b, i, picked, tally.count === 0 && last ? "bottomLeft" : "tee", foldChosen);
  const rows = head;
  let j = 0;
  while (j < jumps.length) {
    // @ invariant j <= jumps.length && rows.length >= 1 + (b.stage !== "" ? 1 : 0)
    // @ invariant forall(r: nat, r < rows.length ==> rows[r].shapes.length >= 1 && forall(k: nat, k < rows[r].shapes.length ==> wellRow(rows[r].shapes[k]) && rows[r].shapes[k].u.length >= 1))
    // @ invariant rows[(b.stage !== "" ? 1 : 0)].kind === "box" && rows[(b.stage !== "" ? 1 : 0)].shapes.length === 3
    // @ invariant forall(k: nat, k < 3 ==> exists(p: nat, p < rows[(b.stage !== "" ? 1 : 0)].shapes[k].u.length && rows[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].box === i && rows[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].symbol && rows[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].tone === b.status))
    // @ invariant rows[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].box === i && rows[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].symbol && rows[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].tone === b.status
    // @ invariant forall(r: nat, forall(k: nat, r < rows.length && k < rows[r].shapes.length && (r === (b.stage !== "" ? 1 : 0) || showsFrom(rows[r].shapes[0].u, 0)) ==> startsClear(rows[r].shapes[k])))
    // @ invariant forall(r: nat, forall(k: nat, r < rows.length && k < rows[r].shapes.length ==> (showsFrom(rows[r].shapes[0].u, 0) ==> showsFrom(rows[r].shapes[k].u, 0)) && (!showsFrom(rows[r].shapes[0].u, 0) ==> quietFrom(rows[r].shapes[k].u, 0))))
    // @ invariant forall(r: nat, forall(q: nat, r < rows.length && q < rows.length && showsFrom(rows[r].shapes[0].u, 0) && showsFrom(rows[q].shapes[0].u, 0) ==> r === q))
    // @ invariant exists(r: nat, r < rows.length && showsFrom(rows[r].shapes[0].u, 0)) <==> (boxPicked(pick, i) || (foldPicked(pick, i) && b.folded > 0) || exists(q: nat, q < j && jumpPicked(pick, q) && jumps[q].box === i))
    // @ decreases jumps.length - j
    if (jumps[j]!.box === i) {
      const jumpChosen = jumpPicked(pick, j);
      const jump = jumpShapes(b.milestone, jumps[j]!, last && j === tally.last ? "bottomLeft" : "tee", jumpChosen);
      rows.push({ shapes: jump, kind: "jump" });
    }
    j = j + 1;
  }
  const tail = narrowTail(boxes, i);
  let t = 0;
  while (t < tail.length) {
    // @ invariant t <= tail.length && rows.length >= 1 + (b.stage !== "" ? 1 : 0)
    // @ invariant forall(r: nat, r < rows.length ==> rows[r].shapes.length >= 1 && forall(k: nat, k < rows[r].shapes.length ==> wellRow(rows[r].shapes[k]) && rows[r].shapes[k].u.length >= 1))
    // @ invariant rows[(b.stage !== "" ? 1 : 0)].kind === "box" && rows[(b.stage !== "" ? 1 : 0)].shapes.length === 3
    // @ invariant forall(k: nat, k < 3 ==> exists(p: nat, p < rows[(b.stage !== "" ? 1 : 0)].shapes[k].u.length && rows[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].box === i && rows[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].symbol && rows[(b.stage !== "" ? 1 : 0)].shapes[k].u[p].tone === b.status))
    // @ invariant rows[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].box === i && rows[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].symbol && rows[(b.stage !== "" ? 1 : 0)].shapes[2].u[0].tone === b.status
    // @ invariant forall(r: nat, forall(k: nat, r < rows.length && k < rows[r].shapes.length && (r === (b.stage !== "" ? 1 : 0) || showsFrom(rows[r].shapes[0].u, 0)) ==> startsClear(rows[r].shapes[k])))
    // @ invariant forall(r: nat, forall(k: nat, r < rows.length && k < rows[r].shapes.length ==> (showsFrom(rows[r].shapes[0].u, 0) ==> showsFrom(rows[r].shapes[k].u, 0)) && (!showsFrom(rows[r].shapes[0].u, 0) ==> quietFrom(rows[r].shapes[k].u, 0))))
    // @ invariant forall(r: nat, forall(q: nat, r < rows.length && q < rows.length && showsFrom(rows[r].shapes[0].u, 0) && showsFrom(rows[q].shapes[0].u, 0) ==> r === q))
    // @ invariant exists(r: nat, r < rows.length && showsFrom(rows[r].shapes[0].u, 0)) <==> pickedIn(pick, boxes, jumps, i)
    // @ decreases tail.length - t
    rows.push(tail[t]!);
    t = t + 1;
  }
  return rows;
}

/** The lengths of `shapes` in a style. */
export function lengthsOf(shapes: Row2[], ascii: boolean): number[] {
  // @ type k nat
  // Note: one length for each shape, where it ends in the style.
  // @ ensures \result.length === shapes.length
  // @ ensures forall(k: nat, k < shapes.length ==> \result[k] === (ascii ? rowEnd(shapes[k].a) : rowEnd(shapes[k].u)))
  const out: number[] = [];
  let k = 0;
  while (k < shapes.length) {
    // @ invariant k <= shapes.length && out.length === k
    // @ invariant forall(q: nat, q < k ==> out[q] === (ascii ? rowEnd(shapes[q].a) : rowEnd(shapes[q].u)))
    // @ decreases shapes.length - k
    const endU = rowEnd(shapes[k]!.u);
    const endA = rowEnd(shapes[k]!.a);
    out.push(ascii ? endA : endU);
    k = k + 1;
  }
  return out;
}

/** The rows of `rows` in a style. */
export function lengthsOfRows(rows: Row2[], ascii: boolean): number[] {
  // @ type k nat
  // Note: one length for each row, where it ends in the style.
  // @ ensures \result.length === rows.length
  // @ ensures forall(k: nat, k < rows.length ==> \result[k] === (ascii ? rowEnd(rows[k].a) : rowEnd(rows[k].u)))
  return lengthsOf(rows, ascii);
}

/** Whether a part of `row` is in the selected tone. */
export function showsSelection(row: Part[]): boolean {
  // @ type k nat
  // Note: whether the row shows the selection.
  // @ ensures \result === showsFrom(row, 0)
  let found = false;
  let k = row.length;
  while (k > 0) {
    // @ invariant k <= row.length
    // @ invariant found === showsFrom(row, k)
    // @ decreases k
    k = k - 1;
    if (row[k]!.tone === "selected") found = true;
  }
  return found;
}

/** Whether `row` starts with a part a cut keeps: a symbol, or words that don't start with a space. */
// @ pure
export function startsClear(row: Row2): boolean {
  return row.u.length >= 1 && row.u[0]!.text.length >= 1 && (row.u[0]!.symbol || row.u[0]!.text.slice(0, 1) !== " ");
}

/**
 * `row` cut to `width` columns, once for both styles: each style's room is the width less its ellipsis when there is
 * room for the widest ellipsis, else the width. Parts are kept from the left while both styles have room: a symbol as
 * far as each style has room for it, words as far as both styles have room for the same characters. The kept row ends
 * in no spaces, and in each style's ellipsis when it has room for one. When the cut leaves nothing of the selection,
 * the run of parts of one tone it ends with shows it.
 */
export function cutRow(row: Row2, width: number): Row2 {
  // @ requires width >= 1 && wellRow(row) && row.u.length >= 1
  // @ type k nat
  // @ type n nat
  // @ type q nat
  // @ type from nat
  // No row is wider than the width, no two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures wellRow(\result) && rowEnd(\result.u) <= width && rowEnd(\result.a) <= width
  // A row with room is kept whole
  // @ ensures rowEnd(row.u) <= width && rowEnd(row.a) <= width ==> \result === row
  // A row that starts with a symbol, or with words that don't start with a space, keeps its first part, cut to the room when it has to be
  // @ ensures startsClear(row) ==> \result.u.length >= 1
  // @ ensures startsClear(row) ==> \result.u[0].box === row.u[0].box
  // @ ensures startsClear(row) ==> \result.u[0].symbol === row.u[0].symbol
  // @ ensures startsClear(row) ==> \result.u[0].tone === row.u[0].tone || \result.u[0].tone === "selected"
  // @ ensures startsClear(row) && (row.u[0].text.length <= width - 3 || (row.u[0].text.length <= width && rowEnd(row.u) <= width && rowEnd(row.a) <= width)) ==> \result.u[0].text === row.u[0].text
  // @ ensures startsClear(row) && row.a[0].text.length <= width - 3 ==> \result.a[0].text === row.a[0].text
  // The cut keeps the selection: it shows it when such a row did, and not when the row didn't
  // @ ensures showsFrom(row.u, 0) && startsClear(row) ==> showsFrom(\result.u, 0)
  // @ ensures quietFrom(row.u, 0) ==> quietFrom(\result.u, 0)
  // @ ensures forall(k: nat, k < \result.u.length ==> \result.u[k].box === noPart() || (k === 0 && \result.u[k].box === row.u[0].box))
  const noItem = noPart();
  const totalU = rowEnd(row.u);
  const totalA = rowEnd(row.a);
  if (totalU <= width && totalA <= width) return row;
  const withEllipsis = width > 3;
  const roomU = withEllipsis ? width - 1 : width;
  const roomA = withEllipsis ? width - 3 : width;
  // The parts with room in both styles, the last of them cut.
  let kept = emptyRow();
  let k = 0;
  let more = true;
  while (more && k < row.u.length && k < row.a.length) {
    // @ invariant k <= row.u.length && wellRow(kept) && kept.u.length <= k
    // @ invariant rowEnd(kept.u) <= roomU && rowEnd(kept.a) <= roomA
    // @ decreases row.u.length - k
    const pu = row.u[k]!;
    const pa = row.a[k]!;
    const endU = rowEnd(kept.u);
    const endA = rowEnd(kept.a);
    if (pu.symbol) {
      const takeU = roomU - endU < pu.text.length ? roomU - endU : pu.text.length;
      const takeA = roomA - endA < pa.text.length ? roomA - endA : pa.text.length;
      const keptU = pu.text.slice(0, takeU > 0 ? takeU : 0);
      const keptA = pa.text.slice(0, takeA > 0 ? takeA : 0);
      if (takeU > 0 || takeA > 0) kept = put2(kept, endU, endA, keptU, keptA, pu.tone, pu.box, true);
      if (takeU < pu.text.length || takeA < pa.text.length) more = false;
    } else {
      const roomLeft = roomU - endU < roomA - endA ? roomU - endU : roomA - endA;
      const take = roomLeft < pu.text.length ? roomLeft : pu.text.length;
      const keptWords = pu.text.slice(0, take);
      if (take > 0) kept = put2(kept, endU, endA, keptWords, keptWords, pu.tone, pu.box, false);
      if (take < pu.text.length) more = false;
    }
    k = k + 1;
  }
  // No spaces at the end: words that are only spaces are left out, and the last words lose the spaces they end with.
  let n = kept.u.length;
  while (n > 0 && n <= kept.a.length && !kept.u[n - 1]!.symbol && trimmed(kept.u[n - 1]!.text) === "") {
    // @ invariant n <= kept.u.length
    // @ decreases n
    n = n - 1;
  }
  let out = emptyRow();
  let q = 0;
  while (q < n && q < kept.u.length && q < kept.a.length) {
    // @ invariant q <= n && wellRow(out) && out.u.length === q
    // @ decreases n - q
    const pu = kept.u[q]!;
    const pa = kept.a[q]!;
    const textU = q + 1 === n && !pu.symbol ? trimmed(pu.text) : pu.text;
    const textA = q + 1 === n && !pu.symbol ? trimmed(pa.text) : pa.text;
    out = put2(out, pu.col, pa.col, textU, textA, pu.tone, pu.box, pu.symbol);
    q = q + 1;
  }
  // The selection, when the cut left none of it: the run of parts of one tone the row ends with shows it.
  let from = out.u.length;
  const wasShown = showsSelection(row.u);
  const isShown = showsSelection(out.u);
  if (wasShown && !isShown && out.u.length > 0) {
    const tone = out.u[out.u.length - 1]!.tone;
    while (from > 0 && from <= out.u.length && out.u[from - 1]!.tone === tone) {
      // @ invariant from <= out.u.length
      // @ decreases from
      from = from - 1;
    }
  }
  let shown = emptyRow();
  q = 0;
  while (q < out.u.length && q < out.a.length) {
    // @ invariant q <= out.u.length && wellRow(shown) && shown.u.length === q
    // @ decreases out.u.length - q
    const pu = out.u[q]!;
    const pa = out.a[q]!;
    shown = put2(shown, pu.col, pa.col, pu.text, pa.text, q >= from ? "selected" : pu.tone, pu.box, pu.symbol);
    q = q + 1;
  }
  if (!withEllipsis || shown.u.length === 0) return shown;
  const ellipsisU = glyph("ellipsis", false);
  const ellipsisA = glyph("ellipsis", true);
  return symbol2(shown, ellipsisU, ellipsisA, shown.u[shown.u.length - 1]!.tone, noItem);
}

/** Shape `k` of `shapes`, or an empty row when there is none. */
export function shapeAt(shapes: Row2[], k: number): Row2 {
  // @ type q nat
  // Note: shape `k` itself, when there is one.
  // @ ensures k >= 0 && k < shapes.length ==> \result === shapes[k]
  let chosen = emptyRow();
  let q = 0;
  while (q < shapes.length) {
    // @ invariant q <= shapes.length
    // @ invariant k >= 0 && k < q ==> chosen === shapes[k]
    // @ decreases shapes.length - q
    if (q === k) chosen = shapes[q]!;
    q = q + 1;
  }
  return chosen;
}

/** The wide chart's rows, what each draws, the row of each box's mark, and the row that shows the selection, in both styles. */
export interface FlowRows { rows: Row2[]; kinds: string[]; boxRows: number[]; picked: number }

/** Whether `rails` is the return lines of `jumps`. */
// @ pure
export function railsOfJumps(rails: FlowRails, jumps: FlowJump[], j: number): boolean {
  return j >= 0 && j < jumps.length && jumps[j]!.to >= 0 && jumps[j]!.to < 8 && rails.last.length === 8 && rails.last[jumps[j]!.to]! >= j;
}

/** The wide chart: each box's part, top to bottom, with the return lines on the left. */
export function wideChart(boxes: FlowBox[], jumps: FlowJump[], rails: FlowRails, pick: FlowPick, atU: FlowGeometry, atA: FlowGeometry, beside: boolean): FlowRows {
  // @ requires boxes.length <= 8 && forall(k: nat, k < boxes.length ==> boxFits(boxes[k], k) && boxClear(boxes[k], atU, false) && boxClear(boxes[k], atA, true))
  // @ requires onePick(pick)
  // @ requires forall(j: nat, j < jumps.length ==> jumpOk(boxes, jumps, j) && railsOfJumps(rails, jumps, j))
  // @ requires forall(j: nat, j < jumps.length ==> jumpLabelLength(jumps[j].from, jumps[j].clock, false) <= atU.widest && jumpLabelLength(jumps[j].from, jumps[j].clock, true) <= atA.widest)
  // @ requires railsGrow(rails) && columnsFit(atU, rails, false) && columnsFit(atA, rails, true)
  // @ requires beside ==> atU.axis - atU.leftStop >= atU.free + 1 && atA.axis - atA.leftStop >= atA.free + 1
  // @ type i nat
  // @ type r nat
  // Reading top to bottom visits the boxes in milestone order, none dropped or repeated
  // @ ensures \result.kinds.length === \result.rows.length && \result.boxRows.length === boxes.length
  // @ ensures forall(k: nat, k < \result.boxRows.length ==> 0 <= \result.boxRows[k] && \result.boxRows[k] < \result.rows.length)
  // @ ensures forall(k: nat, k + 1 < \result.boxRows.length ==> \result.boxRows[k] < \result.boxRows[k + 1])
  // No two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures forall(r: nat, r < \result.rows.length ==> wellRow(\result.rows[r]))
  // Each box stands on the spine, its mark on its row, two columns into it
  // @ ensures forall(k: nat, k < boxes.length ==> exists(p: nat, p < \result.rows[\result.boxRows[k]].u.length && p < \result.rows[\result.boxRows[k]].a.length && \result.rows[\result.boxRows[k]].u[p].box === k && \result.rows[\result.boxRows[k]].u[p].symbol && \result.rows[\result.boxRows[k]].u[p].text === markText(boxes[k].status, false) && \result.rows[\result.boxRows[k]].u[p].tone === boxes[k].status && \result.rows[\result.boxRows[k]].u[p].col === boxLeftAt(boxes[k], atU, false) + 2 && \result.rows[\result.boxRows[k]].a[p].text === markText(boxes[k].status, true) && \result.rows[\result.boxRows[k]].a[p].col === boxLeftAt(boxes[k], atA, true) + 2))
  // The selection is shown on one row only, and is shown when something on the chart is picked
  // @ ensures \result.picked >= 0 - 1 && \result.picked < \result.rows.length
  // @ ensures forall(r: nat, r < \result.rows.length && r !== \result.picked ==> quietFrom(\result.rows[r].u, 0))
  // @ ensures \result.picked >= 0 ==> showsFrom(\result.rows[\result.picked].u, 0)
  // @ ensures \result.picked >= 0 <==> exists(i: nat, i < boxes.length && pickedIn(pick, boxes, jumps, i))
  const rows: Row2[] = [];
  const kinds: string[] = [];
  const boxRows: number[] = [];
  let picked = noPart();
  let i = 0;
  while (i < boxes.length) {
    // @ invariant i <= boxes.length && kinds.length === rows.length && boxRows.length === i
    // @ invariant forall(k: nat, k < i ==> 0 <= boxRows[k] && boxRows[k] < rows.length)
    // @ invariant forall(k: nat, k + 1 < i ==> boxRows[k] < boxRows[k + 1])
    // @ invariant forall(r: nat, r < rows.length ==> wellRow(rows[r]))
    // @ invariant forall(k: nat, k < i ==> exists(p: nat, p < rows[boxRows[k]].u.length && p < rows[boxRows[k]].a.length && rows[boxRows[k]].u[p].box === k && rows[boxRows[k]].u[p].symbol && rows[boxRows[k]].u[p].text === markText(boxes[k].status, false) && rows[boxRows[k]].u[p].tone === boxes[k].status && rows[boxRows[k]].u[p].col === boxLeftAt(boxes[k], atU, false) + 2 && rows[boxRows[k]].a[p].text === markText(boxes[k].status, true) && rows[boxRows[k]].a[p].col === boxLeftAt(boxes[k], atA, true) + 2))
    // @ invariant picked >= 0 - 1 && picked < rows.length
    // @ invariant forall(r: nat, r < rows.length && r !== picked ==> quietFrom(rows[r].u, 0))
    // @ invariant picked >= 0 ==> showsFrom(rows[picked].u, 0)
    // @ invariant picked >= 0 <==> exists(q: nat, q < i && pickedIn(pick, boxes, jumps, q))
    // @ decreases boxes.length - i
    const drawn = jumpsBefore(jumps, i);
    const section = wideSection(boxes, jumps, rails, i, drawn, pick, atU, atA, beside);
    const base = rows.length;
    boxRows.push(base);
    let r = 0;
    while (r < section.rows.length && r < section.kinds.length) {
      // @ invariant r <= section.rows.length && kinds.length === rows.length && rows.length === base + r && boxRows.length === i + 1 && boxRows[i] === base
      // @ invariant forall(k: nat, k < i ==> 0 <= boxRows[k] && boxRows[k] < base)
      // @ invariant forall(k: nat, k + 1 < i ==> boxRows[k] < boxRows[k + 1])
      // @ invariant forall(q: nat, q < rows.length ==> wellRow(rows[q]))
      // @ invariant forall(q: nat, q < r ==> rows[boxRows[i] + q] === section.rows[q])
      // @ invariant forall(k: nat, k < i ==> exists(p: nat, p < rows[boxRows[k]].u.length && p < rows[boxRows[k]].a.length && rows[boxRows[k]].u[p].box === k && rows[boxRows[k]].u[p].symbol && rows[boxRows[k]].u[p].text === markText(boxes[k].status, false) && rows[boxRows[k]].u[p].tone === boxes[k].status && rows[boxRows[k]].u[p].col === boxLeftAt(boxes[k], atU, false) + 2 && rows[boxRows[k]].a[p].text === markText(boxes[k].status, true) && rows[boxRows[k]].a[p].col === boxLeftAt(boxes[k], atA, true) + 2))
      // @ invariant picked >= 0 - 1 && picked < base
      // @ invariant forall(q: nat, q < rows.length && q !== picked && (q < base || q !== base + section.picked) ==> quietFrom(rows[q].u, 0))
      // @ invariant picked >= 0 ==> showsFrom(rows[picked].u, 0)
      // @ decreases section.rows.length - r
      rows.push(section.rows[r]!);
      kinds.push(section.kinds[r]!);
      r = r + 1;
    }
    if (section.picked >= 0) picked = base + section.picked;
    i = i + 1;
  }
  return { rows, kinds, boxRows, picked };
}

/** The narrow chart at `width`: each jump a branch under its box, each row the fullest shape that fits both styles, cut to the width. */
export function narrowChart(boxes: FlowBox[], jumps: FlowJump[], width: number, pick: FlowPick): FlowRows {
  // @ requires width >= 1 && boxes.length <= 8 && forall(k: nat, k < boxes.length ==> boxFits(boxes[k], k))
  // @ requires onePick(pick)
  // @ requires forall(j: nat, j < jumps.length ==> jumpOk(boxes, jumps, j))
  // @ type i nat
  // @ type q nat
  // Reading top to bottom visits the boxes in milestone order, none dropped or repeated
  // @ ensures \result.kinds.length === \result.rows.length && \result.boxRows.length === boxes.length
  // @ ensures forall(k: nat, k < \result.boxRows.length ==> 0 <= \result.boxRows[k] && \result.boxRows[k] < \result.rows.length)
  // @ ensures forall(k: nat, k + 1 < \result.boxRows.length ==> \result.boxRows[k] < \result.boxRows[k + 1])
  // No row is wider than the width, no two labels or lines overlap, and the ASCII style changes only the symbols
  // @ ensures forall(r: nat, r < \result.rows.length ==> wellRow(\result.rows[r]) && rowEnd(\result.rows[r].u) <= width && rowEnd(\result.rows[r].a) <= width)
  // Each box's mark is on its row, in its status's tone unless the row is too narrow for anything but the mark to show the selection
  // @ ensures forall(k: nat, k < boxes.length ==> exists(p: nat, p < \result.rows[\result.boxRows[k]].u.length && p < \result.rows[\result.boxRows[k]].a.length && \result.rows[\result.boxRows[k]].u[p].box === k && \result.rows[\result.boxRows[k]].u[p].symbol && (\result.rows[\result.boxRows[k]].u[p].tone === boxes[k].status || (\result.rows[\result.boxRows[k]].u[p].tone === "selected" && \result.boxRows[k] === \result.picked))))
  // The selection is shown on one row only, and is shown when something on the chart is picked
  // @ ensures \result.picked >= 0 - 1 && \result.picked < \result.rows.length
  // @ ensures forall(r: nat, r < \result.rows.length && r !== \result.picked ==> quietFrom(\result.rows[r].u, 0))
  // @ ensures \result.picked >= 0 ==> showsFrom(\result.rows[\result.picked].u, 0)
  // @ ensures \result.picked >= 0 <==> exists(i: nat, i < boxes.length && pickedIn(pick, boxes, jumps, i))
  const rows: Row2[] = [];
  const kinds: string[] = [];
  const boxRows: number[] = [];
  let picked = noPart();
  let i = 0;
  while (i < boxes.length) {
    // @ invariant i <= boxes.length && kinds.length === rows.length && boxRows.length === i
    // @ invariant forall(k: nat, k < i ==> 0 <= boxRows[k] && boxRows[k] < rows.length)
    // @ invariant forall(k: nat, k + 1 < i ==> boxRows[k] < boxRows[k + 1])
    // @ invariant forall(r: nat, r < rows.length ==> wellRow(rows[r]) && rowEnd(rows[r].u) <= width && rowEnd(rows[r].a) <= width)
    // @ invariant forall(k: nat, k < i ==> exists(p: nat, p < rows[boxRows[k]].u.length && p < rows[boxRows[k]].a.length && rows[boxRows[k]].u[p].box === k && rows[boxRows[k]].u[p].symbol && (rows[boxRows[k]].u[p].tone === boxes[k].status || (rows[boxRows[k]].u[p].tone === "selected" && boxRows[k] === picked))))
    // @ invariant picked >= 0 - 1 && picked < rows.length
    // @ invariant forall(r: nat, r < rows.length && r !== picked ==> quietFrom(rows[r].u, 0))
    // @ invariant picked >= 0 ==> showsFrom(rows[picked].u, 0)
    // @ invariant picked >= 0 <==> exists(q: nat, q < i && pickedIn(pick, boxes, jumps, q))
    // @ decreases boxes.length - i
    const section = narrowSection(boxes, jumps, i, pick);
    const base = rows.length;
    const at = base + (boxes[i]!.stage !== "" ? 1 : 0);
    boxRows.push(at);
    let q = 0;
    while (q < section.length) {
      // @ invariant q <= section.length && kinds.length === rows.length && rows.length === base + q && boxRows.length === i + 1 && boxRows[i] === at
      // @ invariant forall(k: nat, k < i ==> 0 <= boxRows[k] && boxRows[k] < base)
      // @ invariant forall(k: nat, k + 1 < i ==> boxRows[k] < boxRows[k + 1])
      // @ invariant forall(r: nat, r < rows.length ==> wellRow(rows[r]) && rowEnd(rows[r].u) <= width && rowEnd(rows[r].a) <= width)
      // @ invariant forall(k: nat, k < i ==> exists(p: nat, p < rows[boxRows[k]].u.length && p < rows[boxRows[k]].a.length && rows[boxRows[k]].u[p].box === k && rows[boxRows[k]].u[p].symbol && (rows[boxRows[k]].u[p].tone === boxes[k].status || (rows[boxRows[k]].u[p].tone === "selected" && boxRows[k] === picked))))
      // @ invariant q > at - base ==> exists(p: nat, p < rows[boxRows[i]].u.length && p < rows[boxRows[i]].a.length && rows[boxRows[i]].u[p].box === i && rows[boxRows[i]].u[p].symbol && (rows[boxRows[i]].u[p].tone === boxes[i].status || (rows[boxRows[i]].u[p].tone === "selected" && boxRows[i] === picked)))
      // @ invariant picked >= 0 - 1 && picked < rows.length
      // @ invariant forall(r: nat, r < rows.length && r !== picked ==> quietFrom(rows[r].u, 0))
      // @ invariant picked >= 0 ==> showsFrom(rows[picked].u, 0)
      // @ invariant picked < base ==> (picked >= 0 <==> exists(s: nat, s < i && pickedIn(pick, boxes, jumps, s)))
      // @ invariant picked >= base ==> exists(s: nat, s < q && showsFrom(section[s].shapes[0].u, 0) && picked === base + s)
      // @ invariant forall(s: nat, s < q && showsFrom(section[s].shapes[0].u, 0) ==> picked === base + s)
      // @ decreases section.length - q
      const shapes = section[q]!.shapes;
      const lengthsU = lengthsOf(shapes, false);
      const lengthsA = lengthsOf(shapes, true);
      const k = shapeChoice(width, lengthsU, lengthsA);
      const shape = shapeAt(shapes, k);
      const row = cutRow(shape, width);
      const shows = showsSelection(row.u);
      if (shows) picked = rows.length;
      rows.push(row);
      kinds.push(section[q]!.kind);
      q = q + 1;
    }
    i = i + 1;
  }
  return { rows, kinds, boxRows, picked };
}

/** The rows of `rows` in a style. */
export function styleRows(rows: Row2[], ascii: boolean): Part[][] {
  // @ type r nat
  // Note: each row in the style.
  // @ ensures \result.length === rows.length && forall(r: nat, r < rows.length ==> \result[r] === (ascii ? rows[r].a : rows[r].u))
  const out: Part[][] = [];
  let r = 0;
  while (r < rows.length) {
    // @ invariant r <= rows.length && out.length === r
    // @ invariant forall(q: nat, q < r ==> out[q] === (ascii ? rows[q].a : rows[q].u))
    // @ decreases rows.length - r
    out.push(ascii ? rows[r]!.a : rows[r]!.u);
    r = r + 1;
  }
  return out;
}

/** `box` with its words cleaned of control characters. */
export function cleanBox(box: FlowBox): FlowBox {
  // Control characters in a label are never drawn; everything else is the box as given
  // @ ensures \result.milestone === box.milestone && \result.status === box.status && \result.redone === box.redone && \result.repairs === box.repairs && \result.stop === box.stop && \result.stageStatus === box.stageStatus && \result.folded === box.folded
  // @ ensures forall(k: nat, k < \result.tries.length ==> !isControl(\result.tries.slice(k, k + 1))) && forall(k: nat, k < \result.stage.length ==> !isControl(\result.stage.slice(k, k + 1)))
  const tries = cleanText(box.tries);
  const stage = cleanText(box.stage);
  return { milestone: box.milestone, status: box.status, tries, redone: box.redone, repairs: box.repairs, stop: box.stop, stage, stageStatus: box.stageStatus, folded: box.folded };
}

/** `jump` with its time cleaned of control characters. */
export function cleanJump(jump: FlowJump): FlowJump {
  // Control characters in a time are never drawn; everything else is the jump as given
  // @ ensures \result.box === jump.box && \result.from === jump.from && \result.to === jump.to
  // @ ensures forall(k: nat, k < \result.clock.length ==> !isControl(\result.clock.slice(k, k + 1)))
  const clock = cleanText(jump.clock);
  return { box: jump.box, from: jump.from, to: jump.to, clock };
}

/** The chart in both styles at `width`, from its boxes in milestone order and its jumps back in the order of their boxes. */
export function flowChart(given: FlowBox[], givenJumps: FlowJump[], width: number, pick: FlowPick): FlowChart {
  // @ requires width >= 1
  // @ requires onePick(pick)
  // @ requires given.length <= 8 && forall(k: nat, k < given.length ==> boxFits(given[k], k))
  // @ requires forall(j: nat, j < givenJumps.length ==> jumpOk(given, givenJumps, j))
  // @ requires forall(j: nat, j + 1 < givenJumps.length ==> givenJumps[j].box <= givenJumps[j + 1].box)
  // @ type i nat
  // @ type r nat
  // The ASCII style changes only the symbols: the same rows and kinds, each row the same parts with the same words
  // @ ensures \result.ascii.length === \result.unicode.length && \result.kinds.length === \result.unicode.length
  // @ ensures forall(r: nat, r < \result.unicode.length ==> paired(\result.unicode[r], \result.ascii[r]))
  // No row is wider than the width
  // @ ensures forall(r: nat, r < \result.unicode.length ==> rowEnd(\result.unicode[r]) <= width && rowEnd(\result.ascii[r]) <= width)
  // No two labels or lines overlap
  // @ ensures forall(r: nat, r < \result.unicode.length ==> ordered(\result.unicode[r]) && ordered(\result.ascii[r]))
  // Reading top to bottom visits the boxes in milestone order, none dropped or repeated
  // @ ensures \result.boxRows.length === given.length
  // @ ensures forall(k: nat, k < \result.boxRows.length ==> 0 <= \result.boxRows[k] && \result.boxRows[k] < \result.unicode.length)
  // @ ensures forall(k: nat, k + 1 < \result.boxRows.length ==> \result.boxRows[k] < \result.boxRows[k + 1])
  // Each box's mark is on its row, in its status's tone unless only the mark is left to show the selection
  // @ ensures forall(k: nat, k < given.length ==> exists(p: nat, p < rowAt(\result.unicode, \result.boxRows[k]).length && partAt(rowAt(\result.unicode, \result.boxRows[k]), p).box === k && partAt(rowAt(\result.unicode, \result.boxRows[k]), p).symbol && (partAt(rowAt(\result.unicode, \result.boxRows[k]), p).tone === given[k].status || (partAt(rowAt(\result.unicode, \result.boxRows[k]), p).tone === "selected" && \result.boxRows[k] === \result.selectedRow))))
  // The selection is drawn on one row only, and is drawn when something on the chart is picked
  // @ ensures \result.selectedRow >= 0 - 1 && \result.selectedRow < \result.unicode.length
  // @ ensures forall(r: nat, r < \result.unicode.length && r !== \result.selectedRow ==> quietFrom(\result.unicode[r], 0))
  // @ ensures \result.selectedRow >= 0 ==> showsFrom(rowAt(\result.unicode, \result.selectedRow), 0)
  // @ ensures \result.selectedRow >= 0 <==> exists(i: nat, i < given.length && pickedIn(pick, given, givenJumps, i))
  // The chart has its return lines exactly when every row of that chart fits the width in both styles, from 57 columns
  // @ ensures \result.wide <==> (width >= 57 && forall(r: nat, r < \result.wideU.length ==> rowEnd(\result.wideU[r]) <= width) && forall(r: nat, r < \result.wideA.length ==> rowEnd(\result.wideA[r]) <= width))
  // @ ensures \result.wide ==> \result.unicode === \result.wideU && \result.ascii === \result.wideA
  // With its return lines, each box stands on the spine, its mark two columns into it, and its columns are the wide chart's
  // @ ensures \result.wide ==> forall(k: nat, k < given.length ==> exists(p: nat, p < rowAt(\result.unicode, \result.boxRows[k]).length && partAt(rowAt(\result.unicode, \result.boxRows[k]), p).box === k && partAt(rowAt(\result.unicode, \result.boxRows[k]), p).col === boxLeftAt(given[k], \result.atU, false) + 2 && partAt(rowAt(\result.ascii, \result.boxRows[k]), p).col === boxLeftAt(given[k], \result.atA, true) + 2))
  // @ ensures geometryFits(\result.atU, \result.rails, width, false) && geometryFits(\result.atA, \result.rails, width, true)
  const boxes: FlowBox[] = [];
  let i = 0;
  while (i < given.length) {
    // @ invariant i <= given.length && boxes.length === i
    // @ invariant forall(q: nat, q < i ==> boxes[q].milestone === given[q].milestone && boxes[q].status === given[q].status && boxes[q].redone === given[q].redone && boxes[q].repairs === given[q].repairs && boxes[q].stop === given[q].stop && boxes[q].stageStatus === given[q].stageStatus && boxes[q].folded === given[q].folded)
    // @ decreases given.length - i
    const box = cleanBox(given[i]!);
    boxes.push(box);
    i = i + 1;
  }
  const jumps: FlowJump[] = [];
  i = 0;
  while (i < givenJumps.length) {
    // @ invariant i <= givenJumps.length && jumps.length === i
    // @ invariant forall(q: nat, q < i ==> jumps[q].box === givenJumps[q].box && jumps[q].from === givenJumps[q].from && jumps[q].to === givenJumps[q].to)
    // @ decreases givenJumps.length - i
    const jump = cleanJump(givenJumps[i]!);
    jumps.push(jump);
    i = i + 1;
  }
  const rails = railsOf(jumps);
  const atU = geometryOf(boxes, jumps, rails, width, false);
  const atA = geometryOf(boxes, jumps, rails, width, true);
  const beside = Number.isSafeInteger(width) && Number.isSafeInteger(atU.axis) && Number.isSafeInteger(atU.free) && Number.isSafeInteger(atU.leftStop)
    && Number.isSafeInteger(atA.axis) && Number.isSafeInteger(atA.free) && Number.isSafeInteger(atA.leftStop)
    && stopsBeside(width, atU.axis, atU.free, atU.leftStop, atA.axis, atA.free, atA.leftStop);
  const wide = wideChart(boxes, jumps, rails, pick, atU, atA, beside);
  const wideU = styleRows(wide.rows, false);
  const wideA = styleRows(wide.rows, true);
  const lengthsU = lengthsOfRows(wide.rows, false);
  const lengthsA = lengthsOfRows(wide.rows, true);
  if (Number.isSafeInteger(width) && wideFits(width, lengthsU, lengthsA)) {
    return { unicode: wideU, ascii: wideA, kinds: wide.kinds, boxRows: wide.boxRows, selectedRow: wide.picked, wide: true, wideU, wideA, atU, atA, rails };
  }
  const narrow = narrowChart(boxes, jumps, width, pick);
  const narrowU = styleRows(narrow.rows, false);
  const narrowA = styleRows(narrow.rows, true);
  return { unicode: narrowU, ascii: narrowA, kinds: narrow.kinds, boxRows: narrow.boxRows, selectedRow: narrow.picked, wide: false, wideU, wideA, atU, atA, rails };
}
