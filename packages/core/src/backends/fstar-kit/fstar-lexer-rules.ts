// The F* source scan's reading of an F* or Pulse file, as fstar-lexer.ts's port of F*'s lexer reads it: at each offset,
// the longest match among F*'s rules, a tie going to the earlier rule; what is a comment, a string's body, white space or
// a token; and where a fenced ``` block's body ends. fstar-lexer.ts hands in the text as `units`, an ASCII string as long
// as the text in UTF-16 code units: each unit that is ASCII as itself, and each other as U+007F, DEL. No rule compares a
// unit with anything but a printable ASCII literal or a line feed: white space and line breaks are read from the tables. With it come eight tables over the same offsets, strings of 0s and 1s
// that fstar-lexer.ts reads from F*'s Unicode tables, each set at a code point's first unit (see `Tables`). LemmaScript's
// string model is JavaScript's on ASCII strings, so the proof's offsets are the text's UTF-16 offsets; what Unicode puts
// in the tables is trusted. This file only decides, so LemmaScript proves it (fstar-lexer-rules.proof.lean).
//
// The answer is `fstarMarks`: a string as long as the text, one mark per unit. A space is white space, or the `// IN F*:`
// F* reads as white space, both kept. `#` is a comment's unit and `*` a string body's, both of which the scan blanks. A
// letter starts a token F* reads as code (`tokenLetter` says which kind), and `-` goes on with the token. `p` is a pragma
// that sets options, and `v` the string right after one, whose value is those options.
//
// The functions marked "a rule" restate a reader as plain recursion. The contracts use them; fstar-lexer.ts never calls them.

/** An offset into the units, or a count of them. */
//@ type nat
type Offset = number;

/**
 * The tables, each a string of 0s and 1s as long as the units, with a 1 at a code point's first unit when it is: a
 * name's first character (`_`, `'` or a lowercase letter), a name's character (a letter, a digit, `'` or `_`), a
 * capitalized name's first character, white space (a space, a tab, `\v`, `\f`, U+00A0, U+FEFF or Unicode's space
 * separators), a line break (`\n`, U+2028 or U+2029, and `\r`, which holds a 2 instead), a math symbol beyond ASCII, `∃`
 * or `∀`, and a character of two units.
 */
export interface Tables {
  identStart: string;
  identChar: string;
  ctorStart: string;
  white: string;
  lineBreak: string;
  math: string;
  quant: string;
  wide: string;
}

/** The token F* chose at an offset: its kind (one of the `R_` codes) and where it ends, the offset itself when none matched. */
export interface Pick {
  rule: number;
  end: number; //@ type nat
}

/** The runs the choice of a token reads, each from where it starts (see `scansRule`). */
export interface Scans {
  white: number; //@ type nat
  ident: number; //@ type nat
  block: number; //@ type nat
  lang: number; //@ type nat
  number: number; //@ type nat
  op1: number; //@ type nat
  op2: number; //@ type nat
  op3: number; //@ type nat
  op5: number; //@ type nat
  op6: number; //@ type nat
  sym1: number; //@ type nat
  sym2: number; //@ type nat
  sym3: number; //@ type nat
  tick: number; //@ type nat
}

/** One step of the reading: where the next starts, the end its reads stop at, whether a pragma waits for its options, and its marks. */
export interface Step {
  next: number; //@ type nat
  limit: number; //@ type nat
  pending: boolean;
  part: string;
}

const R_ANY = 0;
const R_CODE = 1;
const R_IDENT = 2;
const R_NAME = 3;
const R_BACKTICK = 4;
const R_WHITE = 5;
const R_EARLY = 6;
const R_BLOCK = 7;
const R_LANG = 8;
const R_KEYWORD = 9;
const R_COMMENT = 10;
const R_IN_FSTAR = 11;
const R_LINE_COMMENT = 12;
const R_STRING = 13;
const R_GREATER = 14;
const R_OPERATOR = 15;

const K_WHITE = 0;
const K_IDENT = 1;
const K_DIGIT = 2;
const K_HEX = 3;
const K_OCT = 4;
const K_BIN = 5;
const K_SYMBOL = 6;
const K_OP = 7;
const K_LINE = 8;

/** The unit at `at`, or "" at or past `limit`. */
function unitIn(units: string, limit: number, at: number): string {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === unitIn(units, limit, at)
  return at < limit ? units.slice(at, at + 1) : "";
}

/** Whether the table holds a 1 at `at`; false at or past `limit`. */
function flagIn(flags: string, limit: number, at: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === flagIn(flags, limit, at)
  return at < limit && flags.slice(at, at + 1) === "1";
}

/** Whether a line break is at `at`, before `limit`. */
function breakIn(t: Tables, limit: number, at: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === breakIn(t, limit, at)
  return at < limit && (t.lineBreak.slice(at, at + 1) === "1" || t.lineBreak.slice(at, at + 1) === "2");
}

/** Whether a carriage return is at `at`, before `limit`. */
function returnIn(t: Tables, limit: number, at: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === returnIn(t, limit, at)
  return at < limit && t.lineBreak.slice(at, at + 1) === "2";
}

/** Whether the character at `at` takes two units, both before `limit`. */
function wideIn(t: Tables, limit: number, at: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === wideIn(t, limit, at)
  return flagIn(t.wide, limit, at) && at + 2 <= limit;
}

/** Where the character at `at` ends. */
function nextIn(t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === nextIn(t, limit, at)
  return wideIn(t, limit, at) ? at + 2 : at + 1;
}

/** Where `s` ends when it is at `at`, wholly before `limit`; `at` itself when it isn't. */
function lit(units: string, limit: number, at: number, s: string): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === lit(units, limit, at, s)
  return at + s.length <= limit && units.slice(at, at + s.length) === s ? at + s.length : at;
}

/** Where `s` ends when it is at `at`, `at` being past `none`; `none` when it isn't. */
function litAfter(units: string, limit: number, at: number, s: string, none: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ type none nat
  //@ ensures \result === litAfter(units, limit, at, s, none)
  return none < at && at < lit(units, limit, at, s) ? lit(units, limit, at, s) : none;
}

/** The larger of two offsets. */
function maxOf(a: number, b: number): Offset {
  //@ type a nat
  //@ type b nat
  //@ ensures \result === maxOf(a, b)
  return a >= b ? a : b;
}

function isDigitU(u: string): boolean {
  //@ ensures \result === isDigitU(u)
  return u === "0" || u === "1" || u === "2" || u === "3" || u === "4" || u === "5" || u === "6" || u === "7" || u === "8" || u === "9";
}

function isHexU(u: string): boolean {
  //@ ensures \result === isHexU(u)
  return isDigitU(u) || u === "a" || u === "b" || u === "c" || u === "d" || u === "e" || u === "f" || u === "A" || u === "B" || u === "C"
    || u === "D" || u === "E" || u === "F";
}

function isOctU(u: string): boolean {
  //@ ensures \result === isOctU(u)
  return u === "0" || u === "1" || u === "2" || u === "3" || u === "4" || u === "5" || u === "6" || u === "7";
}

/** Whether `u` is one of F*'s operator characters, `!$%&*+-.<>=?^|~:@#\/`. */
function isOpU(u: string): boolean {
  //@ ensures \result === isOpU(u)
  return u === "!" || u === "$" || u === "%" || u === "&" || u === "*" || u === "+" || u === "-" || u === "." || u === "<" || u === ">"
    || u === "=" || u === "?" || u === "^" || u === "|" || u === "~" || u === ":" || u === "@" || u === "#" || u === "\\" || u === "/";
}

