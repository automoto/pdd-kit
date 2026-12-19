/**
 * The metro map of /pdd-graph (§5.5 of the design), drawn from plain values in LemmaScript's faithful subset and proven
 * in place. metro.ts reads a plan's groups into these values and turns the drawing back into spans.
 *
 * The map is drawn in three steps. metroLayout places everything from the widths of both styles' texts and never reads
 * the style, so Unicode and ASCII share one layout. metroDraw turns the layout into commands that write text at a line
 * and a column. metroCompose carries the commands out on a canvas of lines, each line's characters with a string of one
 * tone code a character beside it.
 *
 * Tone codes: " " none, "d" done, "n" now, "t" to do, "s" stopped, "m" muted, "g" strong and "S" selected.
 */

import { milestoneShortName, statusMarkOf } from "./marks.ts";
import { clearOfLeg, column, cutKeep, fitsWidth, labelRoom, narrowMap, perRowChoice, rowLength, runsLeft, sharedEnd, shownWidth, stationsPerRow, stubRoom, tagShowsCount, trackLabelGap, trackLabelStart, trackLabelWidth, turnAt, turnColumn } from "./metro-rules.ts";

/**
 * A milestone of the plan, drawn as a station: its status, whether it is selected, its tries in the checklist's words
 * ("" for none), the most tries its loop takes (0 for no loop), and how often it was redone and repaired (0 for none).
 */
export interface MapStation {
  milestone: number;
  status: "done" | "now" | "to-do" | "stopped";
  selected: boolean;
  tries: string;
  cap: number;
  redone: number;
  repairs: number;
}

/**
 * A move back, drawn above the station it left: `from` and `to` are stations' places in the list. A fold is the
 * "+N earlier" of the station's oldest moves back, which folds `folded` of them and has no target. `clock` is when it
 * moved.
 */
export interface MapMove {
  from: number;
  to: number;
  fold: boolean;
  clock: string;
  folded: number;
  selected: boolean;
}

/** A stage's tag, drawn above its first station: the stage's name and status, and how many of its steps are done. */
export interface MapTag {
  station: number;
  name: string;
  status: "done" | "now" | "to-do" | "stopped";
  done: number;
  total: number;
}

/** Each text of the map in one style, as cut to its room, with each station's notes and their tones, and the tone codes of each character of a tag. */
export interface MapTexts {
  labels: string[];
  notes: string[][];
  noteTones: string[][];
  tags: string[];
  tagTones: string[];
  tagWhole: boolean[];
  moves: string[];
}

/**
 * Where everything of the map is, in either style: how many stations each row holds, each station's row, slot and
 * column, each row's first station, length, stage-tag line (-1 for none) and station line, each move's line and the
 * column its text starts at, whether it is a stub, whether each tag shows its count, each line that runs down to a
 * station (its column, its first line and the line of its station), the turn's column and the map's height in lines.
 */
export interface MetroLayout {
  narrow: boolean;
  fits: boolean[];
  perRow: number;
  turn: number;
  height: number;
  stationRow: number[];
  stationSlot: number[];
  stationX: number[];
  rowStart: number[];
  rowSize: number[];
  rowTagLine: number[];
  rowLine: number[];
  moveLine: number[];
  moveStart: number[];
  moveCrosses: boolean[];
  tagCount: boolean[];
  legX: number[];
  legFrom: number[];
  legTo: number[];
}

/**
 * One step of drawing. A put writes `text`, one tone code a character in `tones`, from column `x` of line `y`; a down
 * runs a line down column `x` from line `y` to line `to`; a start marks where a text a line down may end at starts.
 * `track` marks a put of a line, which a line down may cross; `selected` the selected item's text, which alone is
 * drawn in the selected tone.
 */
export interface MapCommand {
  kind: "put" | "down" | "start";
  x: number;
  y: number;
  text: string;
  tones: string;
  to: number;
  track: boolean;
  selected: boolean;
}


/**
 * The columns from one station to the next, and left of a row's first station: metro-rules.ts's gap and margin. lsc
 * carries no constant of another file into this file's Lean, so they are written here again, and a test checks they
 * are the same.
 */
export const mapGap = 12;
export const mapMargin = 2;

/** A place past every list's ends, for a lookup that finds nothing. */
export const noStation = -1;

/** Another place past every list's ends, so two lookups that find nothing never compare equal. */
export const otherStation = -2;

/** The larger of two numbers. */
//@ pure
export function larger(a: number, b: number): number {
  //@ ensures \result === (a > b ? a : b)
  return a > b ? a : b;
}

/** The smaller of two numbers. */
//@ pure
export function smaller(a: number, b: number): number {
  //@ ensures \result === (a < b ? a : b)
  return a < b ? a : b;
}

/** Element `i` of a list, looked for from element `k` on, or `fallback` past its ends. */
//@ pure
export function numberFrom(xs: number[], i: number, k: number, fallback: number): number {
  //@ type k nat
  //@ decreases xs.length - k
  if (k >= xs.length) return fallback;
  if (k === i) return xs[k]!;
  return numberFrom(xs, i, k + 1, fallback);
}

/**
 * Element `i` of a list, or `fallback` past its ends. It finds the element by counting, so a number read from data is
 * only ever compared, never used as a key.
 */
//@ pure
export function numberAt(xs: number[], i: number, fallback: number): number {
  return numberFrom(xs, i, 0, fallback);
}

/** Element `i` of a list of strings, looked for from element `k` on, or "" past its ends. */
//@ pure
export function textFrom(xs: string[], i: number, k: number): string {
  //@ type k nat
  //@ decreases xs.length - k
  if (k >= xs.length) return "";
  if (k === i) return xs[k]!;
  return textFrom(xs, i, k + 1);
}

/** Element `i` of a list of strings, or "" past its ends, found by counting. */
//@ pure
export function textAt(xs: string[], i: number): string {
  return textFrom(xs, i, 0);
}

/** Element `i` of a list of flags, looked for from element `k` on, or false past its ends. */
//@ pure
export function flagFrom(xs: boolean[], i: number, k: number): boolean {
  //@ type k nat
  //@ decreases xs.length - k
  if (k >= xs.length) return false;
  if (k === i) return xs[k]!;
  return flagFrom(xs, i, k + 1);
}

/** Element `i` of a list of flags, or false past its ends, found by counting. */
//@ pure
export function flagAt(xs: boolean[], i: number): boolean {
  return flagFrom(xs, i, 0);
}

/** numberAt by a loop, which metro-map.ts runs: it never recurses, so no list is too long for the stack. */
export function numberOf(xs: number[], i: number, fallback: number): number {
  //@ type k nat
  //@ ensures \result === numberAt(xs, i, fallback)
  let found = fallback;
  let hit = false;
  let k = 0;
  while (k < xs.length && !hit) {
    //@ invariant k <= xs.length
    //@ invariant hit ==> found === numberAt(xs, i, fallback)
    //@ invariant !hit ==> (found === fallback && numberFrom(xs, i, k, fallback) === numberAt(xs, i, fallback))
    //@ decreases xs.length - k
    if (k === i) {
      found = xs[k]!;
      hit = true;
    }
    k = k + 1;
  }
  return found;
}

/** textAt by a loop, which metro-map.ts runs. */
export function textOf(xs: string[], i: number): string {
  //@ type k nat
  //@ ensures \result === textAt(xs, i)
  let found = "";
  let hit = false;
  let k = 0;
  while (k < xs.length && !hit) {
    //@ invariant k <= xs.length
    //@ invariant hit ==> found === textAt(xs, i)
    //@ invariant !hit ==> (found === "" && textFrom(xs, i, k) === textAt(xs, i))
    //@ decreases xs.length - k
    if (k === i) {
      found = xs[k]!;
      hit = true;
    }
    k = k + 1;
  }
  return found;
}

/** flagAt by a loop, which metro-map.ts runs. */
export function flagOf(xs: boolean[], i: number): boolean {
  //@ type k nat
  //@ ensures \result === flagAt(xs, i)
  let found = false;
  let hit = false;
  let k = 0;
  while (k < xs.length && !hit) {
    //@ invariant k <= xs.length
    //@ invariant hit ==> found === flagAt(xs, i)
    //@ invariant !hit ==> (!found && flagFrom(xs, i, k) === flagAt(xs, i))
    //@ decreases xs.length - k
    if (k === i) {
      found = xs[k]!;
      hit = true;
    }
    k = k + 1;
  }
  return found;
}

/** Station `i`'s milestone, or -1 past the list's ends, found by counting. */
export function milestoneAt(stations: MapStation[], i: number): number {
  //@ type k nat
  //@ ensures \result === (i >= 0 && i < stations.length ? stations[i].milestone : noStation)
  let found = noStation;
  let k = 0;
  while (k < stations.length) {
    //@ invariant k <= stations.length
    //@ invariant found === (i >= 0 && i < k ? stations[i].milestone : noStation)
    //@ decreases stations.length - k
    if (k === i) found = stations[k]!.milestone;
    k = k + 1;
  }
  return found;
}

/** Whether the line reached station `i`, looked for from station `k` on: the spec of reached. */
//@ pure
export function reachedFrom(stations: MapStation[], i: number, k: number): boolean {
  //@ type k nat
  //@ decreases stations.length - k
  if (k >= stations.length) return false;
  if (k === i) return stations[k]!.status !== "to-do";
  return reachedFrom(stations, i, k + 1);
}

/** Whether the line reached station `i`: it is done, now or stopped. */
//@ pure
export function reachedAt(stations: MapStation[], i: number): boolean {
  return reachedFrom(stations, i, 0);
}

/** Whether station `i`'s line has reached it, done, now or stopped, found by counting. */
export function reached(stations: MapStation[], i: number): boolean {
  //@ type k nat
  // The line has reached a station that is done, now or stopped, and no station that is to do
  //@ ensures \result === (i >= 0 && i < stations.length && stations[i].status !== "to-do")
  //@ ensures \result === reachedAt(stations, i)
  let found = false;
  let k = 0;
  while (k < stations.length) {
    //@ invariant k <= stations.length
    //@ invariant found === (i >= 0 && i < k && stations[i].status !== "to-do")
    //@ decreases stations.length - k
    if (k === i) found = stations[k]!.status !== "to-do";
    k = k + 1;
  }
  return found;
}

/** `text` written `count` times. */
//@ pure
export function repeated(text: string, count: number): string {
  //@ decreases count.toNat
  if (count <= 0) return "";
  return text + repeated(text, count - 1);
}

/** repeated by a loop, which metro-map.ts runs. */
export function repeatOf(text: string, count: number): string {
  //@ ensures \result === repeated(text, count)
  let out = "";
  let n = 0;
  while (n < count) {
    //@ invariant n >= 0 && (n <= count || n === 0) && out === repeated(text, n)
    //@ decreases (count - n).toNat
    out = out + text;
    n = n + 1;
  }
  return out;
}

/** A symbol of the map, in Unicode or in ASCII. Only the symbols differ between the two styles. */
//@ pure
export function glyph(name: string, ascii: boolean): string {
  // Each symbol of the map, in Unicode and in ASCII
  //@ ensures name === "solid" ==> \result === (ascii ? "=" : "━")
  //@ ensures name === "dotted" ==> \result === (ascii ? "-" : "┄")
  //@ ensures name === "up" ==> \result === (ascii ? "|" : "┃")
  //@ ensures name === "upDotted" ==> \result === (ascii ? ":" : "┊")
  //@ ensures name === "back" ==> \result === (ascii ? "<" : "◀")
  //@ ensures name === "forth" ==> \result === (ascii ? ">" : "▶")
  //@ ensures name === "down" ==> \result === (ascii ? "v" : "▼")
  //@ ensures name === "ellipsis" ==> \result === (ascii ? "." : "…")
  //@ ensures name === "trackLeft" ==> \result === (ascii ? "+" : "┏")
  //@ ensures name === "trackRight" ==> \result === (ascii ? "+" : "┓")
  //@ ensures name === "cross" ==> \result === (ascii ? "+" : "╋")
  //@ ensures name === "joinLeft" ==> \result === (ascii ? "+" : "┣")
  //@ ensures name === "joinRight" ==> \result === (ascii ? "+" : "┫")
  //@ ensures name === "turnRightTop" ==> \result === (ascii ? "+" : "┓")
  //@ ensures name === "turnRightBottom" ==> \result === (ascii ? "+" : "┛")
  //@ ensures name === "turnRightDottedTop" ==> \result === (ascii ? "+" : "╮")
  //@ ensures name === "turnRightDottedBottom" ==> \result === (ascii ? "+" : "╯")
  //@ ensures name === "turnLeftTop" ==> \result === (ascii ? "+" : "┏")
  //@ ensures name === "turnLeftBottom" ==> \result === (ascii ? "+" : "┗")
  //@ ensures name === "turnLeftDottedTop" ==> \result === (ascii ? "+" : "╭")
  //@ ensures name === "turnLeftDottedBottom" ==> \result === (ascii ? "+" : "╰")
  //@ ensures name === "jump" ==> \result === (ascii ? "<- " : "↩ ")
  //@ ensures name === "dot" ==> \result === (ascii ? " - " : " · ")
  //@ ensures name === "times" ==> \result === (ascii ? "x" : "×")
  //@ ensures name === "loop" ==> \result === (ascii ? "" : "⟲ ")
  //@ ensures name === "repair" ==> \result === (ascii ? "" : "⇄ ")
  if (name === "solid") return ascii ? "=" : "━";
  if (name === "dotted") return ascii ? "-" : "┄";
  if (name === "up") return ascii ? "|" : "┃";
  if (name === "upDotted") return ascii ? ":" : "┊";
  if (name === "back") return ascii ? "<" : "◀";
  if (name === "forth") return ascii ? ">" : "▶";
  if (name === "down") return ascii ? "v" : "▼";
  if (name === "ellipsis") return ascii ? "." : "…";
  if (name === "trackLeft") return ascii ? "+" : "┏";
  if (name === "trackRight") return ascii ? "+" : "┓";
  if (name === "cross") return ascii ? "+" : "╋";
  if (name === "joinLeft") return ascii ? "+" : "┣";
  if (name === "joinRight") return ascii ? "+" : "┫";
  if (name === "turnRightTop") return ascii ? "+" : "┓";
  if (name === "turnRightBottom") return ascii ? "+" : "┛";
  if (name === "turnRightDottedTop") return ascii ? "+" : "╮";
  if (name === "turnRightDottedBottom") return ascii ? "+" : "╯";
  if (name === "turnLeftTop") return ascii ? "+" : "┏";
  if (name === "turnLeftBottom") return ascii ? "+" : "┗";
  if (name === "turnLeftDottedTop") return ascii ? "+" : "╭";
  if (name === "turnLeftDottedBottom") return ascii ? "+" : "╰";
  if (name === "jump") return ascii ? "<- " : "↩ ";
  if (name === "dot") return ascii ? " - " : " · ";
  if (name === "times") return ascii ? "x" : "×";
  if (name === "loop") return ascii ? "" : "⟲ ";
  if (name === "repair") return ascii ? "" : "⇄ ";
  return "";
}

/** A station's mark on the line, one column wide: ✓ ● ○ ✗, or x * o ! in ASCII. */
//@ pure
export function stationMark(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has its own mark on the line, one column wide in either style
  //@ ensures status === "done" ==> \result === (ascii ? "x" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "*" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "o" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "!" : "✗")
  //@ ensures (status !== "done" && status !== "now" && status !== "to-do") ==> \result === (ascii ? "!" : "✗")
  if (status === "done") return ascii ? "x" : "✓";
  if (status === "now") return ascii ? "*" : "●";
  if (status === "to-do") return ascii ? "o" : "○";
  return ascii ? "!" : "✗";
}

/** A status's tone code. */
//@ pure
export function statusTone(status: "done" | "now" | "to-do" | "stopped"): string {
  // Each status has its own tone: done, now, to do and stopped
  //@ ensures status === "done" ==> \result === "d"
  //@ ensures status === "now" ==> \result === "n"
  //@ ensures status === "to-do" ==> \result === "t"
  //@ ensures status === "stopped" ==> \result === "s"
  //@ ensures (status !== "done" && status !== "now" && status !== "to-do") ==> \result === "s"
  if (status === "done") return "d";
  if (status === "now") return "n";
  if (status === "to-do") return "t";
  return "s";
}

/** A station label's tone code, as the checklist's: plain when done or stopped, strong when now and muted when to do. */
//@ pure
export function labelTone(status: "done" | "now" | "to-do" | "stopped"): string {
  // A label is plain when done or stopped, strong when now and muted when to do, as in the checklist
  //@ ensures status === "now" ==> \result === "g"
  //@ ensures status === "to-do" ==> \result === "m"
  //@ ensures (status !== "now" && status !== "to-do") ==> \result === " "
  if (status === "now") return "g";
  if (status === "to-do") return "m";
  return " ";
}

/** `text` cut to `room` columns by metro-rules.ts's cutKeep, ending in an ellipsis when cut. */
export function cut(text: string, room: number, ascii: boolean): string {
  // A text that fits its room is kept whole; a longer one keeps what fits before an ellipsis, and none at no room
  //@ ensures text.length <= room ==> \result === text
  //@ ensures (text.length > room && room >= 1) ==> \result === text.slice(0, room > 1 ? room - 1 : 0) + glyph("ellipsis", ascii)
  //@ ensures (text.length > room && room < 1) ==> \result === ""
  const length = text.length;
  const keep = cutKeep(length, room);
  if (keep === length) return text;
  if (room < 1 || keep < 0) return "";
  return text.slice(0, keep) + glyph("ellipsis", ascii);
}

/** A station's loop note: its tries in words, or how many tries its loop takes before it starts. */
//@ pure
export function triesWord(tries: string, ascii: boolean): string {
  return ascii ? tries : (tries.indexOf("try ") === 0 ? tries.slice(4) : tries);
}

/** The note of a loop that hasn't started: how many tries it takes at most. */
//@ pure
export function capNote(cap: number, ascii: boolean): string {
  return `${glyph("loop", ascii)}up to ${cap}`;
}



/** Whether a station has a loop note: tries, or a loop that hasn't started. */
//@ pure
export function hasLoopNote(station: MapStation): boolean {
  return station.tries !== "" || (station.cap > 0 && station.status === "to-do");
}

/** Whether "may stop" stands under a station: security testing, before it's done. */
//@ pure
export function mayStop(station: MapStation): boolean {
  return station.milestone === 6 && (station.status === "to-do" || station.status === "now");
}

/** How many notes stand under a station. */
//@ pure
export function notesUnder(station: MapStation): number {
  //@ ensures \result === notesUnder(station)
  return (hasLoopNote(station) ? 1 : 0) + (station.redone > 0 ? 1 : 0) + (station.repairs > 0 ? 1 : 0) + (mayStop(station) ? 1 : 0);
}

/** A station's redone note, "redone ×N": how often the step was done again. */
//@ pure
export function redoneNote(redone: number, ascii: boolean): string {
  return "redone " + glyph("times", ascii) + `${redone}`;
}

/** A station's repairs note: "1 repair" for one, "N repairs" for more. */
//@ pure
export function repairsNote(repairs: number, ascii: boolean): string {
  return repairs === 1 ? glyph("repair", ascii) + "1 repair" : glyph("repair", ascii) + `${repairs}` + " repairs";
}

/** Which of a station's notes note `k` is: 0 its loop's, 1 its redone count's, 2 its repairs', 3 "may stop". */
//@ pure
export function noteKind(station: MapStation, k: number): number {
  const loop = hasLoopNote(station) ? 1 : 0;
  const redone = station.redone > 0 ? 1 : 0;
  const repairs = station.repairs > 0 ? 1 : 0;
  if (k < loop) return 0;
  if (k < loop + redone) return 1;
  if (k < loop + redone + repairs) return 2;
  return 3;
}

/** Note `k`'s words, the same in both styles: its tries or its loop's cap, its redone count, its repairs, or "may stop". */
//@ pure
export function noteWords(station: MapStation, k: number): string {
  const kind = noteKind(station, k);
  if (kind === 0) return station.tries !== "" ? (station.tries.indexOf("try ") === 0 ? station.tries.slice(4) : station.tries) : `up to ${station.cap}`;
  if (kind === 1) return `${station.redone}`;
  if (kind === 2) return station.repairs === 1 ? "1 repair" : `${station.repairs} repairs`;
  return "may stop";
}

/** Note `k`'s symbol before its words: ⟲ for a loop, or the word "try " in ASCII; "redone ×"; ⇄ for repairs; none for "may stop". */
//@ pure
export function notePrefix(station: MapStation, k: number, ascii: boolean): string {
  const kind = noteKind(station, k);
  if (kind === 0) return ascii && station.tries.indexOf("try ") === 0 ? "try " : glyph("loop", ascii);
  if (kind === 1) return "redone " + glyph("times", ascii);
  if (kind === 2) return glyph("repair", ascii);
  return "";
}

/** The wider of note `k`'s two symbols, Unicode's and ASCII's. */
//@ pure
export function notePrefixRoom(station: MapStation, k: number): number {
  return larger(notePrefix(station, k, false).length, notePrefix(station, k, true).length);
}

/**
 * Note `k` as drawn in a room of `room` columns: its symbol, then as much of its words as fits beside the wider of the
 * two styles' symbols, so both styles cut its words at the same point; its symbol and an ellipsis, cut, when none of
 * them fits.
 */
//@ pure
export function noteShown(station: MapStation, k: number, room: number, ascii: boolean): string {
  //@ ensures \result === noteShown(station, k, room, ascii)
  const words = room - notePrefixRoom(station, k);
  return words >= 1 ? notePrefix(station, k, ascii) + cut(noteWords(station, k), words, ascii) : cut(notePrefix(station, k, ascii) + glyph("ellipsis", ascii), room, ascii);
}

/** Note `k`'s tone: a running loop's tries in the now tone, every other note muted. */
//@ pure
export function noteTone(station: MapStation, k: number): string {
  //@ ensures \result === noteTone(station, k)
  return k === 0 && station.tries !== "" && station.status === "now" ? "n" : "m";
}

/** The notes under a station, each cut to `room` columns: its loop, how often it was redone, its repairs, and "may stop" under security testing. */
export function noteTexts(station: MapStation, room: number, ascii: boolean): string[] {
  //@ type k nat
  // Each note stands under its station in order: the loop's, the redone count's, the repairs', then "may stop"
  //@ ensures \result.length === notesUnder(station)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k] === noteShown(station, k, room, ascii))
  // ASCII changes only the symbols: both styles cut a note's words at the same point, beside the wider symbol
  //@ ensures forall(k: nat, k < \result.length && room - notePrefixRoom(station, k) >= 1 ==> \result[k] === notePrefix(station, k, ascii) + cut(noteWords(station, k), room - notePrefixRoom(station, k), ascii))
  // "May stop" is the last note under security testing that may still stop the run
  //@ ensures mayStop(station) ==> (\result.length > 0 && noteWords(station, \result.length - 1) === "may stop" && notePrefix(station, \result.length - 1, ascii) === "")
  // A note that fits its room is drawn whole
  //@ ensures forall(k: nat, k < \result.length && noteWords(station, k) !== "" && notePrefixRoom(station, k) + noteWords(station, k).length <= room ==> \result[k] === notePrefix(station, k, ascii) + noteWords(station, k))
  const notes: string[] = [];
  const count = notesUnder(station);
  let k = 0;
  while (k < count) {
    //@ invariant k <= count && notes.length === k
    //@ invariant forall(m: nat, m < notes.length ==> notes[m] === noteShown(station, m, room, ascii))
    //@ decreases (count - k).toNat
    notes.push(noteShown(station, k, room, ascii));
    k = k + 1;
  }
  return notes;
}

