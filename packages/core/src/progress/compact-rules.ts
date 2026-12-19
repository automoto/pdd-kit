/**
 * The compact line's rules, on plain numbers and strings, proven with LemmaScript (§5.7 of the /pdd-graph design):
 * the gap between marks, the station the run is at, which stage names show, the rows the hooks stand
 * on, and which drawing the panel shows for the room it has. compact.ts draws the line and asks these rules for every
 * one of those decisions.
 *
 * compact.ts proves through these contracts alone, so each names only its parameters and numbers: the margin is 2
 * columns, station i stands at 2 + pitch × i, and the eight short names need 6, 9, 9, 4, 8, 10, 8 and 4 columns.
 */

/** The column of station `station` (0 for intent to 7 for ship) on a line whose marks are `pitch` columns apart. */
//@ pure
export function compactColumn(station: number, pitch: number): number {
  // Note: the margin is 2 columns, as on the metro map.
  //@ ensures \result === 2 + pitch * station
  return 2 + pitch * station;
}

/**
 * The columns station `station`'s names need from its column: its short name (marks.ts's milestoneShortName), or the
 * stage name under it (Plan under intent, Prove under code+proof, Ship under ship) when that is longer. No stage name
 * is longer than its station's short name, so each is the short name's length.
 */
//@ pure
export function nameRoom(station: number): number {
  // Note: intent, contracts, reviewers, plan, approval, code+proof, security and ship, and 0 past the eighth.
  //@ ensures \result === (station === 0 ? 6 : station === 1 ? 9 : station === 2 ? 9 : station === 3 ? 4 : station === 4 ? 8 : station === 5 ? 10 : station === 6 ? 8 : station === 7 ? 4 : 0)
  if (station === 0) return 6;
  if (station === 1) return 9;
  if (station === 2) return 9;
  if (station === 3) return 4;
  if (station === 4) return 8;
  if (station === 5) return 10;
  if (station === 6) return 8;
  if (station === 7) return 4;
  return 0;
}

/**
 * Whether every name fits at a pitch: each station's names, from its column, and four columns after the last mark for
 * its bracket and "Ship". Of the eight stations' needs, code+proof's, security's and ship's are the largest at every
 * pitch from 2, so those three decide.
 */
//@ pure
export function namesFit(pitch: number, width: number): boolean {
  // Note: code+proof needs 2 + 5 × pitch + 10 columns, security 2 + 6 × pitch + 8, and the line with ship 2 + 7 × pitch + 4.
  //@ ensures \result <==> (5 * pitch + 12 <= width && 6 * pitch + 10 <= width && 7 * pitch + 6 <= width)
  return 5 * pitch + 12 <= width && 6 * pitch + 10 <= width && 7 * pitch + 6 <= width;
}

/**
 * The gap between marks: the widest from 12 down to 3 at which every station's short name and every stage name fits
 * from its station's column, else 2, the narrowest. At 12 the line matches the one-row metro map's line.
 */
export function pitchFor(width: number): number {
  //@ ensures \result >= 2 && \result <= 12
  // The line holds the eight stations, and from 22 columns every name fits from its station's column
  //@ ensures \result === 2 || (5 * \result + 12 <= width && 6 * \result + 10 <= width && 7 * \result + 6 <= width)
  //@ ensures \result === 12 || 5 * (\result + 1) + 12 > width || 6 * (\result + 1) + 10 > width || 7 * (\result + 1) + 6 > width
  //@ type pitch nat
  let pitch = 12;
  while (pitch > 2 && !(5 * pitch + 12 <= width && 6 * pitch + 10 <= width && 7 * pitch + 6 <= width)) {
    //@ invariant pitch >= 2 && pitch <= 12
    //@ invariant pitch === 12 || !(5 * (pitch + 1) + 12 <= width && 6 * (pitch + 1) + 10 <= width && 7 * (pitch + 1) + 6 <= width)
    //@ decreases pitch
    pitch = pitch - 1;
  }
  return pitch;
}

/** Whether a drawing `width` columns wide holds the line whole at the narrowest gap: the margin, 7 × 2 and 4. */
export function lineFits(width: number): boolean {
  // Below 20 columns the line itself doesn't fit
  //@ ensures \result <==> width >= 20
  return width >= 20;
}

