// Where a comment, a literal, a lifetime or a label, and a number end in Rust source, as mutants.ts's scanner groups the
// text into tokens to keep its mutants out of comments and literals. These are token boundaries, not Rust's rules of what
// is valid: a raw string with more than the 255 `#`s rustc takes is still one literal here, and `'1` is still a lifetime.
// mutants.ts hands in the text as `units`, an ASCII string as long as the text in UTF-16 code units: each unit that is
// ASCII as itself, and each other as `~`. No reader compares a unit with `~`, or with anything but an ASCII literal. With
// it come three tables over the same offsets, strings of 0s and 1s that mutants.ts reads from Unicode: `nameAt`, whether a
// name's character (`XID_Continue`) starts at an offset; `startAt`, whether a name can start there (`_` or `XID_Start`);
// and `wide`, whether the character there takes two units. Each takes a byte per unit. LemmaScript's string model is
// JavaScript's on ASCII strings, so the proof's offsets are the text's UTF-16 offsets; what Unicode puts in the tables is
// trusted. This file only decides, so LemmaScript proves it (rust-lex-rules.proof.lean). Each reader gives the offset just
// past what it reads, or `at` itself when nothing of its kind starts at `at`.
//
// The functions marked "a rule" restate a reader as plain recursion. The contracts use them; mutants.ts never calls them.

/** An offset into the units, or a count of them. */
//@ type nat
type Offset = number;

/** The unit at `at`, or "" past the end. */
function unitAt(units: string, at: number): string {
  //@ type at nat
  return units.slice(at, at + 1);
}

/** Whether the table holds a 1 at `at`; false past its end. */
function flagAt(flags: string, at: number): boolean {
  //@ type at nat
  return flags.slice(at, at + 1) === "1";
}

/** Whether `u` is one of the digits 0 to 9. */
function isDigit(u: string): boolean {
  return u === "0" || u === "1" || u === "2" || u === "3" || u === "4" || u === "5" || u === "6" || u === "7" || u === "8" || u === "9";
}

/** Whether `u` goes on a number's digits: a digit or `_`, and with `hex` a letter from a to f or A to F too. */
function isDigitRun(u: string, hex: boolean): boolean {
  return isDigit(u) || u === "_" || (hex && (u === "a" || u === "b" || u === "c" || u === "d" || u === "e" || u === "f" || u === "A"
    || u === "B" || u === "C" || u === "D" || u === "E" || u === "F"));
}

/** Whether a name's character ends just before `at`: the character of two units before it when they are one, else the unit before it. */
function nameEndsBefore(nameAt: string, wide: string, at: number): boolean {
  //@ type at nat
  return at >= 2 && flagAt(wide, at - 2) ? flagAt(nameAt, at - 2) : at >= 1 && flagAt(nameAt, at - 1);
}

/** A rule: the first newline from `at` on, or the end. */
function lineEndFrom(units: string, at: number): Offset {
  //@ type at nat
  //@ decreases units.length - at
  if (at >= units.length) return units.length;
  if (unitAt(units, at) === "\n") return at;
  return lineEndFrom(units, at + 1);
}

/** A rule: just past the `*` and `/` that bring a block comment `depth` deep back to 0, reading from `scan`, or the end. */
function blockEndFrom(units: string, scan: number, depth: number): Offset {
  //@ type scan nat
  //@ type depth nat
  //@ decreases units.length - scan
  if (scan >= units.length) return units.length;
  if (unitAt(units, scan) === "/" && unitAt(units, scan + 1) === "*") return blockEndFrom(units, scan + 2, depth + 1);
  if (unitAt(units, scan) === "*" && unitAt(units, scan + 1) === "/") {
    if (depth <= 1) return scan + 2;
    return blockEndFrom(units, scan + 2, depth - 1);
  }
  return blockEndFrom(units, scan + 1, depth);
}

/**
 * A rule: just past the first `quote` from `scan` on that no backslash escapes, or, unless `lines`, just past the first
 * newline; or the end.
 */