/** Whether `u` is one of F*'s symbol characters, `!~?|&=<>$@^+-*\/%.:`. */
function isSymbolU(u: string): boolean {
  //@ ensures \result === isSymbolU(u)
  return u === "!" || u === "~" || u === "?" || u === "|" || u === "&" || u === "=" || u === "<" || u === ">" || u === "$" || u === "@"
    || u === "^" || u === "+" || u === "-" || u === "*" || u === "/" || u === "%" || u === "." || u === ":";
}

/** Whether the character at `at`, before `limit`, is of the run kind `kind` (one of the `K_` codes). */
function inClass(units: string, t: Tables, limit: number, at: number, kind: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === inClass(units, t, limit, at, kind)
  if (kind === K_WHITE) return flagIn(t.white, limit, at);
  if (kind === K_IDENT) return flagIn(t.identChar, limit, at);
  if (kind === K_LINE) return at < limit && !breakIn(t, limit, at);
  if (kind === K_DIGIT) return isDigitU(unitIn(units, limit, at));
  if (kind === K_HEX) return isHexU(unitIn(units, limit, at));
  if (kind === K_OCT) return isOctU(unitIn(units, limit, at));
  if (kind === K_BIN) return unitIn(units, limit, at) === "0" || unitIn(units, limit, at) === "1";
  if (kind === K_SYMBOL) return isSymbolU(unitIn(units, limit, at));
  return isOpU(unitIn(units, limit, at));
}

/** A rule: the end of the run of characters of kind `kind` from `at` on, a character at a time; `at` when none is there. */
function runRule(units: string, t: Tables, limit: number, at: number, kind: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === runRule(units, t, limit, at, kind)
  //@ decreases limit - at
  if (at >= limit || !inClass(units, t, limit, at, kind)) return at;
  if (wideIn(t, limit, at)) return runRule(units, t, limit, at + 2, kind);
  return runRule(units, t, limit, at + 1, kind);
}

/** The end of the run of characters of kind `kind` from `at` on. */
function run(units: string, t: Tables, limit: number, at: number, kind: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === runRule(units, t, limit, at, kind)
  let scan: Offset = at;
  let going = at < limit && inClass(units, t, limit, at, kind);
  while (going) {
    //@ invariant going === (scan < limit && inClass(units, t, limit, scan, kind))
    //@ invariant runRule(units, t, limit, scan, kind) === runRule(units, t, limit, at, kind)
    //@ decreases limit - scan
    scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
    going = scan < limit && inClass(units, t, limit, scan, kind);
  }
  return scan;
}

/** A rule: `c` once for each offset from `from` up to `to`. */
function fillRule(c: string, from: number, to: number): string {
  //@ type from nat
  //@ type to nat
  //@ ensures \result === fillRule(c, from, to)
  //@ decreases to - from
  if (from >= to) return "";
  return c + fillRule(c, from + 1, to);
}

/** `c` once for each offset from `from` up to `to`. */
function fill(c: string, from: number, to: number): string {
  //@ type from nat
  //@ type to nat
  //@ ensures \result === fillRule(c, from, to)
  let out = "";
  let at: Offset = from;
  while (at < to) {
    //@ invariant out + fillRule(c, at, to) === fillRule(c, from, to)
    //@ decreases to - at
    out = out + c;
    at = at + 1;
  }
  return out;
}

/** Where the line break at `at` ends, `\r\n` being one; `at` when none is there. */
function newlineEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === newlineEnd(units, t, limit, at)
  if (returnIn(t, limit, at) && unitIn(units, limit, at + 1) === "\n") return at + 2;
  return breakIn(t, limit, at) ? nextIn(t, limit, at) : at;
}

/** Where the escape at `at` ends: `\` and one of `\"'bfntrv0`, `\x` and two hex digits, or `\u` and four; `at` when none is there. */
function escapeEnd(units: string, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === escapeEnd(units, limit, at)
  if (unitIn(units, limit, at) !== "\\") return at;
  const c = unitIn(units, limit, at + 1);
  if (c === "\\" || c === "\"" || c === "'" || c === "b" || c === "f" || c === "n" || c === "t" || c === "r" || c === "v" || c === "0") return at + 2;
  if (c === "x" && isHexU(unitIn(units, limit, at + 2)) && isHexU(unitIn(units, limit, at + 3))) return at + 4;
  if (c === "u" && isHexU(unitIn(units, limit, at + 2)) && isHexU(unitIn(units, limit, at + 3)) && isHexU(unitIn(units, limit, at + 4))
    && isHexU(unitIn(units, limit, at + 5))) return at + 6;
  return at;
}

/** Where the character or escape a character literal holds at `at` ends; `at` when none is there. */
function charEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === charEnd(units, t, limit, at)
  if (at >= limit) return at;
  if (unitIn(units, limit, at) !== "\\") return nextIn(t, limit, at);
  return escapeEnd(units, limit, at);
}

/** Where the character literal at `at` ends, `'c'`, or with `withB` `'c'B`; `at` when none is there. */
function charLiteralEnd(units: string, t: Tables, limit: number, at: number, withB: boolean): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === charLiteralEnd(units, t, limit, at, withB)
  if (unitIn(units, limit, at) !== "'") return at;
  const close = charEnd(units, t, limit, at + 1);
  if (at + 1 >= close || unitIn(units, limit, close) !== "'") return at;
  if (!withB) return close + 1;
  return unitIn(units, limit, close + 1) === "B" ? close + 2 : at;
}

/** A rule: where a comment `depth` deep, read from `at` on, closes, or `limit`; comments nest. */
function commentRule(units: string, t: Tables, limit: number, at: number, depth: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ type depth nat
  //@ ensures \result === commentRule(units, t, limit, at, depth)
  //@ decreases limit - at
  if (at >= limit || depth === 0) return at;
  if (unitIn(units, limit, at) === "(" && unitIn(units, limit, at + 1) === "*") return commentRule(units, t, limit, at + 2, depth + 1);
  if (at < newlineEnd(units, t, limit, at)) return commentRule(units, t, limit, newlineEnd(units, t, limit, at), depth);
  if (unitIn(units, limit, at) === "*" && unitIn(units, limit, at + 1) === ")") return commentRule(units, t, limit, at + 2, depth - 1);
  if (wideIn(t, limit, at)) return commentRule(units, t, limit, at + 2, depth);
  return commentRule(units, t, limit, at + 1, depth);
}

/** Where the comment whose body starts at `at` ends: comments nest, and one F* never closes ends at `limit`. */
function commentEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === commentRule(units, t, limit, at, 1)
  let scan: Offset = at;
  let depth: Offset = 1;
  while (scan < limit && depth > 0) {
    //@ invariant commentRule(units, t, limit, scan, depth) === commentRule(units, t, limit, at, 1)
    //@ decreases limit - scan
    if (unitIn(units, limit, scan) === "(" && unitIn(units, limit, scan + 1) === "*") {
      scan = scan + 2;
      depth = depth + 1;
    } else if (scan < newlineEnd(units, t, limit, scan)) {
      scan = newlineEnd(units, t, limit, scan);
    } else if (unitIn(units, limit, scan) === "*" && unitIn(units, limit, scan + 1) === ")") {
      scan = scan + 2;
      depth = depth - 1;
    } else {
      scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
    }
  }
  return scan;
}

