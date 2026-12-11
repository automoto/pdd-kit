// The comments and strings of a file's text, for every language mutants.ts reads with one left-to-right scanner: all
// but Rust and C, which have lexers of their own. mutants.ts hands in the text's UTF-16 code units, one string each, and
// fills its masks from the spans this returns; this file only decides, so LemmaScript proves it (mask-rules.proof.lean).

/** An offset into the units. */
//@ type nat
type Offset = number;

/**
 * What {@link maskSpans} finds, as half-open spans of unit offsets. A hidden span is a comment, a string, a spec string's
 * quote or a LemmaScript `//@`; a spec span is a spec written in the code's own file.
 */
export interface MaskSpans {
  hiddenStarts: number[];
  hiddenEnds: number[];
  specStarts: number[];
  specEnds: number[];
}

/** Whether the unit at `at` is `unit`. */
//@ pure
function unitIs(units: string[], at: number, unit: string): boolean {
  //@ ensures \result === unitIs(units, at, unit)
  return 0 <= at && at < units.length && units[at] === unit;
}

/** Whether the units from `at` spell the two units `first` and `second`. */
//@ pure
function pairAt(units: string[], at: number, first: string, second: string): boolean {
  //@ ensures \result === pairAt(units, at, first, second)
  return unitIs(units, at, first) && unitIs(units, at + 1, second);
}

/** Whether the unit at `at` is a hexadecimal digit. */
//@ pure
function hexAt(units: string[], at: number): boolean {
  //@ ensures \result === hexAt(units, at)
  return unitIs(units, at, "0") || unitIs(units, at, "1") || unitIs(units, at, "2") || unitIs(units, at, "3") || unitIs(units, at, "4")
    || unitIs(units, at, "5") || unitIs(units, at, "6") || unitIs(units, at, "7") || unitIs(units, at, "8") || unitIs(units, at, "9")
    || unitIs(units, at, "a") || unitIs(units, at, "b") || unitIs(units, at, "c") || unitIs(units, at, "d") || unitIs(units, at, "e")
    || unitIs(units, at, "f") || unitIs(units, at, "A") || unitIs(units, at, "B") || unitIs(units, at, "C") || unitIs(units, at, "D")
    || unitIs(units, at, "E") || unitIs(units, at, "F");
}

/** Whether a unit is at `at` and it ends no line: anything but `\n`, `\r`, U+2028 and U+2029, as a regex's `.` reads. */
//@ pure
function lineUnitAt(units: string[], at: number): boolean {
  //@ ensures \result === lineUnitAt(units, at)
  return 0 <= at && at < units.length && !unitIs(units, at, "\n") && !unitIs(units, at, "\r") && !unitIs(units, at, "\u2028")
    && !unitIs(units, at, "\u2029");
}

/**
 * Whether the `'` at `at` opens a character literal: `'a'`, or an escape `'\n'`, `'\x41'` or `'\u{1F600}'` with one to six
 * hex digits; not a Lean prime, a Rust lifetime or a lone quote.
 */
//@ pure
function charLiteralAt(units: string[], at: number): boolean {
  //@ ensures \result === charLiteralAt(units, at)
  return (unitIs(units, at + 1, "\\") && (
    (unitIs(units, at + 2, "u") && unitIs(units, at + 3, "{") && hexAt(units, at + 4) && (
      pairAt(units, at + 5, "}", "'")
      || (hexAt(units, at + 5) && pairAt(units, at + 6, "}", "'"))
      || (hexAt(units, at + 5) && hexAt(units, at + 6) && pairAt(units, at + 7, "}", "'"))
      || (hexAt(units, at + 5) && hexAt(units, at + 6) && hexAt(units, at + 7) && pairAt(units, at + 8, "}", "'"))
      || (hexAt(units, at + 5) && hexAt(units, at + 6) && hexAt(units, at + 7) && hexAt(units, at + 8) && pairAt(units, at + 9, "}", "'"))
      || (hexAt(units, at + 5) && hexAt(units, at + 6) && hexAt(units, at + 7) && hexAt(units, at + 8) && hexAt(units, at + 9)
        && pairAt(units, at + 10, "}", "'"))))
    || (unitIs(units, at + 2, "x") && hexAt(units, at + 3) && hexAt(units, at + 4) && unitIs(units, at + 5, "'"))
    || (lineUnitAt(units, at + 2) && unitIs(units, at + 3, "'"))))
    || (!unitIs(units, at + 1, "\\") && unitIs(units, at + 2, "'") && !unitIs(units, at + 1, "'"));
}

/** Whether `language` reads `/*` block comments and backtick strings: TypeScript, JavaScript, C# and the other C-like languages. */
//@ pure
function cLike(language: string): boolean {
  //@ ensures \result === cLike(language)
  return language === "c-like" || language === "typescript" || language === "javascript" || language === "csharp";
}

/** Whether `language`'s block comments nest: Lean's `/-`, and TLA+'s and F*'s `(*`. */
//@ pure
function nests(language: string): boolean {
  //@ ensures \result === nests(language)
  return language === "lean" || language === "tla" || language === "fstar";
}

/** Whether a LemmaScript `//@` is at `at`, in TypeScript. */
//@ pure
function specLineAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === specLineAt(units, at, language)
  return language === "typescript" && pairAt(units, at, "/", "/") && unitIs(units, at + 2, "@");
}

/** Whether `language`'s line comment opens at `at`: `--` in Lean, `\*` in TLA+, `#` in Python, `//` otherwise. */
//@ pure
function lineCommentAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === lineCommentAt(units, at, language)
  return (language === "lean" && pairAt(units, at, "-", "-")) || (language === "tla" && pairAt(units, at, "\\", "*"))
    || (language === "python" && unitIs(units, at, "#"))
    || (language !== "lean" && language !== "tla" && language !== "python" && pairAt(units, at, "/", "/"));
}

/** Whether `language`'s block comment opens at `at`: `/-` in Lean, `(*` in TLA+ and F*, `/*` in C-like languages. */
//@ pure
function blockOpenAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === blockOpenAt(units, at, language)
  return (language === "lean" && pairAt(units, at, "/", "-")) || ((language === "tla" || language === "fstar") && pairAt(units, at, "(", "*"))
    || (cLike(language) && pairAt(units, at, "/", "*"));
}

/** Whether `language`'s block comment closes at `at`: `-/` in Lean, `*)` in TLA+ and F*, `*\/` otherwise. */
//@ pure
function blockCloseAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === blockCloseAt(units, at, language)
  return (language === "lean" && pairAt(units, at, "-", "/")) || ((language === "tla" || language === "fstar") && pairAt(units, at, "*", ")"))
    || (language !== "lean" && language !== "tla" && language !== "fstar" && pairAt(units, at, "*", "/"));
}

/** Whether a Python triple-quoted string opens at `at`, with `"""` or `'''`. */
//@ pure
function tripleAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === tripleAt(units, at, language)
  return language === "python" && ((pairAt(units, at, "\"", "\"") && unitIs(units, at + 2, "\""))
    || (pairAt(units, at, "'", "'") && unitIs(units, at + 2, "'")));
}

/**
 * Whether a one-line or template string opens at `at`: a `"` in every language, a backtick in C-like ones, and a `'` in
 * Python, TypeScript and JavaScript, or where it opens a character literal.
 */
//@ pure
function quoteAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === quoteAt(units, at, language)
  return unitIs(units, at, "\"") || (cLike(language) && unitIs(units, at, "`"))
    || (unitIs(units, at, "'") && (language === "python" || language === "typescript" || language === "javascript" || charLiteralAt(units, at)));
}