function quotedEndFrom(units: string, scan: number, quote: string, lines: boolean): Offset {
  //@ type scan nat
  //@ decreases units.length - scan
  if (scan >= units.length) return units.length;
  if (unitAt(units, scan) === quote || (!lines && unitAt(units, scan) === "\n")) return scan + 1;
  if (unitAt(units, scan) === "\\") return quotedEndFrom(units, scan + 2, quote, lines);
  return quotedEndFrom(units, scan + 1, quote, lines);
}

/** A rule: how many `#`s follow one another from `from` on. */
function hashesFrom(units: string, from: number): Offset {
  //@ type from nat
  //@ decreases units.length - from
  if (from >= units.length || unitAt(units, from) !== "#") return 0;
  return 1 + hashesFrom(units, from + 1);
}

/** Whether the `n` units from `from` on are all `#`. */
function allHashes(units: string, from: number, n: number): boolean {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  return unitAt(units, from) === "#" && allHashes(units, from + 1, n - 1);
}

/** A rule: just past the first `"` and `hashes` `#`s from `j` on, or the end. */
function rawCloseFrom(units: string, j: number, hashes: number): Offset {
  //@ type j nat
  //@ type hashes nat
  //@ decreases units.length - j
  if (j >= units.length) return units.length;
  if (unitAt(units, j) === "\"" && allHashes(units, j + 1, hashes)) return j + 1 + hashes;
  return rawCloseFrom(units, j + 1, hashes);
}

/** A rule: the end of the run of units from `at` on that go on a number's digits (see {@link isDigitRun}). */
function digitsEndFrom(units: string, at: number, hex: boolean): Offset {
  //@ type at nat
  //@ decreases units.length - at
  if (at >= units.length || !isDigitRun(unitAt(units, at), hex)) return at;
  return digitsEndFrom(units, at + 1, hex);
}

/** A rule: just past the name that starts at `at`, read a character at a time, or `at` when no name's character is there. */
function nameEndFrom(nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  //@ decreases nameAt.length - at
  if (at >= nameAt.length || !flagAt(nameAt, at)) return at;
  if (flagAt(wide, at)) return nameEndFrom(nameAt, wide, at + 2);
  return nameEndFrom(nameAt, wide, at + 1);
}

/** Where a raw string's `#`s start when `r`, `br` or `cr` is at `at`, or `at` when none is. */
function rawHashStart(units: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) === "r") return at + 1;
  if ((unitAt(units, at) === "b" || unitAt(units, at) === "c") && unitAt(units, at + 1) === "r") return at + 2;
  return at;
}

/** How many units the quote that opens a string, byte or C string, or char or byte literal at `at` takes, or 0. */
function quoteWidth(units: string, at: number): Offset {
  //@ type at nat
  if ((unitAt(units, at) === "b" || unitAt(units, at) === "c") && unitAt(units, at + 1) === "\"") return 2;
  if (unitAt(units, at) === "\"") return 1;
  if (unitAt(units, at) === "b" && unitAt(units, at + 1) === "'") return 2;
  if (unitAt(units, at) === "'") return 1;
  return 0;
}

/** A rule: the comment that starts at `at`, as {@link rustCommentEnd} reads it. */
export function commentRule(units: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) === "/" && unitAt(units, at + 1) === "/") return lineEndFrom(units, at);
  if (unitAt(units, at) === "/" && unitAt(units, at + 1) === "*") return blockEndFrom(units, at + 2, 1);
  return at;
}

/** A rule: the literal that starts at `at`, as {@link rustLiteralEnd} reads it. */
export function literalRule(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  if (nameEndsBefore(nameAt, wide, at)) return at;
  const start = rawHashStart(units, at);
  const hashes = hashesFrom(units, start);
  if (start > at && start + hashes < at + 260 && unitAt(units, start + hashes) === "\"") return rawCloseFrom(units, start + hashes + 1, hashes);
  const quote = quoteWidth(units, at);
  if (quote === 0) return at;
  const opener = at + quote - 1;
  if (unitAt(units, opener) === "\"") return quotedEndFrom(units, opener + 1, "\"", true);
  return charRule(units, wide, at, opener);
}