/**
 * A rule: where the body of a string read from `at` on ends, at its closing quote or at `limit`. A backslash before a line
 * break goes on over it, and an escape is read whole, so `\"` doesn't close the string.
 */
function bodyRule(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === bodyRule(units, t, limit, at)
  //@ decreases limit - at
  if (at >= limit || unitIn(units, limit, at) === "\"") return at;
  if (unitIn(units, limit, at) === "\\" && at + 1 < newlineEnd(units, t, limit, at + 1)) return bodyRule(units, t, limit, newlineEnd(units, t, limit, at + 1));
  if (at < escapeEnd(units, limit, at)) return bodyRule(units, t, limit, escapeEnd(units, limit, at));
  if (at < newlineEnd(units, t, limit, at)) return bodyRule(units, t, limit, newlineEnd(units, t, limit, at));
  if (wideIn(t, limit, at)) return bodyRule(units, t, limit, at + 2);
  return bodyRule(units, t, limit, at + 1);
}

/** Where the body of the string whose body starts at `at` ends: at its closing quote, or at `limit` when none closes it. */
function bodyEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === bodyRule(units, t, limit, at)
  let scan: Offset = at;
  let going = at < limit && unitIn(units, limit, at) !== "\"";
  while (going) {
    //@ invariant going === (scan < limit && unitIn(units, limit, scan) !== "\"")
    //@ invariant bodyRule(units, t, limit, scan) === bodyRule(units, t, limit, at)
    //@ decreases limit - scan
    if (unitIn(units, limit, scan) === "\\" && scan + 1 < newlineEnd(units, t, limit, scan + 1)) {
      scan = newlineEnd(units, t, limit, scan + 1);
    } else if (scan < escapeEnd(units, limit, scan)) {
      scan = escapeEnd(units, limit, scan);
    } else if (scan < newlineEnd(units, t, limit, scan)) {
      scan = newlineEnd(units, t, limit, scan);
    } else {
      scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
    }
    going = scan < limit && unitIn(units, limit, scan) !== "\"";
  }
  return scan;
}

/** Whether the character at `at` can go inside a double-backtick name: one before `limit` that is no backtick and no line break. */
function tickedAt(units: string, t: Tables, limit: number, at: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === tickedAt(units, t, limit, at)
  return at < limit && unitIn(units, limit, at) !== "`" && !breakIn(t, limit, at);
}

/** A rule: where the characters of a double-backtick name read from `at` on stop, a backtick going in only before such a character. */
function tickRule(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === tickRule(units, t, limit, at)
  //@ decreases limit - at
  if (at >= limit) return at;
  if (tickedAt(units, t, limit, at)) {
    if (wideIn(t, limit, at)) return tickRule(units, t, limit, at + 2);
    return tickRule(units, t, limit, at + 1);
  }
  if (unitIn(units, limit, at) === "`" && tickedAt(units, t, limit, at + 1)) {
    if (wideIn(t, limit, at + 1)) return tickRule(units, t, limit, at + 3);
    return tickRule(units, t, limit, at + 2);
  }
  return at;
}

/** Where the characters of a double-backtick name read from `at` on stop. */
function tickStop(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === tickRule(units, t, limit, at)
  let scan: Offset = at;
  let going = at < limit && (tickedAt(units, t, limit, at) || (unitIn(units, limit, at) === "`" && tickedAt(units, t, limit, at + 1)));
  while (going) {
    //@ invariant going === (scan < limit && (tickedAt(units, t, limit, scan) || (unitIn(units, limit, scan) === "`" && tickedAt(units, t, limit, scan + 1))))
    //@ invariant tickRule(units, t, limit, scan) === tickRule(units, t, limit, at)
    //@ decreases limit - scan
    if (tickedAt(units, t, limit, scan)) {
      scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
    } else {
      scan = wideIn(t, limit, scan + 1) ? scan + 3 : scan + 2;
    }
    going = scan < limit && (tickedAt(units, t, limit, scan) || (unitIn(units, limit, scan) === "`" && tickedAt(units, t, limit, scan + 1)));
  }
  return scan;
}

/** Where the double-backtick name ``…`` at `at` ends, whose stop `stop` is; `at` when none is there. */
function tickEnd(units: string, limit: number, at: number, stop: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ type stop nat
  //@ ensures \result === tickEnd(units, limit, at, stop)
  if (at === lit(units, limit, at, "``")) return at;
  return at + 2 < stop && unitIn(units, limit, stop) === "`" && unitIn(units, limit, stop + 1) === "`" ? stop + 2 : at;
}

/** A rule: the first `//` from `at` on whose second `/` is before `end`, or `end`. */
function cutRule(units: string, at: number, end: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === cutRule(units, at, end)
  //@ decreases end - at
  if (at + 1 >= end) return end;
  if (unitIn(units, end, at) === "/" && unitIn(units, end, at + 1) === "/") return at;
  return cutRule(units, at + 1, end);
}

/** Where the token `[at, end)` stops: at its first `//`, which starts a line comment even inside an operator. */
function cut(units: string, at: number, end: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === cutRule(units, at, end)
  let scan: Offset = at;
  let going = at + 1 < end && !(unitIn(units, end, at) === "/" && unitIn(units, end, at + 1) === "/");
  while (going) {
    //@ invariant going === (scan + 1 < end && !(unitIn(units, end, scan) === "/" && unitIn(units, end, scan + 1) === "/"))
    //@ invariant cutRule(units, scan, end) === cutRule(units, at, end)
    //@ decreases end - scan
    scan = scan + 1;
    going = scan + 1 < end && !(unitIn(units, end, scan) === "/" && unitIn(units, end, scan + 1) === "/");
  }
  return scan + 1 < end ? scan : end;
}

/** A rule: the first ``` from `at` on in the whole of `units`, or its length. */
function closeRule(units: string, at: number): Offset {
  //@ type at nat
  //@ ensures \result === closeRule(units, at)
  //@ decreases units.length - at
  if (at + 3 > units.length) return units.length;
  if (at < lit(units, units.length, at, "```")) return at;
  return closeRule(units, at + 1);
}

/** The first ``` from `at` on in the whole of `units`, or its length. */
function closeFrom(units: string, at: number): Offset {
  //@ type at nat
  //@ ensures \result === closeRule(units, at)
  let scan: Offset = at;
  let going = at + 3 <= units.length && at === lit(units, units.length, at, "```");
  while (going) {
    //@ invariant going === (scan + 3 <= units.length && scan === lit(units, units.length, scan, "```"))
    //@ invariant closeRule(units, scan) === closeRule(units, at)
    //@ decreases units.length - scan
    scan = scan + 1;
    going = scan + 3 <= units.length && scan === lit(units, units.length, scan, "```");
  }
  return scan + 3 <= units.length ? scan : units.length;
}

/** The end of a number's suffix `s` after the integer that ends at `e`, `e` past `none`; `none` when it isn't there. */
function suffixAfter(units: string, limit: number, e: number, s: string, none: number): Offset {
  //@ type limit nat
  //@ type e nat
  //@ type none nat
  //@ ensures \result === suffixAfter(units, limit, e, s, none)
  return litAfter(units, limit, e, s, none);
}

