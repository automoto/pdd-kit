/**
 * The metro map's layout rules, on plain numbers, proven with LemmaScript: how many stations a row holds, which way
 * each row runs, the column of each station, where the line turns, how much room a label, note, tag or stub has, and
 * where a side track's label sits. metro.ts draws the map and asks these rules for every one of those decisions.
 *
 * The contracts of the rules that metro-rules.test.ts proves through name only their parameters and numbers, since
 * lsc carries no constant of this file into another file's Lean: 12 is the gap and 2 the margin.
 */

/** The columns from one station to the next on a row. A label or a note may use all of them but one. */
export const gap = 12;

/** The columns left of a row's first station, which hold the turn at the left edge. */
export const margin = 2;

/**
 * Choice `j` of how many stations a row holds, most first: 8, then 6, 5, 4, 3, 2 and 1, and 0 past the last choice.
 * Seven is never a choice, since it would leave one station alone on a second row.
 */
//@ pure
export function perRowChoice(j: number): number {
  // Note: the choices are 8, 6, 5, 4, 3, 2 and 1, and every index past them is 0, which no row holds.
  //@ ensures \result === (j === 0 ? 8 : (j === 1 ? 6 : (j === 2 ? 5 : (j === 3 ? 4 : (j === 4 ? 3 : (j === 5 ? 2 : (j === 6 ? 1 : 0)))))))
  if (j === 0) return 8;
  if (j === 1) return 6;
  if (j === 2) return 5;
  if (j === 3) return 4;
  if (j === 4) return 3;
  if (j === 5) return 2;
  if (j === 6) return 1;
  return 0;
}

/**
 * How many stations each row holds: the first choice, most first, whose rows fit the width. `fits[j]` says whether
 * the map fits with choice `j`. When none fits, each row holds one station. A flag past the last choice is no choice,
 * so it never makes a row hold no station.
 */
export function stationsPerRow(fits: boolean[]): number {
  //@ type j nat
  //@ type at nat
  // The map puts as many stations on a row as fit
  //@ ensures \result >= 1
  //@ ensures forall(i: nat, i < fits.length && perRowChoice(i) > \result ==> !fits[i])
  //@ ensures \result === 1 || exists(i: nat, i < fits.length && fits[i] && perRowChoice(i) === \result)
  let chosen = 1;
  let found = false;
  //@ ghost let at = 0
  let j = 0;
  while (j < fits.length) {
    //@ invariant j <= fits.length
    //@ invariant !found ==> (chosen === 1 && forall(i: nat, i < j && perRowChoice(i) > 0 ==> !fits[i]))
    //@ invariant found ==> (at < j && fits[at] && perRowChoice(at) === chosen && chosen >= 1 && forall(i: nat, i < at && perRowChoice(i) > 0 ==> !fits[i]))
    //@ decreases fits.length - j
    const choice = perRowChoice(j);
    if (!found && choice > 0 && fits[j]!) {
      chosen = choice;
      //@ ghost at = j
      found = true;
    }
    j = j + 1;
  }
  return chosen;
}

/**
 * How many stations the row starting at station `start` holds, of `count` stations, with `perRow` a row: a full row,
 * or the stations left. The next row starts right after it.
 */
export function rowLength(start: number, count: number, perRow: number): number {
  // Reading the rows in snake order visits the stations in milestone order, none dropped or repeated
  //@ ensures \result <= perRow
  //@ ensures start + \result <= count
  //@ ensures \result === perRow || start + \result === count
  return count - start < perRow ? count - start : perRow;
}

/** Whether row `row` runs right to left: every second row does, so the line snakes down the map. */
export function runsLeft(row: number): boolean {
  // Rows alternate: the first runs left to right, the next right to left
  //@ ensures \result <==> row % 2 === 1
  return row % 2 === 1;
}

/**
 * The column of a row's station `slot`, counted in the order the run reaches them: from the left on a row that runs
 * left to right, and from the right on a row that runs right to left.
 */
export function column(slot: number, perRow: number, leftward: boolean): number {
  // Each station's column follows the way its row runs, 12 columns from the next, so no two labels, notes or tags of one row overlap
  //@ ensures \result === (leftward ? 2 + 12 * (perRow - 1 - slot) : 2 + 12 * slot)
  return leftward ? margin + gap * (perRow - 1 - slot) : margin + gap * slot;
}

/**
 * Whether a map at `width` columns is too narrow for one station a row with its margin and turns: it then stands each
 * station at column 0 and draws no turns, so every station's mark stays in a visible column.
 */
