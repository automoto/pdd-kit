/**
 * The verdicts the Verus trust account reads its own cargo runs by (account.ts): whether a run ran to its end, so the
 * errors it printed can all be counted, and whether the VIR log of a run on a marked copy is the crate's, form for form.
 * account.ts runs cargo, splits a run's output into lines, reads and hashes the VIR logs, names what differs, and turns
 * each verdict into its lines and problems; those stay trusted.
 *
 * A run's output is read a line at a time, split where a regular expression's `^` and `$` split it with the m flag
 * (`\n`, `\r`, U+2028 and U+2029), and each line is classified by the character loops below, which take the place of
 * the two regular expressions cutShort used. The classifiers compare characters only with ASCII text, so Lean's
 * characters and Node's UTF-16 code units give the same answers; test/account-run-rules-domain.test.ts compares them
 * with the regular expressions they replaced, astral characters and lone surrogates included.
 *
 * Value domain: a closing count's value is read exactly in Lean and as Node's number, which is exact below 2^53. The
 * verdict only compares it with a count of the output's lines, which is below 2^53, so a larger count, rounded or not,
 * never equals it.
 */

/** The first position from `at` whose character is `c`, or the text's end. */
//@ pure
export function firstFrom(s: string, at: number, c: string): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases s.length - at
  if (at >= s.length) return s.length;
  if (s.slice(at, at + 1) === c) return at;
  return firstFrom(s, at + 1, c);
}

/** The first position from `at` whose character isn't a digit 0 to 9, or the text's end. */
//@ pure
export function digitsEndFrom(s: string, at: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases s.length - at
  if (at >= s.length) return at;
  if ("0123456789".indexOf(s.slice(at, at + 1)) < 0) return at;
  return digitsEndFrom(s, at + 1);
}

/** The decimal value of the digits of `s` from `from` up to `to`. */
//@ pure
export function decimalFrom(s: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return 0;
  return decimalFrom(s, from, to - 1) * 10 + "0123456789".indexOf(s.slice(to - 1, to));
}