/** Whether a comment, a string or a LemmaScript `//@` opens at `at`. */
//@ pure
export function opensAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === opensAt(units, at, language)
  return specLineAt(units, at, language) || lineCommentAt(units, at, language) || blockOpenAt(units, at, language)
    || tripleAt(units, at, language) || quoteAt(units, at, language);
}

/** The offset of the first `\n` from `at`, or the end. */
function lineEnd(units: string[], at: Offset): Offset {
  //@ requires at <= units.length
  //@ ensures at <= \result && \result <= units.length
  //@ ensures \result < units.length ==> units[\result] === "\n"
  //@ ensures forall(p: nat, at <= p && p < \result ==> units[p] !== "\n")
  let end: Offset = at;
  while (end < units.length && units[end] !== "\n") {
    //@ invariant at <= end && end <= units.length
    //@ invariant forall(p: nat, at <= p && p < end ==> units[p] !== "\n")
    //@ decreases units.length - end
    end = end + 1;
  }
  return end;
}

/**
 * A rule: where a block comment ends when `scan` is inside it at nesting `depth`: just past the close that brings it to
 * depth 0, or at the end when none does. A comment nests only where `language`'s comments do.
 */
//@ pure
export function blockRule(units: string[], language: string, scan: number, depth: number): number {
  //@ ensures \result === blockRule(units, language, scan, depth)
  //@ type scan nat
  //@ type depth nat
  //@ decreases units.length - scan
  return scan >= units.length ? scan
    : depth === 0 ? scan
    : nests(language) && blockOpenAt(units, scan, language) ? blockRule(units, language, scan + 2, depth + 1)
    : blockCloseAt(units, scan, language) ? blockRule(units, language, scan + 2, depth - 1)
    : blockRule(units, language, scan + 1, depth);
}

/**
 * The offset just past the block comment that opens at `at`: past the close that brings it back to depth 0 where comments
 * nest, past its first close where they don't, or the end when it isn't closed.
 */
function blockEnd(units: string[], at: Offset, language: string): Offset {
  //@ requires blockOpenAt(units, at, language)
  //@ ensures \result === blockRule(units, language, at + 2, 1)
  //@ ensures at + 2 <= \result && \result <= units.length
  //@ ensures \result < units.length ==> blockCloseAt(units, \result - 2, language)
  //@ ensures !nests(language) ==> forall(p: nat, at + 2 <= p && p + 2 < \result ==> !blockCloseAt(units, p, language))
  let depth: Offset = 1;
  let scan: Offset = at + 2;
  while (scan < units.length && depth > 0) {
    //@ invariant at + 2 <= scan && scan <= units.length
    //@ invariant blockRule(units, language, scan, depth) === blockRule(units, language, at + 2, 1)
    //@ invariant depth === 0 ==> blockCloseAt(units, scan - 2, language)
    //@ invariant !nests(language) ==> depth === 1 || depth === 0
    //@ invariant !nests(language) && depth === 1 ==> forall(p: nat, at + 2 <= p && p < scan ==> !blockCloseAt(units, p, language))
    //@ invariant !nests(language) && depth === 0 ==> forall(p: nat, at + 2 <= p && p < scan - 2 ==> !blockCloseAt(units, p, language))
    //@ decreases units.length - scan
    if (nests(language) && blockOpenAt(units, scan, language)) {
      depth = depth + 1;
      scan = scan + 2;
    } else if (blockCloseAt(units, scan, language)) {
      depth = depth - 1;
      scan = scan + 2;
    } else {
      scan = scan + 1;
    }
  }
  return scan;
}

/** The offset just past the Python triple-quoted string that opens at `at`: past its first closing triple, or the end. */
function tripleEnd(units: string[], at: Offset): Offset {
  //@ requires at + 3 <= units.length
  //@ ensures at + 3 <= \result && \result <= units.length
  //@ ensures \result < units.length ==> at + 6 <= \result && units[\result - 3] === units[at] && units[\result - 2] === units[at] && units[\result - 1] === units[at]
  //@ ensures forall(p: nat, at + 3 <= p && p + 3 < \result ==> !(units[p] === units[at] && units[p + 1] === units[at] && units[p + 2] === units[at]))
  let scan: Offset = at + 3;
  while (scan + 2 < units.length && !(units[scan] === units[at] && units[scan + 1] === units[at] && units[scan + 2] === units[at])) {
    //@ invariant at + 3 <= scan && scan <= units.length
    //@ invariant forall(p: nat, at + 3 <= p && p < scan && p + 2 < units.length ==> !(units[p] === units[at] && units[p + 1] === units[at] && units[p + 2] === units[at]))
    //@ decreases units.length - scan
    scan = scan + 1;
  }
  return scan + 2 < units.length ? scan + 3 : units.length;
}

/** How many backslashes come just before `at`, no further back than `from`: a unit is escaped when the count is odd. */
//@ pure
export function backslashesBefore(units: string[], from: number, at: number): number {
  //@ ensures \result === backslashesBefore(units, from, at)
  //@ type from nat
  //@ type at nat
  //@ decreases at - from
  return at > from ? (units[at - 1] === "\\" ? 1 + backslashesBefore(units, from, at - 1) : 0) : 0;
}

/**
 * Whether the unit at `at` stops the string that opens with the quote at `open`: its own quote, or a line's end when the
 * string may not run over lines.
 */
//@ pure
export function stopsAt(units: string[], open: Offset, at: Offset): boolean {
  //@ ensures \result === stopsAt(units, open, at)
  return open < units.length && at < units.length
    && (units[at] === units[open] || (units[open] !== "`" && units[at] === "\n"));
}

/**
 * Where the string that opens with the quote at `at` stops: at its closing quote, at a line's end unless it may run over
 * lines, or past the end; a backslash takes the unit after it with it.
 */
function quoteEnd(units: string[], at: Offset): Offset {
  //@ requires at < units.length
  //@ ensures at + 1 <= \result && \result <= units.length + 1
  //@ ensures \result < units.length ==> stopsAt(units, at, \result) && backslashesBefore(units, at + 1, \result) % 2 === 0
  //@ ensures forall(q: nat, at < q && q < \result && backslashesBefore(units, at + 1, q) % 2 === 0 ==> !stopsAt(units, at, q))
  let scan: Offset = at + 1;
  while (scan < units.length && units[scan] !== units[at] && (units[at] === "`" || units[scan] !== "\n")) {
    //@ invariant at + 1 <= scan && scan <= units.length + 1
    //@ invariant backslashesBefore(units, at + 1, scan) % 2 === 0
    //@ invariant forall(q: nat, at < q && q < scan && backslashesBefore(units, at + 1, q) % 2 === 0 ==> !stopsAt(units, at, q))
    //@ decreases units.length + 1 - scan
    scan = scan + (units[scan] === "\\" ? 2 : 1);
  }
  return scan;
}

/** Whether a unit is JavaScript white space, as a regex's `\s` reads it. */
//@ pure
function spaceAt(units: string[], at: number): boolean {
  //@ ensures \result === spaceAt(units, at)
  return unitIs(units, at, "\t") || unitIs(units, at, "\n") || unitIs(units, at, "\u000b") || unitIs(units, at, "\f") || unitIs(units, at, "\r")
    || unitIs(units, at, " ") || unitIs(units, at, "\u00a0") || unitIs(units, at, "\u1680") || unitIs(units, at, "\u2000")
    || unitIs(units, at, "\u2001") || unitIs(units, at, "\u2002") || unitIs(units, at, "\u2003") || unitIs(units, at, "\u2004")
    || unitIs(units, at, "\u2005") || unitIs(units, at, "\u2006") || unitIs(units, at, "\u2007") || unitIs(units, at, "\u2008")
    || unitIs(units, at, "\u2009") || unitIs(units, at, "\u200a") || unitIs(units, at, "\u2028") || unitIs(units, at, "\u2029")
    || unitIs(units, at, "\u202f") || unitIs(units, at, "\u205f") || unitIs(units, at, "\u3000") || unitIs(units, at, "\ufeff");
}