/** The same with a `u` or `U` before the suffix. */
function unsignedAfter(units: string, limit: number, e: number, s: string, none: number): Offset {
  //@ type limit nat
  //@ type e nat
  //@ type none nat
  //@ ensures \result === unsignedAfter(units, limit, e, s, none)
  if (e <= none || !(unitIn(units, limit, e) === "u" || unitIn(units, limit, e) === "U")) return none;
  return litAfter(units, limit, e + 1, s, none);
}

/** The end of the suffix `s` after either integer, `j` decimal and `x` based (past `none` only when there is one). */
function intSuffix(units: string, limit: number, j: number, x: number, s: string, none: number): Offset {
  //@ type limit nat
  //@ type j nat
  //@ type x nat
  //@ type none nat
  //@ ensures \result === intSuffix(units, limit, j, x, s, none)
  return maxOf(suffixAfter(units, limit, j, s, none), suffixAfter(units, limit, x, s, none));
}

/** The same with a `u` or `U` before the suffix. */
function intUnsigned(units: string, limit: number, j: number, x: number, s: string, none: number): Offset {
  //@ type limit nat
  //@ type j nat
  //@ type x nat
  //@ type none nat
  //@ ensures \result === intUnsigned(units, limit, j, x, s, none)
  return maxOf(unsignedAfter(units, limit, j, s, none), unsignedAfter(units, limit, x, s, none));
}

/** Where the sign an exponent may take at `at` ends. */
function skipSign(units: string, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === skipSign(units, limit, at)
  return unitIn(units, limit, at) === "+" || unitIn(units, limit, at) === "-" ? at + 1 : at;
}

function isE(units: string, limit: number, at: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === isE(units, limit, at)
  return unitIn(units, limit, at) === "e" || unitIn(units, limit, at) === "E";
}

/** A rule: where the based integer at `at` ends (`0x` and hex digits, `0o` and octal ones, `0b` and binary ones), or `at`. */
function basedRule(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === basedRule(units, t, limit, at)
  if (unitIn(units, limit, at) !== "0") return at;
  const c = unitIn(units, limit, at + 1);
  const kind = c === "x" || c === "X" ? K_HEX : c === "o" || c === "O" ? K_OCT : c === "b" || c === "B" ? K_BIN : K_LINE;
  if (kind === K_LINE) return at;
  return at + 2 < runRule(units, t, limit, at + 2, kind) ? runRule(units, t, limit, at + 2, kind) : at;
}

/** Where the based integer at `at` ends, or `at`. */
function basedEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === basedRule(units, t, limit, at)
  if (unitIn(units, limit, at) !== "0") return at;
  const c = unitIn(units, limit, at + 1);
  const kind = c === "x" || c === "X" ? K_HEX : c === "o" || c === "O" ? K_OCT : c === "b" || c === "B" ? K_BIN : K_LINE;
  if (kind === K_LINE) return at;
  const digits = run(units, t, limit, at + 2, kind);
  return at + 2 < digits ? digits : at;
}

/** A rule: where the exponent at `k` ends (`e` or `E`, a sign, and one or more digits), or `none`. */
function exponentRule(units: string, t: Tables, limit: number, k: number, none: number): Offset {
  //@ type limit nat
  //@ type k nat
  //@ type none nat
  //@ ensures \result === exponentRule(units, t, limit, k, none)
  if (!isE(units, limit, k)) return none;
  const signEnd = skipSign(units, limit, k + 1);
  return signEnd < runRule(units, t, limit, signEnd, K_DIGIT) ? runRule(units, t, limit, signEnd, K_DIGIT) : none;
}

/** Where the exponent at `k` ends, or `none`. */
function exponentEnd(units: string, t: Tables, limit: number, k: number, none: number): Offset {
  //@ type limit nat
  //@ type k nat
  //@ type none nat
  //@ ensures \result === exponentRule(units, t, limit, k, none)
  if (!isE(units, limit, k)) return none;
  const signEnd = skipSign(units, limit, k + 1);
  const digits = run(units, t, limit, signEnd, K_DIGIT);
  return signEnd < digits ? digits : none;
}

/** Where an exponent's first digit at `k` ends, the shortest exponent F* rejects a name after, or `none`. */
function exponentStart(units: string, limit: number, k: number, none: number): Offset {
  //@ type limit nat
  //@ type k nat
  //@ type none nat
  //@ ensures \result === exponentStart(units, limit, k, none)
  if (!isE(units, limit, k)) return none;
  const signEnd = skipSign(units, limit, k + 1);
  return isDigitU(unitIn(units, limit, signEnd)) ? signEnd + 1 : none;
}

/** The end of the name's characters F* rejects after a number ending at `e`, `e` past `none`, or `none`. */
function badAfter(units: string, t: Tables, limit: number, e: number, none: number): Offset {
  //@ type limit nat
  //@ type e nat
  //@ type none nat
  //@ ensures \result === badAfter(units, t, limit, e, none)
  return none < e && e < runRule(units, t, limit, e, K_IDENT) ? runRule(units, t, limit, e, K_IDENT) : none;
}

/** The same, read with the loop. */
function badEnd(units: string, t: Tables, limit: number, e: number, none: number): Offset {
  //@ type limit nat
  //@ type e nat
  //@ type none nat
  //@ ensures \result === badAfter(units, t, limit, e, none)
  if (e <= none) return none;
  const name = run(units, t, limit, e, K_IDENT);
  return e < name ? name : none;
}

/**
 * The longest of F*'s number tokens at `at`, given where its runs end: `j` its decimal digits, `x` a based integer (or
 * `at`), `f` a fraction's digits after `j`'s `.` (or `at`), and `bad` the longest number followed by a name's
 * characters, which F* reads as one bad token (or `at`). An integer takes a suffix, and a fraction an `R`; F* reads no
 * other number with a fraction or an exponent as one token, unless a name's characters follow it.
 */
function numberPick(units: string, limit: number, at: number, j: number, x: number, f: number, bad: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ type j nat
  //@ type x nat
  //@ type f nat
  //@ type bad nat
  //@ ensures \result === numberPick(units, limit, at, j, x, f, bad)
  const ints = maxOf(j, x);
  const y = maxOf(intUnsigned(units, limit, j, x, "y", at), intSuffix(units, limit, j, x, "z", at));
  const y2 = intSuffix(units, limit, j, x, "y", at);
  const s = maxOf(intUnsigned(units, limit, j, x, "s", at), intSuffix(units, limit, j, x, "s", at));
  const l = maxOf(intUnsigned(units, limit, j, x, "l", at), intSuffix(units, limit, j, x, "l", at));
  const bigL = maxOf(intUnsigned(units, limit, j, x, "L", at), intSuffix(units, limit, j, x, "L", at));
  const sz = intSuffix(units, limit, j, x, "sz", at);
  const real = at < f && unitIn(units, limit, f) === "R" ? f + 1 : at;
  return maxOf(maxOf(maxOf(ints, y), maxOf(y2, s)), maxOf(maxOf(l, bigL), maxOf(maxOf(sz, real), bad)));
}

