/**
 * Where the flow chart of /pdd-graph puts things, on plain numbers, proven with LemmaScript: the spine's column, each
 * box's column, the return lines on the left, the labels between them and the spine, the security loop on the right,
 * which row each box goes on, when the chart keeps its return lines or lists each jump as a branch instead, and which
 * shape a narrow row takes. flow.ts draws the chart and calls these rules for each of those decisions. Columns count
 * from 0 at the left. A decision that depends on how long the text is takes the lengths in both styles, Unicode and
 * ASCII, so the same run at the same width takes the same layout in both.
 */

/** How wide a stage tag is at most: its mark, a space and the stage's name, as `● Prove`, or `[>] Prove` in ASCII. */
//@ pure
export function tagWidth(ascii: boolean): number {
  // Note: a stage tag takes 7 columns, 9 in ASCII, whose marks take 3.
  //@ ensures \result === (ascii ? 9 : 7)
  return ascii ? 9 : 7;
}

/** The column the spine stands at for a width: further right from 70 columns, where the two stops fit side by side. */
//@ pure
export function spineBand(width: number, ascii: boolean): number {
  // Note: the spine stands at column 29 below 70 columns and 33 from 70, two columns further right in ASCII.
  //@ ensures \result === (width >= 70 ? 33 : 29) + (ascii ? 2 : 0)
  return (width >= 70 ? 33 : 29) + (ascii ? 2 : 0);
}

/** Half a length, rounded down. */
//@ pure
export function halfOf(len: number): number {
  //@ type len nat
  //@ decreases len
  // Note: half of the length, rounded down.
  //@ ensures 2 * \result <= len && len <= 2 * \result + 1
  if (len <= 1) return 0;
  return 1 + halfOf(len - 2);
}

/** The column of the return line with rank `rank`, counted from the left: one column apart, right of the stage tags. */
//@ pure
export function railColumn(rank: number, ascii: boolean): number {
  // No two labels or lines overlap
  //@ ensures rank >= 0 ==> \result >= (ascii ? 9 : 7) + 1
  // Note: the return lines stand two columns apart, from the column after the stage tags and a space.
  //@ ensures \result === (ascii ? 9 : 7) + 1 + 2 * rank
  return tagWidth(ascii) + 1 + 2 * rank;
}

/** The first column right of the stage tags and of `rails` return lines, where the labels of the jumps start. */
//@ pure
export function freeColumn(rails: number, ascii: boolean): number {
  // No two labels or lines overlap
  //@ ensures forall(r: nat, r < rails ==> railColumn(r, ascii) + 2 <= \result)
  //@ ensures forall(r: nat, r + 1 < rails ==> railColumn(r, ascii) + 2 <= railColumn(r + 1, ascii))
  // Note: the column after the last return line and a space.
  //@ ensures \result === tagWidth(ascii) + 1 + 2 * rails
  return tagWidth(ascii) + 1 + 2 * rails;
}

/**
 * The column of the spine: `band`, its column for the width, or further right when the jumps' labels, `labelLen` long
 * at most from the column `free`, or the boxes, `half` wide on each side at most, need the room left of the spine.
 */
export function spineColumn(band: number, free: number, labelLen: number, half: number): number {
  // No two labels or lines overlap
  //@ ensures \result >= free + labelLen + 1
  //@ ensures \result >= free + half
  // Note: the spine stays at its column for the width unless the labels or boxes need it further right.
  //@ ensures \result >= band
  //@ ensures \result === band || \result === free + labelLen + 1 || \result === free + half
  const byLabel = free + labelLen + 1;
  const byBox = free + half;
  const most = byLabel >= byBox ? byLabel : byBox;
  return most >= band ? most : band;
}

/**
 * The column a box `len` long starts at: centred on the spine at `axis`, and never left of `free`. `half` is half the
 * length rounded down, halfOf(len).
 */
export function boxLeft(axis: number, len: number, half: number, free: number): number {
  //@ requires 2 * half <= len && len <= 2 * half + 1
  // No two labels or lines overlap
  //@ ensures \result >= free
  // Note: each box is centred on the spine when there is room: half its length, rounded down, lies left of the spine.
  //@ ensures 2 * (axis - \result) <= len
  //@ ensures \result === free || len <= 2 * (axis - \result) + 1
  return axis - half >= free ? axis - half : free;
}

/** How many line characters the arrow from the return line at `rail` into the box starting at `left` has. */
export function arrowLength(rail: number, left: number): number {
  //@ requires left >= rail + 2
  // Each return line ends at the box its jumps went back to
  //@ ensures rail + 1 + \result + 1 === left
  //@ ensures \result >= 0
  return left - rail - 2;
}

