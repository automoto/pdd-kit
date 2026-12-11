/**
 * Where each line of the reading of a Lean file's commands goes (readers/lean-commands.ts), given what the line holds:
 * the order the reading prints its lines in decides which is the file's header, which are its commands, which is their
 * count and which is the error Lean reported, and every other line that isn't blank is unread. lean-commands.ts reads
 * each line's JSON and checks its shape; this file only places the lines, so LemmaScript proves it.
 *
 * A line's kind, as lean-commands.ts reads it: 0 for a line of nothing but blanks, 1 for one that isn't JSON, 2 for a
 * header, 3 for a command, 4 for the count of commands, 5 for an error Lean reported, and 6 for any other JSON. Any
 * other number is read as 6 is.
 */

/** Where the lines go, by their 0-based indices: the header's, each command's, the count's and the first error's (-1 for none), and each unread line's. */
export interface LinePlaces {
  header: number;
  records: number[];
  count: number;
  error: number;
  unread: number[];
}

/**
 * Where the lines of kinds `kinds` go. The first header is the file's header, unless a command came before it; each
 * command before the count is one of the file's commands; the first count is the count; and the first error is Lean's
 * error. Each later error is an error too, and is left out: Lean's first one stops the reading. Every other line that
 * isn't blank is unread: a line that isn't JSON or is no line the reading prints, a header after the header or after a
 * command, and a command or a count after the count.
 */
export function placeLines(kinds: number[]): LinePlaces {
  // Each line but a blank one or a later error is the header, a command, the count, the error or unread; the header precedes the commands, they the count, each first of its kind.
  //@ ensures \result.header === -1 || (0 <= \result.header && \result.header < kinds.length && kinds[\result.header] === 2)
  //@ ensures \result.count === -1 || (0 <= \result.count && \result.count < kinds.length && kinds[\result.count] === 4)
  //@ ensures \result.error === -1 || (0 <= \result.error && \result.error < kinds.length && kinds[\result.error] === 5)
  //@ ensures forall(k: nat, k < \result.records.length ==> 0 <= \result.records[k] && \result.records[k] < kinds.length && kinds[\result.records[k]] === 3)
  //@ ensures forall(k: nat, k < \result.unread.length ==> 0 <= \result.unread[k] && \result.unread[k] < kinds.length && kinds[\result.unread[k]] !== 0 && kinds[\result.unread[k]] !== 5)
  //@ ensures forall(k: nat, k + 1 < \result.records.length ==> \result.records[k] < \result.records[k + 1])
  //@ ensures forall(k: nat, k + 1 < \result.unread.length ==> \result.unread[k] < \result.unread[k + 1])
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.header < \result.records[k] && (\result.count === -1 || \result.records[k] < \result.count))
  //@ ensures forall(k: nat, k < \result.unread.length ==> \result.unread[k] !== \result.header && \result.unread[k] !== \result.count)
  //@ ensures forall(k: nat, k < \result.unread.length && kinds[\result.unread[k]] === 3 ==> 0 <= \result.count && \result.count < \result.unread[k])
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] !== 0 && kinds[p] !== 5 ==> p === \result.header || p === \result.count || exists(k: nat, k < \result.records.length && \result.records[k] === p) || exists(k: nat, k < \result.unread.length && \result.unread[k] === p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 3 && (\result.count === -1 || p < \result.count) ==> exists(k: nat, k < \result.records.length && \result.records[k] === p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 2 ==> (0 <= \result.header && \result.header <= p) || exists(k: nat, k < \result.records.length && \result.records[k] < p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 4 ==> 0 <= \result.count && \result.count <= p)
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 5 ==> 0 <= \result.error && \result.error <= p)
  //@ type at nat
  let header = -1;
  let count = -1;
  let error = -1;
  const records: number[] = [];
  const unread: number[] = [];
  let at = 0;
  while (at < kinds.length) {
    //@ invariant 0 <= at && at <= kinds.length
    //@ invariant header === -1 || (0 <= header && header < at && kinds[header] === 2)
    //@ invariant count === -1 || (0 <= count && count < at && kinds[count] === 4)
    //@ invariant error === -1 || (0 <= error && error < at && kinds[error] === 5)
    //@ invariant forall(k: nat, k < records.length ==> 0 <= records[k] && records[k] < at && kinds[records[k]] === 3)
    //@ invariant forall(k: nat, k < unread.length ==> 0 <= unread[k] && unread[k] < at && kinds[unread[k]] !== 0 && kinds[unread[k]] !== 5)
    //@ invariant forall(k: nat, k + 1 < records.length ==> records[k] < records[k + 1])
    //@ invariant forall(k: nat, k + 1 < unread.length ==> unread[k] < unread[k + 1])
    //@ invariant forall(k: nat, k < records.length ==> header < records[k] && (count === -1 || records[k] < count))
    //@ invariant forall(k: nat, k < unread.length ==> unread[k] !== header && unread[k] !== count)
    //@ invariant forall(k: nat, k < unread.length && kinds[unread[k]] === 3 ==> 0 <= count && count < unread[k])
    //@ invariant forall(p: nat, p < at && kinds[p] !== 0 && kinds[p] !== 5 ==> p === header || p === count || exists(k: nat, k < records.length && records[k] === p) || exists(k: nat, k < unread.length && unread[k] === p))
    //@ invariant forall(p: nat, p < at && kinds[p] === 3 && (count === -1 || p < count) ==> exists(k: nat, k < records.length && records[k] === p))
    //@ invariant forall(p: nat, p < at && kinds[p] === 2 ==> (0 <= header && header <= p) || exists(k: nat, k < records.length && records[k] < p))
    //@ invariant forall(p: nat, p < at && kinds[p] === 4 ==> 0 <= count && count <= p)
    //@ invariant forall(p: nat, p < at && kinds[p] === 5 ==> 0 <= error && error <= p)
    //@ decreases kinds.length - at
    const kind = kinds[at]!;
    if (kind === 0) {
      at = at + 1;
    } else if (kind === 2 && header < 0 && records.length === 0) {
      header = at;
      at = at + 1;
    } else if (kind === 3 && count < 0) {
      records.push(at);
      at = at + 1;
    } else if (kind === 4 && count < 0) {
      count = at;
      at = at + 1;
    } else if (kind === 5) {
      if (error < 0) {
        error = at;
      }
      at = at + 1;
    } else {
      unread.push(at);
      at = at + 1;
    }
  }
  return { header, records, count, error, unread };
}