/** A rule: the char or byte literal whose `'` is at `opener`, as {@link charEnd} reads it. */
function charRule(units: string, wide: string, at: number, opener: number): Offset {
  //@ type at nat
  //@ type opener nat
  if (unitAt(units, opener + 1) === "\\") return quotedEndFrom(units, opener + 1, "'", false);
  const width = flagAt(wide, opener + 1) ? 2 : 1;
  if (unitAt(units, opener + 1 + width) === "'" && unitAt(units, opener + 1) !== "\n") return opener + 2 + width;
  return at;
}

/** A rule: the lifetime or label that starts at `at`, as {@link rustLifetimeEnd} reads it. */
export function lifetimeRule(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) !== "'") return at;
  const name = unitAt(units, at + 1) === "r" && unitAt(units, at + 2) === "#" && flagAt(nameAt, at + 3) ? at + 3 : at + 1;
  if (!flagAt(nameAt, name)) return at;
  return nameEndFrom(nameAt, wide, name);
}

/** A rule: where an exponent whose `e` or `E` is at `e` ends: past its sign, if any, and its digits. */
function exponentRule(units: string, e: number): Offset {
  //@ type e nat
  if (unitAt(units, e + 1) === "+" || unitAt(units, e + 1) === "-") return digitsEndFrom(units, e + 2, false);
  return digitsEndFrom(units, e + 1, false);
}

/**
 * A rule: where a number whose digit run ends at `digits` ends before any suffix, as {@link fractionEnd} reads it: past a
 * fraction when a `.` follows that starts neither a range nor a name, with its digits and exponent if digits follow it;
 * else past an exponent; else at `digits`.
 */
function fractionRule(units: string, startAt: string, digits: number): Offset {
  //@ type digits nat
  if (unitAt(units, digits) === "." && unitAt(units, digits + 1) !== "." && !flagAt(startAt, digits + 1)) {
    if (!isDigit(unitAt(units, digits + 1))) return digits + 1;
    const stop = digitsEndFrom(units, digits + 1, false);
    if (unitAt(units, stop) === "e" || unitAt(units, stop) === "E") return exponentRule(units, stop);
    return stop;
  }
  if (unitAt(units, digits) === "e" || unitAt(units, digits) === "E") return exponentRule(units, digits);
  return digits;
}

/**
 * A rule: where the digit run of the number whose first digit is at `at` ends, as {@link integerEnd} reads it: after
 * `0b` or `0o`, after `0x` taking hex digits too, else from the unit after the first digit.
 */
function integerRule(units: string, at: number): Offset {
  //@ type at nat
  if (unitAt(units, at) === "0" && (unitAt(units, at + 1) === "b" || unitAt(units, at + 1) === "o")) return digitsEndFrom(units, at + 2, false);
  if (unitAt(units, at) === "0" && unitAt(units, at + 1) === "x") return digitsEndFrom(units, at + 2, true);
  return digitsEndFrom(units, at + 1, false);
}

/** A rule: the number that starts at `at`, as {@link rustNumberEnd} reads it. */
export function numberRule(units: string, nameAt: string, startAt: string, wide: string, at: number): Offset {
  //@ type at nat
  if (!isDigit(unitAt(units, at))) return at;
  const stop = fractionRule(units, startAt, integerRule(units, at));
  return flagAt(startAt, stop) ? nameEndFrom(nameAt, wide, stop) : stop;
}

/** The first newline from `at` on, or the end. */
function lineEnd(units: string, at: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === lineEndFrom(units, at)
  let end = at;
  while (end < units.length && units.slice(end, end + 1) !== "\n") {
    //@ invariant at <= end
    //@ invariant lineEndFrom(units, end) === lineEndFrom(units, at)
    //@ decreases units.length - end
    end = end + 1;
  }
  return end < units.length ? end : units.length;
}