/** The tone of each of a station's notes. */
export function noteTones(station: MapStation): string[] {
  //@ type k nat
  // A running loop's tries are in the now tone, and every other note is muted
  //@ ensures \result.length === notesUnder(station)
  //@ ensures forall(k: nat, k < \result.length ==> \result[k] === noteTone(station, k))
  //@ ensures station.tries !== "" ==> (\result.length > 0 && \result[0] === (station.status === "now" ? "n" : "m"))
  //@ ensures forall(k: nat, k < \result.length && (k > 0 || station.tries === "") ==> \result[k] === "m")
  const tones: string[] = [];
  const count = notesUnder(station);
  let k = 0;
  while (k < count) {
    //@ invariant k <= count && tones.length === k
    //@ invariant forall(m: nat, m < tones.length ==> tones[m] === noteTone(station, m))
    //@ decreases (count - k).toNat
    tones.push(noteTone(station, k));
    k = k + 1;
  }
  return tones;
}

/** The text of a move back above its station, uncut: "+N earlier" for a fold, else the milestone it went back to and when. */
//@ pure
export function moveTextFor(move: MapMove, target: number, ascii: boolean): string {
  //@ ensures \result === moveTextFor(move, target, ascii)
  return move.fold ? `+${move.folded} earlier` : glyph("jump", ascii) + "to " + milestoneShortName(target) + glyph("dot", ascii) + move.clock;
}

/** The text of a move back above its station, uncut, naming the milestone of the station it went back to. */
export function moveText(move: MapMove, stations: MapStation[], ascii: boolean): string {
  //@ ensures \result === moveTextFor(move, move.to >= 0 && move.to < stations.length ? stations[move.to].milestone : noStation, ascii)
  return moveTextFor(move, milestoneAt(stations, move.to), ascii);
}

/**
 * A stage tag as drawn in a room of `room` columns: its status mark, then as much of its name as fits beside the wider
 * of the two styles' marks, so both styles keep the same words; only the mark, cut, when none of the name fits.
 */
//@ pure
export function tagText(tag: MapTag, room: number, ascii: boolean): string {
  const markRoom = larger(statusMarkOf(tag.status, false).length, statusMarkOf(tag.status, true).length) + 1;
  const name = cut(tag.name, room - markRoom, ascii);
  return name === "" ? cut(statusMarkOf(tag.status, ascii), room, ascii) : statusMarkOf(tag.status, ascii) + " " + name;
}

/** Row `y` of a grid of cells, looked for from row `k` on, or no cells past its ends: the spec of rowOf. */
//@ pure
export function rowFrom(grid: string[][], y: number, k: number): string[] {
  //@ type k nat
  //@ decreases grid.length - k
  if (k >= grid.length) return [];
  if (k === y) return grid[k]!;
  return rowFrom(grid, y, k + 1);
}

/** Row `y` of a grid of cells, or no cells past its ends. */
//@ pure
export function rowAt(grid: string[][], y: number): string[] {
  return rowFrom(grid, y, 0);
}

/** rowAt by a loop, which metro-map.ts runs. */
export function rowOf(grid: string[][], y: number): string[] {
  //@ type k nat
  //@ ensures \result === rowAt(grid, y)
  let found: string[] = [];
  let hit = false;
  let k = 0;
  while (k < grid.length && !hit) {
    //@ invariant k <= grid.length
    //@ invariant hit ==> found === rowAt(grid, y)
    //@ invariant !hit ==> (found.length === 0 && rowFrom(grid, y, k) === rowAt(grid, y))
    //@ decreases grid.length - k
    if (k === y) {
      found = grid[k]!;
      hit = true;
    }
    k = k + 1;
  }
  return found;
}

/** Every text of the map in one style, cut to the room `width` gives it. */
export function mapTexts(stations: MapStation[], moves: MapMove[], tags: MapTag[], width: number, ascii: boolean): MapTexts {
  //@ type i nat
  // Each station's label is its milestone's short name, cut to its room
  //@ ensures \result.labels.length === stations.length
  //@ ensures forall(i: nat, i < stations.length ==> textAt(\result.labels, i) === cut(milestoneShortName(stations[i].milestone), labelRoom(width), ascii))
  // Each stage tag keeps the same words in both styles: its name is cut beside the wider of the two marks
  //@ ensures \result.tags.length === tags.length
  //@ ensures forall(t: nat, t < tags.length ==> textAt(\result.tags, t) === tagText(tags[t], labelRoom(width), ascii))
  // Each station's notes, in order, each cut to the label's room at the same point in both styles, with their tones
  //@ ensures \result.notes.length === stations.length && \result.noteTones.length === stations.length
  //@ ensures forall(i: nat, i < stations.length ==> (rowAt(\result.notes, i).length === notesUnder(stations[i]) && rowAt(\result.noteTones, i).length === notesUnder(stations[i])))
  //@ ensures forall(i: nat, forall(k: nat, i < stations.length && k < notesUnder(stations[i]) ==> (textAt(rowAt(\result.notes, i), k) === noteShown(stations[i], k, labelRoom(width), ascii) && textAt(rowAt(\result.noteTones, i), k) === noteTone(stations[i], k))))
  // Each move's text names the milestone of the station it went back to, cut to a stub's room
  //@ ensures \result.moves.length === moves.length
  //@ ensures forall(k: nat, k < moves.length ==> textAt(\result.moves, k) === cut(moveTextFor(moves[k], moves[k].to >= 0 && moves[k].to < stations.length ? stations[moves[k].to].milestone : noStation, ascii), stubRoom(width), ascii))
  //@ type t nat
  //@ type k nat
  const room = labelRoom(width);
  const longRoom = stubRoom(width);
  const labels: string[] = [];
  const notes: string[][] = [];
  const toneList: string[][] = [];
  let i = 0;
  while (i < stations.length) {
    //@ invariant i <= stations.length && labels.length === i && notes.length === i && toneList.length === i
    //@ invariant forall(j: nat, j < i ==> textAt(labels, j) === cut(milestoneShortName(stations[j].milestone), labelRoom(width), ascii))
    //@ invariant forall(j: nat, j < i ==> (rowAt(notes, j).length === notesUnder(stations[j]) && rowAt(toneList, j).length === notesUnder(stations[j])))
    //@ invariant forall(j: nat, forall(m: nat, j < i && m < notesUnder(stations[j]) ==> (textAt(rowAt(notes, j), m) === noteShown(stations[j], m, labelRoom(width), ascii) && textAt(rowAt(toneList, j), m) === noteTone(stations[j], m))))
    //@ decreases stations.length - i
    const station = stations[i]!;
    labels.push(cut(milestoneShortName(station.milestone), room, ascii));
    notes.push(noteTexts(station, room, ascii));
    toneList.push(noteTones(station));
    i = i + 1;
  }
  const tagTexts: string[] = [];
  const tagToneList: string[] = [];
  const tagWhole: boolean[] = [];
  let t = 0;
  while (t < tags.length) {
    //@ invariant t <= tags.length && tagTexts.length === t
    //@ invariant forall(j: nat, j < t ==> textAt(tagTexts, j) === tagText(tags[j], labelRoom(width), ascii))
    //@ decreases tags.length - t
    const tag = tags[t]!;
    const mark = statusMarkOf(tag.status, ascii);
    const markRoom = larger(statusMarkOf(tag.status, false).length, statusMarkOf(tag.status, true).length) + 1;
    const name = cut(tag.name, room - markRoom, ascii);
    const shown = name === "" ? cut(mark, room, ascii) : mark + " " + name;
    const tagCodes = repeatOf(statusTone(tag.status), mark.length) + " " + repeatOf("g", tag.name.length);
    tagTexts.push(shown);
    tagToneList.push(tagCodes.slice(0, shown.length));
    tagWhole.push(name !== "");
    t = t + 1;
  }
  const moveTexts: string[] = [];
  let k = 0;
  while (k < moves.length) {
    //@ invariant k <= moves.length && moveTexts.length === k
    //@ invariant forall(j: nat, j < k ==> textAt(moveTexts, j) === cut(moveTextFor(moves[j], moves[j].to >= 0 && moves[j].to < stations.length ? stations[moves[j].to].milestone : noStation, ascii), stubRoom(width), ascii))
    //@ decreases moves.length - k
    moveTexts.push(cut(moveText(moves[k]!, stations, ascii), longRoom, ascii));
    k = k + 1;
  }
  return { labels: labels, notes: notes, noteTones: toneList, tags: tagTexts, tagTones: tagToneList, tagWhole: tagWhole, moves: moveTexts };
}

/** How many columns a station's label and notes take in one style, at least 1 for its mark. */
export function stationWidth(texts: MapTexts, station: number): number {
  //@ type n nat
  // A station is at least as wide as its label, and at least a column
  //@ ensures \result >= larger(1, textAt(texts.labels, station).length)
  const label = textOf(texts.labels, station);
  const notes = rowOf(texts.notes, station);
  let widest = larger(1, label.length);
  let n = 0;
  while (n < notes.length) {
    //@ invariant widest >= larger(1, textAt(texts.labels, station).length)
    //@ decreases notes.length - n
    widest = larger(widest, notes[n]!.length);
    n = n + 1;
  }
  return widest;
}

/** How many notes a station has. */
export function noteCount(texts: MapTexts, station: number): number {
  //@ ensures \result === rowAt(texts.notes, station).length
  const notes = rowOf(texts.notes, station);
  return notes.length;
}

/** Each station's row and its slot on the row, counted in the order the run reaches them. */
export interface SnakePlaces {
  rows: number[];
  slots: number[];
}

/** The row each station stands on with `perRow` stations a row, and its slot on the row, in the order the run reaches them. */
export function placeSnake(count: number, perRow: number): SnakePlaces {
  //@ requires count >= 0 && perRow >= 1
  //@ type slot nat
  // Reading the rows in snake order visits the stations in milestone order, none dropped or repeated
  //@ ensures \result.rows.length === count && \result.slots.length === count
  //@ ensures count > 0 ==> (\result.rows[0] === 0 && \result.slots[0] === 0)
  //@ ensures forall(i: nat, i + 1 < \result.rows.length && i + 1 < \result.slots.length ==> ((\result.rows[i + 1] === \result.rows[i] && \result.slots[i + 1] === \result.slots[i] + 1) || (\result.rows[i + 1] === \result.rows[i] + 1 && \result.slots[i + 1] === 0)))
  //@ ensures forall(i: nat, i < \result.slots.length ==> (\result.slots[i] >= 0 && \result.slots[i] < perRow))
  //@ ensures forall(i: nat, i < \result.rows.length ==> \result.rows[i] >= 0)
  //@ ensures forall(i: nat, i + 1 < \result.rows.length && i + 1 < \result.slots.length ==> (\result.rows[i + 1] === \result.rows[i] + 1 ==> \result.slots[i] === perRow - 1))
  const rows: number[] = [];
  const slots: number[] = [];
  let start = 0;
  let row = 0;
  while (start < count) {
    //@ invariant start <= count && rows.length === start && slots.length === start && row >= 0
    //@ invariant start === 0 ==> row === 0
    //@ invariant start > 0 ==> (rows[0] === 0 && slots[0] === 0 && rows[start - 1] === row - 1)
    //@ invariant forall(i: nat, i + 1 < rows.length && i + 1 < slots.length ==> ((rows[i + 1] === rows[i] && slots[i + 1] === slots[i] + 1) || (rows[i + 1] === rows[i] + 1 && slots[i + 1] === 0)))
    //@ invariant forall(i: nat, i < slots.length ==> (slots[i] >= 0 && slots[i] < perRow))
    //@ invariant forall(i: nat, i < rows.length ==> rows[i] >= 0)
    //@ invariant (start > 0 && start < count) ==> slots[start - 1] === perRow - 1
    //@ invariant forall(i: nat, i + 1 < rows.length && i + 1 < slots.length ==> (rows[i + 1] === rows[i] + 1 ==> slots[i] === perRow - 1))
    //@ decreases (count - start).toNat
    const size = rowLength(start, count, perRow);
    let slot = 0;
    while (slot < size) {
      //@ invariant slot <= size && size <= perRow && start + size <= count && rows.length === start + slot && slots.length === start + slot
      //@ invariant start < count && row >= 0 && (start === 0 ==> row === 0) && size >= 1
      //@ invariant (start > 0 || slot > 0) ==> (0 < rows.length && 0 < slots.length && rows[0] === 0 && slots[0] === 0)
      //@ invariant slot > 0 ==> (0 < rows.length && 0 < slots.length && rows[rows.length - 1] === row && slots[slots.length - 1] === slot - 1)
      //@ invariant start > 0 ==> rows[start - 1] === row - 1
      //@ invariant forall(i: nat, i + 1 < rows.length && i + 1 < slots.length ==> ((rows[i + 1] === rows[i] && slots[i + 1] === slots[i] + 1) || (rows[i + 1] === rows[i] + 1 && slots[i + 1] === 0)))
      //@ invariant forall(i: nat, i < slots.length ==> (slots[i] >= 0 && slots[i] < perRow))
      //@ invariant forall(i: nat, i < rows.length ==> rows[i] >= 0)
      //@ invariant (start > 0 && start < count) ==> slots[start - 1] === perRow - 1
      //@ invariant forall(i: nat, i + 1 < rows.length && i + 1 < slots.length ==> (rows[i + 1] === rows[i] + 1 ==> slots[i] === perRow - 1))
      //@ invariant start + size < count ==> size === perRow
      //@ invariant start <= rows.length && start <= slots.length
      //@ decreases (size - slot).toNat
      rows.push(row);
      slots.push(slot);
      slot = slot + 1;
    }
    start = start + size;
    row = row + 1;
  }
  return { rows: rows, slots: slots };
}

/** Each station's column with `perRow` stations a row: 0 on a narrow map, else by metro-rules.ts's column. */
export function stationColumns(rows: number[], slots: number[], perRow: number, narrow: boolean): number[] {
  //@ requires rows.length === slots.length
  //@ requires forall(i: nat, i < rows.length ==> rows[i] >= 0)
  //@ type i nat
  // Each station's column follows the way its row runs, 12 columns from the next, and every column is 0 on a narrow map
  //@ ensures \result.length === rows.length
  //@ ensures forall(i: nat, i < \result.length && i < rows.length && i < slots.length ==> \result[i] === (narrow ? 0 : (rows[i] % 2 === 1 ? 2 + 12 * (perRow - 1 - slots[i]) : 2 + 12 * slots[i])))
  const xs: number[] = [];
  let i = 0;
  while (i < rows.length) {
    //@ invariant i <= rows.length && xs.length === i
    //@ invariant forall(m: nat, m < xs.length && m < rows.length && m < slots.length ==> xs[m] === (narrow ? 0 : (rows[m] % 2 === 1 ? 2 + 12 * (perRow - 1 - slots[m]) : 2 + 12 * slots[m])))
    //@ decreases rows.length - i
    const slot = i < slots.length ? slots[i]! : 0;
    const row = rows[i]!;
    xs.push(narrow ? 0 : column(slot, perRow, runsLeft(row)));
    i = i + 1;
  }
  return xs;
}

/** Whether a stage starts at one of the stations from `first` up to `next`, looking from tag `t` on: the spec of tagIn. */
//@ pure
export function tagFrom(tags: MapTag[], first: number, next: number, t: number): boolean {
  //@ type t nat
  //@ decreases tags.length - t
  if (t >= tags.length) return false;
  if (tags[t]!.station >= first && tags[t]!.station < next) return true;
  return tagFrom(tags, first, next, t + 1);
}

/** Whether a stage starts at one of the stations from `first` up to `next`, which gives its row a line for the tag. */
export function tagIn(tags: MapTag[], first: number, next: number): boolean {
  //@ type t nat
  // A row has a tag line exactly when one of its own stations starts a stage
  //@ ensures \result === tagFrom(tags, first, next, 0)
  let found = false;
  let t = 0;
  while (t < tags.length && !found) {
    //@ invariant t <= tags.length
    //@ invariant found ==> tagFrom(tags, first, next, 0)
    //@ invariant !found ==> tagFrom(tags, first, next, t) === tagFrom(tags, first, next, 0)
    //@ decreases tags.length - t
    if (tags[t]!.station >= first && tags[t]!.station < next) found = true;
    t = t + 1;
  }
  return found;
}

/** Whether a move back's two stations stand on different rows, as a fold, which has no target, does: the spec of crossesRows. */
//@ pure
export function crossesAt(move: MapMove, rows: number[]): boolean {
  return move.fold || move.from === move.to || numberAt(rows, move.from, noStation) !== numberAt(rows, move.to, otherStation);
}

/** Whether a move back's two stations stand on different rows, as a fold, which has no target, does. */
export function crossesRows(move: MapMove, rows: number[]): boolean {
  // A fold, a move back to its own station and a move between rows are drawn as stubs, never as side tracks
  //@ ensures \result === (move.fold || move.from === move.to || numberAt(rows, move.from, noStation) !== numberAt(rows, move.to, otherStation))
  //@ ensures \result === crossesAt(move, rows)
  return move.fold || move.from === move.to || numberOf(rows, move.from, noStation) !== numberOf(rows, move.to, otherStation);
}

/**
 * Where each fold's and stub's text starts with `perRow` stations a row: at its station's column, or past each line
 * that runs down from a move above it on its row and that the text would cover, left to right, by clearOfLeg.
 * A side track keeps its station's column.
 */
export function moveStarts(moves: MapMove[], rows: number[], xs: number[], uni: MapTexts, asc: MapTexts, perRow: number, narrow: boolean): number[] {
  //@ type k nat
  //@ type slot nat
  //@ type l nat
  // Each move has its start; a side track starts at its station, and so does a stub when the only line down it could cover is its own station's
  //@ ensures \result.length === moves.length
  //@ ensures forall(k: nat, k < moves.length && !crossesAt(moves[k], rows) ==> \result[k] === numberAt(xs, moves[k].from, 0))
  //@ ensures forall(k: nat, k < moves.length && perRow === 1 && numberAt(xs, moves[k].from, 0) === (narrow ? 0 : 2) ==> \result[k] === numberAt(xs, moves[k].from, 0))
  // A move never starts left of its station
  //@ ensures forall(k: nat, k < moves.length ==> \result[k] >= numberAt(xs, moves[k].from, 0))
  const starts: number[] = [];
  let legs: number[] = [];
  let legRow = noStation;
  let k = 0;
  while (k < moves.length) {
    //@ invariant k <= moves.length && starts.length === k
    //@ invariant forall(j: nat, j < k && !crossesAt(moves[j], rows) ==> starts[j] === numberAt(xs, moves[j].from, 0))
    //@ invariant forall(j: nat, j < k && perRow === 1 && numberAt(xs, moves[j].from, 0) === (narrow ? 0 : 2) ==> starts[j] === numberAt(xs, moves[j].from, 0))
    //@ invariant forall(j: nat, j < k ==> starts[j] >= numberAt(xs, moves[j].from, 0))
    //@ decreases moves.length - k
    const move = moves[k]!;
    const row = numberOf(rows, move.from, noStation);
    if (row !== legRow) {
      legs = [];
      legRow = row;
    }
    const x = numberOf(xs, move.from, 0);
    if (!crossesRows(move, rows)) {
      legs.push(x);
      legs.push(numberOf(xs, move.to, 0));
      starts.push(x);
    } else {
      const uniText = textOf(uni.moves, k);
      const ascText = textOf(asc.moves, k);
      const textWidth = larger(uniText.length, ascText.length);
      let start = x;
      let slot = 0;
      while (slot < perRow) {
        //@ invariant (perRow === 1 && x === (narrow ? 0 : 2)) ==> start === x
        //@ invariant start >= x
        //@ decreases (perRow - slot).toNat
        const leg = narrow ? 0 : mapMargin + mapGap * slot;
        let seen = false;
        let l = 0;
        while (l < legs.length) {
          //@ decreases legs.length - l
          if (legs[l]! === leg) seen = true;
          l = l + 1;
        }
        if (leg !== x && seen) start = clearOfLeg(start, textWidth, leg);
        slot = slot + 1;
      }
      starts.push(start);
      if (!move.fold) legs.push(x);
    }
    k = k + 1;
  }
  return starts;
}

/** Where each text of the map ends with `perRow` stations a row, in both styles: each station's, each tag's and each fold's and stub's, and 0 for a side track, whose label stays between its stations. */
export function textEnds(moves: MapMove[], tags: MapTag[], rows: number[], xs: number[], starts: number[], uni: MapTexts, asc: MapTexts, width: number): number[] {
  //@ type i nat
  //@ type t nat
  //@ type k nat
  // Each station's end is past its label in both styles, and each tag's end past its text in both styles
  //@ ensures \result.length >= xs.length + tags.length
  //@ ensures forall(m: nat, m < xs.length ==> (\result[m] >= xs[m] + larger(1, textAt(uni.labels, m).length) && \result[m] >= xs[m] + larger(1, textAt(asc.labels, m).length)))
  //@ ensures forall(u: nat, u < tags.length ==> (numberAt(\result, xs.length + u, 0) >= numberAt(xs, tags[u].station, 0) + textAt(uni.tags, u).length && numberAt(\result, xs.length + u, 0) >= numberAt(xs, tags[u].station, 0) + textAt(asc.tags, u).length))
  // Each fold's and stub's end is past its text in both styles
  //@ ensures \result.length === xs.length + tags.length + moves.length
  //@ ensures forall(k: nat, k < moves.length && crossesAt(moves[k], rows) ==> (numberAt(\result, xs.length + tags.length + k, 0) >= numberAt(starts, k, 0) + textAt(uni.moves, k).length && numberAt(\result, xs.length + tags.length + k, 0) >= numberAt(starts, k, 0) + textAt(asc.moves, k).length))
  const room = labelRoom(width);
  const ends: number[] = [];
  let i = 0;
  while (i < xs.length) {
    //@ invariant i <= xs.length && ends.length === i
    //@ invariant forall(m: nat, m < i ==> (ends[m] >= xs[m] + larger(1, textAt(uni.labels, m).length) && ends[m] >= xs[m] + larger(1, textAt(asc.labels, m).length)))
    //@ decreases xs.length - i
    ends.push(sharedEnd(numberOf(xs, i, 0), stationWidth(uni, i), stationWidth(asc, i)));
    i = i + 1;
  }
  let t = 0;
  while (t < tags.length) {
    //@ invariant t <= tags.length && ends.length === xs.length + t
    //@ invariant forall(m: nat, m < xs.length ==> (ends[m] >= xs[m] + larger(1, textAt(uni.labels, m).length) && ends[m] >= xs[m] + larger(1, textAt(asc.labels, m).length)))
    //@ invariant forall(u: nat, u < t ==> (numberAt(ends, xs.length + u, 0) >= numberAt(xs, tags[u].station, 0) + textAt(uni.tags, u).length && numberAt(ends, xs.length + u, 0) >= numberAt(xs, tags[u].station, 0) + textAt(asc.tags, u).length))
    //@ invariant xs.length <= ends.length
    //@ decreases tags.length - t
    const tag = tags[t]!;
    const reserve = smaller(room, tag.name.length + 4);
    const tagX = numberOf(xs, tag.station, 0);
    const uniTag = textOf(uni.tags, t);
    const ascTag = textOf(asc.tags, t);
    const uniWidth = larger(uniTag.length, reserve);
    const ascWidth = larger(ascTag.length, reserve);
    ends.push(sharedEnd(tagX, uniWidth, ascWidth));
    t = t + 1;
  }
  let k = 0;
  while (k < moves.length) {
    //@ invariant k <= moves.length && ends.length === xs.length + tags.length + k
    //@ invariant forall(m: nat, m < xs.length ==> (ends[m] >= xs[m] + larger(1, textAt(uni.labels, m).length) && ends[m] >= xs[m] + larger(1, textAt(asc.labels, m).length)))
    //@ invariant forall(u: nat, u < tags.length ==> (numberAt(ends, xs.length + u, 0) >= numberAt(xs, tags[u].station, 0) + textAt(uni.tags, u).length && numberAt(ends, xs.length + u, 0) >= numberAt(xs, tags[u].station, 0) + textAt(asc.tags, u).length))
    //@ invariant forall(j: nat, j < k && crossesAt(moves[j], rows) ==> (numberAt(ends, xs.length + tags.length + j, 0) >= numberAt(starts, j, 0) + textAt(uni.moves, j).length && numberAt(ends, xs.length + tags.length + j, 0) >= numberAt(starts, j, 0) + textAt(asc.moves, j).length))
    //@ invariant xs.length <= ends.length
    //@ decreases moves.length - k
    const crosses = crossesRows(moves[k]!, rows);
    const moveX = numberOf(starts, k, 0);
    const uniMove = textOf(uni.moves, k);
    const ascMove = textOf(asc.moves, k);
    ends.push(crosses ? sharedEnd(moveX, uniMove.length, ascMove.length) : 0);
    k = k + 1;
  }
  return ends;
}