/** A station's mark on the line, one column: ✓ ● ○ ✗ in Unicode, and x * o ! in ASCII. */
//@ pure
export function lineMarkOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has a mark of its own, one column wide, in Unicode and in ASCII
  //@ ensures status === "done" ==> \result === (ascii ? "x" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "*" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "o" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "!" : "✗")
  // Note: every mark is one column, whatever the status.
  //@ ensures \result.length === 1
  if (status === "done") return ascii ? "x" : "✓";
  if (status === "now") return ascii ? "*" : "●";
  if (status === "to-do") return ascii ? "o" : "○";
  return ascii ? "!" : "✗";
}

/** One column of the line between two stations: solid once the next is reached, dotted before. */
//@ pure
export function lineGlyph(reached: boolean, ascii: boolean): string {
  // Note: ━ and ┄ in Unicode, = and - in ASCII.
  //@ ensures \result === (reached ? (ascii ? "=" : "━") : (ascii ? "-" : "┄"))
  //@ ensures \result.length === 1
  return reached ? (ascii ? "=" : "━") : (ascii ? "-" : "┄");
}

/** What a hook's count follows: ↩× in Unicode, and <-x in ASCII. */
//@ pure
export function hookGlyph(ascii: boolean): string {
  // Note: the ASCII form is a column wider, and every hook keeps the room of its ASCII form.
  //@ ensures \result === (ascii ? "<-x" : "↩×")
  //@ ensures \result.length === (ascii ? 3 : 2)
  return ascii ? "<-x" : "↩×";
}

/** Whether a status shows the run is at its station: under way or stopped. */
//@ pure
export function isRunAt(status: "done" | "now" | "to-do" | "stopped"): boolean {
  // Note: now and stopped.
  //@ ensures \result <==> (status === "now" || status === "stopped")
  return status === "now" || status === "stopped";
}

/** The station the run is at: the one now or stopped; when there is none, the last one done; when none is done, the first. */
export function runStation(statuses: ("done" | "now" | "to-do" | "stopped")[]): number {
  //@ type i nat
  //@ type j nat
  // The station the run is at is the one now or stopped, else the last one done, else the first
  //@ ensures \result >= 0 && (statuses.length === 0 || \result < statuses.length)
  //@ ensures exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) ==> (\result < statuses.length && (statuses[\result] === "now" || statuses[\result] === "stopped") && forall(k: nat, k < \result ==> statuses[k] !== "now" && statuses[k] !== "stopped"))
  //@ ensures !exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) && exists(k: nat, k < statuses.length && statuses[k] === "done") ==> (\result < statuses.length && statuses[\result] === "done" && forall(k: nat, \result < k && k < statuses.length ==> statuses[k] !== "done"))
  //@ ensures !exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) && !exists(k: nat, k < statuses.length && statuses[k] === "done") ==> \result === 0
  let i = 0;
  while (i < statuses.length && statuses[i]! !== "now" && statuses[i]! !== "stopped") {
    //@ invariant i <= statuses.length
    //@ invariant forall(k: nat, k < i ==> statuses[k] !== "now" && statuses[k] !== "stopped")
    //@ decreases statuses.length - i
    i = i + 1;
  }
  if (i < statuses.length) return i;
  let last = 0;
  let j = 0;
  while (j < statuses.length) {
    //@ invariant j <= statuses.length
    //@ invariant last >= 0 && (last === 0 || last < j)
    //@ invariant (exists(k: nat, k < j && statuses[k] === "done")) ==> (last < j && last < statuses.length && statuses[last] === "done" && forall(k: nat, last < k && k < j ==> statuses[k] !== "done"))
    //@ invariant !exists(k: nat, k < j && statuses[k] === "done") ==> last === 0
    //@ decreases statuses.length - j
    if (statuses[j]! === "done") last = j;
    j = j + 1;
  }
  return last;
}

/** The stage of a station: 0 for Plan (intent to approval), 1 for Prove (code+proof and security), 2 for Ship. */
//@ pure
export function stageOf(station: number): number {
  // Note: progress-rules.ts's milestones give the stages.
  //@ ensures \result === (station < 5 ? 0 : station < 7 ? 1 : 2)
  return station < 5 ? 0 : station < 7 ? 1 : 2;
}