/** Just past the `*` and `/` that close the block comment whose `/*` is at `at`, block comments nesting, or the end. */
function blockEnd(units: string, at: number): Offset {
  //@ type at nat
  //@ type scan nat
  //@ type depth nat
  //@ ensures \result === blockEndFrom(units, at + 2, 1)
  let depth = 1;
  let scan = at + 2;
  let open = true;
  while (open && scan < units.length) {
    //@ invariant depth >= 1
    //@ invariant open ==> blockEndFrom(units, scan, depth) === blockEndFrom(units, at + 2, 1)
    //@ invariant !open ==> scan === blockEndFrom(units, at + 2, 1)
    //@ decreases units.length - scan
    // Note: the next unit is read before the tests, so lsc's Lean calls unitAt on both sides of each && as the proof reads it.
    const next = unitAt(units, scan + 1);
    if (unitAt(units, scan) === "/" && next === "*") {
      depth = depth + 1;
      scan = scan + 2;
    } else if (unitAt(units, scan) === "*" && next === "/") {
      scan = scan + 2;
      if (depth === 1) open = false;
      else depth = depth - 1;
    } else {
      scan = scan + 1;
    }
  }
  return open ? units.length : scan;
}

/** Just past the first `quote` from `from` on that no backslash escapes, or, unless `lines`, just past the first newline; or the end. */
function quotedEnd(units: string, from: number, quote: string, lines: boolean): Offset {
  //@ type from nat
  //@ type scan nat
  //@ ensures \result === quotedEndFrom(units, from, quote, lines)
  let scan = from;
  let closed = false;
  while (!closed && scan < units.length) {
    //@ invariant !closed ==> quotedEndFrom(units, scan, quote, lines) === quotedEndFrom(units, from, quote, lines)
    //@ invariant closed ==> scan === quotedEndFrom(units, from, quote, lines)
    //@ decreases units.length + 1 - scan
    const unit = unitAt(units, scan);
    if (unit === quote || (!lines && unit === "\n")) {
      closed = true;
      scan = scan + 1;
    } else {
      scan = unit === "\\" ? scan + 2 : scan + 1;
    }
  }
  return closed ? scan : units.length;
}

/** How many `#`s follow one another from `from` on. */
function hashCount(units: string, from: number): Offset {
  //@ type from nat
  //@ type n nat
  //@ ensures \result === hashesFrom(units, from)
  let n = 0;
  while (from + n < units.length && units.slice(from + n, from + n + 1) === "#") {
    //@ invariant hashesFrom(units, from) === n + hashesFrom(units, from + n)
    //@ decreases units.length - (from + n)
    n = n + 1;
  }
  return n;
}

/** Just past the first `"` and `hashes` `#`s from `j` on, or the end. */
function rawClose(units: string, j: number, hashes: number): Offset {
  //@ type j nat
  //@ type hashes nat
  //@ type scan nat
  //@ ensures \result === rawCloseFrom(units, j, hashes)
  let scan = j;
  let closed = false;
  while (!closed && scan < units.length) {
    //@ invariant j <= scan
    //@ invariant !closed ==> rawCloseFrom(units, scan, hashes) === rawCloseFrom(units, j, hashes)
    //@ invariant closed ==> scan + 1 + hashes === rawCloseFrom(units, j, hashes)
    //@ decreases units.length - scan + (closed ? 0 : 1)
    // The `#`s are read only after a quote, so a long raw string costs one pass and not one per `#`.
    if (unitAt(units, scan) === "\"" && allHashes(units, scan + 1, hashes)) closed = true;
    else scan = scan + 1;
  }
  return closed ? scan + 1 + hashes : units.length;
}

/** The end of the run of units from `at` on that go on a number's digits. */
function digitsEnd(units: string, at: number, hex: boolean): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === digitsEndFrom(units, at, hex)
  let end = at;
  let going = true;
  while (going && end < units.length) {
    //@ invariant going ==> digitsEndFrom(units, end, hex) === digitsEndFrom(units, at, hex)
    //@ invariant !going ==> end === digitsEndFrom(units, at, hex)
    //@ decreases units.length - end + (going ? 1 : 0)
    if (isDigitRun(unitAt(units, end), hex)) end = end + 1;
    else going = false;
  }
  return end;
}

/** Just past the name that starts at `at`, read a character at a time, or `at` when no name's character is there. */
function nameEnd(nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === nameEndFrom(nameAt, wide, at)
  let end = at;
  let going = true;
  while (going && end < nameAt.length) {
    //@ invariant going ==> nameEndFrom(nameAt, wide, end) === nameEndFrom(nameAt, wide, at)
    //@ invariant !going ==> end === nameEndFrom(nameAt, wide, at)
    //@ decreases nameAt.length - end + (going ? 1 : 0)
    if (!flagAt(nameAt, end)) going = false;
    else if (flagAt(wide, end)) end = end + 2;
    else end = end + 1;
  }
  return end;
}