/** Whether a `[` or a `,` comes just before `start`, with only white space after it, no further back than `low`. */
//@ pure
function bracketBefore(units: string[], low: number, start: number): boolean {
  //@ ensures \result === bracketBefore(units, low, start)
  //@ type low nat
  //@ type start nat
  //@ decreases start
  return start > low ? (spaceAt(units, start - 1) ? bracketBefore(units, low, start - 1)
    : unitIs(units, start - 1, "[") || unitIs(units, start - 1, ",")) : false;
}

/** Whether `name` ends just before `end`, no further back than `low`, with a `[` or a `,` before it. */
//@ pure
function namedBefore(units: string[], low: number, end: number, name: string): boolean {
  //@ ensures \result === namedBefore(units, low, end, name)
  //@ type low nat
  //@ type end nat
  return name.length <= end && low <= end - name.length && units.slice(end - name.length, end).join("") === name
    && bracketBefore(units, low, end - name.length);
}

/** Whether a spec attribute's name, `Requires`, `Ensures`, `Invariant`, `LoopInvariant` or `Decreases`, ends just before `end`. */
//@ pure
function attributeNamedBefore(units: string[], low: number, end: number): boolean {
  //@ ensures \result === attributeNamedBefore(units, low, end)
  //@ type low nat
  //@ type end nat
  return namedBefore(units, low, end, "Requires") || namedBefore(units, low, end, "Ensures")
    || namedBefore(units, low, end, "Invariant") || namedBefore(units, low, end, "LoopInvariant")
    || namedBefore(units, low, end, "Decreases");
}

/** Whether a spec attribute's `(` comes just before `end`, with only white space after it, no further back than `low`. */
//@ pure
function attributeOpenBefore(units: string[], low: number, end: number): boolean {
  //@ ensures \result === attributeOpenBefore(units, low, end)
  //@ type low nat
  //@ type end nat
  //@ decreases end
  return end > low ? (spaceAt(units, end - 1) ? attributeOpenBefore(units, low, end - 1)
    : unitIs(units, end - 1, "(") && attributeNamedBefore(units, low, end - 1)) : false;
}

/**
 * Whether the `"` at `at` opens a pal-csharp spec attribute's string, as in `[Requires("x > 0")]`: within the 60 units
 * before it, a `[` or a `,`, a spec attribute's name, a `(` and then only white space.
 */
//@ pure
function specAttributeBefore(units: string[], at: number): boolean {
  //@ ensures \result === specAttributeBefore(units, at)
  //@ type at nat
  return at >= 60 ? attributeOpenBefore(units, at - 60, at) : attributeOpenBefore(units, 0, at);
}

/** Whether `language` reads regular expressions: TypeScript and JavaScript. */
//@ pure
function regexLanguage(language: string): boolean {
  //@ ensures \result === regexLanguage(language)
  return language === "typescript" || language === "javascript";
}

/** Whether the unit at `at` is ASCII punctuation other than `$` and `_`, which a name may hold. */
//@ pure
function punctuationAt(units: string[], at: number): boolean {
  //@ ensures \result === punctuationAt(units, at)
  return unitIs(units, at, "!") || unitIs(units, at, "\"") || unitIs(units, at, "#") || unitIs(units, at, "%") || unitIs(units, at, "&")
    || unitIs(units, at, "'") || unitIs(units, at, "(") || unitIs(units, at, ")") || unitIs(units, at, "*") || unitIs(units, at, "+")
    || unitIs(units, at, ",") || unitIs(units, at, "-") || unitIs(units, at, ".") || unitIs(units, at, "/") || unitIs(units, at, ":")
    || unitIs(units, at, ";") || unitIs(units, at, "<") || unitIs(units, at, "=") || unitIs(units, at, ">") || unitIs(units, at, "?")
    || unitIs(units, at, "@") || unitIs(units, at, "[") || unitIs(units, at, "\\") || unitIs(units, at, "]") || unitIs(units, at, "^")
    || unitIs(units, at, "`") || unitIs(units, at, "{") || unitIs(units, at, "|") || unitIs(units, at, "}") || unitIs(units, at, "~");
}

/**
 * Whether a unit is at `at` and it is part of a name, a keyword or a number: anything but white space and ASCII
 * punctuation, so a letter, a digit, `_`, `$` or a letter of another script.
 */
//@ pure
function wordUnitAt(units: string[], at: number): boolean {
  //@ ensures \result === wordUnitAt(units, at)
  return 0 <= at && at < units.length && !spaceAt(units, at) && !punctuationAt(units, at);
}

/** Whether `word` is a keyword an expression follows, so that a `/` after it opens a regular expression. */
//@ pure
function regexAfterWord(word: string): boolean {
  //@ ensures \result === regexAfterWord(word)
  return word === "return" || word === "typeof" || word === "case" || word === "do" || word === "else" || word === "in"
    || word === "of" || word === "new" || word === "delete" || word === "void" || word === "throw" || word === "instanceof"
    || word === "yield" || word === "await";
}

/** Whether the unit at `at` is an ASCII digit. */
//@ pure
function digitAt(units: string[], at: number): boolean {
  //@ ensures \result === digitAt(units, at)
  return unitIs(units, at, "0") || unitIs(units, at, "1") || unitIs(units, at, "2") || unitIs(units, at, "3") || unitIs(units, at, "4")
    || unitIs(units, at, "5") || unitIs(units, at, "6") || unitIs(units, at, "7") || unitIs(units, at, "8") || unitIs(units, at, "9");
}

/** Whether the unit at `at` ends a line, as JavaScript reads one: `\n`, `\r`, U+2028 or U+2029. */
//@ pure
function lineBreakAt(units: string[], at: number): boolean {
  //@ ensures \result === lineBreakAt(units, at)
  return unitIs(units, at, "\n") || unitIs(units, at, "\r") || unitIs(units, at, "\u2028") || unitIs(units, at, "\u2029");
}

/** Whether a line ends between `from` and `to`. */
function lineBreakIn(units: string[], from: Offset, to: Offset): boolean {
  let scan: Offset = from;
  let found = false;
  while (scan < to && !found) {
    //@ invariant from <= scan
    //@ decreases to - scan
    found = lineBreakAt(units, scan);
    scan = scan + 1;
  }
  return found;
}

/**
 * A rule: where the body of a regular expression stops when `scan` is inside it, in a `[...]` class or not: at its own
 * `/` outside a class, at a line break (an escaped one too, since a regex can't run over lines), or at the end. The `/`
 * that opened it is a regex's only when that stop is a `/`.
 */
//@ pure
function regexRule(units: string[], scan: number, inClass: boolean): number {
  //@ ensures \result === regexRule(units, scan, inClass)
  //@ type scan nat
  //@ decreases units.length - scan
  return scan >= units.length ? units.length
    : unitIs(units, scan, "\n") ? scan
    : unitIs(units, scan, "\\") ? (unitIs(units, scan + 1, "\n") ? scan + 1 : regexRule(units, scan + 2, inClass))
    : inClass ? regexRule(units, scan + 1, !unitIs(units, scan, "]"))
    : unitIs(units, scan, "[") ? regexRule(units, scan + 1, true)
    : unitIs(units, scan, "/") ? scan
    : regexRule(units, scan + 1, false);
}