/** A rule: where F*'s longest number token at `at` ends, or `at` when no digit is there. */
function numberRule(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === numberRule(units, t, limit, at)
  if (!isDigitU(unitIn(units, limit, at))) return at;
  const j = runRule(units, t, limit, at, K_DIGIT);
  const x = basedRule(units, t, limit, at);
  const f = unitIn(units, limit, j) === "." ? runRule(units, t, limit, j + 1, K_DIGIT) : at;
  const fe = maxOf(exponentRule(units, t, limit, j, at), at < f ? exponentRule(units, t, limit, f, at) : at);
  const xLF = litAfter(units, limit, x, "LF", at);
  const fMin = unitIn(units, limit, j) === "." ? j + 1 : at;
  const feMin = at < fMin ? maxOf(exponentStart(units, limit, j, at), exponentStart(units, limit, f, at)) : exponentStart(units, limit, j, at);
  const bad = maxOf(maxOf(maxOf(badAfter(units, t, limit, j, at), badAfter(units, t, limit, x, at)), maxOf(badAfter(units, t, limit, f, at), badAfter(units, t, limit, fe, at))),
    maxOf(badAfter(units, t, limit, xLF, at), maxOf(badAfter(units, t, limit, fMin, at), badAfter(units, t, limit, feMin, at))));
  return numberPick(units, limit, at, j, x, f, bad);
}

/** Where F*'s longest number token at `at` ends, or `at` when no digit is there. */
function numberEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === numberRule(units, t, limit, at)
  if (!isDigitU(unitIn(units, limit, at))) return at;
  const j = run(units, t, limit, at, K_DIGIT);
  const x = basedEnd(units, t, limit, at);
  const f = unitIn(units, limit, j) === "." ? run(units, t, limit, j + 1, K_DIGIT) : at;
  const fe = maxOf(exponentEnd(units, t, limit, j, at), at < f ? exponentEnd(units, t, limit, f, at) : at);
  const xLF = litAfter(units, limit, x, "LF", at);
  const fMin = unitIn(units, limit, j) === "." ? j + 1 : at;
  const feMin = at < fMin ? maxOf(exponentStart(units, limit, j, at), exponentStart(units, limit, f, at)) : exponentStart(units, limit, j, at);
  const bad = maxOf(maxOf(maxOf(badEnd(units, t, limit, j, at), badEnd(units, t, limit, x, at)), maxOf(badEnd(units, t, limit, f, at), badEnd(units, t, limit, fe, at))),
    maxOf(badEnd(units, t, limit, xLF, at), maxOf(badEnd(units, t, limit, fMin, at), badEnd(units, t, limit, feMin, at))));
  return numberPick(units, limit, at, j, x, f, bad);
}

/** Where the name whose first character is at `at` ends. */
function nameRule(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === nameRule(units, t, limit, at)
  return runRule(units, t, limit, nextIn(t, limit, at), K_IDENT);
}

/** The runs the choice of a token at `at` reads, as rules. */
function scansRule(units: string, t: Tables, limit: number, at: number): Scans {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === scansRule(units, t, limit, at)
  return {
    white: runRule(units, t, limit, at, K_WHITE),
    ident: flagIn(t.identStart, limit, at) || flagIn(t.ctorStart, limit, at) ? nameRule(units, t, limit, at) : at,
    block: at < lit(units, limit, at, "```") && flagIn(t.identStart, limit, at + 3) ? nameRule(units, t, limit, at + 3) : at,
    lang: at < lit(units, limit, at, "#lang-") && flagIn(t.identStart, limit, at + 6) ? nameRule(units, t, limit, at + 6) : at,
    number: numberRule(units, t, limit, at),
    op1: runRule(units, t, limit, at + 1, K_OP),
    op2: runRule(units, t, limit, at + 2, K_OP),
    op3: runRule(units, t, limit, at + 3, K_OP),
    op5: runRule(units, t, limit, at + 5, K_OP),
    op6: runRule(units, t, limit, at + 6, K_OP),
    sym1: runRule(units, t, limit, at + 1, K_SYMBOL),
    sym2: runRule(units, t, limit, at + 2, K_SYMBOL),
    sym3: runRule(units, t, limit, at + 3, K_SYMBOL),
    tick: tickEnd(units, limit, at, at < lit(units, limit, at, "``") ? tickRule(units, t, limit, at + 2) : at),
  };
}

/** Where the name whose first character is at `at` ends. */
function nameEnd(units: string, t: Tables, limit: number, at: number): Offset {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === nameRule(units, t, limit, at)
  return run(units, t, limit, nextIn(t, limit, at), K_IDENT);
}

/** The runs the choice of a token at `at` reads. */
function scans(units: string, t: Tables, limit: number, at: number): Scans {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === scansRule(units, t, limit, at)
  const white = run(units, t, limit, at, K_WHITE);
  const ident = flagIn(t.identStart, limit, at) || flagIn(t.ctorStart, limit, at) ? nameEnd(units, t, limit, at) : at;
  const block = at < lit(units, limit, at, "```") && flagIn(t.identStart, limit, at + 3) ? nameEnd(units, t, limit, at + 3) : at;
  const lang = at < lit(units, limit, at, "#lang-") && flagIn(t.identStart, limit, at + 6) ? nameEnd(units, t, limit, at + 6) : at;
  const number = numberEnd(units, t, limit, at);
  const op1 = run(units, t, limit, at + 1, K_OP);
  const op2 = run(units, t, limit, at + 2, K_OP);
  const op3 = run(units, t, limit, at + 3, K_OP);
  const op5 = run(units, t, limit, at + 5, K_OP);
  const op6 = run(units, t, limit, at + 6, K_OP);
  const sym1 = run(units, t, limit, at + 1, K_SYMBOL);
  const sym2 = run(units, t, limit, at + 2, K_SYMBOL);
  const sym3 = run(units, t, limit, at + 3, K_SYMBOL);
  const stop = at < lit(units, limit, at, "``") ? tickStop(units, t, limit, at + 2) : at;
  return { white, ident, block, lang, number, op1, op2, op3, op5, op6, sym1, sym2, sym3, tick: tickEnd(units, limit, at, stop) };
}

/** `best`, or the token of kind `rule` ending at `e` when it is longer. */
function better(best: Pick, rule: number, e: number): Pick {
  //@ type e nat
  //@ ensures \result === better(best, rule, e)
  return e > best.end ? { rule: rule, end: e } : best;
}

/** `best`, or a keyword `kw` at `at` followed by the operator characters that end at `ops`, when that is longer. */
function keyword(units: string, limit: number, best: Pick, at: number, kw: string, ops: number): Pick {
  //@ type limit nat
  //@ type at nat
  //@ type ops nat
  //@ ensures \result === keyword(units, limit, best, at, kw, ops)
  return at < lit(units, limit, at, kw) && ops > lit(units, limit, at, kw) ? better(best, R_KEYWORD, ops) : best;
}

/** `best`, or the fixed token `s` of kind `rule` at `at`, when that is longer. */
function token(units: string, limit: number, best: Pick, at: number, rule: number, s: string): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === token(units, limit, best, at, rule, s)
  return better(best, rule, lit(units, limit, at, s));
}

/** The tokens starting with `%`, in F*'s order. */
function pickPercent(units: string, limit: number, at: number, sc: Scans): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === pickPercent(units, limit, at, sc)
  const p0: Pick = { rule: R_ANY, end: at };
  const p1 = token(units, limit, token(units, limit, p0, at, R_EARLY, "%splice"), at, R_EARLY, "%splice_t");
  return better(token(units, limit, p1, at, R_CODE, "%["), R_OPERATOR, sc.sym1);
}

/** The tokens starting with a backtick, in F*'s order. */
function pickBacktick(units: string, limit: number, at: number, sc: Scans): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === pickBacktick(units, limit, at, sc)
  const p0: Pick = { rule: R_ANY, end: at };
  const p1 = token(units, limit, token(units, limit, token(units, limit, p0, at, R_EARLY, "`%"), at, R_EARLY, "`#"), at, R_EARLY, "`@");
  return better(better(better(p1, R_BLOCK, sc.block), R_CODE, at + 1), R_BACKTICK, sc.tick);
}