/** Which stage names the stage row shows. */
export interface StagesShown { plan: boolean; prove: boolean; ship: boolean }

/**
 * Which stage names show under their stage's first station, at `pitch` and `width`: the stage the run is in first,
 * then the others from left to right. A name that would touch one already placed, or pass the width, is left out.
 * Plan starts at column 2 and takes 4 columns, Prove 2 + 5 × pitch and 5, and Ship 2 + 7 × pitch and 4.
 */
export function stagesShown(pitch: number, width: number, runStage: number): StagesShown {
  //@ requires pitch >= 2
  //@ requires runStage >= 0 && runStage <= 2
  // Each stage name shown fits the width
  //@ ensures \result.plan ==> 6 <= width
  //@ ensures \result.prove ==> 5 * pitch + 7 <= width
  //@ ensures \result.ship ==> 7 * pitch + 6 <= width
  // No two stage names touch
  //@ ensures \result.prove && \result.ship ==> 5 * pitch + 8 <= 7 * pitch + 2
  // The stage the run is in keeps its name whenever it fits
  //@ ensures runStage === 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 1 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.ship <==> 7 * pitch + 6 <= width)
  // Every other stage's name shows when it fits and touches no name placed before it
  //@ ensures runStage !== 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 0 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.prove <==> (5 * pitch + 7 <= width && (!\result.ship || 5 * pitch + 8 <= 7 * pitch + 2)))
  //@ ensures runStage !== 2 ==> (\result.ship <==> (7 * pitch + 6 <= width && (!\result.prove || 5 * pitch + 8 <= 7 * pitch + 2)))
  const planFits = 6 <= width;
  const proveFits = 5 * pitch + 7 <= width;
  const shipFits = 7 * pitch + 6 <= width;
  const apart = 5 * pitch + 8 <= 7 * pitch + 2;
  if (runStage === 2) return { plan: planFits, prove: proveFits && (!shipFits || apart), ship: shipFits };
  return { plan: planFits, prove: proveFits, ship: shipFits && (!proveFits || apart) };
}

/** Text `k` of `texts`, and "" past its end. */
//@ pure
export function textAt(texts: string[], k: number): string {
  //@ type k nat
  return k < texts.length ? texts[k]! : "";
}

/** Row `k` of `rows`, and -1 past its end. */
//@ pure
export function rowAt(rows: number[], k: number): number {
  //@ type k nat
  return k < rows.length ? rows[k]! : -1;
}

/**
 * Whether station `a`'s hook reaches the column before station `k`'s, which holds `k`'s left bracket. A hook keeps the
 * columns from its station's column − 1 to that column + 3 + its count's length, its brackets included.
 */
//@ pure
export function hooksMeet(a: number, k: number, text: string, pitch: number): boolean {
  return 2 + pitch * a + 3 + text.length >= 2 + pitch * k - 1;
}

/** Whether no hook among the first `a` stations stands on row `r` and would overlap station `k`'s hook. */
//@ pure
export function rowClear(rows: number[], texts: string[], r: number, k: number, pitch: number, a: number): boolean {
  //@ type a nat
  //@ decreases a
  // Note: hookRows' loop reads the call as the function itself.
  //@ ensures \result === rowClear(rows, texts, r, k, pitch, a)
  // Note: the row is clear exactly when no hook among the first a stations stands on it and reaches k's.
  //@ ensures \result <==> forall(i: nat, i < a ==> !(rowAt(rows, i) === r && 2 + pitch * i + 3 + textAt(texts, i).length >= 2 + pitch * k - 1))
  if (a === 0) return true;
  return rowClear(rows, texts, r, k, pitch, a - 1) && !(rowAt(rows, a - 1) === r && hooksMeet(a - 1, k, textAt(texts, a - 1), pitch));
}

/**
 * The row each station's hook stands on, counted up from the line: 0 just above it. A hook goes on the lowest row whose
 * hooks it wouldn't overlap, its brackets and theirs included. -1 for a station with no hook.
 */