/** How many line characters follow a jump's label, `labelLen` long from `free`, before the line meets the spine. */
export function jumpFill(axis: number, free: number, labelLen: number): number {
  //@ requires axis >= free + labelLen + 1
  // No two labels or lines overlap
  //@ ensures free + labelLen + \result === axis
  //@ ensures \result >= 1
  return axis - free - labelLen;
}

/** The column of the security loop's arm, right of the security box ending before `right` and of its repair label. */
export function armColumn(axis: number, right: number, repairLen: number): number {
  // No two labels or lines overlap
  //@ ensures \result >= right + 3
  //@ ensures \result >= axis + repairLen + 3
  // Note: the arm is as close as both allow.
  //@ ensures \result === right + 3 || \result === axis + repairLen + 3
  const byBox = right + 3;
  const byLabel = axis + repairLen + 3;
  return byBox >= byLabel ? byBox : byLabel;
}

/**
 * Whether blocked and failed stand side by side, the one `leftLen` long left of the spine at `axis`, right of the
 * labels' column `free`; else one under the other. The ASCII chart's spine, column and stop are `asciiAxis`,
 * `asciiFree` and `asciiLeftLen`.
 */
export function stopsBeside(width: number, axis: number, free: number, leftLen: number, asciiAxis: number, asciiFree: number, asciiLeftLen: number): boolean {
  // No two labels or lines overlap
  //@ ensures \result ==> axis - leftLen >= free + 1 && asciiAxis - asciiLeftLen >= asciiFree + 1
  // The ASCII style changes only the symbols
  //@ ensures \result <==> (width >= 70 && axis - leftLen >= free + 1 && asciiAxis - asciiLeftLen >= asciiFree + 1)
  return width >= 70 && axis - leftLen >= free + 1 && asciiAxis - asciiLeftLen >= asciiFree + 1;
}

/**
 * Whether the chart with its return lines fits, its rows `lengths` long, and `asciiLengths` long in ASCII: else each
 * jump is a branch under its box.
 */
export function wideFits(width: number, lengths: number[], asciiLengths: number[]): boolean {
  //@ type k nat
  //@ type a nat
  // No row is wider than the width
  //@ ensures \result ==> forall(j: nat, j < lengths.length ==> lengths[j] <= width)
  // The ASCII style changes only the symbols
  //@ ensures \result ==> forall(j: nat, j < asciiLengths.length ==> asciiLengths[j] <= width)
  // Note: the return lines need 57 columns, and are kept whenever every row fits in both styles.
  //@ ensures \result ==> width >= 57
  //@ ensures (width >= 57 && forall(j: nat, j < lengths.length ==> lengths[j] <= width) && forall(j: nat, j < asciiLengths.length ==> asciiLengths[j] <= width)) ==> \result
  let fits = width >= 57;
  let k = 0;
  while (k < lengths.length) {
    //@ invariant k <= lengths.length
    //@ invariant fits <==> (width >= 57 && forall(j: nat, j < k ==> lengths[j] <= width))
    //@ decreases lengths.length - k
    if (lengths[k]! > width) fits = false;
    k = k + 1;
  }
  let a = 0;
  while (a < asciiLengths.length) {
    //@ invariant a <= asciiLengths.length
    //@ invariant fits <==> (width >= 57 && forall(j: nat, j < lengths.length ==> lengths[j] <= width) && forall(j: nat, j < a ==> asciiLengths[j] <= width))
    //@ decreases asciiLengths.length - a
    if (asciiLengths[a]! > width) fits = false;
    a = a + 1;
  }
  return fits;
}

/**
 * Which shape a row of the narrow chart takes, from its shapes, fullest first, `lengths` long, and `asciiLengths` long
 * in ASCII: the first that fits the width in both styles, else the last and barest, which the row then cuts. A row
 * whose barest shape fits is never cut: a branch's barest shape is the shortest distinct name of the box it went back
 * to, so from that name's length on, branches to different boxes differ.
 */