/** Where the body of the regular expression whose `/` is at `at` stops, as {@link regexRule} gives it. */
function regexClose(units: string[], at: Offset): Offset {
  //@ requires at < units.length
  //@ ensures \result === regexRule(units, at + 1, false)
  //@ ensures at + 1 <= \result && \result <= units.length
  let scan: Offset = at + 1;
  let inClass = false;
  while (scan < units.length && units[scan] !== "\n" && !(units[scan] === "\\" && scan + 1 < units.length && units[scan + 1] === "\n")
    && !(!inClass && units[scan] === "/")) {
    //@ invariant at + 1 <= scan && scan <= units.length + 1
    //@ invariant regexRule(units, scan, inClass) === regexRule(units, at + 1, false)
    //@ decreases units.length + 1 - scan
    if (units[scan] === "\\") {
      scan = scan + 2;
    } else if (inClass) {
      inClass = units[scan] !== "]";
      scan = scan + 1;
    } else {
      inClass = units[scan] === "[";
      scan = scan + 1;
    }
  }
  return scan >= units.length ? units.length : units[scan] === "\\" ? scan + 1 : scan;
}

/** Just past the word units from `at`: a regular expression's flags after its closing `/`. */
function flagsEnd(units: string[], at: Offset): Offset {
  //@ requires at <= units.length
  //@ ensures at <= \result && \result <= units.length
  //@ ensures forall(p: nat, at <= p && p < \result ==> wordUnitAt(units, p))
  //@ ensures \result === units.length || !wordUnitAt(units, \result)
  let end: Offset = at;
  let more = end < units.length && wordUnitAt(units, end);
  while (more) {
    //@ invariant at <= end && end <= units.length
    //@ invariant forall(p: nat, at <= p && p < end ==> wordUnitAt(units, p))
    //@ invariant more <==> end < units.length && wordUnitAt(units, end)
    //@ decreases units.length - end
    end = end + 1;
    more = end < units.length && wordUnitAt(units, end);
  }
  return end;
}

/**
 * Whether a string the one-line rule ({@link quoteEnd}) reads opens at `at`: a quote {@link quoteAt} finds, but not a
 * TypeScript or JavaScript template literal's backtick, whose text {@link templateRule} reads.
 */
//@ pure
function stringAt(units: string[], at: number, language: string): boolean {
  //@ ensures \result === stringAt(units, at, language)
  return quoteAt(units, at, language) && !(regexLanguage(language) && unitIs(units, at, "`"));
}

/**
 * A rule: where a TypeScript or JavaScript template literal's text stops when `scan` is inside it: at its closing
 * backtick, at the `$` of the `${` that opens its next code, or past the end. A backslash takes the unit after it with it,
 * so `\${` opens nothing.
 */
//@ pure
function templateRule(units: string[], scan: number): Offset {
  //@ ensures \result === templateRule(units, scan)
  //@ type scan nat
  //@ decreases units.length - scan
  return scan >= units.length ? scan
    : unitIs(units, scan, "\\") ? templateRule(units, scan + 2)
    : unitIs(units, scan, "`") || pairAt(units, scan, "$", "{") ? scan
    : templateRule(units, scan + 1);
}

/** Just past the template text that stops at `scan`: past its closing backtick or its `${`, or the end. */
//@ pure
function templateStop(units: string[], scan: number): Offset {
  //@ ensures \result === templateStop(units, scan)
  //@ type scan nat
  return scan >= units.length ? units.length : pairAt(units, scan, "$", "{") ? scan + 2 : scan + 1;
}

/** Where the template text that starts after `at` stops, as {@link templateRule} gives it. */
function templateEnd(units: string[], at: Offset): Offset {
  //@ requires at < units.length
  //@ ensures \result === templateRule(units, at + 1)
  //@ ensures at + 1 <= \result && \result <= units.length + 1
  let scan: Offset = at + 1;
  while (scan < units.length && units[scan] !== "`" && !(units[scan] === "$" && scan + 1 < units.length && units[scan + 1] === "{")) {
    //@ invariant at + 1 <= scan && scan <= units.length + 1
    //@ invariant templateRule(units, scan) === templateRule(units, at + 1)
    //@ decreases units.length + 1 - scan
    if (units[scan] === "\\") {
      scan = scan + 2;
    } else {
      scan = scan + 1;
    }
  }
  return scan;
}

/**
 * Whether a TypeScript or JavaScript template literal's text starts at `at`: its backtick, or the `}` that ends one of
 * its `${…}`, the `}` that finds none of that code's own `{` open (`templates`, innermost last).
 */
//@ pure
function templateAt(units: string[], at: number, language: string, templates: number[]): boolean {
  //@ ensures \result === templateAt(units, at, language, templates)
  return regexLanguage(language) && (unitIs(units, at, "`")
    || (unitIs(units, at, "}") && templates.length > 0 && templates[templates.length - 1] === 0));
}

/**
 * What decides whether a `/` in TypeScript or JavaScript opens a regular expression, read from the tokens before it as
 * JavaScript's tokenizers read them: a `/` after an operand divides, and any other opens a regex. The scan feeds it
 * each code unit ({@link readCode}) and each string or regex ({@link readToken}); what lies between two tokens is white
 * space and comments, read only for its line ends, so a comment between two tokens changes nothing.
 */
interface Reader {
  /** Just past where the code last ended: a unit, or a string's or a regex's last unit; 0 for none. */
  lastEnd: Offset; //@ type nat
  /**
   * Whether the code so far ends an operand: a name or a number, a keyword such as `this` (but not one such as `return`
   * or `typeof`, which an expression follows, unless a `.` makes it a property's name), a `]`, a string or a regex, a
   * postfix `++` or `--`, a `.` right after a number's digits, a `)` other than the one that ends an if, while, for or
   * with statement's head, which a statement follows, or a `}` that ends an object literal. Any other `}` ends a
   * block, which a statement follows too.
   */
  operand: boolean;
  /** `operand` as it was before the code at lastEnd - 1, and whether a line ended between that code and the code before it. */
  operandBefore: boolean;
  breakBefore: boolean;
  /** When the code at lastEnd - 1 ends a word: where it starts, whether a `.` before it makes it a property's name, and the word right before it, if one is. */
  wordStart: Offset; //@ type nat
  property: boolean;
  wordBefore: string;
  /** For each `(` still open, whether it opens an if, while, for (or for await) or with statement's head. */
  heads: boolean[];
  /**
   * For each `{` still open, whether it opens an object literal: one where an expression goes, after an operator, an
   * opening bracket, a `,`, a `?`, a keyword such as `return` on its line, a conditional's `:` or a `:` inside an object
   * literal. A `{` at a statement's start, after a `;`, `{`, `}`, `)`, `=>`, `do` or `else`, after a `return` and a line
   * break, after a label's or a case's `:`, or after an operand, opens a block or a body.
   */
  objects: boolean[];
  /** For each bracket still open, and the code outside them all, how many conditionals' `?` still wait for their `:`. */
  conditionals: number[];
  /** Whether the `:` at lastEnd - 1 is a conditional's. */
  conditionalColon: boolean;
  /**
   * For each template literal whose `${…}` the scan is inside, innermost last: how many `{` its code has open. The `}`
   * that finds none open ends the `${…}`, and the template's text goes on after it.
   */
  templates: number[];
  /** Whether the code at lastEnd - 1 is the `{` of a template's `${`, which an expression follows, so a `{` right after it opens an object literal. */
  templateHead: boolean;
}

/**
 * The code ends a token that starts at `start` and ends just before `end`, whose kind decides `operand`, when `reads`;
 * otherwise nothing changes.
 */