// pdd_spot: a header, two commands and their count are the header, the commands and the count, and nothing is unread.
//@ ensures \result === true
export function spotWholeReading(): boolean {
  const placed = placeLines([2, 3, 3, 4]);
  return placed.header === 0 && placed.records.length === 2 && placed.records[0] === 1 && placed.records[1] === 2
    && placed.count === 3 && placed.error === -1 && placed.unread.length === 0;
}

// pdd_spot: a blank line is in no place, and unread neither.
//@ ensures \result === true
export function spotBlankLeftOut(): boolean {
  const placed = placeLines([0, 2, 0]);
  return placed.header === 1 && placed.records.length === 0 && placed.count === -1 && placed.unread.length === 0;
}

// pdd_spot: a header after a command is unread, the file's header is none, and the command stays a command.
//@ ensures \result === true
export function spotHeaderAfterCommandUnread(): boolean {
  const placed = placeLines([3, 2]);
  return placed.header === -1 && placed.records.length === 1 && placed.records[0] === 0 && placed.unread.length === 1
    && placed.unread[0] === 1;
}

// pdd_spot: a command after the count is unread.
//@ ensures \result === true
export function spotCommandAfterCountUnread(): boolean {
  const placed = placeLines([3, 4, 3]);
  return placed.records.length === 1 && placed.count === 1 && placed.unread.length === 1 && placed.unread[0] === 2;
}

// pdd_spot: Lean's first error is its error, a later one is left out, and neither is unread.
//@ ensures \result === true
export function spotFirstErrorKept(): boolean {
  const placed = placeLines([5, 5]);
  return placed.error === 0 && placed.unread.length === 0;
}

// pdd_spot: a line that isn't JSON, and a JSON line that is none the reading prints, are unread.
//@ ensures \result === true
export function spotStrangeLinesUnread(): boolean {
  const placed = placeLines([1, 6, 9]);
  return placed.unread.length === 3 && placed.unread[0] === 0 && placed.unread[1] === 1 && placed.unread[2] === 2;
}