export function narrowMap(width: number): boolean {
  // At the narrowest widths every station's mark stays visible
  //@ ensures \result <==> width < 5
  return width < margin + 3;
}

/**
 * How many columns a station's label, note or stage tag may use at a width: a column less than the gap, so it ends
 * before the next station, and little enough that one station a row still fits. A narrow map gives the whole width.
 */
export function labelRoom(width: number): number {
  // A label, note or tag ends a column before the next station, and one station a row still fits
  //@ ensures \result === (width >= 15 ? 11 : (width >= 5 ? width - 4 : (width > 0 ? width : 0)))
  if (width - margin - 2 >= gap - 1) return gap - 1;
  if (width >= margin + 3) return width - margin - 2;
  return width > 0 ? width : 0;
}

/**
 * How many columns a stub or a "+N earlier" fold may use at a width. Each sits on a line of its own above its station,
 * so it may pass the next station, but one station a row still fits. A narrow map gives the whole width.
 */
export function stubRoom(width: number): number {
  // A stub ends before the turn when one station a row fits
  //@ ensures \result === (width >= 5 ? width - 4 : (width > 0 ? width : 0))
  if (width >= margin + 3) return width - margin - 2;
  return width > 0 ? width : 0;
}

/**
 * Where a text that starts at column `x` ends, for the layout: past its Unicode and its ASCII form alike, so both
 * styles lay the map out the same and ASCII changes only the symbols.
 */
export function sharedEnd(x: number, unicode: number, ascii: number): number {
  // ASCII changes only the symbols: a text reserves the room of the wider of its two forms
  //@ ensures \result === x + (unicode > ascii ? unicode : ascii)
  return x + (unicode > ascii ? unicode : ascii);
}

/**
 * Where a stub's or a fold's text starts, `width` columns wide, so it doesn't cover the line at column `leg` that runs
 * down from a move above it: at `start` when the line lies outside the text, else three columns past the line, which
 * the stub's own line crosses to reach its text.
 */
export function clearOfLeg(start: number, width: number, leg: number): number {
  // No stub or fold covers a line that runs down to a station
  //@ ensures \result === (start <= leg && leg < start + width ? leg + 3 : start)
  return start <= leg && leg < start + width ? leg + 3 : start;
}

/**
 * The column where the line turns between rows, given where each label, note, tag and stub of the map ends: one
 * blank column past the widest of them, and never left of the first station's column.
 */
export function turnColumn(ends: number[]): number {
  //@ type k nat
  // Each turn sits past every row's widest text
  //@ ensures forall(i: nat, i < ends.length ==> ends[i] < \result)
  //@ ensures \result >= 3
  //@ ensures \result === 3 || exists(i: nat, i < ends.length && \result === ends[i] + 1)
  let widest = margin;
  let k = 0;
  while (k < ends.length) {
    //@ invariant k <= ends.length
    //@ invariant widest >= 2
    //@ invariant forall(i: nat, i < k ==> ends[i] <= widest)
    //@ invariant widest === 2 || exists(i: nat, i < k && widest === ends[i])
    //@ decreases ends.length - k
    if (ends[k]! > widest) widest = ends[k]!;
    k = k + 1;
  }
  return widest + 1;
}

/** Whether a map whose line turns at column `turn` fits `width` columns: the turn is the widest thing on any row. */
export function fitsWidth(turn: number, width: number): boolean {
  // No row is wider than the width
  //@ ensures \result <==> turn + 1 <= width
  return turn + 1 <= width;
}

/** The column of the turn after row `row`: at the right edge after a row that runs left to right, else at the left. */
export function turnAt(row: number, turn: number): number {
  // The line turns down at the end of each row, where the row's run ends
  //@ ensures row % 2 === 0 ==> \result === turn
  //@ ensures row % 2 === 1 ==> \result === 0
  return row % 2 === 1 ? 0 : turn;
}

/**
 * Whether a stage tag at column `x`, `bare` columns wide, also shows its count, `count` columns wide: only when the
 * whole tag still ends a blank column before the next tag on its row and before the turn.
 */
export function tagShowsCount(x: number, bare: number, count: number, nextTag: number, turn: number): boolean {
  // No two tags overlap, and none reaches the turn
  //@ ensures \result <==> (x + bare + count < nextTag && x + bare + count < turn)
  return x + bare + count < nextTag && x + bare + count < turn;
}