function readToken(units: string[], reader: Reader, start: Offset, end: Offset, operand: boolean, reads: boolean): Reader {
  if (!reads) return reader;
  return {
    lastEnd: end, operand: operand, operandBefore: reader.operand, breakBefore: lineBreakIn(units, Math.trunc(reader.lastEnd), start),
    wordStart: reader.wordStart, property: reader.property, wordBefore: reader.wordBefore, heads: reader.heads,
    objects: reader.objects, conditionals: reader.conditionals, conditionalColon: reader.conditionalColon,
    templates: reader.templates, templateHead: false,
  };
}

/** The reader with `heads`, `objects`, `conditionals` and `conditionalColon` replaced. */
function withBrackets(reader: Reader, heads: boolean[], objects: boolean[], conditionals: number[], conditionalColon: boolean): Reader {
  return {
    lastEnd: reader.lastEnd, operand: reader.operand, operandBefore: reader.operandBefore, breakBefore: reader.breakBefore,
    wordStart: reader.wordStart, property: reader.property, wordBefore: reader.wordBefore, heads: heads, objects: objects,
    conditionals: conditionals, conditionalColon: conditionalColon, templates: reader.templates, templateHead: reader.templateHead,
  };
}

/** The reader with `templates` and `templateHead` replaced. */
function withTemplates(reader: Reader, templates: number[], templateHead: boolean): Reader {
  return {
    lastEnd: reader.lastEnd, operand: reader.operand, operandBefore: reader.operandBefore, breakBefore: reader.breakBefore,
    wordStart: reader.wordStart, property: reader.property, wordBefore: reader.wordBefore, heads: reader.heads,
    objects: reader.objects, conditionals: reader.conditionals, conditionalColon: reader.conditionalColon,
    templates: templates, templateHead: templateHead,
  };
}

/** Whether a word ends just before `end`. */
function wordBeforeEnd(units: string[], end: Offset): boolean {
  return end > 0 && wordUnitAt(units, end - 1);
}

/** The code unit at `at` starts a word when it is a word unit that doesn't go on the word before it: where it starts, whether a `.` before it makes it a property's name, and the word right before it. */
function readWord(units: string[], at: Offset, reader: Reader): Reader {
  const lastWord = wordBeforeEnd(units, reader.lastEnd);
  if (!wordUnitAt(units, at) || (lastWord && reader.lastEnd === at)) return reader;
  return {
    lastEnd: reader.lastEnd, operand: reader.operand, operandBefore: reader.operandBefore, breakBefore: reader.breakBefore,
    wordStart: at, property: reader.lastEnd > 0 && unitIs(units, reader.lastEnd - 1, "."),
    wordBefore: lastWord ? units.slice(reader.wordStart, reader.lastEnd).join("") : "", heads: reader.heads,
    objects: reader.objects, conditionals: reader.conditionals, conditionalColon: reader.conditionalColon,
    templates: reader.templates, templateHead: reader.templateHead,
  };
}

/** Whether the code unit at `at` ends an operand, read after {@link readWord} and before its bracket's stack changes. */
function endsOperand(units: string[], at: Offset, reader: Reader): boolean {
  if (wordUnitAt(units, at)) return reader.property || !regexAfterWord(units.slice(reader.wordStart, at + 1).join(""));
  if (unitIs(units, at, ")")) return !(reader.heads.length > 0 && reader.heads[reader.heads.length - 1]!);
  if (unitIs(units, at, "]")) return true;
  if (unitIs(units, at, "}")) return reader.objects.length > 0 && reader.objects[reader.objects.length - 1]!;
  // A `.` right after a number's digits, as in `1.`, is its decimal point.
  if (unitIs(units, at, ".")) return wordBeforeEnd(units, reader.lastEnd) && reader.lastEnd === at && digitAt(units, Math.trunc(reader.wordStart));
  // A `++` or `--` is postfix, and ends an operand, when an operand comes before it on its line.
  if (reader.lastEnd > 0 && reader.lastEnd === at && ((unitIs(units, at, "+") && unitIs(units, reader.lastEnd - 1, "+")) || (unitIs(units, at, "-") && unitIs(units, reader.lastEnd - 1, "-")))) {
    return reader.operandBefore && !reader.breakBefore;
  }
  return false;
}

/** A `(` pushes whether it opens a statement's head, and a `)` pops it. */
function readParen(units: string[], at: Offset, reader: Reader): Reader {
  if (unitIs(units, at, ")")) {
    return withBrackets(reader, reader.heads.slice(0, reader.heads.length - 1), reader.objects, reader.conditionals, reader.conditionalColon);
  }
  if (!unitIs(units, at, "(")) return reader;
  const head = wordBeforeEnd(units, reader.lastEnd) && !reader.property ? units.slice(reader.wordStart, reader.lastEnd).join("") : "";
  const opens = head === "if" || head === "while" || head === "for" || head === "with" || (head === "await" && reader.wordBefore === "for");
  return withBrackets(reader, [...reader.heads, opens ? true : false], reader.objects, reader.conditionals, reader.conditionalColon);
}

/** A `{` pushes whether it opens an object literal, and a `}` pops it; `breakSince` says whether a line ended since the last token. */
function readBrace(units: string[], at: Offset, reader: Reader, breakSince: boolean): Reader {
  if (unitIs(units, at, "}")) {
    return withBrackets(reader, reader.heads, reader.objects.slice(0, reader.objects.length - 1), reader.conditionals, reader.conditionalColon);
  }
  if (!unitIs(units, at, "{")) return reader;
  const lastEnd = reader.lastEnd;
  const brace = wordBeforeEnd(units, lastEnd) ? units.slice(reader.wordStart, lastEnd).join("") : "";
  const arrow = lastEnd >= 2 && unitIs(units, lastEnd - 1, ">") && unitIs(units, lastEnd - 2, "=");
  const label = lastEnd > 0 && unitIs(units, lastEnd - 1, ":") && !reader.conditionalColon && !(reader.objects.length > 0 && reader.objects[reader.objects.length - 1]!);
  const opener = lastEnd > 0 && (unitIs(units, lastEnd - 1, ";") || unitIs(units, lastEnd - 1, "{") || unitIs(units, lastEnd - 1, "}") || unitIs(units, lastEnd - 1, ")"));
  // A line break after return or yield ends the statement, so a `{` on the next line opens a block.
  const ended = (brace === "return" || brace === "yield") && !reader.property && breakSince;
  const object = reader.templateHead || (!reader.operand && lastEnd > 0 && !opener && !arrow && !label && !ended && brace !== "do" && brace !== "else");
  return withBrackets(reader, reader.heads, [...reader.objects, object ? true : false], reader.conditionals, reader.conditionalColon);
}

/**
 * A conditional's `?` adds one to the brackets' innermost count and its `:` takes one away; any other `:` is no
 * conditional's. An opening bracket opens a count and a closing one closes it. A conditional's `?` is neither `?.`
 * (unless a digit follows, as in `a?.5:b`) nor part of `??`.
 */