/** Where an exponent whose `e` or `E` is at `e` ends: past its sign, if any, and its digits. */
function exponentEnd(units: string, e: number): Offset {
  //@ type e nat
  //@ ensures \result === exponentRule(units, e)
  if (unitAt(units, e + 1) === "+" || unitAt(units, e + 1) === "-") return digitsEnd(units, e + 2, false);
  return digitsEnd(units, e + 1, false);
}

/**
 * The end of the char or byte literal that opened at `at`, its `'` at `opener`, or `at` when none does: an escape runs to
 * its quote or past its line's end, and one character, of one unit or two, needs a `'` after it.
 */
function charEnd(units: string, wide: string, at: number, opener: number): Offset {
  //@ type at nat
  //@ type opener nat
  //@ ensures \result === charRule(units, wide, at, opener)
  if (unitAt(units, opener + 1) === "\\") return quotedEnd(units, opener + 1, "'", false);
  const width = flagAt(wide, opener + 1) ? 2 : 1;
  if (unitAt(units, opener + 1 + width) === "'" && unitAt(units, opener + 1) !== "\n") return opener + 2 + width;
  return at;
}

/** Where the digit run of the number whose first digit is at `at` ends (see {@link integerRule}). */
function integerEnd(units: string, at: number): Offset {
  //@ type at nat
  //@ ensures \result === integerRule(units, at)
  if (unitAt(units, at) === "0" && (unitAt(units, at + 1) === "b" || unitAt(units, at + 1) === "o")) return digitsEnd(units, at + 2, false);
  if (unitAt(units, at) === "0" && unitAt(units, at + 1) === "x") return digitsEnd(units, at + 2, true);
  return digitsEnd(units, at + 1, false);
}

/** Where a number whose digit run ends at `digits` ends before any suffix (see {@link fractionRule}). */
function fractionEnd(units: string, startAt: string, digits: number): Offset {
  //@ type digits nat
  //@ ensures \result === fractionRule(units, startAt, digits)
  if (unitAt(units, digits) === "." && unitAt(units, digits + 1) !== "." && !flagAt(startAt, digits + 1)) {
    if (!isDigit(unitAt(units, digits + 1))) return digits + 1;
    const stop = digitsEnd(units, digits + 1, false);
    if (unitAt(units, stop) === "e" || unitAt(units, stop) === "E") return exponentEnd(units, stop);
    return stop;
  }
  if (unitAt(units, digits) === "e" || unitAt(units, digits) === "E") return exponentEnd(units, digits);
  return digits;
}

/**
 * The end of the comment that starts at `at`, or `at` when none does. A line or doc comment runs to its line's end, not
 * taking the newline; block comments nest, and one left open runs to the end.
 */
export function rustCommentEnd(units: string, at: number): Offset {
  //@ type at nat
  // A line comment ends at its line's end, and block comments nest, one left open running to the end
  //@ ensures \result === commentRule(units, at)
  if (unitAt(units, at) === "/" && unitAt(units, at + 1) === "/") return lineEnd(units, at);
  if (unitAt(units, at) === "/" && unitAt(units, at + 1) === "*") return blockEnd(units, at);
  return at;
}

/**
 * The end of the literal that starts at `at`, or `at` when none does, and none does just after a name's character. A
 * string, byte string or C string runs on over escapes and lines to its unescaped quote. A raw string (`r"…"`, `br#"…"#`,
 * `cr##"…"##`) takes any number of `#`s, as long as its opening quote is at most 259 units past `at`, and ends only at a
 * quote and as many `#`s as opened it. Either, left open, runs to the end. A `'`, or `b'`, opens a char or byte literal
 * only before an escape or before one character, of one unit or two, and a `'`. An escaped one runs to its quote, a
 * backslash taking the next unit with it, a newline too; an unescaped newline ends it, taken with it; or it runs to the end.
 */