/** A layout with `perRow` stations a row: each station's row, slot and column, where each fold and stub starts, and the column the line turns at. */
export interface MapCandidate {
  rows: number[];
  slots: number[];
  xs: number[];
  starts: number[];
  turn: number;
}

/**
 * The layout with `perRow` stations a row: the snake, the columns, where each fold and stub starts, and the turn column
 * past every text the layout draws, in both styles.
 */
export function layoutCandidate(stations: MapStation[], moves: MapMove[], tags: MapTag[], uni: MapTexts, asc: MapTexts, width: number, perRow: number, narrow: boolean): MapCandidate {
  //@ requires perRow >= 1
  // The snake and its columns, and a turn past every station's label and every tag, in both styles
  //@ ensures \result.rows.length === stations.length && \result.slots.length === stations.length && \result.xs.length === stations.length
  //@ ensures stations.length > 0 ==> (\result.rows[0] === 0 && \result.slots[0] === 0)
  //@ ensures forall(i: nat, i + 1 < \result.rows.length && i + 1 < \result.slots.length ==> ((\result.rows[i + 1] === \result.rows[i] && \result.slots[i + 1] === \result.slots[i] + 1) || (\result.rows[i + 1] === \result.rows[i] + 1 && \result.slots[i + 1] === 0)))
  //@ ensures forall(i: nat, i < \result.slots.length ==> (\result.slots[i] >= 0 && \result.slots[i] < perRow))
  //@ ensures forall(i: nat, i < \result.rows.length ==> \result.rows[i] >= 0)
  //@ ensures forall(i: nat, i + 1 < \result.rows.length && i + 1 < \result.slots.length ==> (\result.rows[i + 1] === \result.rows[i] + 1 ==> \result.slots[i] === perRow - 1))
  //@ ensures forall(i: nat, i < \result.xs.length && i < \result.rows.length && i < \result.slots.length ==> \result.xs[i] === (narrow ? 0 : (\result.rows[i] % 2 === 1 ? 2 + 12 * (perRow - 1 - \result.slots[i]) : 2 + 12 * \result.slots[i])))
  //@ ensures forall(i: nat, i < stations.length ==> (\result.xs[i] + larger(1, textAt(uni.labels, i).length) < \result.turn && \result.xs[i] + larger(1, textAt(asc.labels, i).length) < \result.turn))
  //@ ensures forall(t: nat, t < tags.length ==> (numberAt(\result.xs, tags[t].station, 0) + textAt(uni.tags, t).length < \result.turn && numberAt(\result.xs, tags[t].station, 0) + textAt(asc.tags, t).length < \result.turn))
  // Each fold and stub ends before the turn in both styles; a side track starts at its station, and so does every stub with one station a row
  //@ ensures \result.starts.length === moves.length
  //@ ensures forall(k: nat, k < moves.length && crossesAt(moves[k], \result.rows) ==> (numberAt(\result.starts, k, 0) + textAt(uni.moves, k).length < \result.turn && numberAt(\result.starts, k, 0) + textAt(asc.moves, k).length < \result.turn))
  //@ ensures forall(k: nat, k < moves.length && !crossesAt(moves[k], \result.rows) ==> \result.starts[k] === numberAt(\result.xs, moves[k].from, 0))
  //@ ensures forall(k: nat, k < moves.length && perRow === 1 && numberAt(\result.xs, moves[k].from, 0) === (narrow ? 0 : 2) ==> \result.starts[k] === numberAt(\result.xs, moves[k].from, 0))
  //@ ensures forall(k: nat, k < moves.length ==> \result.starts[k] >= numberAt(\result.xs, moves[k].from, 0))
  const places = placeSnake(stations.length, perRow);
  const xs = stationColumns(places.rows, places.slots, perRow, narrow);
  const starts = moveStarts(moves, places.rows, xs, uni, asc, perRow, narrow);
  const ends = textEnds(moves, tags, places.rows, xs, starts, uni, asc, width);
  const turn = turnColumn(ends);
  return { rows: places.rows, slots: places.slots, xs: xs, starts: starts, turn: turn };
}

/** The first and last station of each row, as a list of first stations, from each station's row. */
export function rowStarts(rows: number[]): number[] {
  //@ requires rows.length > 0 ==> rows[0] === 0
  //@ requires forall(i: nat, i + 1 < rows.length ==> (rows[i + 1] === rows[i] || rows[i + 1] === rows[i] + 1))
  //@ type i nat
  // Each station stands in its row's run of stations: from its row's first station up to the next row's first
  //@ ensures rows.length > 0 ==> \result.length === rows[rows.length - 1] + 1
  //@ ensures rows.length === 0 ==> \result.length === 0
  //@ ensures forall(r: nat, r < \result.length ==> (\result[r] >= 0 && \result[r] < rows.length))
  //@ ensures forall(m: nat, m < rows.length ==> (rows[m] >= 0 && rows[m] < \result.length && \result[rows[m]] <= m && (rows[m] + 1 < \result.length ==> m < \result[rows[m] + 1])))
  const starts: number[] = [];
  let i = 0;
  while (i < rows.length) {
    //@ invariant i <= rows.length
    //@ invariant i > 0 ==> starts.length === rows[i - 1] + 1
    //@ invariant i === 0 ==> starts.length === 0
    //@ invariant forall(r: nat, r < starts.length ==> (starts[r] >= 0 && starts[r] < i))
    //@ invariant forall(m: nat, m < i ==> (rows[m] >= 0 && rows[m] < starts.length && starts[rows[m]] <= m && (rows[m] + 1 < starts.length ==> m < starts[rows[m] + 1])))
    //@ decreases rows.length - i
    if (i === 0 || rows[i]! !== numberOf(rows, i - 1, 0)) starts.push(i);
    i = i + 1;
  }
  return starts;
}

/** Whether each move back crosses rows. */
export function crossings(moves: MapMove[], rows: number[]): boolean[] {
  //@ type k nat
  //@ ensures \result.length === moves.length
  //@ ensures forall(k: nat, k < moves.length ==> \result[k] === crossesAt(moves[k], rows))
  const out: boolean[] = [];
  let k = 0;
  while (k < moves.length) {
    //@ invariant k <= moves.length && out.length === k
    //@ invariant forall(j: nat, j < k ==> out[j] === crossesAt(moves[j], rows))
    //@ decreases moves.length - k
    out.push(crossesRows(moves[k]!, rows));
    k = k + 1;
  }
  return out;
}

/** A tag's count, as "  2 of 5 done". */
export function tagCountText(tag: MapTag): string {
  return `  ${tag.done} of ${tag.total} done`;
}

/**
 * The column a tag on `row` at column `x` may run up to: the next tag right of it on its row, or the turn, looking
 * from tag `u` on with the nearest so far `best`: the spec of tagCounts' search.
 */
//@ pure
export function nextTagFrom(tags: MapTag[], rows: number[], xs: number[], row: number, x: number, u: number, best: number): number {
  //@ type u nat
  //@ decreases tags.length - u
  if (u >= tags.length) return best;
  if (numberAt(rows, tags[u]!.station, otherStation) === row && numberAt(xs, tags[u]!.station, 0) > x) return nextTagFrom(tags, rows, xs, row, x, u + 1, smaller(best, numberAt(xs, tags[u]!.station, 0)));
  return nextTagFrom(tags, rows, xs, row, x, u + 1, best);
}

/**
 * Whether each stage tag shows its count, by metro-rules.ts's tagShowsCount: only when neither style cut its mark and
 * name, and the count ends before the next tag on its row and before the turn.
 */
export function tagCounts(tags: MapTag[], rows: number[], xs: number[], uni: MapTexts, asc: MapTexts, turn: number): boolean[] {
  //@ type t nat
  //@ type u nat
  // A tag shows its count only when neither style cut it, and the count ends before the next tag on its row and the turn
  //@ ensures \result.length === tags.length
  //@ ensures forall(i: nat, i < \result.length && i < tags.length ==> \result[i] === (flagAt(uni.tagWhole, i) && flagAt(asc.tagWhole, i) && tagShowsCount(numberAt(xs, tags[i].station, 0), larger(textAt(uni.tags, i).length, textAt(asc.tags, i).length), tagCountText(tags[i]).length, nextTagFrom(tags, rows, xs, numberAt(rows, tags[i].station, noStation), numberAt(xs, tags[i].station, 0), 0, turn), turn)))
  const out: boolean[] = [];
  let t = 0;
  while (t < tags.length) {
    //@ invariant t <= tags.length && out.length === t
    //@ invariant forall(i: nat, i < out.length && i < tags.length ==> out[i] === (flagAt(uni.tagWhole, i) && flagAt(asc.tagWhole, i) && tagShowsCount(numberAt(xs, tags[i].station, 0), larger(textAt(uni.tags, i).length, textAt(asc.tags, i).length), tagCountText(tags[i]).length, nextTagFrom(tags, rows, xs, numberAt(rows, tags[i].station, noStation), numberAt(xs, tags[i].station, 0), 0, turn), turn)))
    //@ decreases tags.length - t
    const tag = tags[t]!;
    const x = numberOf(xs, tag.station, 0);
    const row = numberOf(rows, tag.station, noStation);
    let nextTag = turn;
    let u = 0;
    while (u < tags.length) {
      //@ invariant u <= tags.length
      //@ invariant nextTagFrom(tags, rows, xs, row, x, u, nextTag) === nextTagFrom(tags, rows, xs, row, x, 0, turn)
      //@ decreases tags.length - u
      const other = numberOf(xs, tags[u]!.station, 0);
      if (numberOf(rows, tags[u]!.station, otherStation) === row && other > x) nextTag = smaller(nextTag, other);
      u = u + 1;
    }
    const uniTag = textOf(uni.tags, t);
    const ascTag = textOf(asc.tags, t);
    const bare = larger(uniTag.length, ascTag.length);
    const count = `  ${tag.done} of ${tag.total} done`;
    const uniWhole = flagOf(uni.tagWhole, t);
    const ascWhole = flagOf(asc.tagWhole, t);
    out.push(uniWhole && ascWhole && tagShowsCount(x, bare, count.length, nextTag, turn));
    t = t + 1;
  }
  return out;
}

/** The layout's choice of stations a row, each choice's flag, and the layout chosen. */
export interface LayoutChoice {
  fits: boolean[];
  perRow: number;
  chosen: MapCandidate;
}

/**
 * The most stations a row whose layout ends before the width, tried from 8 down, never 7; one a row when none does,
 * or on a narrow map. A choice's flag is set when its layout was tried and fit.
 */
export function chooseLayout(stations: MapStation[], moves: MapMove[], tags: MapTag[], uni: MapTexts, asc: MapTexts, width: number, narrow: boolean): LayoutChoice {
  //@ type j nat
  // The flags pick the choice, and a choice of more than one station a row ends before the width
  //@ ensures \result.fits.length === 7
  //@ ensures \result.perRow === (narrow ? 1 : stationsPerRow(\result.fits))
  //@ ensures \result.perRow >= 1 && (narrow ==> \result.perRow === 1)
  //@ ensures (!narrow && \result.perRow > 1) ==> \result.chosen.turn + 1 <= width
  // The chosen layout is the snake with the choice's stations a row, its columns, and a turn past every label and tag
  //@ ensures \result.chosen.rows.length === stations.length && \result.chosen.slots.length === stations.length && \result.chosen.xs.length === stations.length
  //@ ensures stations.length > 0 ==> (\result.chosen.rows[0] === 0 && \result.chosen.slots[0] === 0)
  //@ ensures forall(i: nat, i + 1 < \result.chosen.rows.length && i + 1 < \result.chosen.slots.length ==> ((\result.chosen.rows[i + 1] === \result.chosen.rows[i] && \result.chosen.slots[i + 1] === \result.chosen.slots[i] + 1) || (\result.chosen.rows[i + 1] === \result.chosen.rows[i] + 1 && \result.chosen.slots[i + 1] === 0)))
  //@ ensures forall(i: nat, i < \result.chosen.slots.length ==> (\result.chosen.slots[i] >= 0 && \result.chosen.slots[i] < \result.perRow))
  //@ ensures forall(i: nat, i < \result.chosen.rows.length ==> \result.chosen.rows[i] >= 0)
  //@ ensures forall(i: nat, i + 1 < \result.chosen.rows.length && i + 1 < \result.chosen.slots.length ==> (\result.chosen.rows[i + 1] === \result.chosen.rows[i] + 1 ==> \result.chosen.slots[i] === \result.perRow - 1))
  //@ ensures forall(i: nat, i < \result.chosen.xs.length && i < \result.chosen.rows.length && i < \result.chosen.slots.length ==> \result.chosen.xs[i] === (narrow ? 0 : (\result.chosen.rows[i] % 2 === 1 ? 2 + 12 * (\result.perRow - 1 - \result.chosen.slots[i]) : 2 + 12 * \result.chosen.slots[i])))
  //@ ensures forall(i: nat, i < stations.length ==> (\result.chosen.xs[i] + larger(1, textAt(uni.labels, i).length) < \result.chosen.turn && \result.chosen.xs[i] + larger(1, textAt(asc.labels, i).length) < \result.chosen.turn))
  //@ ensures forall(t: nat, t < tags.length ==> (numberAt(\result.chosen.xs, tags[t].station, 0) + textAt(uni.tags, t).length < \result.chosen.turn && numberAt(\result.chosen.xs, tags[t].station, 0) + textAt(asc.tags, t).length < \result.chosen.turn))
  // Each fold and stub ends before the turn in both styles; a side track starts at its station, and so does every stub with one station a row
  //@ ensures \result.chosen.starts.length === moves.length
  //@ ensures forall(k: nat, k < moves.length && crossesAt(moves[k], \result.chosen.rows) ==> (numberAt(\result.chosen.starts, k, 0) + textAt(uni.moves, k).length < \result.chosen.turn && numberAt(\result.chosen.starts, k, 0) + textAt(asc.moves, k).length < \result.chosen.turn))
  //@ ensures forall(k: nat, k < moves.length && !crossesAt(moves[k], \result.chosen.rows) ==> \result.chosen.starts[k] === numberAt(\result.chosen.xs, moves[k].from, 0))
  //@ ensures forall(k: nat, k < moves.length && \result.perRow === 1 && numberAt(\result.chosen.xs, moves[k].from, 0) === (narrow ? 0 : 2) ==> \result.chosen.starts[k] === numberAt(\result.chosen.xs, moves[k].from, 0))
  //@ ensures forall(k: nat, k < moves.length ==> \result.chosen.starts[k] >= numberAt(\result.chosen.xs, moves[k].from, 0))
  const fits: boolean[] = [];
  let found = false;
  let picked = 1;
  let chosen: MapCandidate = { rows: [], slots: [], xs: [], starts: [], turn: 0 };
  let j = 0;
  while (j < 7) {
    //@ invariant j <= 7 && fits.length === j
    //@ invariant !found ==> picked === 1
    //@ invariant found ==> (!narrow && picked >= 2 && chosen.turn + 1 <= width)
    //@ invariant forall(k: nat, k < fits.length ==> (fits[k] <==> (found && perRowChoice(k) === picked)))
    //@ invariant found ==> exists(k: nat, k < fits.length && perRowChoice(k) === picked)
    //@ invariant found ==> (chosen.rows.length === stations.length && chosen.slots.length === stations.length && chosen.xs.length === stations.length)
    //@ invariant found ==> (stations.length > 0 && chosen.rows.length > 0 && chosen.slots.length > 0 ==> (chosen.rows[0] === 0 && chosen.slots[0] === 0))
    //@ invariant found ==> (forall(i: nat, i + 1 < chosen.rows.length && i + 1 < chosen.slots.length ==> ((chosen.rows[i + 1] === chosen.rows[i] && chosen.slots[i + 1] === chosen.slots[i] + 1) || (chosen.rows[i + 1] === chosen.rows[i] + 1 && chosen.slots[i + 1] === 0))))
    //@ invariant found ==> (forall(i: nat, i < chosen.slots.length ==> (chosen.slots[i] >= 0 && chosen.slots[i] < picked)))
    //@ invariant found ==> (forall(i: nat, i < chosen.rows.length ==> chosen.rows[i] >= 0))
    //@ invariant found ==> (forall(i: nat, i + 1 < chosen.rows.length && i + 1 < chosen.slots.length ==> (chosen.rows[i + 1] === chosen.rows[i] + 1 ==> chosen.slots[i] === picked - 1)))
    //@ invariant found ==> (forall(i: nat, i < chosen.xs.length && i < chosen.rows.length && i < chosen.slots.length ==> chosen.xs[i] === (narrow ? 0 : (chosen.rows[i] % 2 === 1 ? 2 + 12 * (picked - 1 - chosen.slots[i]) : 2 + 12 * chosen.slots[i]))))
    //@ invariant found ==> (forall(i: nat, i < stations.length && i < chosen.xs.length ==> (chosen.xs[i] + larger(1, textAt(uni.labels, i).length) < chosen.turn && chosen.xs[i] + larger(1, textAt(asc.labels, i).length) < chosen.turn)))
    //@ invariant found ==> (forall(t: nat, t < tags.length ==> (numberAt(chosen.xs, tags[t].station, 0) + textAt(uni.tags, t).length < chosen.turn && numberAt(chosen.xs, tags[t].station, 0) + textAt(asc.tags, t).length < chosen.turn)))
    //@ invariant found ==> chosen.starts.length === moves.length
    //@ invariant found ==> (forall(k: nat, k < moves.length && crossesAt(moves[k], chosen.rows) ==> (numberAt(chosen.starts, k, 0) + textAt(uni.moves, k).length < chosen.turn && numberAt(chosen.starts, k, 0) + textAt(asc.moves, k).length < chosen.turn)))
    //@ invariant found ==> (forall(k: nat, k < moves.length && k < chosen.starts.length && !crossesAt(moves[k], chosen.rows) ==> chosen.starts[k] === numberAt(chosen.xs, moves[k].from, 0)))
    //@ invariant found ==> (forall(k: nat, k < moves.length && k < chosen.starts.length ==> chosen.starts[k] >= numberAt(chosen.xs, moves[k].from, 0)))
    //@ decreases 7 - j
    const choice = perRowChoice(j);
    let fit = false;
    if (!narrow && !found && choice >= 2) {
      const candidate = layoutCandidate(stations, moves, tags, uni, asc, width, choice, narrow);
      if (fitsWidth(candidate.turn, width)) {
        fit = true;
        found = true;
        picked = choice;
        chosen = candidate;
      }
    }
    fits.push(fit);
    j = j + 1;
  }
  if (!found) chosen = layoutCandidate(stations, moves, tags, uni, asc, width, picked, narrow);
  const perRow = narrow ? 1 : stationsPerRow(fits);
  return { fits: fits, perRow: perRow, chosen: chosen };
}

/** The lines of a map from its top: each row's stage-tag line and station line, each move's line and the lines down. */
export interface MapLines {
  height: number;
  rowSize: number[];
  rowTagLine: number[];
  rowLine: number[];
  moveLine: number[];
  legX: number[];
  legFrom: number[];
  legTo: number[];
}

/**
 * Each row's lines from the map's top, `firsts` holding each row's first station: a blank line before each row after
 * the first, the row's stage-tag line, a line for each move back that leaves one of its stations, then the station
 * line, with the label and the notes under it.
 */
