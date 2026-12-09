/**
 * How pdd-kit finds its own process group in the text of Linux's `/proc/self/stat`, kept apart from reading the file so
 * that it is proved with LemmaScript.
 *
 * The text reads `pid (comm) state ppid pgrp …`. `comm`, the program's name, can hold spaces and parentheses, so the
 * fields are counted after the last `)`: the group is the third run of characters other than white space after it. The
 * pure functions below are the specification, and run only in this file's proofs and tests; `statGroupId` is the reader
 * pdd-kit runs, a set of loops.
 *
 * The proof covers the whole answer `statGroupId` gives for a text, not the fields it skips: it doesn't check that the
 * state or the parent is well formed. It counts Unicode characters where Node counts UTF-16 code units, so an index
 * means something else in each and only the answer carries over. A text with an unpaired surrogate has no value in the
 * proof, and is checked in Node only, by `test/process-stat-rules-domain.test.ts`.
 */

/** Whether `c` is one of the 25 characters JavaScript's `\s` and `trimStart` count as white space. */
//@ pure
export function isStatSpace(c: string): boolean {
  // Note: a call is the function itself, which the scans' proofs rely on.
  //@ ensures \result === isStatSpace(c)
  return (
    c === " " ||
    c === "\t" ||
    c === "\n" ||
    c === "\u000b" ||
    c === "\u000c" ||
    c === "\r" ||
    c === "\u00a0" ||
    c === "\u1680" ||
    c === "\u2000" ||
    c === "\u2001" ||
    c === "\u2002" ||
    c === "\u2003" ||
    c === "\u2004" ||
    c === "\u2005" ||
    c === "\u2006" ||
    c === "\u2007" ||
    c === "\u2008" ||
    c === "\u2009" ||
    c === "\u200a" ||
    c === "\u2028" ||
    c === "\u2029" ||
    c === "\u202f" ||
    c === "\u205f" ||
    c === "\u3000" ||
    c === "\ufeff"
  );
}

/** One past the index of the last `)` among the first `n` characters of `stat`, or 0 when they hold none. */
//@ pure
export function parenEnd(stat: string, n: number): number {
  //@ type \result nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (stat.slice(n - 1, n) === ")") return n;
  return parenEnd(stat, n - 1);
}

/** The first index from `i` whose character isn't white space, or the length of `text` when there is none. */
//@ pure
export function spaceEnd(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isStatSpace(text.slice(i, i + 1))) return spaceEnd(text, i + 1);
  return i;
}

/** The first index from `i` whose character is white space, or the length of `text` when there is none. */
//@ pure
export function wordEnd(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isStatSpace(text.slice(i, i + 1))) return i;
  return wordEnd(text, i + 1);
}

/** Whether every character of `text` from index `i` up to `j` is an ASCII digit. */
//@ pure
export function allDigits(text: string, i: number, j: number): boolean {
  //@ type i nat
  //@ type j nat
  //@ decreases j
  if (j <= i) return true;
  if ("0123456789".indexOf(text.slice(j - 1, j)) < 0) return false;
  return allDigits(text, i, j - 1);
}

/** The number the ASCII digits of `text` from index `i` up to `j` spell. */
//@ pure
export function digitsValue(text: string, i: number, j: number): number {
  //@ type i nat
  //@ type j nat
  //@ decreases j
  if (j <= i) return 0;
  return digitsValue(text, i, j - 1) * 10 + "0123456789".indexOf(text.slice(j - 1, j));
}

/**
 * The process group `stat` names: the third run of characters other than white space after the last `)`, when the
 * text goes on after the run before it, the run is ASCII digits, and they spell a number from 1 to 2147483647, the
 * largest signed 32-bit PID. 0 when there is none.
 */
//@ pure
export function statGroupOf(stat: string): number {
  const close = parenEnd(stat, stat.length);
  if (close === 0) return 0;
  const stateEnd = wordEnd(stat, spaceEnd(stat, close));
  if (stateEnd >= stat.length) return 0;
  const parentEnd = wordEnd(stat, spaceEnd(stat, stateEnd));
  if (parentEnd >= stat.length) return 0;
  const groupStart = spaceEnd(stat, parentEnd);
  const groupEnd = wordEnd(stat, groupStart);
  if (groupStart >= groupEnd || !allDigits(stat, groupStart, groupEnd)) return 0;
  const value = digitsValue(stat, groupStart, groupEnd);
  if (value < 1 || value > 2147483647) return 0;
  return value;
}

/** One past the index of the last `)` in `stat`, or 0 when it holds none. */
function lastParenEnd(stat: string): number {
  //@ type \result nat
  //@ type n nat
  //@ ensures \result === parenEnd(stat, stat.length)
  let n = stat.length;
  while (n > 0 && stat.slice(n - 1, n) !== ")") {
    //@ invariant n <= stat.length
    //@ invariant parenEnd(stat, n) === parenEnd(stat, stat.length)
    //@ decreases n
    n = n - 1;
  }
  return n;
}

/** The first index from `i` whose character isn't white space, or the length of `text`. */
function skipSpace(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ type k nat
  //@ requires i <= text.length
  //@ ensures \result === spaceEnd(text, i)
  let k = i;
  let more = k < text.length && isStatSpace(text.slice(k, k + 1));
  while (more) {
    //@ invariant i <= k && k <= text.length
    //@ invariant spaceEnd(text, k) === spaceEnd(text, i)
    //@ invariant more === (k < text.length && isStatSpace(text.slice(k, k + 1)))
    //@ decreases text.length - k
    k = k + 1;
    more = k < text.length && isStatSpace(text.slice(k, k + 1));
  }
  return k;
}