export function rustLiteralEnd(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  //@ type hashes nat
  // A raw string ends at its quote and hashes, a string at its unescaped quote, either at the end if left open; a quote opens a char only before an escape or one character and a quote
  //@ ensures \result === literalRule(units, nameAt, wide, at)
  if (nameEndsBefore(nameAt, wide, at)) return at;
  const start = rawHashStart(units, at);
  // The `#`s are counted only after a raw string's prefix, so a long run of `#`s costs one pass and not one per `#`.
  if (start > at) {
    const hashes = hashCount(units, start);
    if (start + hashes < at + 260 && unitAt(units, start + hashes) === "\"") return rawClose(units, start + hashes + 1, hashes);
  }
  const quote = quoteWidth(units, at);
  if (quote === 0) return at;
  const opener = at + quote - 1;
  if (unitAt(units, opener) === "\"") return quotedEnd(units, opener + 1, "\"", true);
  return charEnd(units, wide, at, opener);
}

/**
 * The end of the lifetime or label that starts at `at`, or `at` when none does: a `'` and a run of name's characters, as
 * in `&'a T` or `'outer: loop`, the run raw (`'r#a`) when a name's character follows the `r#`. The run's first character
 * needn't be one that can start a name, so `'1` is one too. mutants.ts reads a literal first, so a char literal is never one.
 */
export function rustLifetimeEnd(units: string, nameAt: string, wide: string, at: number): Offset {
  //@ type at nat
  // A quote and a run of name's characters is a lifetime or a label, raw after r#, whether or not its first can start a name
  //@ ensures \result === lifetimeRule(units, nameAt, wide, at)
  if (unitAt(units, at) !== "'") return at;
  const name = unitAt(units, at + 1) === "r" && unitAt(units, at + 2) === "#" && flagAt(nameAt, at + 3) ? at + 3 : at + 1;
  if (!flagAt(nameAt, name)) return at;
  return nameEnd(nameAt, wide, name);
}

/**
 * The end of the number that starts at `at`, or `at` when no digit is there, as the mutation scanner groups one: its run
 * of digits and `_`s, after a base prefix (`0x`, `0o`, `0b`), hex digits only after `0x`; a fraction when a `.` follows
 * that starts neither a range nor a name, so `1.5`, `2.` and the `0.1` of `x.0.1` are each one number, while `1..3` and
 * `1.max(2)` aren't; an exponent (`1e-3`); and, when a name can start where that ends, the name as its suffix (`1u32`,
 * `1.5f64`, `0.5real`). So the run of `1ab.5` stops at `a`, and the number is `1ab`, its suffix `ab`. This needn't be
 * where rustc's lexer ends a number: `0x.1` is one number here, while rustc's ends an empty hex number before the dot.
 */
export function rustNumberEnd(units: string, nameAt: string, startAt: string, wide: string, at: number): Offset {
  //@ type at nat
  // A number runs over its base prefix, digit run, fraction, exponent and any name after them as its suffix, never a range's dots or a method's name
  //@ ensures \result === numberRule(units, nameAt, startAt, wide, at)
  if (!isDigit(unitAt(units, at))) return at;
  const stop = fractionEnd(units, startAt, integerEnd(units, at));
  if (flagAt(startAt, stop)) return nameEnd(nameAt, wide, stop);
  return stop;
}

// Each SPOT below passes the units as mutants.ts does, an astral character's two as `~~`, and empty tables where no
// name's character and no character of two units matters: a table reads false past its end.

// pdd_spot: a line comment runs to its line's end and stops before the newline: in `//a`, a newline and `b`, at unit 3.
//@ ensures \result === 3
export function spotLineCommentStopsBeforeItsNewline(): Offset {
  return rustCommentEnd("//a\nb", 0);
}

// pdd_spot: block comments nest: `/*/**/*/x` closes at the `*/` that matches its opener, unit 8, not at the inner one.
//@ ensures \result === 8
export function spotBlockCommentsNest(): Offset {
  return rustCommentEnd("/*/**/*/x", 0);
}

// pdd_spot: a block comment left open runs to the end, and the `*` of its own `/*` doesn't close it: `/*/ x` ends at unit 5.
//@ ensures \result === 5
export function spotOpenBlockCommentRunsToTheEnd(): Offset {
  return rustCommentEnd("/*/ x", 0);
}