export function mapLines(stations: MapStation[], moves: MapMove[], tags: MapTag[], uni: MapTexts, firsts: number[], rows: number[], xs: number[]): MapLines {
  // Note: the moves come in their stations' order, each leaving a station of the map, and uni counts each station's notes.
  //@ requires forall(k: nat, k + 1 < moves.length ==> moves[k].from <= moves[k + 1].from)
  //@ requires forall(k: nat, k < moves.length ==> (moves[k].from >= 0 && moves[k].from < stations.length))
  //@ requires stations.length > 0 ==> firsts.length > 0
  //@ requires forall(i: nat, i < stations.length ==> rowAt(uni.notes, i).length === notesUnder(stations[i]))
  //@ ensures \result.height >= 0 && (firsts.length === 0 ==> \result.height === 0)
  //@ ensures \result.rowSize.length === firsts.length && \result.rowLine.length === firsts.length && \result.rowTagLine.length === firsts.length
  //@ ensures forall(q: nat, q < firsts.length ==> (\result.rowLine[q] >= 0 && \result.rowLine[q] + 2 <= \result.height))
  //@ ensures forall(q: nat, q < firsts.length ==> \result.rowSize[q] === (q + 1 < firsts.length ? firsts[q + 1] : stations.length) - firsts[q])
  //@ ensures \result.moveLine.length === moves.length
  //@ ensures forall(k: nat, k < moves.length ==> (\result.moveLine[k] >= 0 && \result.moveLine[k] < \result.height))
  //@ ensures forall(q: nat, forall(t: nat, q < firsts.length && t < stations.length && t >= firsts[q] && (q + 1 < firsts.length ==> t < firsts[q + 1]) ==> \result.rowLine[q] + 2 + notesUnder(stations[t]) <= \result.height))
  //@ type r nat
  //@ type moveAt nat
  //@ type leg nat
  const rowSize: number[] = [];
  const rowTagLine: number[] = [];
  const rowLine: number[] = [];
  const moveLine: number[] = [];
  const legX: number[] = [];
  const legFrom: number[] = [];
  const legTo: number[] = [];
  let y = 0;
  let r = 0;
  let moveAt = 0;
  while (r < firsts.length) {
    //@ invariant y >= 0 && r <= firsts.length
    //@ invariant rowSize.length === r && rowLine.length === r && rowTagLine.length === r
    //@ invariant moveAt <= moves.length && moveLine.length === moveAt
    //@ invariant forall(j: nat, j < moveLine.length ==> (moveLine[j] >= 0 && moveLine[j] < y))
    //@ invariant r >= 1 ==> (moveAt === moves.length || moves[moveAt].from >= (r < firsts.length ? firsts[r] : stations.length))
    //@ invariant forall(q: nat, q < rowLine.length ==> (rowLine[q] >= 0 && rowLine[q] + 2 <= y))
    //@ invariant forall(q: nat, q < rowSize.length ==> rowSize[q] === (q + 1 < firsts.length ? firsts[q + 1] : stations.length) - firsts[q])
    //@ invariant r === 0 ==> y === 0
    //@ invariant forall(q: nat, forall(t: nat, q < rowLine.length && t < stations.length && t >= firsts[q] && (q + 1 < firsts.length ==> t < firsts[q + 1]) ==> rowLine[q] + 2 + notesUnder(stations[t]) <= y))
    //@ decreases firsts.length - r
    const first = numberOf(firsts, r, 0);
    const next = r + 1 < firsts.length ? numberOf(firsts, r + 1, 0) : stations.length;
    rowSize.push(next - first);
    if (r > 0) y = y + 1;
    const hasTag = tagIn(tags, first, next);
    rowTagLine.push(hasTag ? y : noStation);
    if (hasTag) y = y + 1;
    const legsFromHere = legX.length;
    while (moveAt < moves.length && moves[moveAt]!.from < next) {
      //@ invariant y >= 0
      //@ invariant rowSize.length === r + 1 && rowLine.length === r && rowTagLine.length === r + 1
      //@ invariant moveAt <= moves.length && moveLine.length === moveAt
      //@ invariant forall(j: nat, j < moveLine.length ==> (moveLine[j] >= 0 && moveLine[j] < y))
      //@ invariant forall(q: nat, q < rowLine.length ==> (rowLine[q] >= 0 && rowLine[q] + 2 <= y))
      //@ invariant forall(q: nat, q < rowSize.length ==> rowSize[q] === (q + 1 < firsts.length ? firsts[q + 1] : stations.length) - firsts[q])
      //@ invariant forall(q: nat, forall(t: nat, q < rowLine.length && t < stations.length && t >= firsts[q] && (q + 1 < firsts.length ==> t < firsts[q + 1]) ==> rowLine[q] + 2 + notesUnder(stations[t]) <= y))
      //@ invariant r < firsts.length
      //@ decreases moves.length - moveAt
      const move = moves[moveAt]!;
      const x = numberOf(xs, move.from, 0);
      moveLine.push(y);
      if (move.fold) {
        y = y + 1;
      } else if (crossesRows(move, rows)) {
        legX.push(x);
        legFrom.push(y + 2);
        y = y + 2;
      } else {
        const other = numberOf(xs, move.to, 0);
        legX.push(smaller(x, other));
        legFrom.push(y + 2);
        legX.push(larger(x, other));
        legFrom.push(y + 2);
        y = y + 2;
      }
      moveAt = moveAt + 1;
    }
    let leg = legsFromHere;
    while (leg < legX.length) {
      //@ invariant rowSize.length === r + 1 && rowLine.length === r && rowTagLine.length === r + 1
      //@ invariant forall(q: nat, q < rowLine.length ==> (rowLine[q] >= 0 && rowLine[q] + 2 <= y))
      //@ invariant forall(q: nat, q < rowSize.length ==> rowSize[q] === (q + 1 < firsts.length ? firsts[q + 1] : stations.length) - firsts[q])
      //@ invariant moveAt <= moves.length && moveLine.length === moveAt
      //@ invariant forall(j: nat, j < moveLine.length ==> (moveLine[j] >= 0 && moveLine[j] < y))
      //@ invariant moveAt === moves.length || moves[moveAt].from >= next
      //@ invariant forall(q: nat, forall(t: nat, q < rowLine.length && t < stations.length && t >= firsts[q] && (q + 1 < firsts.length ==> t < firsts[q + 1]) ==> rowLine[q] + 2 + notesUnder(stations[t]) <= y))
      //@ invariant r < firsts.length
      //@ decreases legX.length - leg
      legTo.push(y);
      leg = leg + 1;
    }
    rowLine.push(y);
    let most = 0;
    let s = first;
    while (s < next) {
      //@ invariant most >= 0
      //@ invariant rowSize.length === r + 1 && rowLine.length === r + 1 && rowTagLine.length === r + 1
      //@ invariant moveAt <= moves.length && moveLine.length === moveAt
      //@ invariant forall(j: nat, j < moveLine.length ==> (moveLine[j] >= 0 && moveLine[j] < y))
      //@ invariant moveAt === moves.length || moves[moveAt].from >= next
      //@ invariant forall(q: nat, q < rowLine.length ==> (rowLine[q] >= 0 && rowLine[q] + 2 <= y + 2))
      //@ invariant forall(q: nat, q < rowSize.length ==> rowSize[q] === (q + 1 < firsts.length ? firsts[q + 1] : stations.length) - firsts[q])
      //@ invariant forall(q: nat, forall(t: nat, q < r && t < stations.length && t >= firsts[q] && (q + 1 < firsts.length ==> t < firsts[q + 1]) ==> rowLine[q] + 2 + notesUnder(stations[t]) <= y))
      //@ invariant rowLine[r] === y && s >= first
      //@ invariant forall(t: nat, t >= first && t < s && t < stations.length ==> notesUnder(stations[t]) <= most)
      //@ invariant r < firsts.length
      //@ decreases (next - s).toNat
      const notesHere = noteCount(uni, s);
      most = larger(most, notesHere);
      s = s + 1;
    }
    y = y + 2 + most;
    r = r + 1;
  }
  return { height: y, rowSize: rowSize, rowTagLine: rowTagLine, rowLine: rowLine, moveLine: moveLine, legX: legX, legFrom: legFrom, legTo: legTo };
}

/**
 * The metro map's layout: each station's place and each move's, from both styles' texts, so it never reads the style.
 * metro-rules.ts decides each number: how many stations a row holds, each column, each room, the turn and the starts.
 */
export function metroLayout(stations: MapStation[], moves: MapMove[], tags: MapTag[], width: number): MetroLayout {
  // Note: the moves come in their stations' order, as progressGroups lists them; each row takes the next of them.
  //@ requires forall(k: nat, k + 1 < moves.length ==> moves[k].from <= moves[k + 1].from)
  // Every move leaves a station of the map
  //@ requires forall(k: nat, k < moves.length ==> (moves[k].from >= 0 && moves[k].from < stations.length))
  //@ ensures \result.height >= 0
  // A map narrower than 5 columns puts one station on each row, at column 0
  //@ ensures \result.narrow <==> width < 5
  //@ ensures \result.narrow ==> \result.perRow === 1
  // Reading the rows in snake order visits the stations in milestone order, none dropped or repeated, and each station stands at its column on a row that runs its way
  //@ ensures \result.perRow >= 1 && \result.stationRow.length === stations.length && \result.stationSlot.length === stations.length && \result.stationX.length === stations.length
  //@ ensures stations.length > 0 ==> (\result.stationRow[0] === 0 && \result.stationSlot[0] === 0)
  //@ ensures forall(i: nat, i + 1 < \result.stationRow.length && i + 1 < \result.stationSlot.length ==> ((\result.stationRow[i + 1] === \result.stationRow[i] && \result.stationSlot[i + 1] === \result.stationSlot[i] + 1) || (\result.stationRow[i + 1] === \result.stationRow[i] + 1 && \result.stationSlot[i + 1] === 0)))
  //@ ensures forall(i: nat, i < \result.stationSlot.length ==> (\result.stationSlot[i] >= 0 && \result.stationSlot[i] < \result.perRow))
  //@ ensures forall(i: nat, i + 1 < \result.stationRow.length && i + 1 < \result.stationSlot.length ==> (\result.stationRow[i + 1] === \result.stationRow[i] + 1 ==> \result.stationSlot[i] === \result.perRow - 1))
  //@ ensures forall(i: nat, i < \result.stationX.length && i < \result.stationRow.length && i < \result.stationSlot.length ==> \result.stationX[i] === (\result.narrow ? 0 : (\result.stationRow[i] % 2 === 1 ? 2 + 12 * (\result.perRow - 1 - \result.stationSlot[i]) : 2 + 12 * \result.stationSlot[i])))
  // The largest choice that fits is tried first, 8, 6, 5, 4, 3, 2, never 7: the layout takes the choice its flags pick
  //@ ensures \result.fits.length === 7
  //@ ensures \result.perRow === (\result.narrow ? 1 : stationsPerRow(\result.fits))
  // With more than one station a row, the line turns before the width, past every station's label and every stage tag in both styles
  //@ ensures (!\result.narrow && \result.perRow > 1) ==> \result.turn + 1 <= width
  //@ ensures forall(i: nat, i < stations.length ==> (\result.stationX[i] + larger(1, cut(milestoneShortName(stations[i].milestone), labelRoom(width), false).length) < \result.turn && \result.stationX[i] + larger(1, cut(milestoneShortName(stations[i].milestone), labelRoom(width), true).length) < \result.turn))
  //@ ensures forall(t: nat, t < tags.length ==> (numberAt(\result.stationX, tags[t].station, 0) + tagText(tags[t], labelRoom(width), false).length < \result.turn && numberAt(\result.stationX, tags[t].station, 0) + tagText(tags[t], labelRoom(width), true).length < \result.turn))
  // Every station's column is inside the width
  //@ ensures width >= 1 ==> forall(i: nat, i < \result.stationX.length ==> (\result.stationX[i] >= 0 && \result.stationX[i] < width))
  // Each row has its line inside the map's height, and each station stands in its row's run of stations
  //@ ensures \result.rowLine.length === \result.rowStart.length && \result.rowSize.length === \result.rowStart.length
  //@ ensures forall(q: nat, q < \result.rowLine.length ==> (\result.rowLine[q] >= 0 && \result.rowLine[q] + 2 <= \result.height))
  //@ ensures forall(i: nat, i < stations.length ==> (numberAt(\result.stationRow, i, 0) >= 0 && numberAt(\result.stationRow, i, 0) < \result.rowStart.length && numberAt(\result.rowStart, numberAt(\result.stationRow, i, 0), 0) <= i && i < numberAt(\result.rowStart, numberAt(\result.stationRow, i, 0), 0) + numberAt(\result.rowSize, numberAt(\result.stationRow, i, 0), 0)))
  // A plan with no stations has no lines
  //@ ensures stations.length === 0 ==> \result.height === 0
  // Every station's notes stand on lines of the map
  //@ ensures forall(i: nat, i < stations.length ==> stationLine(\result, i) + 2 + notesUnder(stations[i]) <= \result.height)
  // Each move has its line inside the map and its start: a fold or stub ends before the turn in both styles, and starts at its station when it doesn't cross rows or the map has one station a row
  //@ ensures \result.moveLine.length === moves.length && \result.moveStart.length === moves.length && \result.moveCrosses.length === moves.length
  //@ ensures forall(k: nat, k < moves.length ==> (\result.moveLine[k] >= 0 && \result.moveLine[k] < \result.height && \result.moveCrosses[k] === crossesAt(moves[k], \result.stationRow)))
  //@ ensures forall(k: nat, k < moves.length && crossesAt(moves[k], \result.stationRow) ==> (numberAt(\result.moveStart, k, 0) + cut(moveTextFor(moves[k], moves[k].to >= 0 && moves[k].to < stations.length ? stations[moves[k].to].milestone : noStation, false), stubRoom(width), false).length < \result.turn && numberAt(\result.moveStart, k, 0) + cut(moveTextFor(moves[k], moves[k].to >= 0 && moves[k].to < stations.length ? stations[moves[k].to].milestone : noStation, true), stubRoom(width), true).length < \result.turn))
  //@ ensures forall(k: nat, k < moves.length && (!crossesAt(moves[k], \result.stationRow) || \result.perRow === 1) ==> \result.moveStart[k] === numberAt(\result.stationX, moves[k].from, 0))
  //@ ensures forall(k: nat, k < moves.length ==> \result.moveStart[k] >= numberAt(\result.stationX, moves[k].from, 0))
  const uni = mapTexts(stations, moves, tags, width, false);
  const asc = mapTexts(stations, moves, tags, width, true);
  const narrow = narrowMap(width);
  const pick = chooseLayout(stations, moves, tags, uni, asc, width, narrow);
  const fits = pick.fits;
  const perRow = pick.perRow;
  const chosen = pick.chosen;
  const rows = chosen.rows;
  const slots = chosen.slots;
  const xs = chosen.xs;
  const starts = chosen.starts;
  const turn = chosen.turn;
  const firsts = rowStarts(rows);
  const lines = mapLines(stations, moves, tags, uni, firsts, rows, xs);
  return {
    narrow: narrow, fits: fits, perRow: perRow, turn: turn, height: lines.height,
    stationRow: rows, stationSlot: slots, stationX: xs,
    rowStart: firsts, rowSize: lines.rowSize, rowTagLine: lines.rowTagLine, rowLine: lines.rowLine,
    moveLine: lines.moveLine, moveStart: starts, moveCrosses: crossings(moves, rows),
    tagCount: tagCounts(tags, rows, xs, uni, asc, turn), legX: lines.legX, legFrom: lines.legFrom, legTo: lines.legTo,
  };
}


/** A row's commands, and which of them is the selected move's text, or -1 for none. */
export interface RowDrawing {
  commands: MapCommand[];
  selected: number;
  lineStart: number;
}

/** A side track's label: a space, the move's symbol and when it moved, and a space. */
//@ pure
export function trackLabel(clock: string, ascii: boolean): string {
  //@ ensures \result === trackLabel(clock, ascii)
  return ascii ? " <-" + clock + " " : " " + glyph("jump", ascii) + clock + " ";
}

/** Whether move `k` is drawn as a stub or a fold, above its station alone, rather than as a side track between two stations. */
//@ pure
export function moveIsStub(layout: MetroLayout, move: MapMove, k: number): boolean {
  return flagAt(layout.moveCrosses, k) || numberAt(layout.stationSlot, move.from, 0) === numberAt(layout.stationSlot, move.to, 0);
}



/** The first station of the list from `k` on that is selected, or -1: the spec of firstSelected. */
//@ pure
export function selectedFrom(stations: MapStation[], k: number): number {
  //@ type k nat
  //@ decreases stations.length - k
  if (k >= stations.length) return noStation;
  if (stations[k]!.selected) return k;
  return selectedFrom(stations, k + 1);
}

/** The first move of the list from `k` on that is selected, or -1: the spec of firstSelectedMove. */
//@ pure
export function selectedMoveFrom(moves: MapMove[], k: number): number {
  //@ type k nat
  //@ decreases moves.length - k
  if (k >= moves.length) return noStation;
  if (moves[k]!.selected) return k;
  return selectedMoveFrom(moves, k + 1);
}

/** The first selected station, or -1: only one item of the map is drawn selected. */
export function firstSelected(stations: MapStation[]): number {
  //@ type k nat
  //@ ensures \result === selectedFrom(stations, 0)
  let found = noStation;
  let k = 0;
  while (k < stations.length && found < 0) {
    //@ invariant k <= stations.length
    //@ invariant found < 0 ==> (found === noStation && selectedFrom(stations, k) === selectedFrom(stations, 0))
    //@ invariant found >= 0 ==> found === selectedFrom(stations, 0)
    //@ decreases stations.length - k
    if (stations[k]!.selected) found = k;
    k = k + 1;
  }
  return found;
}

/** The first selected move, or -1. */
export function firstSelectedMove(moves: MapMove[]): number {
  //@ type k nat
  //@ ensures \result === selectedMoveFrom(moves, 0)
  let found = noStation;
  let k = 0;
  while (k < moves.length && found < 0) {
    //@ invariant k <= moves.length
    //@ invariant found < 0 ==> (found === noStation && selectedMoveFrom(moves, k) === selectedMoveFrom(moves, 0))
    //@ invariant found >= 0 ==> found === selectedMoveFrom(moves, 0)
    //@ decreases moves.length - k
    if (moves[k]!.selected) found = k;
    k = k + 1;
  }
  return found;
}

/** Command `c` of a list, looked for from `k` on, or an empty start past its ends: the spec metroDraw's contract reads. */
//@ pure
export function commandFrom(commands: MapCommand[], c: number, k: number): MapCommand {
  //@ type k nat
  //@ decreases commands.length - k
  if (k >= commands.length) return { kind: "start", x: 0, y: 0, text: "", tones: "", to: 0, track: false, selected: false };
  if (k === c) return commands[k]!;
  return commandFrom(commands, c, k + 1);
}

/** Command `c` of a list, or an empty start past its ends. */
//@ pure
export function commandAt(commands: MapCommand[], c: number): MapCommand {
  return commandFrom(commands, c, 0);
}

/** The text of command `c`, or "" past the list's ends: commandAt's text by a loop, which metro-map.ts runs. */
export function commandTextOf(commands: MapCommand[], c: number): string {
  //@ type k nat
  //@ ensures \result === commandAt(commands, c).text
  let found = "";
  let hit = false;
  let k = 0;
  while (k < commands.length && !hit) {
    //@ invariant k <= commands.length
    //@ invariant hit ==> found === commandAt(commands, c).text
    //@ invariant !hit ==> (found === "" && commandFrom(commands, c, k) === commandAt(commands, c))
    //@ decreases commands.length - k
    if (k === c) {
      found = commands[k]!.text;
      hit = true;
    }
    k = k + 1;
  }
  return found;
}

/** The commands with only command `selected` marked as the selected item's. */
export function markSelected(commands: MapCommand[], selected: number): MapCommand[] {
  //@ type c nat
  //@ ensures \result.length === commands.length
  //@ ensures forall(c: nat, c < \result.length && c < commands.length ==> (\result[c].kind === commands[c].kind && \result[c].x === commands[c].x && \result[c].y === commands[c].y && \result[c].text === commands[c].text && \result[c].tones === commands[c].tones && \result[c].to === commands[c].to && \result[c].track === commands[c].track && (\result[c].selected <==> c === selected)))
  const out: MapCommand[] = [];
  let c = 0;
  while (c < commands.length) {
    //@ invariant c <= commands.length && out.length === c
    //@ invariant forall(j: nat, j < out.length && j < commands.length ==> (out[j].kind === commands[j].kind && out[j].x === commands[j].x && out[j].y === commands[j].y && out[j].text === commands[j].text && out[j].tones === commands[j].tones && out[j].to === commands[j].to && out[j].track === commands[j].track && (out[j].selected <==> j === selected)))
    //@ decreases commands.length - c
    const command = commands[c]!;
    out.push({ kind: command.kind, x: command.x, y: command.y, text: command.text, tones: command.tones, to: command.to, track: command.track, selected: c === selected });
    c = c + 1;
  }
  return out;
}

/** Every command of the map, where its marks start, where its labels start, and which is the selected item's text. */
export interface MapDrawing {
  commands: MapCommand[];
  rowLineStart: number[];
  rowEnd: number[];
  labelStart: number;
  noteStart: number;
  markStart: number;
  selected: number;
}

/** A put of a line: a track, a turn or a line between stations, which a line down may cross. */
export function lineCommand(x: number, y: number, text: string, tone: string): MapCommand {
  //@ ensures \result.kind === "put" && \result.x === x && \result.y === y && \result.text === text && \result.track && !\result.selected
  //@ ensures \result.tones === repeated(tone, text.length)
  return { kind: "put", x: x, y: y, text: text, tones: repeatOf(tone, text.length), to: 0, track: true, selected: false };
}

/** A put of a text, which nothing may draw over. */
export function textCommand(x: number, y: number, text: string, tones: string): MapCommand {
  //@ ensures \result.kind === "put" && \result.x === x && \result.y === y && \result.text === text && \result.tones === tones && !\result.track && !\result.selected
  return { kind: "put", x: x, y: y, text: text, tones: tones, to: 0, track: false, selected: false };
}

/** The segment of line into a station: solid when the run reached it, else dotted; on a right-to-left row it starts with ◀. */
//@ pure
export function segmentText(reach: boolean, leftward: boolean, ascii: boolean): string {
  const along = reach ? glyph("solid", ascii) : glyph("dotted", ascii);
  return leftward ? glyph("back", ascii) + repeated(along, mapGap - 2) : repeated(along, mapGap - 1);
}

/** segmentText, which metro-map.ts runs. */
export function segmentOf(reach: boolean, leftward: boolean, ascii: boolean): string {
  //@ ensures \result === segmentText(reach, leftward, ascii)
  const along = reach ? glyph("solid", ascii) : glyph("dotted", ascii);
  return leftward ? glyph("back", ascii) + repeatOf(along, mapGap - 2) : repeatOf(along, mapGap - 1);
}

/** The line between row `r`'s stations, one segment a gap, each into the station after it. */
export function rowSegments(stations: MapStation[], layout: MetroLayout, r: number, ascii: boolean): MapCommand[] {
  //@ requires r >= 0
  //@ type slot nat
  // A row of n stations has n − 1 segments, each from one station's column to the next one's on the row's line
  //@ ensures \result.length === (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)
  //@ ensures forall(c: nat, c < \result.length ==> (\result[c].x === smaller(numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c, 0), numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c + 1, 0)) + 1 && \result[c].text === segmentText(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1), r % 2 === 1, ascii)))
  // The segment into a station is in the done tone exactly when the run reached it
  //@ ensures forall(c: nat, c < \result.length ==> (\result[c].kind === "put" && \result[c].track && !\result[c].selected && \result[c].y === numberAt(layout.rowLine, r, 0) && \result[c].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1) ? "d" : "m", \result[c].text.length)))
  const out: MapCommand[] = [];
  const first = numberOf(layout.rowStart, r, 0);
  const size = numberOf(layout.rowSize, r, 0);
  const line = numberOf(layout.rowLine, r, 0);
  const leftward = runsLeft(r);
  let slot = 0;
  while (slot + 1 < size) {
    //@ invariant out.length === slot && (size >= 1 ==> slot <= size - 1) && (size < 1 ==> slot === 0)
    //@ invariant forall(c: nat, c < out.length ==> (out[c].x === smaller(numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c, 0), numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c + 1, 0)) + 1 && out[c].text === segmentText(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1), r % 2 === 1, ascii)))
    //@ invariant forall(c: nat, c < out.length ==> (out[c].kind === "put" && out[c].track && !out[c].selected && out[c].y === numberAt(layout.rowLine, r, 0) && out[c].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1) ? "d" : "m", out[c].text.length)))
    //@ decreases (size - slot).toNat
    const station = first + slot;
    const markX = numberOf(layout.stationX, station, 0);
    const nextX = numberOf(layout.stationX, station + 1, 0);
    const reach = reached(stations, station + 1);
    out.push(lineCommand(smaller(markX, nextX) + 1, line, segmentOf(reach, leftward, ascii), reach ? "d" : "m"));
    slot = slot + 1;
  }
  return out;
}

/** The turn into row `r` from the row above, along the row's line and down the edge, into the row's first station; none on the first row or a narrow map. */
export function turnInto(stations: MapStation[], layout: MetroLayout, r: number, ascii: boolean): MapCommand[] {
  //@ requires r >= 0
  //@ ensures (r >= 1 && !layout.narrow) ==> (\result.length >= 1 && \result[0].y === numberAt(layout.rowLine, r, 0))
  // The turn is in the done tone exactly when the run reached the row's first station
  //@ ensures forall(c: nat, c < \result.length ==> (\result[c].kind === "put" && \result[c].track && !\result[c].selected && \result[c].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0)) ? "d" : "m", \result[c].text.length)))
  const out: MapCommand[] = [];
  if (r < 1 || layout.narrow) return out;
  const first = numberOf(layout.rowStart, r, 0);
  const line = numberOf(layout.rowLine, r, 0);
  const leftward = runsLeft(r);
  const solid = glyph("solid", ascii);
  const firstX = numberOf(layout.stationX, first, 0);
  const isSolid = reached(stations, first);
  const tone = isSolid ? "d" : "m";
  const along = isSolid ? solid : glyph("dotted", ascii);
  const down = isSolid ? glyph("up", ascii) : glyph("upDotted", ascii);
  const edge = turnAt(r - 1, layout.turn);
  if (edge === 0) out.push(lineCommand(0, line, glyph(isSolid ? "turnLeftBottom" : "turnLeftDottedBottom", ascii) + glyph("forth", ascii), tone));
  else out.push(lineCommand(firstX + 1, line, (leftward ? glyph("back", ascii) : along) + repeatOf(along, edge - firstX - 2) + glyph(isSolid ? "turnRightBottom" : "turnRightDottedBottom", ascii), tone));
  let between = numberOf(layout.rowLine, r - 1, 0) + 1;
  while (between < line) {
    //@ invariant out.length >= 1 && out[0].y === numberAt(layout.rowLine, r, 0)
    //@ invariant forall(c: nat, c < out.length ==> (out[c].kind === "put" && out[c].track && !out[c].selected && out[c].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0)) ? "d" : "m", out[c].text.length)))
    //@ decreases (line - between).toNat
    out.push(lineCommand(edge, between, down, tone));
    between = between + 1;
  }
  return out;
}