function readConditional(units: string[], at: Offset, reader: Reader): Reader {
  const waiting = reader.conditionals.length > 0 ? reader.conditionals[reader.conditionals.length - 1]! : 0;
  const rest = reader.conditionals.slice(0, reader.conditionals.length - 1);
  if (unitIs(units, at, "?") && !unitIs(units, at + 1, "?") && !(at > 0 && unitIs(units, at - 1, "?"))
    && !(unitIs(units, at + 1, ".") && !digitAt(units, at + 2))) {
    return withBrackets(reader, reader.heads, reader.objects, [...rest, waiting + 1], reader.conditionalColon);
  }
  if (unitIs(units, at, ":")) {
    return withBrackets(reader, reader.heads, reader.objects, waiting > 0 ? [...rest, waiting - 1] : reader.conditionals, waiting > 0 ? true : false);
  }
  if (unitIs(units, at, "(") || unitIs(units, at, "[") || unitIs(units, at, "{")) {
    return withBrackets(reader, reader.heads, reader.objects, [...reader.conditionals, 0], reader.conditionalColon);
  }
  if ((unitIs(units, at, ")") || unitIs(units, at, "]") || unitIs(units, at, "}")) && reader.conditionals.length > 1) {
    return withBrackets(reader, reader.heads, reader.objects, rest, reader.conditionalColon);
  }
  return reader;
}

/** The unit at `at`, in TypeScript or JavaScript and when `reads`: white space, a gap, or a code unit, a token's part. */
function readCode(units: string[], at: Offset, reader: Reader, language: string, reads: boolean): Reader {
  if (!regexLanguage(language) || !reads || spaceAt(units, at)) return reader;
  // Since the last token, only white space and comments: whether a line ended in them.
  const breakSince = lineBreakIn(units, Math.trunc(reader.lastEnd), at);
  const worded = readWord(units, at, reader);
  const operand = endsOperand(units, at, worded);
  const bracketed = readConditional(units, at, readBrace(units, at, readParen(units, at, worded), breakSince));
  return {
    lastEnd: at + 1, operand: operand, operandBefore: reader.operand, breakBefore: breakSince,
    wordStart: bracketed.wordStart, property: bracketed.property, wordBefore: bracketed.wordBefore, heads: bracketed.heads,
    objects: bracketed.objects, conditionals: bracketed.conditionals, conditionalColon: bracketed.conditionalColon,
    templates: bracketed.templates, templateHead: false,
  };
}

/** In a template's `${…}`, a `{` of its code opens one more brace and a `}` closes one, whether or not the reader reads it. */
function readTemplateBrace(units: string[], at: Offset, reader: Reader): Reader {
  if (reader.templates.length === 0 || !(unitIs(units, at, "{") || unitIs(units, at, "}"))) return reader;
  const depth = reader.templates[reader.templates.length - 1]!;
  const rest = reader.templates.slice(0, reader.templates.length - 1);
  return withTemplates(reader, [...rest, unitIs(units, at, "{") ? depth + 1 : depth - 1], reader.templateHead);
}

/** A code unit outside any comment, string or regex: its brace in a template's `${…}`, then the reader's own reading. */
function readCodeUnit(units: string[], at: Offset, reader: Reader, language: string, reads: boolean): Reader {
  return readCode(units, at, readTemplateBrace(units, at, reader), language, reads);
}

/**
 * A template literal's text, from `at`, its backtick or the `}` that ends one of its `${…}`, to `scan`, where
 * {@link templateRule} stops it. The reader reads that `}` as code, so its stacks stay balanced, and the `${…}` closes.
 * A `${` at `scan` opens one more: the reader reads its `{` as code, so a `/` right after it opens a regex, and an
 * expression follows it, so a `{` right after it opens an object literal. A closing backtick ends a literal, so a `/`
 * right after it divides. Outside a LemmaScript `//@` line only (`specEnd`), as for every other token.
 */
function readTemplate(units: string[], at: Offset, scan: Offset, reader: Reader, language: string, specEnd: Offset): Reader {
  const closing = unitIs(units, at, "}");
  const read = closing ? readCode(units, at, reader, language, at >= specEnd) : reader;
  const closed = closing ? withTemplates(read, reader.templates.slice(0, reader.templates.length - 1), read.templateHead) : reader;
  if (pairAt(units, scan, "$", "{")) {
    const opened = readCode(units, scan + 1, closed, language, scan + 1 >= specEnd);
    return withTemplates(opened, [...closed.templates, 0], scan + 1 >= specEnd ? true : opened.templateHead);
  }
  const stop = templateStop(units, scan);
  return readToken(units, closed, at, stop, true, stop - 1 >= specEnd);
}

/**
 * The comments and strings of `units`, a file's text as UTF-16 code units, in `language`, read left to right: each
 * comment or string runs from its opener to its closer, or to the end when it isn't closed. A spec written in the code's
 * own file stays code: a LemmaScript `//@` line hides only its `//@`, and a pal-csharp spec attribute's string only its
 * quotes, or its opening quote and the line break that ends it when it isn't closed on its line. A spec span starts at
 * one of those markers, where the scanner hid it. In TypeScript and JavaScript a regular expression is hidden too, from
 * its `/` through its closing `/` and its flags, when the tokens before the `/` allow one and it closes on its line; and
 * a template literal's text, from its backtick or the `}` that ends one of its `${…}` to its closing backtick or the
 * next `${`, while the code inside each `${…}` stays code.
 */