/**
 * Which gap of a side track `span` gaps long holds its label, counted from its left corner: the middle one. Every
 * line that runs down from the track or from a track above it runs down a station's column, never through a gap, so
 * no line crosses the label.
 */
export function trackLabelGap(span: number): number {
  //@ requires span >= 1
  // A side track's label sits in one gap between two stations, so no line down to a station crosses it
  //@ ensures \result <= span - 1 - \result && span - 1 - \result <= \result + 1
  //@ type before nat
  const before = span - 1;
  return Math.floor(before / 2);
}

/** How many columns of a side track's label show between its corners at columns `a` and `b`. */
export function trackLabelWidth(a: number, b: number, label: number): number {
  // A side track's label stays between its two corners
  //@ ensures \result === (label < b - a - 1 ? label : b - a - 1)
  return label < b - a - 1 ? label : b - a - 1;
}

/**
 * The column where a side track's label starts, centred between its corners: `a` is the left corner's column and
 * `spare` the columns between the corners that the label leaves empty.
 */
export function trackLabelStart(a: number, spare: number): number {
  //@ requires spare >= 0
  // A side track's label stays between its corners, centred, with at most one column more on its right than on its left
  //@ ensures (\result - a - 1) <= spare - (\result - a - 1) && spare - (\result - a - 1) <= (\result - a - 1) + 1
  //@ type empty nat
  const empty = spare;
  return a + 1 + Math.floor(empty / 2);
}

/**
 * How many characters of a text `length` characters long are kept in `room` columns: all of them when they fit, else
 * one less than the room, to leave a column for the ellipsis.
 */
export function cutKeep(length: number, room: number): number {
  // A cut text and its ellipsis stay within their room
  //@ ensures length <= room ==> \result === length
  //@ ensures length > room ==> \result === (room > 1 ? room - 1 : 0)
  if (length <= room) return length;
  return room > 1 ? room - 1 : 0;
}

/** How many columns of a drawn row `natural` columns wide are shown at a width: all of them, unless the width is less. */
export function shownWidth(natural: number, width: number): number {
  // No row is wider than the width
  //@ ensures natural <= width ==> \result === natural
  //@ ensures natural > width ==> \result === (width > 0 ? width : 0)
  if (natural <= width) return natural;
  return width > 0 ? width : 0;
}

// The proof tests of stationsPerRow live here: its contract names perRowChoice, which lsc carries only within this
// file. metro-rules.test.ts holds the others.

// pdd_spot: All eight stations share one row when eight fit.
//@ ensures \result === 8
export function spotEightFit(): number {
  const fits = [true];
  return stationsPerRow(fits);
}

// pdd_spot: When eight don't fit but six do, each row holds six, since seven is never a choice.
//@ ensures \result === 6
export function spotSevenSkipped(): number {
  const fits = [false, true];
  return stationsPerRow(fits);
}

// pdd_spot: When only four or fewer fit, each row holds four.
//@ ensures \result === 4
export function spotFourFit(): number {
  const fits = [false, false, false, true];
  return stationsPerRow(fits);
}

// pdd_spot: When only five or fewer fit, each row holds five.
//@ ensures \result === 5
export function spotFiveFit(): number {
  const fits = [false, false, true];
  return stationsPerRow(fits);
}

// pdd_spot: When only three or fewer fit, each row holds three.
//@ ensures \result === 3
export function spotThreeFit(): number {
  const fits = [false, false, false, false, true];
  return stationsPerRow(fits);
}

// pdd_spot: When only two or fewer fit, each row holds two.
//@ ensures \result === 2
export function spotTwoFit(): number {
  const fits = [false, false, false, false, false, true];
  return stationsPerRow(fits);
}

// pdd_spot: When only one fits, each row holds one.
//@ ensures \result === 1
export function spotOneFits(): number {
  const fits = [false, false, false, false, false, false, true];
  return stationsPerRow(fits);
}

// pdd_spot: A flag past the last choice is no choice: with it alone set, each row holds one station.
//@ ensures \result === 1
export function spotFlagPastTheTable(): number {
  const fits = [false, false, false, false, false, false, false, true];
  return stationsPerRow(fits);
}

// pdd_spot: Past the last choice the table holds 0, which no row holds.
//@ ensures \result === 0
export function spotPastTheTable(): number {
  return perRowChoice(7);
}

// pdd_spot: When nothing fits, each row holds one station.
//@ ensures \result === 1
export function spotNothingFits(): number {
  const fits = [false, false, false, false, false, false, false];
  return stationsPerRow(fits);
}