/** The tokens starting with `#`, in F*'s order. */
function pickHash(units: string, limit: number, at: number, sc: Scans): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === pickHash(units, limit, at, sc)
  const p0: Pick = { rule: R_ANY, end: at };
  const p1 = token(units, limit, token(units, limit, token(units, limit, p0, at, R_EARLY, "#show-options"), at, R_EARLY, "#set-options"), at, R_EARLY, "#reset-options");
  const p2 = token(units, limit, token(units, limit, token(units, limit, p1, at, R_EARLY, "#push-options"), at, R_EARLY, "#pop-options"), at, R_EARLY, "#restart-solver");
  const p3 = token(units, limit, token(units, limit, token(units, limit, p2, at, R_EARLY, "#print-effects-graph"), at, R_EARLY, "#check"), at, R_EARLY, "#eval");
  return token(units, limit, better(p3, R_LANG, sc.lang), at, R_CODE, "#");
}

/** The tokens starting with a letter, `_` or `'`: keywords with operators after them, fixed tokens, names and capitalized names. */
function pickWord(units: string, t: Tables, limit: number, at: number, sc: Scans): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === pickWord(units, t, limit, at, sc)
  const p0: Pick = { rule: R_ANY, end: at };
  const p1 = token(units, limit, p0, at, R_EARLY, "seq![");
  const p2 = token(units, limit, token(units, limit, token(units, limit, p1, at, R_CODE, "__SOURCE_FILE__"), at, R_CODE, "__LINE__"), at, R_CODE, "__FILELINE__");
  const p3 = better(better(p2, R_CODE, charLiteralEnd(units, t, limit, at, false)), R_CODE, charLiteralEnd(units, t, limit, at, true));
  const p4 = keyword(units, limit, keyword(units, limit, keyword(units, limit, p3, at, "match", sc.op5), at, "if", sc.op2), at, "let", sc.op3);
  const p5 = keyword(units, limit, keyword(units, limit, keyword(units, limit, p4, at, "exists", sc.op6), at, "forall", sc.op6), at, "and", sc.op3);
  const ident = flagIn(t.identStart, limit, at) ? sc.ident : at;
  const name = flagIn(t.ctorStart, limit, at) ? sc.ident : at;
  return token(units, limit, token(units, limit, better(better(p5, R_IDENT, ident), R_NAME, name), at, R_CODE, "u#"), at, R_CODE, "returns$");
}

/** The tokens starting with a character beyond ASCII: white space, a line break, `∃` or `∀` and operators, names and math symbols. */
function pickWide(t: Tables, limit: number, at: number, sc: Scans, newline: number): Pick {
  //@ type limit nat
  //@ type at nat
  //@ type newline nat
  //@ ensures \result === pickWide(t, limit, at, sc, newline)
  const p0: Pick = { rule: R_ANY, end: at };
  const p1 = better(better(p0, R_WHITE, sc.white), R_WHITE, newline);
  const p2 = flagIn(t.quant, limit, at) && sc.op1 > at + 1 ? better(p1, R_KEYWORD, sc.op1) : p1;
  const ident = flagIn(t.identStart, limit, at) ? sc.ident : at;
  const name = flagIn(t.ctorStart, limit, at) ? sc.ident : at;
  return better(better(better(p2, R_IDENT, ident), R_NAME, name), R_CODE, flagIn(t.math, limit, at) ? nextIn(t, limit, at) : at);
}

/** The tokens starting with `;`, `(`, `/`, `"`, `<`, `|` or `.`. */
function pickPunctuation(units: string, limit: number, at: number, sc: Scans, u: string): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === pickPunctuation(units, limit, at, sc, u)
  const p0: Pick = { rule: R_ANY, end: at };
  if (u === ";") return token(units, limit, token(units, limit, sc.op1 > at + 1 ? better(p0, R_KEYWORD, sc.op1) : p0, at, R_CODE, ";;"), at, R_CODE, ";");
  if (u === "(") return token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_COMMENT, "(*"), at, R_CODE, "(|"), at, R_CODE, "()"), at, R_CODE, "(");
  if (u === "/") return better(token(units, limit, token(units, limit, token(units, limit, p0, at, R_IN_FSTAR, "// IN F*:"), at, R_LINE_COMMENT, "//"), at, R_CODE, "/\\"), R_OPERATOR, sc.sym1);
  if (u === "\"") return better(p0, R_STRING, at + 1);
  if (u === "<") {
    const lt = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "<|"), at, R_CODE, "<:"), at, R_CODE, "<@"), at, R_CODE, "<--"), at, R_CODE, "<-");
    return better(better(token(units, limit, lt, at, R_CODE, "<==>"), R_CODE, at + 1), R_OPERATOR, sc.sym1);
  }
  if (u === "|") {
    const bar = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "|>"), at, R_CODE, "|)"), at, R_CODE, "|>"), at, R_CODE, "|]"), at, R_CODE, "|}");
    const arrow = at < lit(units, limit, at, "|->") ? sc.sym3 : at;
    return better(better(token(units, limit, bar, at, R_CODE, "|"), R_OPERATOR, arrow), R_OPERATOR, sc.sym1);
  }
  const dot = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, ".."), at, R_CODE, "."), at, R_CODE, ".[|"), at, R_CODE, ".["), at, R_CODE, ".(|");
  const mixfix = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, dot, at, R_CODE, ".("), at, R_CODE, ".[]<-"), at, R_CODE, ".()<-"), at, R_CODE, ".(||)<-"), at, R_CODE, ".[||]<-");
  return token(units, limit, token(units, limit, token(units, limit, token(units, limit, mixfix, at, R_CODE, ".[]"), at, R_CODE, ".()"), at, R_CODE, ".(||)"), at, R_CODE, ".[||]");
}

/**
 * The tokens starting with any other character, in F*'s order: for ASCII, operator tokens, then operators of symbol
 * characters; beyond ASCII, as `pickWide` says.
 */
function pickOperator(units: string, t: Tables, limit: number, at: number, sc: Scans, u: string, newline: number): Pick {
  //@ type limit nat
  //@ type at nat
  //@ type newline nat
  //@ ensures \result === pickOperator(units, t, limit, at, sc, u, newline)
  const p0: Pick = { rule: R_ANY, end: at };
  if (u === "~") return better(token(units, limit, token(units, limit, p0, at, R_CODE, "~"), at, R_CODE, "~>"), R_OPERATOR, sc.sym1);
  if (u === "-") return better(token(units, limit, token(units, limit, p0, at, R_CODE, "-"), at, R_CODE, "->"), R_OPERATOR, sc.sym1);
  if (u === "\\") return token(units, limit, p0, at, R_CODE, "\\/");
  if (u === "$") return better(token(units, limit, token(units, limit, p0, at, R_CODE, "$:"), at, R_CODE, "$"), R_OPERATOR, sc.sym1);
  if (u === "?") return better(token(units, limit, token(units, limit, p0, at, R_CODE, "?."), at, R_CODE, "?"), R_OPERATOR, sc.sym1);
  if (u === "{") return token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "{:pattern"), at, R_CODE, "{:well-founded"), at, R_CODE, "{|"), at, R_CODE, "{");
  if (u === ":") return token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, ":"), at, R_CODE, "::"), at, R_CODE, ":=");
  if (u === "=") return better(token(units, limit, token(units, limit, p0, at, R_CODE, "="), at, R_CODE, "==>"), R_OPERATOR, sc.sym1);
  if (u === "!") return better(token(units, limit, p0, at, R_CODE, "!{"), R_OPERATOR, sc.sym1);
  if (u === "[") return token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "[@@@"), at, R_CODE, "[@@"), at, R_CODE, "[@"), at, R_CODE, "[|"), at, R_CODE, "[");
  if (u === "]" || u === ")" || u === "," || u === "}") return token(units, limit, p0, at, R_CODE, u);
  if (u === "&") return better(token(units, limit, p0, at, R_CODE, "&"), R_OPERATOR, sc.sym1);
  if (u === "@" || u === "^" || u === "+") return better(p0, R_OPERATOR, sc.sym1);
  if (u === "*") return better(better(p0, R_OPERATOR, at < lit(units, limit, at, "**") ? sc.sym2 : at), R_OPERATOR, sc.sym1);
  if (u === ">") return better(p0, R_GREATER, sc.sym1);
  return pickWide(t, limit, at, sc, newline);
}