/** The turn out of row `r` to the row below, from its last station to the edge, into the next row's first station; none on the last row or a narrow map. */
export function turnOnward(stations: MapStation[], layout: MetroLayout, r: number, ascii: boolean): MapCommand[] {
  //@ requires r >= 0
  // The turn is in the done tone exactly when the run reached the next row's first station
  //@ ensures \result.length === ((r + 1 < layout.rowStart.length && !layout.narrow) ? 1 : 0)
  //@ ensures forall(c: nat, c < \result.length ==> (\result[c].kind === "put" && \result[c].track && !\result[c].selected && \result[c].y === numberAt(layout.rowLine, r, 0) && \result[c].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r + 1, 0)) ? "d" : "m", \result[c].text.length)))
  if (r + 1 >= layout.rowStart.length || layout.narrow) return [];
  const first = numberOf(layout.rowStart, r, 0);
  const size = numberOf(layout.rowSize, r, 0);
  const line = numberOf(layout.rowLine, r, 0);
  const solid = glyph("solid", ascii);
  const lastX = numberOf(layout.stationX, first + size - 1, 0);
  const nextFirst = numberOf(layout.rowStart, r + 1, 0);
  const reachNext = reached(stations, nextFirst);
  const nextTone = reachNext ? "d" : "m";
  const nextAlong = reachNext ? solid : glyph("dotted", ascii);
  const nextEdge = turnAt(r, layout.turn);
  if (nextEdge === 0) return [lineCommand(0, line, glyph(reachNext ? "turnLeftTop" : "turnLeftDottedTop", ascii) + repeatOf(nextAlong, lastX - 1), nextTone)];
  return [lineCommand(lastX + 1, line, repeatOf(nextAlong, nextEdge - lastX - 1) + glyph(reachNext ? "turnRightTop" : "turnRightDottedTop", ascii), nextTone)];
}

/**
 * The lines of row `r`: the line between its stations, the turn into it from the row above with the line down to it,
 * and the turn out of it to the row below. Each runs into one station and is drawn solid, in the done tone, exactly
 * when the run reached that station; otherwise dotted and muted.
 */
export function rowLines(stations: MapStation[], layout: MetroLayout, r: number, ascii: boolean): MapCommand[] {
  //@ requires r >= 0
  //@ type c nat
  // Each is a line, which a line down may cross, and none is selected
  //@ ensures forall(c: nat, c < \result.length ==> (\result[c].kind === "put" && \result[c].track && !\result[c].selected))
  // First the row's segments, each into the next station, solid and in the done tone exactly when the run reached it
  //@ ensures \result.length >= (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)
  //@ ensures forall(c: nat, c < (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0) && c < \result.length ==> (\result[c].y === numberAt(layout.rowLine, r, 0) && \result[c].x === smaller(numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c, 0), numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c + 1, 0)) + 1 && \result[c].text === segmentText(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1), r % 2 === 1, ascii) && \result[c].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1) ? "d" : "m", \result[c].text.length)))
  // Then the turn into the row from the row above, on the row's line, in the done tone exactly when the run reached the row's first station
  //@ ensures (r >= 1 && !layout.narrow) ==> (\result.length > (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0) && commandAt(\result, numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0).y === numberAt(layout.rowLine, r, 0) && commandAt(\result, numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0)) ? "d" : "m", commandAt(\result, numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0).text.length))
  // Last the turn out of the row to the row below, on the row's line, in the done tone exactly when the run reached the next row's first station
  //@ ensures (r + 1 < layout.rowStart.length && !layout.narrow) ==> (\result.length >= 1 && \result[\result.length - 1].y === numberAt(layout.rowLine, r, 0) && \result[\result.length - 1].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r + 1, 0)) ? "d" : "m", \result[\result.length - 1].text.length))
  const segments = rowSegments(stations, layout, r, ascii);
  const into = turnInto(stations, layout, r, ascii);
  const onward = turnOnward(stations, layout, r, ascii);
  return [...segments, ...into, ...onward];
}

/**
 * The commands that draw row `r`: its stage tags, its moves back (side tracks, stubs and folds) with their lines down,
 * the line between its stations and its turns. `selMove` is the selected move, -1 for none; the row says which of its
 * commands writes that move's text.
 */
export function rowCommands(stations: MapStation[], moves: MapMove[], tags: MapTag[], layout: MetroLayout, texts: MapTexts, r: number, ascii: boolean, selMove: number): RowDrawing {
  // Note: a side track's label has the gap between two stations less a column.
  //@ requires mapGap >= 1
  //@ requires r >= 0
  // Each move leaves a station and, unless it is a fold, goes back to one; the layout says which moves cross rows
  //@ requires forall(k: nat, k < moves.length ==> (moves[k].from >= 0 && moves[k].from < stations.length && (moves[k].fold || (moves[k].to >= 0 && moves[k].to < stations.length))))
  //@ requires forall(k: nat, k < moves.length ==> flagAt(layout.moveCrosses, k) === crossesAt(moves[k], layout.stationRow))
  // Each station stands at its column on its row, a slot of the row, one a row on a narrow map
  //@ requires layout.stationRow.length === stations.length
  //@ requires layout.narrow ==> layout.perRow === 1
  //@ requires forall(i: nat, i < stations.length ==> (numberAt(layout.stationSlot, i, 0) >= 0 && numberAt(layout.stationSlot, i, 0) < layout.perRow && numberAt(layout.stationX, i, 0) === (layout.narrow ? 0 : (numberAt(layout.stationRow, i, 0) % 2 === 1 ? 2 + 12 * (layout.perRow - 1 - numberAt(layout.stationSlot, i, 0)) : 2 + 12 * numberAt(layout.stationSlot, i, 0)))))
  //@ type t nat
  //@ type k nat
  //@ type leg nat
  //@ type c nat
  // The row's lines come last: its segments, the turn into it and the turn out of it
  //@ ensures \result.lineStart >= 0 && \result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0) <= \result.commands.length
  //@ ensures forall(c: nat, c < (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0) ==> (commandAt(\result.commands, \result.lineStart + c).kind === "put" && commandAt(\result.commands, \result.lineStart + c).track && commandAt(\result.commands, \result.lineStart + c).y === numberAt(layout.rowLine, r, 0) && commandAt(\result.commands, \result.lineStart + c).x === smaller(numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c, 0), numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c + 1, 0)) + 1 && commandAt(\result.commands, \result.lineStart + c).text === segmentText(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1), r % 2 === 1, ascii) && commandAt(\result.commands, \result.lineStart + c).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1) ? "d" : "m", commandAt(\result.commands, \result.lineStart + c).text.length)))
  //@ ensures (r >= 1 && !layout.narrow) ==> (\result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0) < \result.commands.length && commandAt(\result.commands, \result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).kind === "put" && commandAt(\result.commands, \result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).track && commandAt(\result.commands, \result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).y === numberAt(layout.rowLine, r, 0) && commandAt(\result.commands, \result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0)) ? "d" : "m", commandAt(\result.commands, \result.lineStart + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).text.length))
  //@ ensures (r + 1 < layout.rowStart.length && !layout.narrow) ==> (\result.commands.length >= 1 && \result.lineStart < \result.commands.length && \result.commands[\result.commands.length - 1].kind === "put" && \result.commands[\result.commands.length - 1].track && \result.commands[\result.commands.length - 1].y === numberAt(layout.rowLine, r, 0) && \result.commands[\result.commands.length - 1].tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r + 1, 0)) ? "d" : "m", \result.commands[\result.commands.length - 1].text.length))
  // The selected move's text is a text on the move's line
  //@ ensures \result.selected >= 0 ==> (\result.selected < \result.commands.length && selMove >= 0 && \result.commands[\result.selected].kind === "put" && !\result.commands[\result.selected].track && \result.commands[\result.selected].y === numberAt(layout.moveLine, selMove, 0))
  //@ ensures \result.selected < 0 ==> \result.selected === noStation
  // A row draws the selected move when the move leaves one of its stations
  //@ ensures (selMove >= 0 && selMove < moves.length && moves[selMove].from >= numberAt(layout.rowStart, r, 0) && moves[selMove].from < numberAt(layout.rowStart, r, 0) + numberAt(layout.rowSize, r, 0)) ==> \result.selected >= 0
  // The selected move's text is its words: a fold's or stub's text where the layout starts it, or a side track's label, whole, between its two stations
  //@ ensures (\result.selected >= 0 && \result.selected < \result.commands.length && selMove >= 0 && selMove < moves.length && moveIsStub(layout, moves[selMove], selMove)) ==> (\result.commands[\result.selected].text === textAt(texts.moves, selMove) && \result.commands[\result.selected].x === numberAt(layout.moveStart, selMove, numberAt(layout.stationX, moves[selMove].from, 0)))
  //@ ensures (\result.selected >= 0 && \result.selected < \result.commands.length && selMove >= 0 && selMove < moves.length && !moveIsStub(layout, moves[selMove], selMove)) ==> (\result.commands[\result.selected].text === cut(trackLabel(moves[selMove].clock, ascii), mapGap - 1, ascii) && \result.commands[\result.selected].x > smaller(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)) && \result.commands[\result.selected].x + \result.commands[\result.selected].text.length <= larger(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)))
  //@ ensures \result.selected >= 0 ==> selMove < moves.length
  const out: MapCommand[] = [];
  let sel = noStation;
  const first = numberOf(layout.rowStart, r, 0);
  const size = numberOf(layout.rowSize, r, 0);
  const line = numberOf(layout.rowLine, r, 0);
  const tagLine = numberOf(layout.rowTagLine, r, noStation);
  const solid = glyph("solid", ascii);
  if (tagLine >= 0) {
    let t = 0;
    while (t < tags.length) {
      //@ invariant t <= tags.length
      //@ decreases tags.length - t
      const tag = tags[t]!;
      if (tag.station >= first && tag.station < first + size) {
        const count = flagOf(layout.tagCount, t) ? tagCountText(tag) : "";
        out.push(textCommand(numberOf(layout.stationX, tag.station, 0), tagLine, textOf(texts.tags, t) + count, textOf(texts.tagTones, t) + repeatOf("m", count.length)));
      }
      t = t + 1;
    }
  }
  let k = 0;
  while (k < moves.length) {
    //@ invariant k <= moves.length
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && out[sel].kind === "put" && !out[sel].track && out[sel].y === numberAt(layout.moveLine, selMove, 0))
    //@ invariant sel < 0 ==> sel === noStation
    //@ invariant (selMove >= 0 && selMove < k && moves[selMove].from >= first && moves[selMove].from < first + size) ==> sel >= 0
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && selMove < moves.length && moveIsStub(layout, moves[selMove], selMove) ==> (out[sel].text === textAt(texts.moves, selMove) && out[sel].x === numberAt(layout.moveStart, selMove, numberAt(layout.stationX, moves[selMove].from, 0))))
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && selMove < moves.length && !moveIsStub(layout, moves[selMove], selMove) ==> (out[sel].text === cut(trackLabel(moves[selMove].clock, ascii), mapGap - 1, ascii) && out[sel].x > smaller(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)) && out[sel].x + out[sel].text.length <= larger(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0))))
    //@ invariant sel >= 0 ==> selMove < moves.length
    //@ decreases moves.length - k
    const move = moves[k]!;
    if (move.from >= first && move.from < first + size) {
      const x = numberOf(layout.stationX, move.from, 0);
      const start = numberOf(layout.moveStart, k, x);
      const y = numberOf(layout.moveLine, k, 0);
      const moveWords = textOf(texts.moves, k);
      const toX = numberOf(layout.stationX, move.to, 0);
      const fromSlot = numberOf(layout.stationSlot, move.from, 0);
      const toSlot = numberOf(layout.stationSlot, move.to, 0);
      const span = fromSlot > toSlot ? fromSlot - toSlot : toSlot - fromSlot;
      if (flagOf(layout.moveCrosses, k) || span < 1) {
        out.push({ kind: "start", x: start, y: y, text: "", tones: "", to: 0, track: false, selected: false });
        if (start > x) out.push(lineCommand(x, y, (move.fold ? solid : glyph("trackLeft", ascii)) + repeatOf(solid, start - x - 2), "d"));
        if (k === selMove) sel = out.length;
        out.push(textCommand(start, y, moveWords, repeatOf(move.fold ? "m" : "d", moveWords.length)));
        if (!move.fold) out.push(lineCommand(x, y + 1, glyph("up", ascii), "d"));
      } else {
        const a = smaller(x, toX);
        const b = larger(x, toX);
        //@ assert span >= 1
        const left = a + mapGap * trackLabelGap(span);
        const label = trackLabel(move.clock, ascii);
        const shown = trackLabelWidth(left, left + mapGap, label.length);
        //@ assert mapGap - 1 - shown >= 0
        const labelStart = trackLabelStart(left, mapGap - 1 - shown);
        const words = cut(label, shown, ascii);
        out.push(lineCommand(a, y, glyph("trackLeft", ascii) + repeatOf(solid, labelStart - a - 1), "d"));
        if (k === selMove) sel = out.length;
        out.push(textCommand(labelStart, y, words, repeatOf("d", words.length)));
        out.push(lineCommand(labelStart + shown, y, repeatOf(solid, b - labelStart - shown) + glyph("trackRight", ascii), "d"));
        out.push(lineCommand(toX, y + 1, glyph("down", ascii), "d"));
        out.push(lineCommand(x, y + 1, glyph("up", ascii), "d"));
      }
    }
    k = k + 1;
  }
  let leg = 0;
  while (leg < layout.legX.length) {
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && out[sel].kind === "put" && !out[sel].track && out[sel].y === numberAt(layout.moveLine, selMove, 0))
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && selMove < moves.length && moveIsStub(layout, moves[selMove], selMove) ==> (out[sel].text === textAt(texts.moves, selMove) && out[sel].x === numberAt(layout.moveStart, selMove, numberAt(layout.stationX, moves[selMove].from, 0))))
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && selMove < moves.length && !moveIsStub(layout, moves[selMove], selMove) ==> (out[sel].text === cut(trackLabel(moves[selMove].clock, ascii), mapGap - 1, ascii) && out[sel].x > smaller(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)) && out[sel].x + out[sel].text.length <= larger(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0))))
    //@ invariant sel >= 0 ==> selMove < moves.length
    //@ decreases layout.legX.length - leg
    if (numberOf(layout.legTo, leg, noStation) === line) out.push({ kind: "down", x: numberOf(layout.legX, leg, 0), y: numberOf(layout.legFrom, leg, 0), text: "", tones: "", to: line, track: false, selected: false });
    leg = leg + 1;
  }
  const lines = rowLines(stations, layout, r, ascii);
  const lineStart = out.length;
  let c = 0;
  while (c < lines.length) {
    //@ invariant c <= lines.length && out.length === lineStart + c
    //@ invariant forall(j: nat, j < c ==> commandAt(out, lineStart + j) === lines[j])
    //@ invariant sel >= 0 ==> (sel < lineStart && sel < out.length && selMove >= 0 && out[sel].kind === "put" && !out[sel].track && out[sel].y === numberAt(layout.moveLine, selMove, 0))
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && selMove < moves.length && moveIsStub(layout, moves[selMove], selMove) ==> (out[sel].text === textAt(texts.moves, selMove) && out[sel].x === numberAt(layout.moveStart, selMove, numberAt(layout.stationX, moves[selMove].from, 0))))
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && selMove < moves.length && !moveIsStub(layout, moves[selMove], selMove) ==> (out[sel].text === cut(trackLabel(moves[selMove].clock, ascii), mapGap - 1, ascii) && out[sel].x > smaller(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)) && out[sel].x + out[sel].text.length <= larger(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0))))
    //@ invariant sel >= 0 ==> selMove < moves.length
    //@ decreases lines.length - c
    out.push(lines[c]!);
    c = c + 1;
  }
  return { commands: out, selected: sel, lineStart: lineStart };
}

/** The line of station `i`'s row. */
//@ pure
export function stationLine(layout: MetroLayout, i: number): number {
  return numberAt(layout.rowLine, numberAt(layout.stationRow, i, 0), 0);
}

/** stationLine by loops, which metro-map.ts runs. */
export function lineOf(layout: MetroLayout, i: number): number {
  //@ ensures \result === stationLine(layout, i)
  return numberOf(layout.rowLine, numberOf(layout.stationRow, i, 0), 0);
}

/** The commands that draw each station's label, under its mark, in the checklist's tone for its status. */
export function labelCommands(stations: MapStation[], layout: MetroLayout, texts: MapTexts): MapCommand[] {
  //@ type i nat
  // Each station's label stands under its mark, in the checklist's tone for its status
  //@ ensures \result.length === stations.length
  //@ ensures forall(i: nat, i < \result.length && i < stations.length ==> (\result[i].kind === "put" && !\result[i].track && !\result[i].selected && \result[i].x === numberAt(layout.stationX, i, 0) && \result[i].y === stationLine(layout, i) + 1 && \result[i].text === textAt(texts.labels, i) && \result[i].tones === repeated(labelTone(stations[i].status), textAt(texts.labels, i).length)))
  const out: MapCommand[] = [];
  let i = 0;
  while (i < stations.length) {
    //@ invariant i <= stations.length && out.length === i
    //@ invariant forall(m: nat, m < out.length && m < stations.length ==> (out[m].kind === "put" && !out[m].track && !out[m].selected && out[m].x === numberAt(layout.stationX, m, 0) && out[m].y === stationLine(layout, m) + 1 && out[m].text === textAt(texts.labels, m) && out[m].tones === repeated(labelTone(stations[m].status), textAt(texts.labels, m).length)))
    //@ decreases stations.length - i
    const label = textOf(texts.labels, i);
    out.push(textCommand(numberOf(layout.stationX, i, 0), lineOf(layout, i) + 1, label, repeatOf(labelTone(stations[i]!.status), label.length)));
    i = i + 1;
  }
  return out;
}

/** The commands that draw each station's notes, one a line under its label: four for each station, the empty ones drawing nothing. */
export function noteCommands(stations: MapStation[], layout: MetroLayout, texts: MapTexts): MapCommand[] {
  //@ type i nat
  //@ type k nat
  // Note k of station i is command 4 × i + k: at the station's column, k + 2 lines under its row's line, in its tone
  //@ ensures \result.length === 4 * stations.length
  //@ ensures forall(i: nat, forall(k: nat, i < stations.length && k < 4 ==> (commandAt(\result, 4 * i + k).kind === "put" && !commandAt(\result, 4 * i + k).track && !commandAt(\result, 4 * i + k).selected && commandAt(\result, 4 * i + k).x === numberAt(layout.stationX, i, 0) && commandAt(\result, 4 * i + k).y === stationLine(layout, i) + 2 + k && commandAt(\result, 4 * i + k).text === textAt(rowAt(texts.notes, i), k) && commandAt(\result, 4 * i + k).tones === repeated(textAt(rowAt(texts.noteTones, i), k), textAt(rowAt(texts.notes, i), k).length))))
  const out: MapCommand[] = [];
  let i = 0;
  while (i < stations.length) {
    //@ invariant i <= stations.length && out.length === 4 * i
    //@ invariant forall(j: nat, forall(m: nat, j < i && m < 4 ==> (commandAt(out, 4 * j + m).kind === "put" && !commandAt(out, 4 * j + m).track && !commandAt(out, 4 * j + m).selected && commandAt(out, 4 * j + m).x === numberAt(layout.stationX, j, 0) && commandAt(out, 4 * j + m).y === stationLine(layout, j) + 2 + m && commandAt(out, 4 * j + m).text === textAt(rowAt(texts.notes, j), m) && commandAt(out, 4 * j + m).tones === repeated(textAt(rowAt(texts.noteTones, j), m), textAt(rowAt(texts.notes, j), m).length))))
    //@ decreases stations.length - i
    const x = numberOf(layout.stationX, i, 0);
    const line = lineOf(layout, i);
    const notes = rowOf(texts.notes, i);
    const tones = rowOf(texts.noteTones, i);
    let k = 0;
    while (k < 4) {
      //@ invariant k <= 4 && out.length === 4 * i + k
      //@ invariant forall(j: nat, forall(m: nat, j < i && m < 4 ==> (commandAt(out, 4 * j + m).kind === "put" && !commandAt(out, 4 * j + m).track && !commandAt(out, 4 * j + m).selected && commandAt(out, 4 * j + m).x === numberAt(layout.stationX, j, 0) && commandAt(out, 4 * j + m).y === stationLine(layout, j) + 2 + m && commandAt(out, 4 * j + m).text === textAt(rowAt(texts.notes, j), m) && commandAt(out, 4 * j + m).tones === repeated(textAt(rowAt(texts.noteTones, j), m), textAt(rowAt(texts.notes, j), m).length))))
      //@ invariant forall(m: nat, m < k ==> (commandAt(out, 4 * i + m).kind === "put" && !commandAt(out, 4 * i + m).track && !commandAt(out, 4 * i + m).selected && commandAt(out, 4 * i + m).x === numberAt(layout.stationX, i, 0) && commandAt(out, 4 * i + m).y === stationLine(layout, i) + 2 + m && commandAt(out, 4 * i + m).text === textAt(rowAt(texts.notes, i), m) && commandAt(out, 4 * i + m).tones === repeated(textAt(rowAt(texts.noteTones, i), m), textAt(rowAt(texts.notes, i), m).length)))
      //@ decreases 4 - k
      const note = textOf(notes, k);
      out.push(textCommand(x, line + 2 + k, note, repeatOf(textOf(tones, k), note.length)));
      k = k + 1;
    }
    i = i + 1;
  }
  return out;
}

/** The commands that draw each station's mark, at its column on its row's line, in its status's tone. */
export function markCommands(stations: MapStation[], layout: MetroLayout, ascii: boolean): MapCommand[] {
  //@ type i nat
  // Each milestone's station is drawn once, in milestone order: its mark at its column on its row's line, in its status's tone
  //@ ensures \result.length === stations.length
  //@ ensures forall(i: nat, i < \result.length && i < stations.length ==> (\result[i].kind === "put" && !\result[i].track && !\result[i].selected && \result[i].x === numberAt(layout.stationX, i, 0) && \result[i].y === stationLine(layout, i) && \result[i].text === stationMark(stations[i].status, ascii) && \result[i].tones === statusTone(stations[i].status)))
  const out: MapCommand[] = [];
  let i = 0;
  while (i < stations.length) {
    //@ invariant i <= stations.length && out.length === i
    //@ invariant forall(m: nat, m < out.length && m < stations.length ==> (out[m].kind === "put" && !out[m].track && !out[m].selected && out[m].x === numberAt(layout.stationX, m, 0) && out[m].y === stationLine(layout, m) && out[m].text === stationMark(stations[m].status, ascii) && out[m].tones === statusTone(stations[m].status)))
    //@ decreases stations.length - i
    const station = stations[i]!;
    out.push(textCommand(numberOf(layout.stationX, i, 0), lineOf(layout, i), stationMark(station.status, ascii), statusTone(station.status)));
    i = i + 1;
  }
  return out;
}

/**
 * Every command that draws the map in one style: each row's tags, moves, lines down, line between stations and turns,
 * then the labels and notes, then the marks. `selStation` and `selMove` are the selected station and move, -1 for
 * none; only one of them is drawn selected, the station first.
 */