// pdd_spot: a slash before anything but a slash or a star opens no comment.
//@ ensures \result === 0
export function spotSlashOpensNoComment(): Offset {
  return rustCommentEnd("/ //", 0);
}

// pdd_spot: a raw string runs past a plain quote inside it to the quote and hash that close it: `r#"a"b"#x` ends at unit 8.
//@ ensures \result === 8
export function spotRawStringClosesAtItsHashes(): Offset {
  return rustLiteralEnd("r#\"a\"b\"#x", "", "", 0);
}

// pdd_spot: a raw string with two hashes runs past a quote and one hash: `r##"a"#b"##x` ends at unit 11.
//@ ensures \result === 11
export function spotRawStringNeedsAllItsHashes(): Offset {
  return rustLiteralEnd("r##\"a\"#b\"##x", "", "", 0);
}

// pdd_spot: a raw string's opening quote may be 259 units past its `r`, so `r`, 258 `#`s and an open quote run to the end,
// unit 260; with 259 `#`s the quote is 260 units past it and no literal starts.
//@ ensures \result === [260, 0]
export function spotRawQuoteWithin260(): Offset[] {
  const h16 = "################";
  const h64 = h16 + h16 + h16 + h16;
  const h256 = h64 + h64 + h64 + h64;
  return [
    rustLiteralEnd("r" + h256 + "##\"", "", "", 0),
    rustLiteralEnd("r" + h256 + "###\"", "", "", 0),
  ];
}

// pdd_spot: `br"a"x` and `cr#""#x` are raw strings, ending at units 5 and 6; `rb"a"` is none, as rb is no prefix.
//@ ensures \result === [5, 6, 0]
export function spotByteAndCRawStrings(): Offset[] {
  return [
    rustLiteralEnd("br\"a\"x", "", "", 0),
    rustLiteralEnd("cr#\"\"#x", "", "", 0),
    rustLiteralEnd("rb\"a\"", "", "", 0),
  ];
}

// pdd_spot: a string runs past an escaped quote and over a line to its own quote: `"a\"b`, a newline and `c"x` end at unit 8.
//@ ensures \result === 8
export function spotStringRunsOverEscapesAndLines(): Offset {
  return rustLiteralEnd("\"a\\\"b\nc\"x", "", "", 0);
}

// pdd_spot: `b"x"` and `c"x"` are strings to unit 4, and a string left open, `"ab`, runs to the end, unit 3.
//@ ensures \result === [4, 4, 3]
export function spotByteAndCStrings(): Offset[] {
  return [
    rustLiteralEnd("b\"x\" ", "", "", 0),
    rustLiteralEnd("c\"x\" ", "", "", 0),
    rustLiteralEnd("\"ab", "", "", 0),
  ];
}

// pdd_spot: one character between quotes is a char literal, `'a'` to unit 3, and `b'a'` a byte literal to unit 4; `c'a'` is none.
//@ ensures \result === [3, 4, 0]
export function spotCharAndByteLiterals(): Offset[] {
  return [
    rustLiteralEnd("'a' ", "", "", 0),
    rustLiteralEnd("b'a' ", "", "", 0),
    rustLiteralEnd("c'a'", "", "", 0),
  ];
}

// pdd_spot: an escaped char runs to its quote or past its line's end: `'\'' ` ends at unit 4, and `'\x`, a newline and `y'` at unit 4.
//@ ensures \result === [4, 4]
export function spotEscapedCharStopsAtItsLine(): Offset[] {
  return [
    rustLiteralEnd("'\\'' ", "", "", 0),
    rustLiteralEnd("'\\x\ny'", "", "", 0),
  ];
}

// pdd_spot: a char of two units is one character: `'😀'` is a char literal to unit 4, while two narrow units between quotes are none.
//@ ensures \result === [4, 0]
export function spotWideCharIsOneCharacter(): Offset[] {
  return [
    rustLiteralEnd("'~~'", "", "0100", 0),
    rustLiteralEnd("'ab'", "", "", 0),
  ];
}