/** F*'s choice of token at `at`, given the runs from there: the longest match among its rules, a tie going to the earlier rule. */
function choose(units: string, t: Tables, limit: number, at: number, sc: Scans): Pick {
  //@ type limit nat
  //@ type at nat
  //@ ensures \result === choose(units, t, limit, at, sc)
  const u = unitIn(units, limit, at);
  const newline = newlineEnd(units, t, limit, at);
  if (flagIn(t.white, limit, at)) return { rule: R_WHITE, end: sc.white };
  if (breakIn(t, limit, at)) return { rule: R_WHITE, end: newline };
  if (u === "%") return pickPercent(units, limit, at, sc);
  if (u === "`") return pickBacktick(units, limit, at, sc);
  if (u === "#") return pickHash(units, limit, at, sc);
  if (isDigitU(u)) return { rule: R_CODE, end: sc.number };
  if (flagIn(t.identStart, limit, at) || flagIn(t.ctorStart, limit, at)) return pickWord(units, t, limit, at, sc);
  if (u === ";" || u === "(" || u === "/" || u === "\"" || u === "<" || u === "|" || u === ".") return pickPunctuation(units, limit, at, sc, u);
  return pickOperator(units, t, limit, at, sc, u, newline);
}


/**
 * The mark a token of kind `rule` starts with: `p` for a pragma that sets options (`isOption`), `c` for a fixed token or
 * a literal, `i` a name, `n` a capitalized name, `b` a double-backtick name, `e` another early token, `k` a block's
 * fence, `l` a `#lang-` line, `w` a keyword with operator characters after it, `g` an operator after `>`, `o` another
 * operator, and `a` a character no rule takes.
 */
function tokenLetter(rule: number, isOption: boolean): string {
  //@ ensures \result === tokenLetter(rule, isOption)
  if (rule === R_EARLY) return isOption ? "p" : "e";
  if (rule === R_CODE) return "c";
  if (rule === R_IDENT) return "i";
  if (rule === R_NAME) return "n";
  if (rule === R_BACKTICK) return "b";
  if (rule === R_BLOCK) return "k";
  if (rule === R_LANG) return "l";
  if (rule === R_KEYWORD) return "w";
  if (rule === R_GREATER) return "g";
  if (rule === R_OPERATOR) return "o";
  return "a";
}

/** Whether the early token `[at, end)` is a pragma that sets options, whose string F* reads as them. */
function isOptionPragma(units: string, limit: number, at: number, end: number): boolean {
  //@ type limit nat
  //@ type at nat
  //@ type end nat
  //@ ensures \result === isOptionPragma(units, limit, at, end)
  return end === lit(units, limit, at, "#set-options") || end === lit(units, limit, at, "#reset-options") || end === lit(units, limit, at, "#push-options");
}

/** The step a token, ending at `end` (past `at`), takes when F* reads it as code or white space, from its kind `rule`. */
function tokenStep(units: string, limit: number, at: number, end: number, rule: number, pending: boolean, body: number): Step {
  //@ type limit nat
  //@ type at nat
  //@ type end nat
  //@ type body nat
  //@ ensures \result === tokenStep(units, limit, at, end, rule, pending, body)
  if (rule === R_WHITE || rule === R_IN_FSTAR) return { next: end, limit: limit, pending: pending, part: fillRule(" ", at, end) };
  if (rule === R_STRING) {
    const closed = body < limit;
    return { next: closed ? body + 1 : body, limit: limit, pending: false, part: (pending ? "v" : "s") + fillRule("*", end, body) + (closed ? "-" : "") };
  }
  const option = rule === R_EARLY && isOptionPragma(units, limit, at, end);
  return { next: end, limit: limit, pending: option, part: tokenLetter(rule, option) + fillRule("-", at + 1, end) };
}

/**
 * A rule: the step from `at`, reading up to `limit`, with `pending` saying whether a pragma that sets options waits for
 * its string. At a fenced block's close (`at` at `limit`, before the end), it is the close; otherwise F*'s token there.
 * A comment, a line comment, and an operator cut at a `//`, are blanked to their end. A ``` block's fence makes `limit`
 * its close, so its body is read as a text of its own; a string is marked to its closing quote, its body blanked.
 */
function stepRule(units: string, t: Tables, at: number, limit: number, pending: boolean): Step {
  //@ type at nat
  //@ type limit nat
  //@ ensures \result === stepRule(units, t, at, limit, pending)
  if (at >= limit) return { next: at + 3, limit: units.length, pending: false, part: "k--" };
  const pick = choose(units, t, limit, at, scansRule(units, t, limit, at));
  const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
  if (pick.rule === R_COMMENT) {
    const close = commentRule(units, t, limit, tokenEnd, 1);
    return { next: close, limit: limit, pending: pending, part: fillRule("#", at, close) };
  }
  const stop = pick.rule === R_OPERATOR || pick.rule === R_KEYWORD ? cutRule(units, at, tokenEnd) : pick.rule === R_GREATER ? cutRule(units, at + 1, tokenEnd) : tokenEnd;
  if (pick.rule === R_LINE_COMMENT || at === stop) {
    const line = at < runRule(units, t, limit, at, K_LINE) ? runRule(units, t, limit, at, K_LINE) : at + 1;
    return { next: line, limit: limit, pending: pending, part: fillRule("#", at, line) };
  }
  if (pick.rule === R_BLOCK) return { next: tokenEnd, limit: closeRule(units, tokenEnd), pending: false, part: "k" + fillRule("-", at + 1, tokenEnd) };
  return tokenStep(units, limit, at, stop, pick.rule, pending, pick.rule === R_STRING ? bodyRule(units, t, limit, tokenEnd) : tokenEnd);
}

/** `tokenStep`, with a string's body read with the loop and the marks filled with it. */
function tokenSteps(units: string, t: Tables, limit: number, at: number, stop: number, rule: number, pending: boolean, end: number): Step {
  //@ type limit nat
  //@ type at nat
  //@ type stop nat
  //@ type end nat
  //@ ensures \result === tokenStep(units, limit, at, stop, rule, pending, rule === R_STRING ? bodyRule(units, t, limit, end) : end)
  if (rule === R_WHITE || rule === R_IN_FSTAR) return { next: stop, limit: limit, pending: pending, part: fill(" ", at, stop) };
  if (rule === R_STRING) {
    const body = bodyEnd(units, t, limit, end);
    const closed = limit > body;
    return { next: closed ? body + 1 : body, limit: limit, pending: false, part: (pending ? "v" : "s") + fill("*", stop, body) + (closed ? "-" : "") };
  }
  const option = rule === R_EARLY && isOptionPragma(units, limit, at, stop);
  return { next: stop, limit: limit, pending: option, part: tokenLetter(rule, option) + fill("-", at + 1, stop) };
}