export function metroDraw(stations: MapStation[], moves: MapMove[], tags: MapTag[], layout: MetroLayout, width: number, ascii: boolean, selStation: number, selMove: number): MapDrawing {
  // Note: a side track's label has the gap between two stations less a column.
  //@ requires mapGap >= 1
  // Each station stands in its row's run of stations
  //@ requires forall(i: nat, i < stations.length ==> (numberAt(layout.stationRow, i, 0) >= 0 && numberAt(layout.stationRow, i, 0) < layout.rowStart.length && numberAt(layout.rowStart, numberAt(layout.stationRow, i, 0), 0) <= i && i < numberAt(layout.rowStart, numberAt(layout.stationRow, i, 0), 0) + numberAt(layout.rowSize, numberAt(layout.stationRow, i, 0), 0)))
  // Each move leaves a station and, unless it is a fold, goes back to one; the layout says which moves cross rows
  //@ requires forall(k: nat, k < moves.length ==> (moves[k].from >= 0 && moves[k].from < stations.length && (moves[k].fold || (moves[k].to >= 0 && moves[k].to < stations.length))))
  //@ requires forall(k: nat, k < moves.length ==> flagAt(layout.moveCrosses, k) === crossesAt(moves[k], layout.stationRow))
  // Each station stands at its column on its row, a slot of the row, one a row on a narrow map
  //@ requires layout.stationRow.length === stations.length
  //@ requires layout.narrow ==> layout.perRow === 1
  //@ requires forall(i: nat, i < stations.length ==> (numberAt(layout.stationSlot, i, 0) >= 0 && numberAt(layout.stationSlot, i, 0) < layout.perRow && numberAt(layout.stationX, i, 0) === (layout.narrow ? 0 : (numberAt(layout.stationRow, i, 0) % 2 === 1 ? 2 + 12 * (layout.perRow - 1 - numberAt(layout.stationSlot, i, 0)) : 2 + 12 * numberAt(layout.stationSlot, i, 0)))))
  //@ type r nat
  // Each row's lines: its segments from rowLineStart on, each into the next station, solid and done exactly when the run reached it; then the turn into it; last, the turn out of it
  //@ ensures \result.rowLineStart.length === layout.rowStart.length && \result.rowEnd.length === layout.rowStart.length
  //@ ensures forall(r: nat, forall(c: nat, r < layout.rowStart.length && c < (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0) ==> (commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).kind === "put" && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).track && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).y === numberAt(layout.rowLine, r, 0) && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).x === smaller(numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c, 0), numberAt(layout.stationX, numberAt(layout.rowStart, r, 0) + c + 1, 0)) + 1 && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).text === segmentText(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1), r % 2 === 1, ascii) && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0) + c + 1) ? "d" : "m", commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).text.length))))
  //@ ensures forall(r: nat, r < layout.rowStart.length && r >= 1 && !layout.narrow ==> (commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).kind === "put" && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).track && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).y === numberAt(layout.rowLine, r, 0) && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r, 0)) ? "d" : "m", commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(layout.rowSize, r, 0) >= 1 ? numberAt(layout.rowSize, r, 0) - 1 : 0)).text.length)))
  //@ ensures forall(r: nat, r + 1 < layout.rowStart.length && !layout.narrow ==> (commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).kind === "put" && commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).track && commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).y === numberAt(layout.rowLine, r, 0) && commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, r + 1, 0)) ? "d" : "m", commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).text.length)))
  // The marks come last, one for each station in milestone order, each at its column on its row's line in its status's tone
  //@ ensures \result.markStart >= 0 && \result.markStart + stations.length === \result.commands.length
  //@ ensures forall(i: nat, i < stations.length ==> (commandAt(\result.commands, \result.markStart + i).kind === "put" && !commandAt(\result.commands, \result.markStart + i).track && commandAt(\result.commands, \result.markStart + i).x === numberAt(layout.stationX, i, 0) && commandAt(\result.commands, \result.markStart + i).y === stationLine(layout, i) && commandAt(\result.commands, \result.markStart + i).text === stationMark(stations[i].status, ascii) && commandAt(\result.commands, \result.markStart + i).tones === statusTone(stations[i].status)))
  // The labels stand under the marks, each its milestone's short name cut to its room
  //@ ensures \result.labelStart >= 0 && \result.labelStart + stations.length <= \result.markStart
  //@ ensures forall(i: nat, i < stations.length ==> (commandAt(\result.commands, \result.labelStart + i).kind === "put" && !commandAt(\result.commands, \result.labelStart + i).track && commandAt(\result.commands, \result.labelStart + i).x === numberAt(layout.stationX, i, 0) && commandAt(\result.commands, \result.labelStart + i).y === stationLine(layout, i) + 1 && commandAt(\result.commands, \result.labelStart + i).text === cut(milestoneShortName(stations[i].milestone), labelRoom(width), ascii)))
  // Under the labels, every note of every station, in order, one a line: note k of station i is command noteStart + 4 × i + k, in its tone, and the slots past a station's notes draw nothing
  //@ ensures \result.noteStart === \result.labelStart + stations.length && \result.markStart === \result.noteStart + 4 * stations.length
  //@ ensures forall(i: nat, forall(k: nat, i < stations.length && k < 4 ==> (commandAt(\result.commands, \result.noteStart + 4 * i + k).kind === "put" && !commandAt(\result.commands, \result.noteStart + 4 * i + k).track && !commandAt(\result.commands, \result.noteStart + 4 * i + k).selected && commandAt(\result.commands, \result.noteStart + 4 * i + k).x === numberAt(layout.stationX, i, 0) && commandAt(\result.commands, \result.noteStart + 4 * i + k).y === stationLine(layout, i) + 2 + k && commandAt(\result.commands, \result.noteStart + 4 * i + k).text === (k < notesUnder(stations[i]) ? noteShown(stations[i], k, labelRoom(width), ascii) : "") && commandAt(\result.commands, \result.noteStart + 4 * i + k).tones === repeated(noteTone(stations[i], k), commandAt(\result.commands, \result.noteStart + 4 * i + k).text.length))))
  // Exactly one command draws the selected item, or none when nothing is selected
  //@ ensures forall(c: nat, c < \result.commands.length ==> (\result.commands[c].selected <==> c === \result.selected))
  //@ ensures \result.selected < 0 ==> \result.selected === noStation
  //@ ensures \result.selected >= 0 ==> \result.selected < \result.commands.length
  //@ ensures \result.selected < \result.labelStart + stations.length
  //@ ensures (selStation >= 0 && selStation < stations.length) ==> \result.selected === \result.labelStart + selStation
  //@ ensures (!(selStation >= 0 && selStation < stations.length) && \result.selected >= 0 && \result.selected < \result.commands.length) ==> (selMove >= 0 && \result.commands[\result.selected].kind === "put" && !\result.commands[\result.selected].track && \result.commands[\result.selected].y === numberAt(layout.moveLine, selMove, 0))
  // A move picked from a station of the map is drawn selected, unless a station is
  //@ ensures (selMove >= 0 && selMove < moves.length && moves[selMove].from >= 0 && moves[selMove].from < stations.length) ==> \result.selected >= 0
  // The selected move's text is its words: a fold's or stub's text, cut to a stub's room, where the layout starts it, or a side track's label, whole, between its two stations
  //@ ensures (!(selStation >= 0 && selStation < stations.length) && \result.selected >= 0) ==> selMove < moves.length
  //@ ensures (!(selStation >= 0 && selStation < stations.length) && \result.selected >= 0 && \result.selected < \result.commands.length && selMove >= 0 && selMove < moves.length && moveIsStub(layout, moves[selMove], selMove)) ==> (\result.commands[\result.selected].text === cut(moveTextFor(moves[selMove], moves[selMove].to >= 0 && moves[selMove].to < stations.length ? stations[moves[selMove].to].milestone : noStation, ascii), stubRoom(width), ascii) && \result.commands[\result.selected].x === numberAt(layout.moveStart, selMove, numberAt(layout.stationX, moves[selMove].from, 0)))
  //@ ensures (!(selStation >= 0 && selStation < stations.length) && \result.selected >= 0 && \result.selected < \result.commands.length && selMove >= 0 && selMove < moves.length && !moveIsStub(layout, moves[selMove], selMove)) ==> (\result.commands[\result.selected].text === cut(trackLabel(moves[selMove].clock, ascii), mapGap - 1, ascii) && \result.commands[\result.selected].x > smaller(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)) && \result.commands[\result.selected].x + \result.commands[\result.selected].text.length <= larger(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)))
  const texts = mapTexts(stations, moves, tags, width, ascii);
  let out: MapCommand[] = [];
  const lineStarts: number[] = [];
  const rowEnds: number[] = [];
  let sel = noStation;
  let r = 0;
  while (r < layout.rowStart.length) {
    //@ invariant r <= layout.rowStart.length && lineStarts.length === r && rowEnds.length === r
    //@ invariant forall(q: nat, forall(c: nat, q < r && c < (numberAt(layout.rowSize, q, 0) >= 1 ? numberAt(layout.rowSize, q, 0) - 1 : 0) ==> (commandAt(out, numberAt(lineStarts, q, 0) + c).kind === "put" && commandAt(out, numberAt(lineStarts, q, 0) + c).track && commandAt(out, numberAt(lineStarts, q, 0) + c).y === numberAt(layout.rowLine, q, 0) && commandAt(out, numberAt(lineStarts, q, 0) + c).x === smaller(numberAt(layout.stationX, numberAt(layout.rowStart, q, 0) + c, 0), numberAt(layout.stationX, numberAt(layout.rowStart, q, 0) + c + 1, 0)) + 1 && commandAt(out, numberAt(lineStarts, q, 0) + c).text === segmentText(reachedAt(stations, numberAt(layout.rowStart, q, 0) + c + 1), q % 2 === 1, ascii) && commandAt(out, numberAt(lineStarts, q, 0) + c).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, q, 0) + c + 1) ? "d" : "m", commandAt(out, numberAt(lineStarts, q, 0) + c).text.length))))
    //@ invariant forall(q: nat, q < r && q >= 1 && !layout.narrow ==> (commandAt(out, numberAt(lineStarts, q, 0) + (numberAt(layout.rowSize, q, 0) >= 1 ? numberAt(layout.rowSize, q, 0) - 1 : 0)).kind === "put" && commandAt(out, numberAt(lineStarts, q, 0) + (numberAt(layout.rowSize, q, 0) >= 1 ? numberAt(layout.rowSize, q, 0) - 1 : 0)).track && commandAt(out, numberAt(lineStarts, q, 0) + (numberAt(layout.rowSize, q, 0) >= 1 ? numberAt(layout.rowSize, q, 0) - 1 : 0)).y === numberAt(layout.rowLine, q, 0) && commandAt(out, numberAt(lineStarts, q, 0) + (numberAt(layout.rowSize, q, 0) >= 1 ? numberAt(layout.rowSize, q, 0) - 1 : 0)).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, q, 0)) ? "d" : "m", commandAt(out, numberAt(lineStarts, q, 0) + (numberAt(layout.rowSize, q, 0) >= 1 ? numberAt(layout.rowSize, q, 0) - 1 : 0)).text.length)))
    //@ invariant forall(q: nat, q < r && q + 1 < layout.rowStart.length && !layout.narrow ==> (commandAt(out, numberAt(rowEnds, q, 0)).kind === "put" && commandAt(out, numberAt(rowEnds, q, 0)).track && commandAt(out, numberAt(rowEnds, q, 0)).y === numberAt(layout.rowLine, q, 0) && commandAt(out, numberAt(rowEnds, q, 0)).tones === repeated(reachedAt(stations, numberAt(layout.rowStart, q + 1, 0)) ? "d" : "m", commandAt(out, numberAt(rowEnds, q, 0)).text.length)))
    //@ invariant sel >= 0 ==> selMove < moves.length
    //@ invariant (sel >= 0 && sel < out.length && selMove >= 0 && selMove < moves.length && moveIsStub(layout, moves[selMove], selMove)) ==> (out[sel].text === textAt(texts.moves, selMove) && out[sel].x === numberAt(layout.moveStart, selMove, numberAt(layout.stationX, moves[selMove].from, 0)))
    //@ invariant (sel >= 0 && sel < out.length && selMove >= 0 && selMove < moves.length && !moveIsStub(layout, moves[selMove], selMove)) ==> (out[sel].text === cut(trackLabel(moves[selMove].clock, ascii), mapGap - 1, ascii) && out[sel].x > smaller(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)) && out[sel].x + out[sel].text.length <= larger(numberAt(layout.stationX, moves[selMove].from, 0), numberAt(layout.stationX, moves[selMove].to, 0)))
    //@ invariant sel >= 0 ==> (sel < out.length && selMove >= 0 && out[sel].kind === "put" && !out[sel].track && out[sel].y === numberAt(layout.moveLine, selMove, 0))
    //@ invariant sel < 0 ==> sel === noStation
    //@ invariant (sel < 0 && selMove >= 0 && selMove < moves.length && moves[selMove].from >= 0 && moves[selMove].from < stations.length) ==> r <= numberAt(layout.stationRow, moves[selMove].from, 0)
    //@ decreases layout.rowStart.length - r
    const row = rowCommands(stations, moves, tags, layout, texts, r, ascii, sel >= 0 ? noStation : selMove);
    if (row.selected >= 0) sel = out.length + row.selected;
    lineStarts.push(out.length + row.lineStart);
    rowEnds.push(row.commands.length >= 1 ? out.length + row.commands.length - 1 : out.length);
    out = [...out, ...row.commands];
    r = r + 1;
  }
  const labelStart = out.length;
  const labels = labelCommands(stations, layout, texts);
  const notes = noteCommands(stations, layout, texts);
  const marks = markCommands(stations, layout, ascii);
  if (selStation >= 0 && selStation < stations.length) sel = labelStart + selStation;
  const all = [...out, ...labels, ...notes, ...marks];
  return { commands: markSelected(all, sel), rowLineStart: lineStarts, rowEnd: rowEnds, labelStart: labelStart, noteStart: labelStart + labels.length, markStart: labelStart + labels.length + notes.length, selected: sel };
}

/** The drawn map: its cells, their tones and owners, whether parts overlap, the commands that drew it, which of them is the selected item's, and its layout. */
export interface MetroDrawing {
  cells: string[][];
  tones: string[][];
  owners: number[][];
  overlap: boolean;
  commands: MapCommand[];
  selected: number;
  layout: MetroLayout;
  rowLineStart: number[];
  rowEnd: number[];
  noteStart: number;
}

/** Where a text's first character that shows starts: 1 past a leading space, as a side track's label has, else 0. */
//@ pure
export function leadOf(text: string): number {
  return text.slice(0, 1) === " " ? 1 : 0;
}

/** A grid of cells, one character each, with each cell's tone code and the command that owns it. */
export interface MapGrid {
  cells: string[][];
  tones: string[][];
  owners: number[][];
  overlap: boolean;
  startX: number[];
  startY: number[];
}



/** Row `y` of a grid of owners, looked for from row `k` on, or none past its ends: the spec of ownersOf. */
//@ pure
export function ownersFrom(grid: number[][], y: number, k: number): number[] {
  //@ type k nat
  //@ decreases grid.length - k
  if (k >= grid.length) return [];
  if (k === y) return grid[k]!;
  return ownersFrom(grid, y, k + 1);
}

/** Row `y` of a grid of owners, or none past its ends. */
//@ pure
export function ownersAt(grid: number[][], y: number): number[] {
  return ownersFrom(grid, y, 0);
}

/** Cell `x` of a row, blank past its ends. */
//@ pure
export function blankAt(row: string[], x: number): string {
  return textAt(row, x) === "" ? " " : textAt(row, x);
}

/** Cell `x` of row `y`, blank past the grid. */
//@ pure
export function cellAt(grid: string[][], y: number, x: number): string {
  return blankAt(rowAt(grid, y), x);
}

/** The owner of cell `x` of row `y`: the command that drew it, or -1 for none. */
//@ pure
export function ownerAt(grid: number[][], y: number, x: number): number {
  return numberAt(ownersAt(grid, y), x, noStation);
}


/** ownersAt by a loop, which metro-map.ts runs. */
export function ownersOf(grid: number[][], y: number): number[] {
  //@ type k nat
  //@ ensures \result === ownersAt(grid, y)
  let found: number[] = [];
  let hit = false;
  let k = 0;
  while (k < grid.length && !hit) {
    //@ invariant k <= grid.length
    //@ invariant hit ==> found === ownersAt(grid, y)
    //@ invariant !hit ==> (found.length === 0 && ownersFrom(grid, y, k) === ownersAt(grid, y))
    //@ decreases grid.length - k
    if (k === y) {
      found = grid[k]!;
      hit = true;
    }
    k = k + 1;
  }
  return found;
}

/** A character a terminal would act on rather than show: a C0 or C1 control. */
//@ pure
export function isControl(ch: string): boolean {
  return ch < " " || (ch >= "\u007f" && ch <= "\u009f");
}

/** A character as a cell shows it: a control character as a space, so no text can move the cursor or change colour. */
//@ pure
export function plainCell(ch: string): string {
  //@ ensures \result === (isControl(ch) ? " " : ch)
  return ch < " " || (ch >= "\u007f" && ch <= "\u009f") ? " " : ch;
}

/** The tone a put paints its `k`th character in: the selected tone for the selected text, else its own, never the selected tone. */
//@ pure
export function paintCode(command: MapCommand, k: number): string {
  //@ ensures \result === (command.selected ? "S" : (command.tones.slice(k, k + 1) === "S" || command.tones.slice(k, k + 1) === "" ? " " : command.tones.slice(k, k + 1)))
  if (command.selected) return "S";
  const code = command.tones.slice(k, k + 1);
  return code === "S" || code === "" ? " " : code;
}

/** A row of a grid: its cells, their tones and owners, and whether a put drew over a cell another command owns. */
export interface GridRow {
  cells: string[];
  tones: string[];
  owners: number[];
  clash: boolean;
}

/**
 * Row `cells` with put `command` (command number `c`) written on it from its column. A space never covers a character.
 * A character on a cell another command owns is a clash, even the same character.
 */
export function putRow(cells: string[], tones: string[], owners: number[], command: MapCommand, c: number): GridRow {
  //@ requires cells.length === tones.length && cells.length === owners.length && command.x >= 0 && c >= 0
  //@ type m nat
  // Each character of the put stands in its cell with its tone and owner; every other cell is as it was
  //@ ensures \result.cells.length === \result.tones.length && \result.cells.length === \result.owners.length && \result.cells.length >= cells.length && \result.cells.length >= command.x + command.text.length
  //@ ensures forall(m: nat, m < \result.cells.length && (m < command.x || m >= command.x + command.text.length) ==> (\result.cells[m] === (m < cells.length ? cells[m] : " ") && \result.tones[m] === (m < tones.length ? tones[m] : " ") && \result.owners[m] === (m < owners.length ? owners[m] : noStation)))
  //@ ensures forall(m: nat, m < \result.cells.length && m >= command.x && m < command.x + command.text.length && plainCell(command.text.slice(m - command.x, m - command.x + 1)) !== " " ==> (\result.cells[m] === plainCell(command.text.slice(m - command.x, m - command.x + 1)) && \result.tones[m] === paintCode(command, m - command.x) && \result.owners[m] === c))
  //@ ensures forall(m: nat, m < \result.cells.length && m >= command.x && m < command.x + command.text.length && plainCell(command.text.slice(m - command.x, m - command.x + 1)) === " " ==> ((m < cells.length && cells[m] !== " ") ? (\result.cells[m] === cells[m] && \result.tones[m] === tones[m] && \result.owners[m] === owners[m]) : (\result.cells[m] === " " && \result.tones[m] === paintCode(command, m - command.x) && \result.owners[m] === (m < owners.length ? owners[m] : noStation))))
  //@ ensures forall(m: nat, m < owners.length && m >= command.x && m < command.x + command.text.length && plainCell(command.text.slice(m - command.x, m - command.x + 1)) !== " " && owners[m] >= 0 ==> \result.clash)
  const outCells: string[] = [];
  const outTones: string[] = [];
  const outOwners: number[] = [];
  let clash = false;
  const end = larger(cells.length, command.x + command.text.length);
  let m = 0;
  while (m < end) {
    //@ invariant m <= end && outCells.length === m && outTones.length === m && outOwners.length === m
    //@ invariant forall(j: nat, j < outCells.length && (j < command.x || j >= command.x + command.text.length) ==> (outCells[j] === (j < cells.length ? cells[j] : " ") && outTones[j] === (j < tones.length ? tones[j] : " ") && outOwners[j] === (j < owners.length ? owners[j] : noStation)))
    //@ invariant forall(j: nat, j < outCells.length && j >= command.x && j < command.x + command.text.length && plainCell(command.text.slice(j - command.x, j - command.x + 1)) !== " " ==> (outCells[j] === plainCell(command.text.slice(j - command.x, j - command.x + 1)) && outTones[j] === paintCode(command, j - command.x) && outOwners[j] === c))
    //@ invariant forall(j: nat, j < outCells.length && j >= command.x && j < command.x + command.text.length && plainCell(command.text.slice(j - command.x, j - command.x + 1)) === " " ==> ((j < cells.length && cells[j] !== " ") ? (outCells[j] === cells[j] && outTones[j] === tones[j] && outOwners[j] === owners[j]) : (outCells[j] === " " && outTones[j] === paintCode(command, j - command.x) && outOwners[j] === (j < owners.length ? owners[j] : noStation))))
    //@ invariant forall(j: nat, j < m && j < owners.length && j >= command.x && j < command.x + command.text.length && plainCell(command.text.slice(j - command.x, j - command.x + 1)) !== " " && owners[j] >= 0 ==> clash)
    //@ decreases (end - m).toNat
    const old = m < cells.length ? cells[m]! : " ";
    const oldTone = m < tones.length ? tones[m]! : " ";
    const oldOwner = m < owners.length ? owners[m]! : noStation;
    if (m >= command.x && m < command.x + command.text.length) {
      const ch = plainCell(command.text.slice(m - command.x, m - command.x + 1));
      if (ch !== " ") {
        if (oldOwner >= 0) clash = true;
        outCells.push(ch);
        outTones.push(paintCode(command, m - command.x));
        outOwners.push(c);
      } else if (old === " ") {
        outCells.push(" ");
        outTones.push(paintCode(command, m - command.x));
        outOwners.push(oldOwner);
      } else {
        outCells.push(old);
        outTones.push(oldTone);
        outOwners.push(oldOwner);
      }
    } else {
      outCells.push(old);
      outTones.push(oldTone);
      outOwners.push(oldOwner);
    }
    m = m + 1;
  }
  return { cells: outCells, tones: outTones, owners: outOwners, clash: clash };
}

/** `grid` with row `y` replaced by `row`. */
export function withRow(grid: string[][], y: number, row: string[]): string[][] {
  //@ type i nat
  //@ ensures \result.length === grid.length
  //@ ensures forall(i: nat, i < \result.length && i < grid.length ==> \result[i] === (i === y ? row : grid[i]))
  const out: string[][] = [];
  let i = 0;
  while (i < grid.length) {
    //@ invariant i <= grid.length && out.length === i
    //@ invariant forall(j: nat, j < out.length && j < grid.length ==> out[j] === (j === y ? row : grid[j]))
    //@ decreases grid.length - i
    out.push(i === y ? row : grid[i]!);
    i = i + 1;
  }
  return out;
}

/** `grid` of owners with row `y` replaced by `row`. */
export function withOwners(grid: number[][], y: number, row: number[]): number[][] {
  //@ type i nat
  //@ ensures \result.length === grid.length
  //@ ensures forall(i: nat, i < \result.length && i < grid.length ==> \result[i] === (i === y ? row : grid[i]))
  const out: number[][] = [];
  let i = 0;
  while (i < grid.length) {
    //@ invariant i <= grid.length && out.length === i
    //@ invariant forall(j: nat, j < out.length && j < grid.length ==> out[j] === (j === y ? row : grid[j]))
    //@ decreases grid.length - i
    out.push(i === y ? row : grid[i]!);
    i = i + 1;
  }
  return out;
}