export function shapeIndex(width: number, lengths: number[], asciiLengths: number[]): number {
  //@ requires lengths.length >= 1 && asciiLengths.length === lengths.length
  //@ type k nat
  //@ type at nat
  // No row is wider than the width
  //@ ensures \result >= 0 && \result < lengths.length
  //@ ensures \result + 1 === lengths.length || (\result < lengths.length && lengths[\result] <= width && asciiLengths[\result] <= width)
  // The ASCII style changes only the symbols
  //@ ensures forall(j: nat, j < \result ==> j < lengths.length && (lengths[j] > width || asciiLengths[j] > width))
  // Branches to different boxes read differently whenever the width allows it
  //@ ensures forall(j: nat, j < lengths.length && j + 1 === lengths.length && lengths[j] <= width && j < asciiLengths.length && asciiLengths[j] <= width ==> \result < lengths.length && lengths[\result] <= width && asciiLengths[\result] <= width)
  let k = 0;
  let found = false;
  let at = 0;
  while (k < lengths.length) {
    //@ invariant k <= lengths.length
    //@ invariant at < lengths.length
    //@ invariant !found ==> at === 0 && forall(j: nat, j < k ==> lengths[j] > width || asciiLengths[j] > width)
    //@ invariant found ==> at < k && lengths[at] <= width && asciiLengths[at] <= width && forall(j: nat, j < at ==> lengths[j] > width || asciiLengths[j] > width)
    //@ decreases lengths.length - k
    if (!found && lengths[k]! <= width && asciiLengths[k]! <= width) {
      at = k;
      found = true;
    }
    k = k + 1;
  }
  return found ? at : lengths.length - 1;
}

/**
 * How many characters of a text `len` long a row keeps in `room`: all, or as many as leave room for the ellipsis. A row
 * cut to one column or more keeps at least its first character, a step's mark.
 */
export function keptChars(len: number, room: number, ellipsis: number): number {
  //@ requires len >= 0 && room >= 1 && ellipsis >= 1
  // No row is wider than the width
  //@ ensures \result + (len > room && room > ellipsis ? ellipsis : 0) <= room
  // Note: the text is cut only when it doesn't fit, and ends in the ellipsis when there is room for one.
  //@ ensures len <= room ==> \result === len
  //@ ensures len > room && room > ellipsis ==> \result === room - ellipsis
  //@ ensures len > room && room <= ellipsis ==> \result === room
  if (len <= room) return len;
  if (room > ellipsis) return room - ellipsis;
  return room;
}

/** How many rows the first `n` boxes' parts of the chart take, each part `heights[k]` rows. */
//@ pure
export function rowsBefore(heights: number[], n: number): number {
  //@ type n nat
  //@ decreases n
  // Note: no rows come before the first box, and each box's part adds its rows.
  //@ ensures n === 0 ==> \result === 0
  //@ ensures n >= 1 && n <= heights.length ==> \result === rowsBefore(heights, n - 1) + heights[n - 1]
  //@ ensures forall(k: nat, k < heights.length ==> heights[k] >= 1) && n <= heights.length ==> \result >= n
  if (n === 0 || n > heights.length) return 0;
  return rowsBefore(heights, n - 1) + heights[n - 1]!;
}

/** The row of box `i`, `lead` rows into its part of the chart, each box's part `heights[k]` rows. */
export function boxRow(heights: number[], i: number, lead: number): number {
  //@ type i nat
  //@ type k nat
  //@ requires forall(j: nat, j < heights.length ==> heights[j] >= 1)
  //@ requires i < heights.length && lead >= 0 && lead < heights[i]
  // Reading top to bottom visits the boxes in milestone order, none dropped or repeated
  //@ ensures rowsBefore(heights, i) <= \result && \result < rowsBefore(heights, i + 1)
  // Note: the row itself.
  //@ ensures \result === rowsBefore(heights, i) + lead
  let row = 0;
  let k = 0;
  while (k < i) {
    //@ invariant k <= i
    //@ invariant row === rowsBefore(heights, k)
    //@ decreases i - k
    row = row + heights[k]!;
    k = k + 1;
  }
  return row + lead;
}

// The proof tests whose contracts name the helpers above live here, since lsc carries those helpers only within this
// file; the others are in flow-rules.test.ts.

// pdd_spot: The labels of three return lines start two columns right of the last line, as no fewer may.
//@ ensures \result >= 2
//@ ensures \result === 2
export function spotLabelsClearLastRail(): number {
  let gap = freeColumn(3, false);
  gap = gap - railColumn(2, false);
  return gap;
}

// pdd_spot: In ASCII, the labels of two return lines start at column 14.
//@ ensures \result === 14
export function spotFreeColumnAscii(): number {
  let free = freeColumn(2, true);
  free = free + 0;
  return free;
}

// pdd_spot: Half of a box 15 long, rounded down, is 7.
//@ ensures \result === 7
export function spotHalfOfOdd(): number {
  let half = halfOf(15);
  half = half + 0;
  return half;
}

// pdd_spot: The third box, a row into its part, is on row 5 when the parts before it take 3 rows and 1.
//@ ensures \result === 5
export function spotThirdBoxRow(): number {
  const heights = [3, 1, 4];
  return boxRow(heights, 2, 1);
}

// pdd_spot: The second box, leading its part, is on row 3 when the first box's part takes 3 rows.
//@ ensures \result === 3
export function spotSecondBoxRow(): number {
  const heights = [3, 1, 4];
  return boxRow(heights, 1, 0);
}