export function maskSpans(units: string[], language: string): MaskSpans {
  // Each comment and string is hidden from its opener through its close, or to the end, and no opener is left in code; a //@ line or a C# spec string hides only its markers
  //@ ensures \result.hiddenStarts.length === \result.hiddenEnds.length && \result.specStarts.length === \result.specEnds.length
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length ==> 0 <= \result.hiddenStarts[k] && \result.hiddenStarts[k] < \result.hiddenEnds[k] && \result.hiddenEnds[k] <= units.length)
  //@ ensures forall(k: nat, k + 1 < \result.hiddenStarts.length ==> \result.hiddenEnds[k] <= \result.hiddenStarts[k + 1])
  //@ ensures forall(p: nat, p < units.length && forall(k: nat, k < \result.hiddenStarts.length ==> p < \result.hiddenStarts[k] || \result.hiddenEnds[k] <= p) ==> !opensAt(units, p, language))
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length ==> opensAt(units, \result.hiddenStarts[k], language) || (language === "csharp" && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < \result.hiddenStarts[k] && \result.specEnds[j] === \result.hiddenStarts[k] + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, \result.hiddenStarts[k], "\"") || unitIs(units, \result.hiddenStarts[k], "\n"))) || (regexLanguage(language) && (unitIs(units, \result.hiddenStarts[k], "/") || unitIs(units, \result.hiddenStarts[k], "}"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n")) ==> e === s + 1)))
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length && specLineAt(units, \result.hiddenStarts[k], language) ==> \result.hiddenEnds[k] === \result.hiddenStarts[k] + 3)
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && lineCommentAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && blockOpenAt(units, s, language) ==> e === blockRule(units, language, s + 2, 1) && s + 2 <= e && (e < units.length ==> blockCloseAt(units, e - 2, language)) && (!nests(language) ==> forall(p: nat, s + 2 <= p && p + 2 < e ==> !blockCloseAt(units, p, language))))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && tripleAt(units, s, language) ==> s + 3 <= e && (e < units.length ==> s + 6 <= e && units[e - 3] === units[s] && units[e - 2] === units[s] && units[e - 1] === units[s]) && forall(p: nat, s + 3 <= p && p + 3 < e ==> !(units[p] === units[s] && units[p + 1] === units[s] && units[p + 2] === units[s])))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s) ==> e === s + 1 && exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] === s))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(regexLanguage(language) && unitIs(units, s, "`")) && !(exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] < s && \result.specEnds[j] === s + 1 && !specLineAt(units, \result.specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && !(language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s)) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
  //@ ensures forall(k: nat, k < \result.specStarts.length ==> 0 <= \result.specStarts[k] && \result.specStarts[k] < \result.specEnds[k] && \result.specEnds[k] <= units.length && exists(j: nat, j < \result.hiddenStarts.length && \result.hiddenStarts[j] === \result.specStarts[k]))
  //@ ensures forall(k: nat, forall(s: nat, k < \result.specStarts.length && s === \result.specStarts[k] ==> specLineAt(units, s, language) || (language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s))))
  //@ ensures forall(k: nat, k + 1 < \result.specStarts.length ==> \result.specStarts[k] < \result.specStarts[k + 1])
  //@ ensures forall(k: nat, k < \result.hiddenStarts.length && specLineAt(units, \result.hiddenStarts[k], language) ==> exists(j: nat, j < \result.specStarts.length && \result.specStarts[j] === \result.hiddenStarts[k]))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && specLineAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && !specLineAt(units, s, language) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.specStarts.length && s === \result.specStarts[k] && e === \result.specEnds[k] && !specLineAt(units, s, language) && e < units.length ==> exists(j: nat, j < \result.hiddenStarts.length && \result.hiddenStarts[j] <= e - 1 && e - 1 < \result.hiddenEnds[j]))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && !opensAt(units, s, language) && regexLanguage(language) && !unitIs(units, s, "}") ==> unitIs(units, s, "/") && regexRule(units, s + 1, false) < e && unitIs(units, regexRule(units, s + 1, false), "/") && forall(p: nat, regexRule(units, s + 1, false) < p && p < e ==> wordUnitAt(units, p)) && (e === units.length || !wordUnitAt(units, e)))))
  //@ ensures forall(k: nat, forall(s: nat, forall(e: nat, k < \result.hiddenStarts.length && s === \result.hiddenStarts[k] && e === \result.hiddenEnds[k] && regexLanguage(language) && (unitIs(units, s, "`") || unitIs(units, s, "}")) ==> e === templateStop(units, templateRule(units, s + 1)))))
  const hiddenStarts: number[] = [];
  const hiddenEnds: number[] = [];
  const specStarts: number[] = [];
  const specEnds: number[] = [];
  // Each offset a callee returns goes through Math.trunc, which lsc reads as the value itself, so every offset an element
  // read is keyed by is a number by how it is built, as the backend's accessor check asks.
  let at: Offset = 0;
  let specStringEnd = 0 - 1;
  // A LemmaScript //@ line is read as a comment up to specEnd when a `/` is decided.
  let specEnd: Offset = 0;
  let reader: Reader = {
    lastEnd: 0, operand: false, operandBefore: false, breakBefore: false, wordStart: 0, property: false, wordBefore: "",
    heads: [], objects: [], conditionals: [0], conditionalColon: false, templates: [], templateHead: false,
  };
  while (at < units.length) {
    //@ invariant at <= units.length
    //@ invariant hiddenStarts.length === hiddenEnds.length && specStarts.length === specEnds.length
    //@ invariant forall(k: nat, k < hiddenStarts.length ==> 0 <= hiddenStarts[k] && hiddenStarts[k] < hiddenEnds[k])
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] ==> s < e && e <= at)))
    //@ invariant forall(k: nat, k + 1 < hiddenStarts.length ==> hiddenEnds[k] <= hiddenStarts[k + 1])
    //@ invariant forall(p: nat, p < at && forall(k: nat, k < hiddenStarts.length ==> p < hiddenStarts[k] || hiddenEnds[k] <= p) ==> !opensAt(units, p, language))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] ==> opensAt(units, s, language) || (language === "csharp" && exists(j: nat, j < specStarts.length && specStarts[j] < s && specEnds[j] === s + 1 && !specLineAt(units, specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) || (regexLanguage(language) && (unitIs(units, s, "/") || unitIs(units, s, "}"))))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && exists(j: nat, j < specStarts.length && specStarts[j] < s && specEnds[j] === s + 1 && !specLineAt(units, specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n")) ==> e === s + 1)))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && specLineAt(units, s, language) ==> e === s + 3 && exists(j: nat, j < specStarts.length && specStarts[j] === s))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && !specLineAt(units, s, language) && lineCommentAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && blockOpenAt(units, s, language) ==> e === blockRule(units, language, s + 2, 1) && s + 2 <= e && (e < units.length ==> blockCloseAt(units, e - 2, language)) && (!nests(language) ==> forall(p: nat, s + 2 <= p && p + 2 < e ==> !blockCloseAt(units, p, language))))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && tripleAt(units, s, language) ==> s + 3 <= e && (e < units.length ==> s + 6 <= e && units[e - 3] === units[s] && units[e - 2] === units[s] && units[e - 1] === units[s]) && forall(p: nat, s + 3 <= p && p + 3 < e ==> !(units[p] === units[s] && units[p + 1] === units[s] && units[p + 2] === units[s])))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(exists(j: nat, j < specStarts.length && specStarts[j] < s && specEnds[j] === s + 1 && !specLineAt(units, specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s) ==> e === s + 1 && exists(j: nat, j < specStarts.length && specStarts[j] === s))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && !specLineAt(units, s, language) && !lineCommentAt(units, s, language) && !blockOpenAt(units, s, language) && !tripleAt(units, s, language) && quoteAt(units, s, language) && !(regexLanguage(language) && unitIs(units, s, "`")) && !(exists(j: nat, j < specStarts.length && specStarts[j] < s && specEnds[j] === s + 1 && !specLineAt(units, specStarts[j], language)) && (unitIs(units, s, "\"") || unitIs(units, s, "\n"))) && !(language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s)) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
    //@ invariant forall(k: nat, k < specStarts.length ==> 0 <= specStarts[k] && specStarts[k] < specEnds[k])
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < specStarts.length && s === specStarts[k] && e === specEnds[k] ==> e <= units.length && s < at && exists(j: nat, j < hiddenStarts.length && hiddenStarts[j] === s))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < specStarts.length && s === specStarts[k] && e === specEnds[k] ==> specLineAt(units, s, language) || (language === "csharp" && unitIs(units, s, "\"") && specAttributeBefore(units, s)))))
    //@ invariant forall(k: nat, k + 1 < specStarts.length ==> specStarts[k] < specStarts[k + 1])
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < specStarts.length && s === specStarts[k] && e === specEnds[k] && specLineAt(units, s, language) ==> (e === units.length || units[e] === "\n") && forall(p: nat, s <= p && p < e ==> units[p] !== "\n"))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < specStarts.length && s === specStarts[k] && e === specEnds[k] && !specLineAt(units, s, language) ==> forall(q: nat, s < q && q + 1 < e && backslashesBefore(units, s + 1, q) % 2 === 0 ==> !stopsAt(units, s, q)) && (e < units.length ==> s + 1 < e && stopsAt(units, s, e - 1) && backslashesBefore(units, s + 1, e - 1) % 2 === 0))))
    //@ invariant 0 <= specStringEnd ==> language === "csharp" && (specStringEnd < units.length ==> unitIs(units, specStringEnd, "\"") || unitIs(units, specStringEnd, "\n"))
    //@ invariant 0 <= specStringEnd && specStringEnd < units.length ==> exists(j: nat, j < specStarts.length && specEnds[j] === specStringEnd + 1)
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < specStarts.length && s === specStarts[k] && e === specEnds[k] && !specLineAt(units, s, language) && at < e && e < units.length ==> specStringEnd === e - 1)))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < specStarts.length && s === specStarts[k] && e === specEnds[k] && !specLineAt(units, s, language) && e < units.length && e <= at ==> exists(j: nat, j < hiddenStarts.length && hiddenStarts[j] <= e - 1 && e - 1 < hiddenEnds[j]))))
    //@ invariant forall(k: nat, k < hiddenStarts.length ==> hiddenEnds[k] <= at)
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && !opensAt(units, s, language) && regexLanguage(language) && !unitIs(units, s, "}") ==> unitIs(units, s, "/") && regexRule(units, s + 1, false) < e && unitIs(units, regexRule(units, s + 1, false), "/") && forall(p: nat, regexRule(units, s + 1, false) < p && p < e ==> wordUnitAt(units, p)) && (e === units.length || !wordUnitAt(units, e)))))
    //@ invariant forall(k: nat, forall(s: nat, forall(e: nat, k < hiddenStarts.length && s === hiddenStarts[k] && e === hiddenEnds[k] && regexLanguage(language) && (unitIs(units, s, "`") || unitIs(units, s, "}")) ==> e === templateStop(units, templateRule(units, s + 1)))))
    //@ decreases units.length - at
    if (at === specStringEnd) {
      hiddenStarts.push(at);
      hiddenEnds.push(at + 1);
      at = at + 1;
    } else if (specLineAt(units, at, language)) {
      const end = Math.trunc(lineEnd(units, at));
      specEnd = end;
      specStarts.push(at);
      specEnds.push(end);
      hiddenStarts.push(at);
      hiddenEnds.push(at + 3);
      at = at + 3;
    } else if (lineCommentAt(units, at, language)) {
      const lineStop = Math.trunc(lineEnd(units, at));
      hiddenStarts.push(at);
      hiddenEnds.push(lineStop);
      at = lineStop;
    } else if (blockOpenAt(units, at, language)) {
      const blockStop = Math.trunc(blockEnd(units, at, language));
      hiddenStarts.push(at);
      hiddenEnds.push(blockStop);
      at = blockStop;
    } else if (tripleAt(units, at, language)) {
      const tripleStop = Math.trunc(tripleEnd(units, at));
      hiddenStarts.push(at);
      hiddenEnds.push(tripleStop);
      at = tripleStop;
    } else if (stringAt(units, at, language)) {
      const scan = Math.trunc(quoteEnd(units, at));
      const stop = Math.trunc(scan < units.length ? scan + 1 : units.length);
      if (unitIs(units, at, "\"") && language === "csharp" && specAttributeBefore(units, at)) {
        specStarts.push(at);
        specEnds.push(stop);
        hiddenStarts.push(at);
        hiddenEnds.push(at + 1);
        specStringEnd = scan;
        at = at + 1;
      } else {
        hiddenStarts.push(at);
        hiddenEnds.push(stop);
        reader = readToken(units, reader, at, stop, true, at >= specEnd);
        at = stop;
      }
    } else if (regexLanguage(language) && at >= specEnd && unitIs(units, at, "/") && !reader.operand
      && unitIs(units, Math.trunc(regexClose(units, at)), "/")) {
      const stop = Math.trunc(flagsEnd(units, Math.trunc(regexClose(units, at)) + 1));
      hiddenStarts.push(at);
      hiddenEnds.push(stop);
      reader = readToken(units, reader, at, stop, true, true);
      at = stop;
    } else if (templateAt(units, at, language, reader.templates)) {
      const templateScan = Math.trunc(templateEnd(units, at));
      const templateStopAt = Math.trunc(templateStop(units, templateScan));
      hiddenStarts.push(at);
      hiddenEnds.push(templateStopAt);
      reader = readTemplate(units, at, templateScan, reader, language, specEnd);
      at = templateStopAt;
    } else {
      reader = readCodeUnit(units, at, reader, language, at >= specEnd);
      at = at + 1;
    }
  }
  return { hiddenStarts, hiddenEnds, specStarts, specEnds };
}