/** Whether a text a line down may end at starts at column `x` of line `y`. */
export function startsAt(grid: MapGrid, x: number, y: number): boolean {
  //@ type i nat
  let found = false;
  let i = 0;
  while (i < grid.startX.length) {
    //@ decreases grid.startX.length - i
    if (numberOf(grid.startX, i, noStation) === x && numberOf(grid.startY, i, noStation) === y) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * What a line down does at a cell holding `ch`: 0 runs past it (a line already down), 1 draws over it (a blank cell or
 * a line it crosses), 2 stops (a text, or a cell it may not draw on).
 */
export function downAction(ch: string, free: boolean, ascii: boolean): number {
  // A line down draws only on cells it may draw on
  //@ ensures !free ==> \result === 2
  //@ ensures \result === 0 || \result === 1 || \result === 2
  if (!free) return 2;
  if (ch === glyph("up", ascii) || ch === glyph("down", ascii) || ch === glyph("cross", ascii) || ch === glyph("joinLeft", ascii) || ch === glyph("joinRight", ascii)) return 0;
  if (ch === " " || ch === glyph("solid", ascii) || ch === glyph("trackLeft", ascii) || ch === glyph("trackRight", ascii)) return 1;
  return 2;
}

/** The character a line down draws over `ch`: a line down on a blank cell, a cross or a join on a track. */
export function downGlyph(ch: string, ascii: boolean): string {
  // A line down draws one of its own glyphs
  //@ ensures \result === "|" || \result === "+" || \result === "┃" || \result === "╋" || \result === "┣" || \result === "┫"
  if (ascii) return ch === " " ? "|" : "+";
  if (ch === "━") return "╋";
  if (ch === "┏") return "┣";
  if (ch === "┓") return "┫";
  return "┃";
}

/**
 * The grid with down `command` (command number `c`) drawn: a line from line `y` down column `x` to line `to`. It runs
 * through blank cells and lines it may cross (a track's, or another line down's), crossing or joining them, and stops
 * at any other cell: a text a line down may end at, or else an overlap.
 */
export function canvasDown(grid: MapGrid, command: MapCommand, c: number, ascii: boolean, crossable: boolean[]): MapGrid {
  //@ requires grid.cells.length === grid.tones.length && grid.cells.length === grid.owners.length
  //@ requires forall(i: nat, i < grid.cells.length ==> (grid.cells[i].length === grid.tones[i].length && grid.cells[i].length === grid.owners[i].length))
  //@ requires c >= 0
  // Only cells a line down may draw on change: blank ones and those of lines it may cross; it paints them done
  //@ ensures \result.cells.length === grid.cells.length && \result.tones.length === grid.tones.length && \result.owners.length === grid.owners.length
  //@ ensures forall(i: nat, i < \result.cells.length ==> (\result.cells[i].length === \result.tones[i].length && \result.cells[i].length === \result.owners[i].length))
  //@ ensures forall(i: nat, forall(m: nat, (cellAt(\result.cells, i, m) !== cellAt(grid.cells, i, m) || cellAt(\result.tones, i, m) !== cellAt(grid.tones, i, m) || ownerAt(\result.owners, i, m) !== ownerAt(grid.owners, i, m)) ==> ((ownerAt(grid.owners, i, m) < 0 || flagAt(crossable, ownerAt(grid.owners, i, m))) && cellAt(\result.tones, i, m) !== "S" && !isControl(cellAt(\result.cells, i, m)))))
  //@ ensures grid.overlap ==> \result.overlap
  //@ ensures \result.startX === grid.startX && \result.startY === grid.startY
  let out = grid;
  let below = command.y;
  while (below < command.to) {
    //@ invariant out.cells.length === grid.cells.length && out.tones.length === grid.tones.length && out.owners.length === grid.owners.length
    //@ invariant forall(i: nat, i < out.cells.length ==> (out.cells[i].length === out.tones[i].length && out.cells[i].length === out.owners[i].length))
    //@ invariant forall(i: nat, forall(m: nat, (cellAt(out.cells, i, m) !== cellAt(grid.cells, i, m) || cellAt(out.tones, i, m) !== cellAt(grid.tones, i, m) || ownerAt(out.owners, i, m) !== ownerAt(grid.owners, i, m)) ==> (i < below && (ownerAt(grid.owners, i, m) < 0 || flagAt(crossable, ownerAt(grid.owners, i, m))) && cellAt(out.tones, i, m) !== "S" && !isControl(cellAt(out.cells, i, m)))))
    //@ invariant grid.overlap ==> out.overlap
    //@ invariant out.startX === grid.startX && out.startY === grid.startY
    //@ decreases (command.to - below).toNat
    const cells = rowOf(out.cells, below);
    const tones = rowOf(out.tones, below);
    const owners = ownersOf(out.owners, below);
    const found = textOf(cells, command.x);
    const ch = found === "" ? " " : found;
    const owner = numberOf(owners, command.x, noStation);
    const crossOwner = flagOf(crossable, owner);
    const free = owner < 0 || crossOwner;
    const action = downAction(ch, free, ascii);
    if (action === 0) {
      below = below + 1;
    } else {
      if (action === 2) {
        if (!startsAt(out, command.x, below)) out = { cells: out.cells, tones: out.tones, owners: out.owners, overlap: true, startX: out.startX, startY: out.startY };
        below = command.to;
      } else {
        if (below >= 0 && below < out.cells.length && command.x >= 0) {
          const line: MapCommand = { kind: "put", x: command.x, y: below, text: downGlyph(ch, ascii), tones: "d", to: 0, track: true, selected: false };
          const row = putRow(cells, tones, owners, line, c);
          out = { cells: withRow(out.cells, below, row.cells), tones: withRow(out.tones, below, row.tones), owners: withOwners(out.owners, below, row.owners), overlap: out.overlap, startX: out.startX, startY: out.startY };
        }
        below = below + 1;
      }
    }
  }
  return out;
}

/**
 * How much of a row a line shows up to column `end`: up to its last cell that isn't blank, a blank being a space in no
 * selected tone.
 */
export function drawnLength(cells: string[], tones: string[], end: number): number {
  //@ type m nat
  //@ ensures \result >= 0 && \result <= cells.length && (end >= 0 ==> \result <= end)
  //@ ensures forall(m: nat, m < end && m < cells.length && m < tones.length && !(cells[m] === " " && tones[m] !== "S") ==> m < \result)
  let last = 0;
  let m = 0;
  while (m < end && m < cells.length) {
    //@ invariant m <= cells.length && (end >= 0 ==> m <= end) && last >= 0 && last <= m
    //@ invariant forall(j: nat, j < m && j < tones.length && !(cells[j] === " " && tones[j] !== "S") ==> j < last)
    //@ decreases cells.length - m
    if (!(cells[m]! === " " && m < tones.length && tones[m]! !== "S")) last = m + 1;
    m = m + 1;
  }
  return last;
}

/** The first `count` cells of a row, each as cellAt reads it: an empty one as a blank. */
export function shownCells(row: string[], count: number): string[] {
  //@ type m nat
  //@ ensures \result.length === (count < 0 ? 0 : (count < row.length ? count : row.length))
  //@ ensures forall(m: nat, m < \result.length ==> \result[m] === blankAt(row, m))
  const out: string[] = [];
  let m = 0;
  while (m < count && m < row.length) {
    //@ invariant m <= row.length && out.length === m && (m === 0 || m <= count)
    //@ invariant forall(j: nat, j < out.length ==> out[j] === blankAt(row, j))
    //@ decreases row.length - m
    out.push(row[m]! === "" ? " " : row[m]!);
    m = m + 1;
  }
  return out;
}

/** The first `count` owners of a row. */
export function ownersPrefix(owners: number[], count: number): number[] {
  //@ type m nat
  //@ ensures \result.length === (count < 0 ? 0 : (count < owners.length ? count : owners.length))
  //@ ensures forall(m: nat, m < \result.length && m < owners.length ==> \result[m] === owners[m])
  const out: number[] = [];
  let m = 0;
  while (m < count && m < owners.length) {
    //@ invariant m <= owners.length && out.length === m && (m === 0 || m <= count)
    //@ invariant forall(j: nat, j < out.length && j < owners.length ==> out[j] === owners[j])
    //@ decreases owners.length - m
    out.push(owners[m]!);
    m = m + 1;
  }
  return out;
}

/** Whether each command is a line another line down may cross: a down, or a put of a track. */
export function crossableOf(commands: MapCommand[]): boolean[] {
  //@ type c nat
  //@ ensures \result.length === commands.length
  //@ ensures forall(c: nat, c < \result.length && c < commands.length ==> \result[c] === (commands[c].kind === "down" || commands[c].track))
  const out: boolean[] = [];
  let c = 0;
  while (c < commands.length) {
    //@ invariant c <= commands.length && out.length === c
    //@ invariant forall(j: nat, j < out.length && j < commands.length ==> out[j] === (commands[j].kind === "down" || commands[j].track))
    //@ decreases commands.length - c
    out.push(commands[c]!.kind === "down" || commands[c]!.track);
    c = c + 1;
  }
  return out;
}

/** The composed map: its cells, their tones and owners, each row at most the width, and whether any parts overlap. */
export interface MapCells {
  cells: string[][];
  tones: string[][];
  owners: number[][];
  overlap: boolean;
}

/**
 * The commands carried out on a grid of `height` lines, each line then cut to `width` columns. Each put's characters
 * take their cells unless another command owns one; a line down runs as canvasDown says. `selected` is the one command
 * drawn in the selected tone, -1 for none.
 */
export function metroCompose(commands: MapCommand[], height: number, width: number, ascii: boolean, selected: number): MapCells {
  //@ requires height >= 0
  //@ requires forall(c: nat, c < commands.length && commands[c].selected ==> c === selected)
  //@ type c nat
  //@ type y nat
  // No row is wider than the width, and the map has its layout's height
  //@ ensures \result.cells.length === height && \result.tones.length === height && \result.owners.length === height
  //@ ensures forall(y: nat, y < \result.cells.length ==> (\result.cells[y].length <= (width > 0 ? width : 0) && \result.tones[y].length === \result.cells[y].length && \result.owners[y].length === \result.cells[y].length))
  // Unless parts overlap, every character a text writes stands in its cell, in its tone, owned by that text alone
  //@ ensures !\result.overlap ==> forall(c: nat, c < commands.length && commands[c].kind === "put" && !commands[c].track && commands[c].y >= 0 && commands[c].y < height && commands[c].x >= 0 ==> forall(k: nat, k < commands[c].text.length && plainCell(commands[c].text.slice(k, k + 1)) !== " " && commands[c].x + k < width ==> (cellAt(\result.cells, commands[c].y, commands[c].x + k) === plainCell(commands[c].text.slice(k, k + 1)) && cellAt(\result.tones, commands[c].y, commands[c].x + k) === paintCode(commands[c], k) && ownerAt(\result.owners, commands[c].y, commands[c].x + k) === c)))
  // Only the selected command is drawn in the selected tone
  //@ ensures forall(y: nat, forall(x: nat, y < \result.tones.length && x < \result.tones[y].length && \result.tones[y][x] === "S" ==> (selected >= 0 && selected < commands.length && commands[selected].y === y && commands[selected].x <= x && x < commands[selected].x + commands[selected].text.length)))
  // No cell holds a control character
  //@ ensures forall(y: nat, forall(x: nat, y < \result.cells.length && x < \result.cells[y].length ==> !isControl(\result.cells[y][x])))
  const crossable = crossableOf(commands);
  const blankCells: string[][] = [];
  const blankOwners: number[][] = [];
  let made = 0;
  while (made < height) {
    //@ invariant made <= height && blankCells.length === made && blankOwners.length === made
    //@ invariant forall(i: nat, i < blankCells.length ==> blankCells[i].length === 0)
    //@ invariant forall(i: nat, i < blankOwners.length ==> blankOwners[i].length === 0)
    //@ decreases (height - made).toNat
    blankCells.push([]);
    blankOwners.push([]);
    made = made + 1;
  }
  let grid: MapGrid = { cells: blankCells, tones: blankCells, owners: blankOwners, overlap: false, startX: [], startY: [] };
  let c = 0;
  while (c < commands.length) {
    //@ invariant c <= commands.length
    //@ invariant grid.cells.length === height && grid.tones.length === height && grid.owners.length === height
    //@ invariant forall(i: nat, i < grid.cells.length ==> (grid.cells[i].length === grid.tones[i].length && grid.cells[i].length === grid.owners[i].length))
    //@ invariant !grid.overlap ==> forall(d: nat, d < c && d < commands.length && commands[d].kind === "put" && !commands[d].track && commands[d].y >= 0 && commands[d].y < height && commands[d].x >= 0 ==> forall(k: nat, k < commands[d].text.length && plainCell(commands[d].text.slice(k, k + 1)) !== " " ==> (cellAt(grid.cells, commands[d].y, commands[d].x + k) === plainCell(commands[d].text.slice(k, k + 1)) && cellAt(grid.tones, commands[d].y, commands[d].x + k) === paintCode(commands[d], k) && ownerAt(grid.owners, commands[d].y, commands[d].x + k) === d)))
    //@ invariant forall(i: nat, forall(m: nat, cellAt(grid.tones, i, m) === "S" ==> (selected >= 0 && selected < commands.length && commands[selected].y === i && commands[selected].x <= m && m < commands[selected].x + commands[selected].text.length)))
    //@ invariant forall(i: nat, forall(m: nat, !isControl(cellAt(grid.cells, i, m))))
    //@ decreases commands.length - c
    const command = commands[c]!;
    if (command.kind === "put") {
      if (command.y >= 0 && command.y < height && command.x >= 0 && command.text.length > 0) {
        const row = putRow(rowOf(grid.cells, command.y), rowOf(grid.tones, command.y), ownersOf(grid.owners, command.y), command, c);
        grid = { cells: withRow(grid.cells, command.y, row.cells), tones: withRow(grid.tones, command.y, row.tones), owners: withOwners(grid.owners, command.y, row.owners), overlap: grid.overlap || row.clash, startX: grid.startX, startY: grid.startY };
      }
    } else if (command.kind === "start") {
      grid = { cells: grid.cells, tones: grid.tones, owners: grid.owners, overlap: grid.overlap, startX: [...grid.startX, command.x], startY: [...grid.startY, command.y] };
    } else {
      grid = canvasDown(grid, command, c, ascii, crossable);
    }
    c = c + 1;
  }
  const cells: string[][] = [];
  const tones: string[][] = [];
  const owners: number[][] = [];
  let y = 0;
  while (y < grid.cells.length) {
    //@ invariant y <= grid.cells.length && cells.length === y && tones.length === y && owners.length === y
    //@ invariant forall(j: nat, j < cells.length ==> (cells[j].length <= (width > 0 ? width : 0) && tones[j].length === cells[j].length && owners[j].length === cells[j].length))
    //@ invariant forall(j: nat, forall(m: nat, j < cells.length && m < cells[j].length ==> (cells[j][m] === cellAt(grid.cells, j, m) && tones[j][m] === cellAt(grid.tones, j, m) && owners[j][m] === ownerAt(grid.owners, j, m))))
    //@ invariant forall(j: nat, forall(m: nat, j < cells.length && m < width && cellAt(grid.cells, j, m) !== " " ==> m < cells[j].length))
    //@ decreases grid.cells.length - y
    const rowCells = rowOf(grid.cells, y);
    const rowTones = rowOf(grid.tones, y);
    const natural = drawnLength(rowCells, rowTones, rowCells.length);
    const shown = drawnLength(rowCells, rowTones, shownWidth(natural, width));
    cells.push(shownCells(rowCells, shown));
    tones.push(shownCells(rowTones, shown));
    owners.push(ownersPrefix(ownersOf(grid.owners, y), shown));
    y = y + 1;
  }
  return { cells: cells, tones: tones, owners: owners, overlap: grid.overlap };
}


/**
 * The metro map: laid out once from both styles' texts, drawn in `ascii`'s symbols, each row at most `width` columns.
 * Only one item is drawn selected: the first selected station, else the first selected move.
 */
export function metroMap(stations: MapStation[], moves: MapMove[], tags: MapTag[], width: number, ascii: boolean): MetroDrawing {
  // Note: a side track's label has the gap between two stations less a column.
  //@ requires mapGap >= 1
  // Note: the moves come in their stations' order, as progressGroups lists them.
  //@ requires forall(k: nat, k + 1 < moves.length ==> moves[k].from <= moves[k + 1].from)
  // Every move leaves a station of the map
  //@ requires forall(k: nat, k < moves.length ==> (moves[k].from >= 0 && moves[k].from < stations.length))
  // Every move that isn't a fold goes back to a station of the map, and every station is one of the eight milestones
  //@ requires forall(k: nat, k < moves.length ==> (moves[k].fold || (moves[k].to >= 0 && moves[k].to < stations.length)))
  //@ requires forall(i: nat, i < stations.length ==> (stations[i].milestone >= 0 && stations[i].milestone < 8))
  // No row is wider than the width, and a plan with no stations draws nothing
  //@ ensures \result.cells.length === \result.tones.length && \result.cells.length === \result.owners.length
  //@ ensures forall(y: nat, y < \result.cells.length ==> (\result.cells[y].length <= (width > 0 ? width : 0) && \result.tones[y].length === \result.cells[y].length && \result.owners[y].length === \result.cells[y].length))
  //@ ensures stations.length === 0 ==> \result.cells.length === 0
  // Each station's mark stands at its column on its row's line, in its status's tone, wherever the map shows that cell and nothing overlaps
  // Each station's line is inside the map, and its column inside the width
  //@ ensures forall(i: nat, i < stations.length ==> (stationLine(\result.layout, i) >= 0 && stationLine(\result.layout, i) + 1 < \result.cells.length))
  //@ ensures width >= 1 ==> forall(i: nat, i < stations.length ==> (numberAt(\result.layout.stationX, i, 0) >= 0 && numberAt(\result.layout.stationX, i, 0) < width))
  // Unless parts overlap, every station is drawn once: its mark stands at its row's line and its column, in its status's tone, owned by its own mark command
  //@ ensures !\result.overlap ==> forall(i: nat, i < stations.length && width >= 1 ==> (cellAt(\result.cells, stationLine(\result.layout, i), numberAt(\result.layout.stationX, i, 0)) === stationMark(stations[i].status, ascii) && cellAt(\result.tones, stationLine(\result.layout, i), numberAt(\result.layout.stationX, i, 0)) === statusTone(stations[i].status) && ownerAt(\result.owners, stationLine(\result.layout, i), numberAt(\result.layout.stationX, i, 0)) === \result.commands.length - stations.length + i))
  // Unless parts overlap, every character a text writes stands in its cell, in its tone, owned by that text alone
  //@ ensures !\result.overlap ==> forall(c: nat, c < \result.commands.length && \result.commands[c].kind === "put" && !\result.commands[c].track && \result.commands[c].y >= 0 && \result.commands[c].y < \result.cells.length && \result.commands[c].x >= 0 ==> forall(k: nat, k < \result.commands[c].text.length && plainCell(\result.commands[c].text.slice(k, k + 1)) !== " " && \result.commands[c].x + k < width ==> (cellAt(\result.cells, \result.commands[c].y, \result.commands[c].x + k) === plainCell(\result.commands[c].text.slice(k, k + 1)) && cellAt(\result.tones, \result.commands[c].y, \result.commands[c].x + k) === paintCode(\result.commands[c], k) && ownerAt(\result.owners, \result.commands[c].y, \result.commands[c].x + k) === c)))
  // One command at most draws the selected item, and only its cells are in the selected tone
  //@ ensures forall(c: nat, c < \result.commands.length ==> (\result.commands[c].selected <==> c === \result.selected))
  //@ ensures forall(y: nat, forall(x: nat, y < \result.tones.length && x < \result.tones[y].length && \result.tones[y][x] === "S" ==> (\result.selected >= 0 && \result.selected < \result.commands.length && \result.commands[\result.selected].y === y && \result.commands[\result.selected].x <= x && x < \result.commands[\result.selected].x + \result.commands[\result.selected].text.length)))
  // The selected item is the first selected station's label, else the first selected move's text on its line
  //@ ensures (selectedFrom(stations, 0) >= 0 && selectedFrom(stations, 0) < stations.length) ==> (\result.selected >= 0 && \result.selected < \result.commands.length && \result.commands[\result.selected].kind === "put" && \result.commands[\result.selected].x === numberAt(\result.layout.stationX, selectedFrom(stations, 0), 0) && \result.commands[\result.selected].y === stationLine(\result.layout, selectedFrom(stations, 0)) + 1 && \result.commands[\result.selected].text === cut(milestoneShortName(stations[selectedFrom(stations, 0)].milestone), labelRoom(width), ascii))
  //@ ensures (selectedFrom(stations, 0) < 0 && \result.selected >= 0 && \result.selected < \result.commands.length) ==> (selectedMoveFrom(moves, 0) >= 0 && \result.commands[\result.selected].kind === "put" && \result.commands[\result.selected].y === numberAt(\result.layout.moveLine, selectedMoveFrom(moves, 0), 0))
  // The selected move's text is its words: a fold's or stub's text, naming where it went back to and when, cut to a stub's room, at its start; or a side track's label, whole, between its stations
  //@ ensures (selectedFrom(stations, 0) < 0 && \result.selected >= 0 && \result.selected < \result.commands.length && selectedMoveFrom(moves, 0) >= 0 && selectedMoveFrom(moves, 0) < moves.length && moveIsStub(\result.layout, moves[selectedMoveFrom(moves, 0)], selectedMoveFrom(moves, 0))) ==> (\result.commands[\result.selected].text === cut(moveTextFor(moves[selectedMoveFrom(moves, 0)], moves[selectedMoveFrom(moves, 0)].to >= 0 && moves[selectedMoveFrom(moves, 0)].to < stations.length ? stations[moves[selectedMoveFrom(moves, 0)].to].milestone : noStation, ascii), stubRoom(width), ascii) && \result.commands[\result.selected].x === numberAt(\result.layout.moveStart, selectedMoveFrom(moves, 0), numberAt(\result.layout.stationX, moves[selectedMoveFrom(moves, 0)].from, 0)))
  //@ ensures (selectedFrom(stations, 0) < 0 && \result.selected >= 0 && \result.selected < \result.commands.length && selectedMoveFrom(moves, 0) >= 0 && selectedMoveFrom(moves, 0) < moves.length && !moveIsStub(\result.layout, moves[selectedMoveFrom(moves, 0)], selectedMoveFrom(moves, 0))) ==> (\result.commands[\result.selected].text === cut(trackLabel(moves[selectedMoveFrom(moves, 0)].clock, ascii), mapGap - 1, ascii) && \result.commands[\result.selected].x > smaller(numberAt(\result.layout.stationX, moves[selectedMoveFrom(moves, 0)].from, 0), numberAt(\result.layout.stationX, moves[selectedMoveFrom(moves, 0)].to, 0)) && \result.commands[\result.selected].x + \result.commands[\result.selected].text.length <= larger(numberAt(\result.layout.stationX, moves[selectedMoveFrom(moves, 0)].from, 0), numberAt(\result.layout.stationX, moves[selectedMoveFrom(moves, 0)].to, 0)))
  // Whatever is selected shows: unless parts overlap, the first character of its text that isn't a space stands inside the map, in the selected tone
  //@ ensures (\result.selected >= 0 && !\result.overlap && width >= 1) ==> (\result.selected < \result.commands.length && cellAt(\result.cells, \result.commands[\result.selected].y, \result.commands[\result.selected].x + leadOf(\result.commands[\result.selected].text)) !== " " && cellAt(\result.tones, \result.commands[\result.selected].y, \result.commands[\result.selected].x + leadOf(\result.commands[\result.selected].text)) === "S")
  // Something is drawn selected exactly when a station or a move is selected
  //@ ensures \result.selected >= 0 <==> (selectedFrom(stations, 0) >= 0 || selectedMoveFrom(moves, 0) >= 0)
  // No cell holds a control character
  //@ ensures forall(y: nat, forall(x: nat, y < \result.cells.length && x < \result.cells[y].length ==> !isControl(\result.cells[y][x])))
  // Reading the map's rows in snake order visits the stations in milestone order, each at its column on a row that runs its way
  //@ ensures \result.layout.perRow >= 1 && \result.layout.stationRow.length === stations.length && \result.layout.stationSlot.length === stations.length && \result.layout.stationX.length === stations.length
  //@ ensures stations.length > 0 ==> (\result.layout.stationRow[0] === 0 && \result.layout.stationSlot[0] === 0)
  //@ ensures forall(i: nat, i + 1 < \result.layout.stationRow.length && i + 1 < \result.layout.stationSlot.length ==> ((\result.layout.stationRow[i + 1] === \result.layout.stationRow[i] && \result.layout.stationSlot[i + 1] === \result.layout.stationSlot[i] + 1) || (\result.layout.stationRow[i + 1] === \result.layout.stationRow[i] + 1 && \result.layout.stationSlot[i + 1] === 0)))
  //@ ensures forall(i: nat, i < \result.layout.stationSlot.length ==> (\result.layout.stationSlot[i] >= 0 && \result.layout.stationSlot[i] < \result.layout.perRow))
  //@ ensures forall(i: nat, i + 1 < \result.layout.stationRow.length && i + 1 < \result.layout.stationSlot.length ==> (\result.layout.stationRow[i + 1] === \result.layout.stationRow[i] + 1 ==> \result.layout.stationSlot[i] === \result.layout.perRow - 1))
  //@ ensures forall(i: nat, i < \result.layout.stationX.length && i < \result.layout.stationRow.length && i < \result.layout.stationSlot.length ==> \result.layout.stationX[i] === (\result.layout.narrow ? 0 : (\result.layout.stationRow[i] % 2 === 1 ? 2 + 12 * (\result.layout.perRow - 1 - \result.layout.stationSlot[i]) : 2 + 12 * \result.layout.stationSlot[i])))
  // A map narrower than 5 columns puts one station on each row; a wider one takes the choice its layout's flags pick
  //@ ensures \result.layout.narrow <==> width < 5
  //@ ensures \result.layout.narrow ==> \result.layout.perRow === 1
  //@ ensures \result.layout.fits.length === 7 && \result.layout.perRow === (\result.layout.narrow ? 1 : stationsPerRow(\result.layout.fits))
  //@ ensures (!\result.layout.narrow && \result.layout.perRow > 1) ==> \result.layout.turn + 1 <= width
  // Every station's notes, in order, one a line under its label: note k of station i is command 4 × i + k of the notes, at the station's column, k + 2 lines under its row's line, inside the map
  //@ ensures \result.noteStart >= 0 && \result.noteStart + 5 * stations.length === \result.commands.length
  //@ ensures forall(i: nat, forall(k: nat, i < stations.length && k < notesUnder(stations[i]) ==> (commandAt(\result.commands, \result.noteStart + 4 * i + k).kind === "put" && !commandAt(\result.commands, \result.noteStart + 4 * i + k).track && commandAt(\result.commands, \result.noteStart + 4 * i + k).x === numberAt(\result.layout.stationX, i, 0) && commandAt(\result.commands, \result.noteStart + 4 * i + k).y === stationLine(\result.layout, i) + 2 + k && stationLine(\result.layout, i) + 2 + k < \result.cells.length && commandAt(\result.commands, \result.noteStart + 4 * i + k).text === noteShown(stations[i], k, labelRoom(width), ascii))))
  // Unless parts overlap, each note's characters stand in their cells, in the note's tone
  //@ ensures !\result.overlap ==> forall(i: nat, forall(k: nat, forall(j: nat, i < stations.length && k < notesUnder(stations[i]) && j < noteShown(stations[i], k, labelRoom(width), ascii).length && plainCell(noteShown(stations[i], k, labelRoom(width), ascii).slice(j, j + 1)) !== " " && numberAt(\result.layout.stationX, i, 0) + j < width ==> (cellAt(\result.cells, stationLine(\result.layout, i) + 2 + k, numberAt(\result.layout.stationX, i, 0) + j) === plainCell(noteShown(stations[i], k, labelRoom(width), ascii).slice(j, j + 1)) && cellAt(\result.tones, stationLine(\result.layout, i) + 2 + k, numberAt(\result.layout.stationX, i, 0) + j) === noteTone(stations[i], k)))))
  // Each row's lines exist: its segments, each into the next station on the row's line, solid and in the done tone exactly when the run reached it; the turn into the row; and the turn out of it
  //@ ensures \result.rowLineStart.length === \result.layout.rowStart.length && \result.rowEnd.length === \result.layout.rowStart.length
  //@ ensures forall(r: nat, forall(c: nat, r < \result.layout.rowStart.length && c < (numberAt(\result.layout.rowSize, r, 0) >= 1 ? numberAt(\result.layout.rowSize, r, 0) - 1 : 0) ==> (commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).kind === "put" && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).track && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).y === numberAt(\result.layout.rowLine, r, 0) && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).x === smaller(numberAt(\result.layout.stationX, numberAt(\result.layout.rowStart, r, 0) + c, 0), numberAt(\result.layout.stationX, numberAt(\result.layout.rowStart, r, 0) + c + 1, 0)) + 1 && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).text === segmentText(reachedAt(stations, numberAt(\result.layout.rowStart, r, 0) + c + 1), r % 2 === 1, ascii) && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).tones === repeated(reachedAt(stations, numberAt(\result.layout.rowStart, r, 0) + c + 1) ? "d" : "m", commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + c).text.length))))
  //@ ensures forall(r: nat, r < \result.layout.rowStart.length && r >= 1 && !\result.layout.narrow ==> (commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(\result.layout.rowSize, r, 0) >= 1 ? numberAt(\result.layout.rowSize, r, 0) - 1 : 0)).kind === "put" && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(\result.layout.rowSize, r, 0) >= 1 ? numberAt(\result.layout.rowSize, r, 0) - 1 : 0)).track && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(\result.layout.rowSize, r, 0) >= 1 ? numberAt(\result.layout.rowSize, r, 0) - 1 : 0)).y === numberAt(\result.layout.rowLine, r, 0) && commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(\result.layout.rowSize, r, 0) >= 1 ? numberAt(\result.layout.rowSize, r, 0) - 1 : 0)).tones === repeated(reachedAt(stations, numberAt(\result.layout.rowStart, r, 0)) ? "d" : "m", commandAt(\result.commands, numberAt(\result.rowLineStart, r, 0) + (numberAt(\result.layout.rowSize, r, 0) >= 1 ? numberAt(\result.layout.rowSize, r, 0) - 1 : 0)).text.length)))
  //@ ensures forall(r: nat, r + 1 < \result.layout.rowStart.length && !\result.layout.narrow ==> (commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).kind === "put" && commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).track && commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).y === numberAt(\result.layout.rowLine, r, 0) && commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).tones === repeated(reachedAt(stations, numberAt(\result.layout.rowStart, r + 1, 0)) ? "d" : "m", commandAt(\result.commands, numberAt(\result.rowEnd, r, 0)).text.length)))
  const selStation = firstSelected(stations);
  const selMove = selStation >= 0 ? noStation : firstSelectedMove(moves);
  const layout = metroLayout(stations, moves, tags, width);
  const drawn = metroDraw(stations, moves, tags, layout, width, ascii, selStation, selMove);
  const composed = metroCompose(drawn.commands, layout.height, width, ascii, drawn.selected);
  return { cells: composed.cells, tones: composed.tones, owners: composed.owners, overlap: composed.overlap, commands: drawn.commands, selected: drawn.selected, layout: layout, rowLineStart: drawn.rowLineStart, rowEnd: drawn.rowEnd, noteStart: drawn.noteStart };
}
















// The proof tests of these rules live here: their contracts name the helpers above, which lsc carries only within this file.

// pdd_spot: With three stations a row, the fourth of five starts the second row.
//@ ensures \result === 1
export function spotFourthStationWraps(): number {
  const places = placeSnake(5, 3);
  return 3 < places.rows.length ? places.rows[3]! : 0;
}

// pdd_spot: With three stations a row, the fifth of five stands in the second slot of the second row.
//@ ensures \result === 1
export function spotFifthStationSlot(): number {
  const places = placeSnake(5, 3);
  return 4 < places.slots.length ? places.slots[4]! : 0;
}

// pdd_spot: The first station of a row that runs right to left stands at its right end, column 26 of three.
//@ ensures \result === 26
export function spotLeftwardRowStartsRight(): number {
  const xs = stationColumns([0, 0, 0, 1], [0, 1, 2, 0], 3, false);
  return 3 < xs.length ? xs[3]! : 0;
}

// pdd_spot: On a narrow map every station stands at column 0.
//@ ensures \result === 0
export function spotNarrowColumn(): number {
  const xs = stationColumns([0, 1], [0, 0], 1, true);
  return 1 < xs.length ? xs[1]! : 1;
}

// pdd_spot: The second station's mark stands at its column, 14.
//@ ensures \result === 14
export function spotSecondMarkColumn(): number {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const marks = markCommands(stations, layout, false);
  return 1 < marks.length ? marks[1]!.x : 0;
}

// pdd_spot: The second station, now, is marked ● in Unicode.
//@ ensures \result === "●"
export function spotSecondMark(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const marks = markCommands(stations, layout, false);
  return 1 < marks.length ? marks[1]!.text : "";
}

// pdd_spot: The second station, now, is marked * in ASCII, at the same column.
//@ ensures \result === "*"
export function spotSecondMarkAscii(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const marks = markCommands(stations, layout, true);
  return 1 < marks.length ? marks[1]!.text : "";
}

// pdd_spot: The selected station's label is the one command drawn selected.
//@ ensures \result === 1
export function spotSelectedLabel(): number {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const drawing = metroDraw(stations, [], [], layout, 40, false, 1, noStation);
  return drawing.selected === drawing.labelStart + 1 ? 1 : 0;
}

// pdd_spot: A done station's label that isn't selected is drawn in no tone.
//@ ensures \result === "      "
export function spotPlainLabel(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const texts: MapTexts = { labels: ["intent", "contracts"], notes: [], noteTones: [], tags: [], tagTones: [], tagWhole: [], moves: [] };
  const labels = labelCommands(stations, layout, texts);
  return 0 < labels.length ? labels[0]!.tones : "";
}

// pdd_spot: A text six columns wide, drawn at 3 columns of width, shows at most 3.
//@ ensures \result <= 3
export function spotRowCut(): number {
  const drawing = metroCompose([{ kind: "put", x: 0, y: 0, text: "abcdef", tones: "      ", to: 0, track: false, selected: false }], 1, 3, false, noStation);
  return 0 < drawing.cells.length ? drawing.cells[0]!.length : 0;
}

// pdd_spot: The map has as many lines as its layout's height, even where nothing is drawn.
//@ ensures \result === 3
export function spotHeight(): number {
  const drawing = metroCompose([], 3, 40, false, noStation);
  return drawing.cells.length;
}

// pdd_spot: Done, now, to do and stopped are marked ✓ ● ○ ✗ in Unicode.
//@ ensures \result === "✓●○✗"
export function spotMarksUnicode(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 2, status: "to-do", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 3, status: "stopped", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const marks = markCommands(stations, layout, false);
  return marks.length === 4 ? marks[0]!.text + marks[1]!.text + marks[2]!.text + marks[3]!.text : "";
}

// pdd_spot: Done, now, to do and stopped are marked x * o ! in ASCII.
//@ ensures \result === "x*o!"
export function spotMarksAscii(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 2, status: "to-do", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 3, status: "stopped", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const marks = markCommands(stations, layout, true);
  return marks.length === 4 ? marks[0]!.text + marks[1]!.text + marks[2]!.text + marks[3]!.text : "";
}

// pdd_spot: Each mark is in its status's tone: done, now, to do and stopped.
//@ ensures \result === "dnts"
export function spotMarkTones(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 2, status: "to-do", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 3, status: "stopped", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const marks = markCommands(stations, layout, false);
  return marks.length === 4 ? marks[0]!.tones + marks[1]!.tones + marks[2]!.tones + marks[3]!.tones : "";
}

// pdd_spot: Labels are plain when done or stopped, strong when now and muted when to do.
//@ ensures \result === " gm "
export function spotLabelTones(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 3,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 2, status: "to-do", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 3, status: "stopped", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const texts: MapTexts = { labels: ["a", "b", "c", "d"], notes: [], noteTones: [], tags: [], tagTones: [], tagWhole: [], moves: [] };
  const labels = labelCommands(stations, layout, texts);
  return labels.length === 4 ? labels[0]!.tones + labels[1]!.tones + labels[2]!.tones + labels[3]!.tones : "";
}

// pdd_spot: A plan with no stations draws no lines.
//@ ensures \result === 0
export function spotEmptyMap(): number {
  const drawing = metroMap([], [], [], 40, false);
  return drawing.cells.length;
}

// pdd_spot: A plan with one station lays it out alone, in the first slot of the first row.
//@ ensures \result === 1
export function spotLoneStationLayout(): number {
  const one: MapStation[] = [{ milestone: 0, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 }];
  const layout = metroLayout(one, [], [], 40);
  return layout.stationRow.length === 1 && layout.stationSlot.length === 1 && layout.stationRow[0]! === 0 && layout.stationSlot[0]! === 0 ? 1 : 0;
}

// pdd_spot: A plan with no stations still lays out at least one station a row.
//@ ensures \result === 1
export function spotEmptyLayout(): number {
  const layout = metroLayout([], [], [], 40);
  return layout.perRow >= 1 && layout.stationRow.length === 0 ? 1 : 0;
}

// pdd_spot: A stopped station was reached, so the line into it is solid.
//@ ensures \result === 1
export function spotStoppedReached(): number {
  const stations: MapStation[] = [{ milestone: 6, status: "stopped", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 }];
  return reached(stations, 0) ? 1 : 0;
}

// pdd_spot: Security testing that is running may stop the run, and says so last.
//@ ensures \result === "may stop"
export function spotMayStop(): string {
  const station: MapStation = { milestone: 6, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length > 0 ? notes[notes.length - 1]! : "";
}

// pdd_spot: Security testing that stopped the run has no notes: it no longer may stop.
//@ ensures \result === 0
export function spotStoppedHasNoNotes(): number {
  const station: MapStation = { milestone: 6, status: "stopped", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length;
}

// pdd_spot: A finished loop's tries are dim, not in the tone of what runs now.
//@ ensures \result === "m"
export function spotFinishedTriesTone(): string {
  const station: MapStation = { milestone: 2, status: "done", selected: false, tries: "2 tries", cap: 0, redone: 0, repairs: 0 };
  let tones: string[] = [];
  tones = noteTones(station);
  return tones.length > 0 ? tones[0]! : "";
}

// pdd_spot: At 4 columns each station has its own row, even when no label would make it wider.
//@ ensures \result === 1
export function spotNarrowOneARow(): number {
  const stations: MapStation[] = [
    { milestone: 8, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 8, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const layout = metroLayout(stations, [], [], 4);
  return layout.perRow;
}

// pdd_spot: A text's character stands in its cell: "ab" put at column 1 shows b at column 2, unless parts overlap.
//@ ensures \result === 1
export function spotOwnedCell(): number {
  const drawing = metroCompose([{ kind: "put", x: 1, y: 0, text: "ab", tones: "mm", to: 0, track: false, selected: false }], 1, 10, false, noStation);
  const row = 0 < drawing.cells.length ? drawing.cells[0]! : [];
  return drawing.overlap || (2 < row.length && row[2]! === "b") ? 1 : 0;
}

// pdd_spot: Two texts on the same cell overlap, even when their characters are the same.
//@ ensures \result === 1
export function spotSameCellOverlaps(): number {
  const drawing = metroCompose([
    { kind: "put", x: 0, y: 0, text: "a", tones: "m", to: 0, track: false, selected: false },
    { kind: "put", x: 0, y: 0, text: "a", tones: "m", to: 0, track: false, selected: false },
  ], 1, 10, false, noStation);
  return drawing.overlap ? 1 : 0;
}

// pdd_spot: Only the selected text is in the selected tone: a text beside it is not.
//@ ensures \result === 1
export function spotSelectedToneOnlyThere(): number {
  const drawing = metroCompose([
    { kind: "put", x: 0, y: 0, text: "a", tones: "m", to: 0, track: false, selected: true },
    { kind: "put", x: 2, y: 0, text: "b", tones: "m", to: 0, track: false, selected: false },
  ], 1, 10, false, 0);
  const row = 0 < drawing.tones.length ? drawing.tones[0]! : [];
  return 2 < row.length && row[2]! === "S" ? 0 : 1;
}

// pdd_spot: A control character in a text never reaches a cell: every cell shows as itself.
//@ ensures \result === 1
export function spotNoControlCell(): number {
  const drawing = metroCompose([{ kind: "put", x: 0, y: 0, text: "\u001b", tones: "m", to: 0, track: false, selected: false }], 1, 10, false, noStation);
  const row = 0 < drawing.cells.length ? drawing.cells[0]! : [];
  return 0 < row.length && plainCell(row[0]!) !== row[0]! ? 0 : 1;
}

// pdd_spot: The map draws the second station's mark, now, as ● at its row and column, unless parts overlap.
//@ ensures \result === 1
export function spotMapMark(): number {
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const drawing = metroMap(stations, [], [], 40, false);
  const line = lineOf(drawing.layout, 1);
  const x = numberOf(drawing.layout.stationX, 1, 0);
  const row = rowOf(drawing.cells, line);
  return drawing.overlap || textOf(row, x) === "●" ? 1 : 0;
}

// pdd_spot: The map draws one command as its selected item when a station is selected.
//@ ensures \result === 1
export function spotMapSelection(): number {
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: true, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const drawing = metroMap(stations, [], [], 40, false);
  return drawing.selected >= 0 && drawing.selected < drawing.commands.length ? 1 : 0;
}

// pdd_spot: One repair is "1 repair", in the singular.
//@ ensures \result === "⇄ 1 repair"
export function spotOneRepair(): string {
  const station: MapStation = { milestone: 6, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 1 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length > 0 ? notes[0]! : "";
}

// pdd_spot: Two repairs are "2 repairs", in the plural.
//@ ensures \result === "⇄ 2 repairs"
export function spotTwoRepairs(): string {
  const station: MapStation = { milestone: 6, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 2 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length > 0 ? notes[0]! : "";
}

// pdd_spot: A step done again six times says "redone ×6".
//@ ensures \result === "redone ×6"
export function spotRedoneSix(): string {
  const station: MapStation = { milestone: 1, status: "done", selected: false, tries: "", cap: 0, redone: 6, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length > 0 ? notes[0]! : "";
}

// pdd_spot: A running loop's try reads "⟲ 2 of 5" in Unicode, without the word "try".
//@ ensures \result === "⟲ 2 of 5"
export function spotTriesUnicode(): string {
  const station: MapStation = { milestone: 2, status: "now", selected: false, tries: "try 2 of 5", cap: 5, redone: 0, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length > 0 ? notes[0]! : "";
}

// pdd_spot: A running loop's try reads "try 2 of 5" in ASCII, in words.
//@ ensures \result === "try 2 of 5"
export function spotTriesAscii(): string {
  const station: MapStation = { milestone: 2, status: "now", selected: false, tries: "try 2 of 5", cap: 5, redone: 0, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, true);
  return notes.length > 0 ? notes[0]! : "";
}

// pdd_spot: The turn into a row whose first station the run reached is in the done tone, down to its last connector.
//@ ensures \result === 1
export function spotTravelledTurnTone(): number {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 7,
    stationRow: [0, 0, 1], stationSlot: [0, 1, 0], stationX: [2, 14, 14],
    rowStart: [0, 2], rowSize: [2, 1], rowTagLine: [-1, -1], rowLine: [0, 3], moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 2, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const turn = turnInto(stations, layout, 1, false);
  const last = turn.length > 0 ? turn[turn.length - 1]! : textCommand(0, 0, "", "");
  return turn.length > 0 && last.tones === repeatOf("d", last.text.length) ? 1 : 0;
}

// pdd_spot: At 10 columns a done stage named Plan keeps the same words in Unicode as in ASCII: "✓ P…".
//@ ensures \result === "✓ P…"
export function spotTagWordsUnicode(): string {
  const tags: MapTag[] = [{ station: 0, name: "Plan", status: "done", done: 1, total: 1 }];
  const texts = mapTexts([], [], tags, 10, false);
  return texts.tags.length > 0 ? texts.tags[0]! : "";
}

// pdd_spot: At 10 columns the same stage keeps its first letter in ASCII too: "[x] P.".
//@ ensures \result === "[x] P."
export function spotTagWordsAscii(): string {
  const tags: MapTag[] = [{ station: 0, name: "Plan", status: "done", done: 1, total: 1 }];
  const texts = mapTexts([], [], tags, 10, true);
  return texts.tags.length > 0 ? texts.tags[0]! : "";
}

// pdd_spot: A selected jump back along its row is drawn as its side track's label, whole: " ↩ 14:02 ".
//@ ensures \result === " ↩ 14:02 "
export function spotSelectedSideTrack(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 4,
    stationRow: [0, 0], stationSlot: [0, 1], stationX: [2, 14],
    rowStart: [0], rowSize: [2], rowTagLine: [-1], rowLine: [1],
    moveLine: [0], moveStart: [14], moveCrosses: [false], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const moves: MapMove[] = [{ from: 1, to: 0, fold: false, clock: "14:02", folded: 0, selected: true }];
  const drawing = metroDraw(stations, moves, [], layout, 40, false, noStation, 0);
  return commandTextOf(drawing.commands, drawing.selected);
}

// pdd_spot: A selected jump back to an earlier row is drawn as its stub, naming where it went and when: "↩ to intent · 14:02".
//@ ensures \result === "↩ to intent · 14:02"
export function spotSelectedStub(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 2, turn: 20, height: 8,
    stationRow: [0, 0, 1], stationSlot: [0, 1, 0], stationX: [2, 14, 14],
    rowStart: [0, 2], rowSize: [2, 1], rowTagLine: [-1, -1], rowLine: [0, 4],
    moveLine: [3], moveStart: [14], moveCrosses: [true], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [
    { milestone: 0, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 1, status: "done", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
    { milestone: 2, status: "now", selected: false, tries: "", cap: 0, redone: 0, repairs: 0 },
  ];
  const moves: MapMove[] = [{ from: 2, to: 0, fold: false, clock: "14:02", folded: 0, selected: true }];
  const drawing = metroDraw(stations, moves, [], layout, 40, false, noStation, 0);
  return commandTextOf(drawing.commands, drawing.selected);
}

// pdd_spot: Running security testing after a repair draws its third note, "may stop", on the third line under its label.
//@ ensures \result === "may stop"
export function spotMayStopThird(): string {
  const layout: MetroLayout = {
    narrow: false, fits: [], perRow: 1, turn: 20, height: 6,
    stationRow: [0], stationSlot: [0], stationX: [2],
    rowStart: [0], rowSize: [1], rowTagLine: [-1], rowLine: [0],
    moveLine: [], moveStart: [], moveCrosses: [], tagCount: [], legX: [], legFrom: [], legTo: [],
  };
  const stations: MapStation[] = [{ milestone: 6, status: "now", selected: false, tries: "try 2 of 10", cap: 10, redone: 0, repairs: 1 }];
  const drawing = metroDraw(stations, [], [], layout, 40, false, noStation, noStation);
  return commandTextOf(drawing.commands, drawing.noteStart + 2);
}

// pdd_spot: The tenth try of ten, in 11 columns, keeps "10 of" and cuts the rest in Unicode: "⟲ 10 of …".
//@ ensures \result === "⟲ 10 of …"
export function spotTenthTryUnicode(): string {
  const station: MapStation = { milestone: 6, status: "now", selected: false, tries: "try 10 of 10", cap: 10, redone: 0, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, false);
  return notes.length > 0 ? notes[0]! : "";
}

// pdd_spot: In ASCII the same note cuts its words at the same point: "try 10 of .".
//@ ensures \result === "try 10 of ."
export function spotTenthTryAscii(): string {
  const station: MapStation = { milestone: 6, status: "now", selected: false, tries: "try 10 of 10", cap: 10, redone: 0, repairs: 0 };
  let notes: string[] = [];
  notes = noteTexts(station, 11, true);
  return notes.length > 0 ? notes[0]! : "";
}