/** The step from `at`, as `stepRule` says. */
function step(units: string, t: Tables, at: number, limit: number, pending: boolean): Step {
  //@ type at nat
  //@ type limit nat
  // The step rule blanks a comment to its close, nested ones included, and a string's body to its closing quote, and marks any other token F* reads as code
  //@ ensures \result === stepRule(units, t, at, limit, pending)
  if (at >= limit) return { next: at + 3, limit: units.length, pending: false, part: "k--" };
  const pick = choose(units, t, limit, at, scans(units, t, limit, at));
  const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
  if (pick.rule === R_COMMENT) {
    const close = commentEnd(units, t, limit, tokenEnd);
    return { next: close, limit: limit, pending: pending, part: fill("#", at, close) };
  }
  let stop: Offset = tokenEnd;
  if (pick.rule === R_OPERATOR || pick.rule === R_KEYWORD) {
    stop = cut(units, at, tokenEnd);
  } else if (pick.rule === R_GREATER) {
    stop = cut(units, at + 1, tokenEnd);
  }
  if (pick.rule === R_LINE_COMMENT || at === stop) {
    const lineEnd = run(units, t, limit, at, K_LINE);
    const line = at < lineEnd ? lineEnd : at + 1;
    return { next: line, limit: limit, pending: pending, part: fill("#", at, line) };
  }
  if (pick.rule === R_BLOCK) return { next: tokenEnd, limit: closeFrom(units, tokenEnd), pending: false, part: "k" + fill("-", at + 1, tokenEnd) };
  return tokenSteps(units, t, limit, at, stop, pick.rule, pending, tokenEnd);
}


/** A rule: the marks of `units` from `at` on, as the steps from there read them (see `fstarMarks`). */
export function marksFrom(units: string, t: Tables, at: number, limit: number, pending: boolean): string {
  //@ type at nat
  //@ type limit nat
  //@ ensures \result === marksFrom(units, t, at, limit, pending)
  //@ decreases units.length - at
  if (at >= units.length) return "";
  if (at >= stepRule(units, t, at, limit, pending).next) return "";
  return stepRule(units, t, at, limit, pending).part
    + marksFrom(units, t, stepRule(units, t, at, limit, pending).next, stepRule(units, t, at, limit, pending).limit, stepRule(units, t, at, limit, pending).pending);
}

/**
 * The marks of `units`, one for each unit, as F*'s lexer reads them from the start: a space for white space and for the
 * `// IN F*:` F* reads as white space, `#` for a comment's unit, `*` for a string body's, a letter for the first unit of
 * each token F* reads as code (`p` a pragma that sets options and `v` its string; see `tokenLetter` for the others), and
 * `-` for each of a token's other units.
 */
export function fstarMarks(units: string, t: Tables): string {
  // The F* lexer rule marks the text a token at a time from its start, taking F*'s longest match each time, as the recursive reader does
  //@ ensures \result === marksFrom(units, t, 0, units.length, false)
  let marks = "";
  let at: Offset = 0;
  let limit: Offset = units.length;
  let pending = false;
  while (at < units.length) {
    //@ invariant marks + marksFrom(units, t, at, limit, pending) === marksFrom(units, t, 0, units.length, false)
    //@ decreases units.length - at
    const next = step(units, t, at, limit, pending);
    marks = marks + next.part;
    at = next.next;
    limit = next.limit;
    pending = next.pending;
  }
  return marks;
}

// The examples: the marks of short texts, with the tables fstar-lexer.ts reads for them, each proved from `fstarMarks`'s
// contract alone (fstar-lexer-rules.proof.lean) and each run in Node by fstar-lexer-rules.test.ts, whose refuted
// examples claim a wrong answer from each and must not prove.

// pdd_spot: a comment nested in another closes only where the outer one closes, and the name after it is code.
//@ ensures \result === "########i"
export function spotNestedCommentMarks(): string {
  return fstarMarks("(*(**)*)x", { identStart: "000000001", identChar: "000000001", ctorStart: "000000000", white: "000000000", lineBreak: "000000000", math: "000000000", quant: "000000000", wide: "000000000" });
}

// pdd_spot: a `(*` inside a string opens no comment: the string's quotes are a token, its body is blanked, and the name after it is code.
//@ ensures \result === "s***-i"
export function spotStringHidesComment(): string {
  return fstarMarks("\"a(*\"x", { identStart: "010001", identChar: "010001", ctorStart: "000000", white: "000000", lineBreak: "000000", math: "000000", quant: "000000", wide: "000000" });
}

// pdd_spot: a line comment is blanked up to its line feed, which stays as white space, and the next line is code again.
//@ ensures \result === "i### i"
export function spotLineCommentKeepsLineFeed(): string {
  return fstarMarks("x//a\ny", { identStart: "100101", identChar: "100101", ctorStart: "000000", white: "000000", lineBreak: "000010", math: "000000", quant: "000000", wide: "000000" });
}

// pdd_spot: `.(*` is the operator `.(` and then `*`, as F* takes the longest token first, so no comment starts there.
//@ ensures \result === "ic-oi"
export function spotDotParenIsNoComment(): string {
  return fstarMarks("x.(*y", { identStart: "10001", identChar: "10001", ctorStart: "00000", white: "00000", lineBreak: "00000", math: "00000", quant: "00000", wide: "00000" });
}

// pdd_spot: a comment F* never closes runs to the end of the text.
//@ ensures \result === "i ###########"
export function spotUnclosedCommentToEnd(): string {
  return fstarMarks("x (* unclosed", { identStart: "1000011111111", identChar: "1000011111111", ctorStart: "0000000000000", white: "0100100000000", lineBreak: "0000000000000", math: "0000000000000", quant: "0000000000000", wide: "0000000000000" });
}

// pdd_spot: a binary number's digits are 0 and 1 alone, so an & after 0b is a token of its own.
//@ ensures \result === "c-c"
export function spotBinaryDigitsOnly(): string {
  return fstarMarks("0b&", { identStart: "010", identChar: "110", ctorStart: "000", white: "000", lineBreak: "000", math: "000", quant: "000", wide: "000" });
}

// pdd_spot: a character literal holds a \u escape of four hex digits, and a B after it is part of it.
//@ ensures \result === "c--------"
export function spotUnicodeEscapeChar(): string {
  return fstarMarks("'\\u00e9'B", { identStart: "101001010", identChar: "101111111", ctorStart: "000000001", white: "000000000", lineBreak: "000000000", math: "000000000", quant: "000000000", wide: "000000000" });
}

// pdd_spot: a \u with a character other than a hex digit among its four is no escape, so no character literal starts at its quote.
//@ ensures \result === "iai-----"
export function spotBrokenUnicodeEscapeNoChar(): string {
  return fstarMarks("'\\u12z4'", { identStart: "10100101", identChar: "10111111", ctorStart: "00000000", white: "00000000", lineBreak: "00000000", math: "00000000", quant: "00000000", wide: "00000000" });
}