// pdd_spot: a quote before a newline and a quote is no char literal.
//@ ensures \result === 0
export function spotNewlineIsNoChar(): Offset {
  return rustLiteralEnd("'\n'", "", "", 0);
}

// pdd_spot: no literal starts just after a name's character, `a"x"` at unit 1, nor after an astral one, `𝑥"x"` at unit 2; after an emoji one does, to unit 5.
//@ ensures \result === [1, 2, 5]
export function spotNoLiteralAfterAName(): Offset[] {
  return [
    rustLiteralEnd("a\"x\"", "1010", "", 1),
    rustLiteralEnd("~~\"x\"", "10010", "10000", 2),
    rustLiteralEnd("~~\"x\"", "00010", "10000", 2),
  ];
}

// pdd_spot: a quote and a name is a lifetime or a label: `'ab:` ends at unit 3.
//@ ensures \result === 3
export function spotLifetime(): Offset {
  return rustLifetimeEnd("'ab:", "0110", "", 0);
}

// pdd_spot: `'r#a` is a raw lifetime to unit 4, `'r#+` the lifetime `'r` to unit 2, and a quote before a space no lifetime.
//@ ensures \result === [4, 2, 0]
export function spotRawLifetime(): Offset[] {
  return [
    rustLifetimeEnd("'r#a ", "01010", "", 0),
    rustLifetimeEnd("'r#+", "0100", "", 0),
    rustLifetimeEnd("' a", "001", "", 0),
  ];
}

// pdd_spot: a number runs over every digit and `_`: `1234567890_;` ends at unit 11.
//@ ensures \result === 11
export function spotDecimalDigits(): Offset {
  return rustNumberEnd("1234567890_;", "", "", "", 0);
}

// pdd_spot: a hexadecimal number runs over every hex digit and stops at `g`: `0x0123456789abcdefABCDEF_g` ends at unit 25.
//@ ensures \result === 25
export function spotHexDigits(): Offset {
  return rustNumberEnd("0x0123456789abcdefABCDEF_g", "", "", "", 0);
}

// pdd_spot: `0b12;` and `0o7;` take their digits, to units 4 and 3, and a decimal number stops before a hex letter: `1ab.5` is `1ab`.
//@ ensures \result === [4, 3, 3]
export function spotBasePrefixes(): Offset[] {
  return [
    rustNumberEnd("0b12;", "", "", "", 0),
    rustNumberEnd("0o7;", "", "", "", 0),
    rustNumberEnd("1ab.5", "11101", "01100", "", 0),
  ];
}

// pdd_spot: `1.5` is one number to unit 3 and `2.` to unit 2, while `1..3`, `1.max` and `2._x` stop at their dot.
//@ ensures \result === [3, 2, 1, 1, 1]
export function spotFractions(): Offset[] {
  return [
    rustNumberEnd("1.5;", "", "", "", 0),
    rustNumberEnd("2. ", "", "", "", 0),
    rustNumberEnd("1..3", "", "", "", 0),
    rustNumberEnd("1.max", "10111", "00111", "", 0),
    rustNumberEnd("2._x", "1011", "0011", "", 0),
  ];
}

// pdd_spot: an exponent takes its sign and digits: `1e-3` ends at unit 4, `1.5E+2` at 6, and `1e;` at 2.
//@ ensures \result === [4, 6, 2]
export function spotExponents(): Offset[] {
  return [
    rustNumberEnd("1e-3;", "", "", "", 0),
    rustNumberEnd("1.5E+2", "", "", "", 0),
    rustNumberEnd("1e;", "", "", "", 0),
  ];
}

// pdd_spot: a name after a number is its suffix: `1u32` ends at unit 4 and `1.5f64;` at 6.
//@ ensures \result === [4, 6]
export function spotSuffixes(): Offset[] {
  return [
    rustNumberEnd("1u32", "1111", "0100", "", 0),
    rustNumberEnd("1.5f64;", "1011110", "0001000", "", 0),
  ];
}

// pdd_spot: no number starts at a letter or a dot.
//@ ensures \result === [0, 0]
export function spotNoDigitNoNumber(): Offset[] {
  return [
    rustNumberEnd("a1", "11", "10", "", 0),
    rustNumberEnd(".5", "01", "", "", 0),
  ];
}