/** The first index from `i` whose character is white space, or the length of `text`. */
function skipWord(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ type k nat
  //@ requires i <= text.length
  //@ ensures \result === wordEnd(text, i)
  let k = i;
  let more = k < text.length && !isStatSpace(text.slice(k, k + 1));
  while (more) {
    //@ invariant i <= k && k <= text.length
    //@ invariant wordEnd(text, k) === wordEnd(text, i)
    //@ invariant more === (k < text.length && !isStatSpace(text.slice(k, k + 1)))
    //@ decreases text.length - k
    k = k + 1;
    more = k < text.length && !isStatSpace(text.slice(k, k + 1));
  }
  return k;
}

/**
 * The number the characters of `text` from `i` up to `j` spell, when they are ASCII digits and spell a number from 1
 * to 2147483647, and 0 otherwise. The running value stops growing once it passes 2147483647, so it stays a safe integer.
 */
function groupFromDigits(text: string, i: number, j: number): number {
  //@ type i nat
  //@ type j nat
  //@ type k nat
  //@ requires i < j && j <= text.length
  //@ ensures (allDigits(text, i, j) && 1 <= digitsValue(text, i, j) && digitsValue(text, i, j) <= 2147483647) ==> \result === digitsValue(text, i, j)
  //@ ensures !(allDigits(text, i, j) && 1 <= digitsValue(text, i, j) && digitsValue(text, i, j) <= 2147483647) ==> \result === 0
  let value = 0;
  let k = i;
  while (k < j && "0123456789".indexOf(text.slice(k, k + 1)) >= 0) {
    //@ invariant i <= k && k <= j
    //@ invariant allDigits(text, i, k)
    //@ invariant digitsValue(text, i, k) <= 2147483647 ==> value === digitsValue(text, i, k)
    //@ invariant digitsValue(text, i, k) > 2147483647 ==> value > 2147483647
    //@ invariant 0 <= value && value <= 21474836479
    //@ decreases j - k
    const digit = "0123456789".indexOf(text.slice(k, k + 1));
    if (value <= 2147483647) value = value * 10 + digit;
    k = k + 1;
  }
  if (k < j || value > 2147483647) return 0;
  return value;
}

/** The process group the text of `/proc/self/stat` names, from 1 to 2147483647, or 0 when it names none. */
export function statGroupId(stat: string): number {
  // The stat reader takes the third field after the last closing parenthesis and returns 0 unless it is ASCII digits that spell a number from 1 to 2147483647
  //@ ensures \result === statGroupOf(stat)
  const close = lastParenEnd(stat);
  if (close === 0) return 0;
  const stateEnd = skipWord(stat, skipSpace(stat, close));
  if (stateEnd >= stat.length) return 0;
  const parentEnd = skipWord(stat, skipSpace(stat, stateEnd));
  if (parentEnd >= stat.length) return 0;
  const groupStart = skipSpace(stat, parentEnd);
  const groupEnd = skipWord(stat, groupStart);
  if (groupStart >= groupEnd) return 0;
  return groupFromDigits(stat, groupStart, groupEnd);
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by
// process-stat-rules.test.ts. They sit here, beside the helper statGroupId's contract names: lsc 0.6.6 writes an
// imported function's contract into another module with that helper unqualified and without its module, so a spot in
// process-stat-rules.test.ts can't build.

// pdd_spot: the group is the fifth field of an ordinary stat line.
//@ ensures \result === 5
export function spotPlainLine(): number {
  return statGroupId("7 (sh) S 1 5 5 0");
}

// pdd_spot: a program name holding a space and a closing parenthesis doesn't shift the fields.
//@ ensures \result === 99
export function spotNameWithParenthesis(): number {
  return statGroupId("42 (a) b) S 10 99 99 0");
}

// pdd_spot: a tab separates fields as a space does.
//@ ensures \result === 6
export function spotTabSeparator(): number {
  return statGroupId("4 (x)\tS\t1\t6\t0");
}

// pdd_spot: leading zeros spell the same number.
//@ ensures \result === 7
export function spotLeadingZeros(): number {
  return statGroupId("4 (x) S 1 007 0");
}

// pdd_spot: a group field that starts with digits but holds a letter names no group.
//@ ensures \result === 0
export function spotDigitsThenLetter(): number {
  return statGroupId("4 (x) S 1 5x 0");
}

// pdd_spot: 2147483647, the largest signed 32-bit PID, is a group.
//@ ensures \result === 2147483647
export function spotLargestGroup(): number {
  return statGroupId("4 (x) S 1 2147483647 0");
}

// pdd_spot: 2147483648, which wraps to a negative pid_t, names no group.
//@ ensures \result === 0
export function spotWrappingGroup(): number {
  return statGroupId("4 (x) S 1 2147483648 0");
}

// pdd_spot: group 0 names no group.
//@ ensures \result === 0
export function spotZeroGroup(): number {
  return statGroupId("4 (x) S 1 0 0");
}

// pdd_spot: a signed group names no group.
//@ ensures \result === 0
export function spotSignedGroup(): number {
  return statGroupId("4 (x) S 1 -5 0");
}

// pdd_spot: a line that ends before the group names no group.
//@ ensures \result === 0
export function spotShortLine(): number {
  return statGroupId("4 (x) S 1");
}

// pdd_spot: a line that ends in white space after the parent names no group.
//@ ensures \result === 0
export function spotEmptyGroup(): number {
  return statGroupId("4 (x) S 1 ");
}

// pdd_spot: a line with no closing parenthesis names no group.
//@ ensures \result === 0
export function spotNoParenthesis(): number {
  return statGroupId("4 x S 1 5 5");
}