export function hookRows(counts: number[], texts: string[], pitch: number, width: number): number[] {
  //@ type k nat
  //@ type r nat
  //@ requires counts.length === texts.length
  //@ ensures \result.length === counts.length
  // A hook stands above each station a move went back to, when it fits before the edge
  //@ ensures forall(i: nat, i < counts.length ==> (\result[i] >= 0 <==> (counts[i] > 0 && 2 + pitch * i + 3 + texts[i].length < width)))
  //@ ensures forall(i: nat, i < counts.length ==> \result[i] >= -1 && \result[i] <= i)
  // No two hooks on one row overlap, their brackets included
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < counts.length && \result[a] >= 0 && \result[a] === \result[b] ==> 2 + pitch * a + 3 + texts[a].length < 2 + pitch * b - 1))
  // Each hook stands on the lowest row it overlaps no hook on
  //@ ensures forall(b: nat, forall(r: nat, b < counts.length && r < \result[b] ==> exists(a: nat, a < b && \result[a] === r && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * b - 1)))
  const none = -1;
  let rows: number[] = [];
  let k = 0;
  while (k < counts.length) {
    //@ invariant k <= counts.length
    //@ invariant rows.length === k
    //@ invariant forall(i: nat, i < k ==> (rows[i] >= 0 <==> (counts[i] > 0 && 2 + pitch * i + 3 + texts[i].length < width)))
    //@ invariant forall(i: nat, i < k ==> rows[i] >= -1 && rows[i] <= i)
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < k && a < rows.length && a < texts.length && rows[a] >= 0 && rows[a] === rows[b] ==> 2 + pitch * a + 3 + texts[a].length < 2 + pitch * b - 1))
    //@ invariant forall(b: nat, forall(r: nat, b < k && r < rows[b] ==> exists(a: nat, a < b && a < rows.length && a < texts.length && rows[a] === r && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * b - 1)))
    //@ decreases counts.length - k
    if (counts[k]! > 0 && 2 + pitch * k + 3 + texts[k]!.length < width) {
      let r = 0;
      let row = 0;
      let clear = rowClear(rows, texts, row, k, pitch, k);
      while (r < k && !clear) {
        //@ invariant r <= k
        //@ invariant row === r
        //@ invariant clear === rowClear(rows, texts, row, k, pitch, k)
        //@ invariant forall(q: nat, q < r ==> exists(a: nat, a < k && a < rows.length && a < texts.length && rows[a] === q && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * k - 1))
        //@ decreases k - r
        r = r + 1;
        row = row + 1;
        clear = rowClear(rows, texts, row, k, pitch, k);
      }
      rows = [...rows, row];
    } else {
      rows = [...rows, none];
    }
    k = k + 1;
  }
  return rows;
}

/** How many rows the hooks take: one more than the highest row a hook stands on, and none without hooks. */
export function hookRowCount(rows: number[]): number {
  //@ type k nat
  //@ ensures \result >= 0
  // Every hook stands on one of the hook rows
  //@ ensures forall(i: nat, i < rows.length ==> rows[i] < \result)
  //@ ensures \result === 0 || exists(i: nat, i < rows.length && rows[i] === \result - 1)
  let count = 0;
  let k = 0;
  while (k < rows.length) {
    //@ invariant k <= rows.length
    //@ invariant count >= 0
    //@ invariant forall(i: nat, i < k ==> rows[i] < count)
    //@ invariant count === 0 || exists(i: nat, i < k && rows[i] === count - 1)
    //@ decreases rows.length - k
    if (rows[k]! + 1 > count) count = rows[k]! + 1;
    k = k + 1;
  }
  return count;
}

/**
 * Which drawing the panel's graph view shows: the person's (`chosen`) when its whole box, with the tallest selected row
 * any item would give, has at most `rows` lines and the drawing cuts none of its own text; else the compact line, when
 * the panel has at least 24 columns; else the checklist. `--drawing compact` forces the compact line.
 */
export function panelDrawing(chosen: "metro" | "flow", tallest: number, rows: number, cuts: boolean, columns: number, forced: boolean): string {
  // The panel shows the person's drawing when it fits, else the compact line from 24 columns, else the checklist
  //@ ensures \result === (forced ? "compact" : tallest <= rows && !cuts ? chosen : columns >= 24 ? "compact" : "checklist")
  if (forced) return "compact";
  if (tallest <= rows && !cuts) return chosen;
  return columns >= 24 ? "compact" : "checklist";
}