/** The first position from `at` whose character isn't a capital letter A to Z or a digit, or the text's end. */
//@ pure
export function codesEndFrom(s: string, at: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases s.length - at
  if (at >= s.length) return at;
  if ("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(s.slice(at, at + 1)) < 0) return at;
  return codesEndFrom(s, at + 1);
}

/** Whether a line is an error the compiler printed, as `^error(?:\[[A-Z0-9]+\])?: ` reads one line. */
//@ pure
export function errorLineReading(line: string): boolean {
  if (line.slice(0, 7) === "error: ") return true;
  if (line.slice(0, 6) !== "error[") return false;
  const e = codesEndFrom(line, 6);
  return e > 6 && line.slice(e, e + 3) === "]: ";
}

/** Whether `line` ends at `at`, or goes on from there as `; N warning emitted` or `; N warnings emitted` to its end. */
//@ pure
export function warningsTail(line: string, at: number): boolean {
  //@ type at nat
  if (at === line.length) return true;
  if (line.slice(at, at + 2) !== "; ") return false;
  const w = digitsEndFrom(line, at + 2);
  if (w === at + 2 || line.slice(w, w + 8) !== " warning") return false;
  const e = line.slice(w + 8, w + 9) === "s" ? w + 9 : w + 8;
  return line.slice(e, line.length) === " emitted";
}

/**
 * The count a compiler's closing line gives, as `^error: could not compile `[^`]+` \([^)]*\) due to (\d+) previous
 * errors?(?:; \d+ warnings? emitted)?$` reads one line, or -1 for any other line.
 */
//@ pure
export function closingValue(line: string): number {
  if (line.slice(0, 26) !== "error: could not compile `") return -1;
  const a = firstFrom(line, 26, "`");
  if (a === 26 || line.slice(a, a + 3) !== "` (") return -1;
  const b = firstFrom(line, a + 3, ")");
  if (line.slice(b, b + 9) !== ") due to ") return -1;
  const d = digitsEndFrom(line, b + 9);
  if (d === b + 9 || line.slice(d, d + 15) !== " previous error") return -1;
  const e = line.slice(d + 15, d + 16) === "s" ? d + 16 : d + 15;
  return warningsTail(line, e) ? decimalFrom(line, b + 9, d) : -1;
}

/** The same position as firstFrom, found with a loop. */
export function findFrom(s: string, at: number, c: string): number {
  //@ type at nat
  //@ type i nat
  //@ type \result nat
  // Note: the position is the reader's, which the closing line's reading relies on.
  //@ ensures \result === firstFrom(s, at, c)
  let i = at;
  while (i < s.length && s.slice(i, i + 1) !== c) {
    //@ invariant at <= i
    //@ invariant firstFrom(s, at, c) === firstFrom(s, i, c)
    //@ decreases s.length - i
    i = i + 1;
  }
  return i < s.length ? i : s.length;
}

/** The same position as digitsEndFrom, found with a loop. */
export function digitsEnd(s: string, at: number): number {
  //@ type at nat
  //@ type i nat
  //@ type \result nat
  // Note: the position is the reader's, which the closing line's reading relies on.
  //@ ensures \result === digitsEndFrom(s, at)
  let i = at;
  while (i < s.length && "0123456789".indexOf(s.slice(i, i + 1)) >= 0) {
    //@ invariant at <= i
    //@ invariant digitsEndFrom(s, at) === digitsEndFrom(s, i)
    //@ decreases s.length - i
    i = i + 1;
  }
  return i;
}

/** The same value as decimalFrom, read with a loop. */
export function decimal(s: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type i nat
  // Note: the value is the reader's, which the closing line's reading relies on.
  //@ ensures \result === decimalFrom(s, from, to)
  if (to <= from) return 0;
  let value = 0;
  let i = from;
  while (i < to) {
    //@ invariant from <= i && i <= to
    //@ invariant value === decimalFrom(s, from, i)
    //@ decreases to - i
    value = value * 10 + "0123456789".indexOf(s.slice(i, i + 1));
    i = i + 1;
  }
  return value;
}

/** The same answer as warningsTail, read with the loops. */
export function endsWithWarnings(line: string, at: number): boolean {
  //@ type at nat
  // Note: the answer is the reader's, which the closing line's reading relies on.
  //@ ensures \result === warningsTail(line, at)
  if (at === line.length) return true;
  if (line.slice(at, at + 2) !== "; ") return false;
  const w = digitsEnd(line, at + 2);
  if (w === at + 2 || line.slice(w, w + 8) !== " warning") return false;
  const e = line.slice(w + 8, w + 9) === "s" ? w + 9 : w + 8;
  return line.slice(e, line.length) === " emitted";
}

/** The count a compiler's closing line gives, or -1 for any other line, read with the loops. */
export function closingCount(line: string): number {
  // A line is the compiler's closing count exactly when it reads error: could not compile, a name in backquotes, a target in parentheses, then due to N previous errors, maybe with warnings, and no more
  //@ ensures \result === closingValue(line)
  if (line.slice(0, 26) !== "error: could not compile `") return -1;
  const a = findFrom(line, 26, "`");
  if (a === 26 || line.slice(a, a + 3) !== "` (") return -1;
  const b = findFrom(line, a + 3, ")");
  if (line.slice(b, b + 9) !== ") due to ") return -1;
  const d = digitsEnd(line, b + 9);
  if (d === b + 9 || line.slice(d, d + 15) !== " previous error") return -1;
  const e = line.slice(d + 15, d + 16) === "s" ? d + 16 : d + 15;
  return endsWithWarnings(line, e) ? decimal(line, b + 9, d) : -1;
}

/** The same position as codesEndFrom, found with a loop. */
export function codesEnd(s: string, at: number): number {
  //@ type at nat
  //@ type i nat
  //@ type \result nat
  // Note: the position is the reader's, which the error line's reading relies on.
  //@ ensures \result === codesEndFrom(s, at)
  let i = at;
  while (i < s.length && "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(s.slice(i, i + 1)) >= 0) {
    //@ invariant at <= i
    //@ invariant codesEndFrom(s, at) === codesEndFrom(s, i)
    //@ decreases s.length - i
    i = i + 1;
  }
  return i;
}

/** Whether `line` is an error the compiler printed: it starts `error: `, or `error[`, a code, then `]: `. */
export function isErrorLine(line: string): boolean {
  // A line is an error the compiler printed exactly when it starts with error, maybe a code of capital letters and digits in brackets, then a colon and a space
  //@ ensures \result === errorLineReading(line)
  if (line.slice(0, 7) === "error: ") return true;
  if (line.slice(0, 6) !== "error[") return false;
  const e = codesEnd(line, 6);
  return e > 6 && line.slice(e, e + 3) === "]: ";
}

/**
 * Why a cargo run didn't run to its end, or 0 when it did: 1 it couldn't be run (`couldRun` false), 2 it was stopped at
 * its deadline, 3 by a signal, 4 the runner cut its output short, 5 it exited otherwise than 0 without the compiler's
 * one closing count of exactly the errors it printed. `closings` are the closing lines' counts, and `errorLines` how many
 * lines are errors, the closing lines among them.
 */
export function runCut(couldRun: boolean, timedOut: boolean, signalled: boolean, truncated: boolean, exitCode: number, closings: number[], errorLines: number): number {
  // A Verus account counts a cargo run only when it ran, wasn't stopped, kept all its output, and exited 0 or with the compiler's one closing count of exactly the errors it printed
  //@ ensures \result === 0 <==> (couldRun && !timedOut && !signalled && !truncated && (exitCode === 0 || (closings.length === 1 && closings[0] === errorLines - 1)))
  // Note: each reason a run is cut short has its own number, in this order.
  //@ ensures !couldRun ==> \result === 1
  //@ ensures couldRun && timedOut ==> \result === 2
  //@ ensures couldRun && !timedOut && signalled ==> \result === 3
  //@ ensures couldRun && !timedOut && !signalled && truncated ==> \result === 4
  //@ ensures \result === 0 || \result === 1 || \result === 2 || \result === 3 || \result === 4 || \result === 5
  if (!couldRun) return 1;
  if (timedOut) return 2;
  if (signalled) return 3;
  if (truncated) return 4;
  if (exitCode === 0) return 0;
  return closings.length === 1 && closings[0] === errorLines - 1 ? 0 : 5;
}

/**
 * How the forms of a VIR log differ from another's, by their digests in order: -1 first when the two hold different
 * numbers of forms, then each place both hold whose digests differ, in order, four entries at most.
 */
export function driftOf(before: string[], after: string[]): number[] {
  //@ type at nat
  // Two VIR logs read as the same crate's exactly when they hold the same number of forms, with the same digests in order
  //@ ensures \result.length === 0 <==> (before.length === after.length && forall(k: nat, k < before.length ==> before[k] === after[k]))
  // A log that drifted is reported by four differences at most: the numbers of forms first when they differ, then each form whose digest differs, in order, none left out before the fourth
  //@ ensures \result.length <= 4
  //@ ensures (before.length !== after.length) <==> (\result.length > 0 && \result[0] === -1)
  //@ ensures forall(j: nat, j < \result.length && \result[j] !== -1 ==> 0 <= \result[j] && \result[j] < before.length && \result[j] < after.length && before[\result[j]] !== after[\result[j]])
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length < 4 ==> forall(k: nat, k < before.length && k < after.length && before[k] !== after[k] ==> \result.includes(k))
  const drift: number[] = [];
  const counts = -1;
  if (before.length !== after.length) drift.push(counts);
  let at = 0;
  while (at < before.length && at < after.length && drift.length < 4) {
    //@ invariant at <= before.length && at <= after.length
    //@ invariant drift.length <= 4
    //@ invariant (before.length !== after.length) <==> (drift.length > 0 && drift[0] === -1)
    //@ invariant forall(j: nat, j < drift.length && drift[j] !== -1 ==> 0 <= drift[j] && drift[j] < at && before[drift[j]] !== after[drift[j]])
    //@ invariant forall(j: nat, j + 1 < drift.length ==> drift[j] < drift[j + 1])
    //@ invariant drift.length < 4 ==> forall(k: nat, k < at && before[k] !== after[k] ==> drift.includes(k))
    //@ invariant drift.length === 0 ==> forall(k: nat, k < at ==> before[k] === after[k])
    //@ decreases before.length - at
    if (before[at] !== after[at]) drift.push(at);
    at = at + 1;
  }
  return drift;
}

// The spot functions sit here, beside the readers their contracts name; account-run-rules.test.ts holds each refuted twin.

// pdd_spot: the compiler's closing line for one error gives 1.
//@ ensures \result === 1
export function spotClosingOneError(): number {
  return closingCount("error: could not compile `demo` (lib) due to 1 previous error");
}

// pdd_spot: a closing line with its warnings gives its count of errors, not of warnings.
//@ ensures \result === 12
export function spotClosingWithWarnings(): number {
  return closingCount("error: could not compile `demo` (lib test) due to 12 previous errors; 3 warnings emitted");
}

// pdd_spot: one warning, without an s, still ends a closing line.
//@ ensures \result === 2
export function spotClosingOneWarning(): number {
  return closingCount("error: could not compile `demo` (bin \"demo\") due to 2 previous errors; 1 warning emitted");
}

// pdd_spot: a count with a leading zero is read as its value.
//@ ensures \result === 2
export function spotClosingLeadingZero(): number {
  return closingCount("error: could not compile `demo` (lib) due to 02 previous errors");
}

// pdd_spot: anything after the closing line's last word makes it no closing line.
//@ ensures \result === -1
export function spotClosingTrailingText(): number {
  return closingCount("error: could not compile `demo` (lib) due to 2 previous errors.");
}

// pdd_spot: a crate with no name makes no closing line.
//@ ensures \result === -1
export function spotClosingNoName(): number {
  return closingCount("error: could not compile `` (lib) due to 1 previous error");
}

// pdd_spot: a closing line with no count is no closing line.
//@ ensures \result === -1
export function spotClosingNoCount(): number {
  return closingCount("error: could not compile `demo` (lib) due to previous error");
}

// pdd_spot: a plain error line is an error.
//@ ensures \result === true
export function spotErrorPlain(): boolean {
  return isErrorLine("error: mismatched types");
}

// pdd_spot: an error line with a code in brackets is an error.
//@ ensures \result === true
export function spotErrorCode(): boolean {
  return isErrorLine("error[E0308]: mismatched types");
}

// pdd_spot: an empty code, a lowercase code, a warning and an indented error are no errors.
//@ ensures \result === false
export function spotNotErrors(): boolean {
  return isErrorLine("error[]: x") || isErrorLine("error[e0308]: x") || isErrorLine("warning: unused variable") || isErrorLine(" error: x");
}

// pdd_spot: a run that exited 0 ran to its end.
//@ ensures \result === 0
export function spotRunExitZero(): number {
  return runCut(true, false, false, false, 0, [], 0);
}

// pdd_spot: a run that exited 101 with one closing count of its two errors ran to its end.
//@ ensures \result === 0
export function spotRunCounted(): number {
  return runCut(true, false, false, false, 101, [2], 3);
}

// pdd_spot: a closing count of more errors than it printed means it may not have run to its end.
//@ ensures \result === 5
export function spotRunCountShort(): number {
  return runCut(true, false, false, false, 101, [2], 2);
}

// pdd_spot: two closing counts mean it may not have run to its end.
//@ ensures \result === 5
export function spotRunTwoClosings(): number {
  return runCut(true, false, false, false, 101, [1, 1], 4);
}

// pdd_spot: an exit without a closing count means it may not have run to its end.
//@ ensures \result === 5
export function spotRunNoClosing(): number {
  return runCut(true, false, false, false, 1, [], 1);
}

// pdd_spot: a run whose output the runner cut short is cut short, even when it exited 0.
//@ ensures \result === 4
export function spotRunTruncated(): number {
  return runCut(true, false, false, true, 0, [], 0);
}

// pdd_spot: a run a signal stopped is cut short.
//@ ensures \result === 3
export function spotRunSignalled(): number {
  const noExit = -1;
  return runCut(true, false, true, false, noExit, [], 0);
}

// pdd_spot: a run stopped at its deadline is cut short, ahead of anything else.
//@ ensures \result === 2
export function spotRunDeadline(): number {
  return runCut(true, true, true, true, 0, [], 0);
}

// pdd_spot: a run that couldn't start is cut short, ahead of anything else.
//@ ensures \result === 1
export function spotRunCouldNot(): number {
  return runCut(false, true, true, true, 0, [], 0);
}

// pdd_spot: two logs with the same digests in order haven't drifted.
//@ ensures \result === 0
export function spotDriftSame(): number {
  const drift = driftOf(["a", "b"], ["a", "b"]);
  return drift.length;
}

// pdd_spot: logs of different numbers of forms have drifted, and say so first.
//@ ensures \result === true
export function spotDriftCount(): boolean {
  const drift = driftOf(["a"], ["a", "b"]);
  return drift.length > 0 && drift[0] === -1;
}

// pdd_spot: the one form whose digest differs is named, by its place.
//@ ensures \result === true
export function spotDriftForm(): boolean {
  const drift = driftOf(["a", "b", "c"], ["a", "x", "c"]);
  return drift.length === 1 && drift[0] === 1;
}