// pdd_spot: in `a//b` and a line break, the line comment runs from its `//` to the line's end, unit 4, not past it.
//@ ensures \result === 4
export function spotLineCommentStopsAtLineEnd(): number {
  const spans = maskSpans(["a", "/", "/", "b", "\n", "c"], "c-like");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: a LemmaScript `//@` line hides only its three units.
//@ ensures \result === 3
export function spotSpecLineHidesItsMarker(): number {
  const spans = maskSpans(["/", "/", "@", "x", "\n", "y"], "typescript");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: a LemmaScript `//@` line is spec up to its line's end, unit 4.
//@ ensures \result === 4
export function spotSpecLineIsSpecToItsEnd(): number {
  const spans = maskSpans(["/", "/", "@", "x", "\n", "y"], "typescript");
  return spans.specEnds[0]!;
}

// pdd_spot: in TypeScript, a single-quoted string runs past a `"` and a `/*` inside it to its own quote, so it ends at unit 5.
//@ ensures \result === 5
export function spotSingleQuotedStringRunsToItsQuote(): number {
  const spans = maskSpans(["'", "\"", "/", "*", "'", "x"], "typescript");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: in JavaScript too, a single-quoted string runs past a `"` and a `/*` inside it to its own quote, unit 5.
//@ ensures \result === 5
export function spotJavaScriptSingleQuotedStringRunsToItsQuote(): number {
  const spans = maskSpans(["'", "\"", "/", "*", "'", "x"], "javascript");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: an escaped quote doesn't close a string: `"\""` is one string, four units long.
//@ ensures \result === 4
export function spotEscapedQuoteStaysInTheString(): number {
  const spans = maskSpans(["\"", "\\", "\"", "\"", "x"], "c-like");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: a C-like block comment doesn't nest: `/*/**/*/` closes at its first `*/`, unit 6.
//@ ensures \result === 6
export function spotBlockCommentClosesAtItsFirstClose(): number {
  const spans = maskSpans(["/", "*", "/", "*", "*", "/", "*", "/"], "c-like");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: a Lean block comment nests: `/-/--/-/` closes at the `-/` that matches its opener, unit 8, not the inner one.
//@ ensures \result === 8
export function spotNestedCommentClosesAtItsMatch(): number {
  const spans = maskSpans(["/", "-", "/", "-", "-", "/", "-", "/", "x"], "lean");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: a Python triple-quoted string closes at its first closing triple, unit 7, past a `#` inside it.
//@ ensures \result === 7
export function spotTripleQuotedStringClosesAtItsFirstTriple(): number {
  const spans = maskSpans(["'", "'", "'", "#", "'", "'", "'", "#", "'", "'", "'"], "python");
  return spans.hiddenEnds[0]!;
}

// pdd_spot: in C#, an ordinary string is no spec.
//@ ensures \result === 0
export function spotOrdinaryCSharpStringIsNoSpec(): number {
  const spans = maskSpans(["\"", "x", "\""], "csharp");
  return spans.specStarts.length;
}

// pdd_spot: in C#, the string of a spec attribute such as `[Requires("x")]` is one spec span.
//@ ensures \result === 1
export function spotAttributeStringIsSpec(): number {
  const spans = maskSpans(["[", "R", "e", "q", "u", "i", "r", "e", "s", "(", "\"", "x", "\"", ")", "]"], "csharp");
  return spans.specStarts.length;
}

// pdd_spot: in C#, the quote that closes a spec attribute's string, unit 12 of `[Requires("x")]`, is hidden alone, to unit 13.
//@ ensures \result === 13
export function spotAttributeClosingQuoteHiddenAlone(): number {
  const spans = maskSpans(["[", "R", "e", "q", "u", "i", "r", "e", "s", "(", "\"", "x", "\"", ")", "]"], "csharp");
  return spans.hiddenEnds[1]!;
}

// pdd_spot: in C#, a spec attribute's string left open on its line hides only the line break that ends it, to unit 13.
//@ ensures \result === 13
export function spotOpenAttributeStringHidesItsLineBreak(): number {
  const spans = maskSpans(["[", "R", "e", "q", "u", "i", "r", "e", "s", "(", "\"", "x", "\n", "y"], "csharp");
  return spans.hiddenEnds[1]!;
}
