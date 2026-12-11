// How the C lexer of mutants.ts, the scanner that finds C's mutation sites and PAL's annotations, reads a C file: which
// offsets it reads once each line that ends in a backslash is joined to the next, as C's phase 2 does, and how it splits
// what it reads into comments, literals, names and punctuation, with white space between them. This is that scanner's
// reading, not C's full grammar: a name is any run of the name characters mutants.ts marks, so a number such as `1.5` is
// three segments, `r#x` is one name and `u8"s"` splits before its quote.
//
// mutants.ts hands in the text as `units`, an ASCII string as long as the text in UTF-16 code units: each ASCII unit as
// itself, each other unit that JavaScript's `\s` reads as white space as a space, and each other unit as `~`. No rule
// compares a unit with `~`. With it come two tables over the same offsets, strings of 0s and 1s that mutants.ts reads from
// Unicode: `names`, whether a name character starts at an offset, and `wides`, whether the character there takes two
// units. Each takes a byte per unit. LemmaScript's string model is JavaScript's on ASCII strings, so the proof's offsets
// are the text's UTF-16 offsets; what Unicode puts in the tables, and which units the map makes a space, is trusted. This
// file only decides, so LemmaScript proves it (c-lex-rules.proof.lean).

/** An offset into the units, or a count of them. */
//@ type nat
type Offset = number;

/**
 * The C scanner's reading of a spliced text, as segments in order, each from its start to its end with its kind:
 * `comment`, `literal` (a string or a char), `word` (a run of name characters: a name, a keyword or a number) or `punct`.
 * The white space between them is no segment.
 */
export interface CSegments {
  starts: number[];
  ends: number[];
  kinds: string[];
}

/** The unit at `at`, or "" past the end. */
//@ pure
function unitAt(units: string, at: number): string {
  //@ ensures \result === unitAt(units, at)
  //@ type at nat
  return units.slice(at, at + 1);
}

/** Whether the table holds a 1 at `at`; false past its end. */
//@ pure
function flagAt(flags: string, at: number): boolean {
  //@ ensures \result === flagAt(flags, at)
  //@ type at nat
  return flags.slice(at, at + 1) === "1";
}

/** Whether the units from `at` spell the two units `first` and `second`. */
//@ pure
function pairAt(units: string, at: number, first: string, second: string): boolean {
  //@ ensures \result === pairAt(units, at, first, second)
  //@ type at nat
  return unitAt(units, at) === first && unitAt(units, at + 1) === second;
}

/**
 * Whether the offset `at` is part of a line splice: a backslash just before a newline, or before a CR and a newline, or
 * that newline or CR.
 */
//@ pure
export function spliceAt(units: string, at: number): boolean {
  //@ ensures \result === spliceAt(units, at)
  //@ type at nat
  return (unitAt(units, at) === "\\" && (unitAt(units, at + 1) === "\n" || pairAt(units, at + 1, "\r", "\n")))
    || (unitAt(units, at) === "\n" && ((at >= 1 && unitAt(units, at - 1) === "\\") || (at >= 2 && pairAt(units, at - 2, "\\", "\r"))))
    || (unitAt(units, at) === "\r" && at >= 1 && unitAt(units, at - 1) === "\\" && unitAt(units, at + 1) === "\n");
}

/**
 * The offsets C reads in `units` once phase 2 joins each line that ends in a backslash to the next: every offset but a
 * splice's, in order.
 */
export function spliceOffsets(units: string): number[] {
  // C reads every offset of the text but each line splice's, once each and in order
  //@ ensures forall(k: nat, k < \result.length ==> 0 <= \result[k] && \result[k] < units.length)
  //@ ensures forall(k: nat, forall(s: nat, k < \result.length && s === \result[k] ==> !spliceAt(units, s)))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
  //@ ensures forall(p: nat, p < units.length && !spliceAt(units, p) ==> exists(k: nat, k < \result.length && \result[k] === p))
  const offsets: number[] = [];
  let at: Offset = 0;
  while (at < units.length) {
    //@ invariant at <= units.length
    //@ invariant forall(k: nat, k < offsets.length ==> 0 <= offsets[k] && offsets[k] < at)
    //@ invariant forall(k: nat, forall(s: nat, k < offsets.length && s === offsets[k] ==> !spliceAt(units, s)))
    //@ invariant forall(k: nat, k + 1 < offsets.length ==> offsets[k] < offsets[k + 1])
    //@ invariant forall(p: nat, p < at && !spliceAt(units, p) ==> exists(k: nat, k < offsets.length && offsets[k] === p))
    //@ decreases units.length - at
    if (!spliceAt(units, at)) {
      offsets.push(at);
    }
    at = at + 1;
  }
  return offsets;
}

/** Whether the unit at `at` is ASCII white space, as a regex's `\s` reads it: tab, newline, vertical tab, form feed, CR or space. */
//@ pure
function spaceAt(units: string, at: number): boolean {
  //@ ensures \result === spaceAt(units, at)
  //@ type at nat
  return unitAt(units, at) === "\t" || unitAt(units, at) === "\n" || unitAt(units, at) === "\u000b" || unitAt(units, at) === "\f"
    || unitAt(units, at) === "\r" || unitAt(units, at) === " ";
}

/** A rule: the first offset from `at` that isn't white space, or the end. */
//@ pure
export function skipRule(units: string, at: number): Offset {
  //@ ensures \result === skipRule(units, at)
  //@ type at nat
  //@ decreases units.length - at
  return at >= units.length ? units.length : (spaceAt(units, at) ? skipRule(units, at + 1) : at);
}

/** A rule: where a `//` comment that has reached `at` ends: at the first newline from `at`, which it leaves out, or the end. */
//@ pure
function lineRule(units: string, at: number): Offset {
  //@ ensures \result === lineRule(units, at)
  //@ type at nat
  //@ decreases units.length - at
  return at >= units.length ? units.length : (unitAt(units, at) === "\n" ? at : lineRule(units, at + 1));
}

/** A rule: where a block comment whose close may start at `at` ends: just past its first `*\/` from `at`, or the end. */
//@ pure
function closeRule(units: string, at: number): Offset {
  //@ ensures \result === closeRule(units, at)
  //@ type at nat
  //@ decreases units.length - at
  return at + 1 >= units.length ? units.length : (pairAt(units, at, "*", "/") ? at + 2 : closeRule(units, at + 1));
}

/**
 * A rule: where a string or char literal that opens with the quote at `open` ends, read from `scan`: just past the first
 * unescaped quote like its own or the first unescaped newline, or the end. A backslash escapes the unit after it, a
 * newline too, so the literal goes on past an escaped newline that splicing left, as in two backslashes and two newlines.
 */
//@ pure
function quoteRule(units: string, open: number, scan: number): Offset {
  //@ ensures \result === quoteRule(units, open, scan)
  //@ type open nat
  //@ type scan nat
  //@ decreases units.length - scan
  return scan >= units.length ? units.length
    : (unitAt(units, scan) === unitAt(units, open) || unitAt(units, scan) === "\n" ? scan + 1
    : (unitAt(units, scan) === "\\" ? quoteRule(units, open, scan + 2) : quoteRule(units, open, scan + 1)));
}

/** A rule: where a name that has reached `at` ends: past each name character from `at`, a wide one taking two units. */
//@ pure
function nameRule(units: string, names: string, wides: string, at: number): Offset {
  //@ ensures \result === nameRule(units, names, wides, at)
  //@ type at nat
  //@ decreases units.length - at
  return at >= units.length ? at
    : (!flagAt(names, at) ? at : (flagAt(wides, at) && at + 1 < units.length ? nameRule(units, names, wides, at + 2) : nameRule(units, names, wides, at + 1)));
}

/**
 * How many units the punctuation at `at` takes: the longest of `<==>`, `==>`, `===`, `!==`, `->`, `=>`, `::`, `==`,
 * `!=`, `<=`, `>=`, `&&` and `||` that starts there, or one.
 */
//@ pure
function punctLength(units: string, at: number): Offset {
  //@ ensures \result === punctLength(units, at)
  //@ type at nat
  return pairAt(units, at, "<", "=") && pairAt(units, at + 2, "=", ">") ? 4
    : ((pairAt(units, at, "=", "=") && (unitAt(units, at + 2) === ">" || unitAt(units, at + 2) === "="))
      || (pairAt(units, at, "!", "=") && unitAt(units, at + 2) === "=") ? 3
    : (pairAt(units, at, "-", ">") || pairAt(units, at, "=", ">") || pairAt(units, at, ":", ":") || pairAt(units, at, "=", "=")
      || pairAt(units, at, "!", "=") || pairAt(units, at, "<", "=") || pairAt(units, at, ">", "=") || pairAt(units, at, "&", "&")
      || pairAt(units, at, "|", "|") ? 2 : 1));
}

/** The kind of what C reads at an offset that isn't white space: a comment, a literal, a name (a number reads as one) or punctuation. */
//@ pure
function kindAt(units: string, names: string, at: number): string {
  //@ ensures \result === kindAt(units, names, at)
  //@ type at nat
  return pairAt(units, at, "/", "/") || pairAt(units, at, "/", "*") ? "comment"
    : (unitAt(units, at) === "\"" || unitAt(units, at) === "'" ? "literal"
    : (at < units.length && flagAt(names, at) ? "word" : "punct"));
}

/**
 * Where what C reads at an offset that isn't white space ends: a `//` comment at its line's end; a block comment past
 * its first close; a literal past its quote or its line's end; a name past its last name character, after an `r#`; or
 * the punctuation's length.
 */
//@ pure
export function endAt(units: string, names: string, wides: string, at: number): Offset {
  //@ ensures \result === endAt(units, names, wides, at)
  //@ type at nat
  return pairAt(units, at, "/", "/") ? lineRule(units, at)
    : (pairAt(units, at, "/", "*") ? closeRule(units, at + 2)
    : (unitAt(units, at) === "\"" || unitAt(units, at) === "'" ? quoteRule(units, at, at + 1)
    : (at < units.length && flagAt(names, at) ? nameRule(units, names, wides, pairAt(units, at, "r", "#") && at + 2 < units.length && flagAt(names, at + 2) ? at + 2 : at)
    : at + punctLength(units, at))));
}

/** The offset of the first newline from `at`, or the end. */
function lineEnd(units: string, at: Offset): Offset {
  //@ ensures \result === lineRule(units, at)
  let end: Offset = at;
  while (end < units.length && units.slice(end, end + 1) !== "\n") {
    //@ invariant lineRule(units, end) === lineRule(units, at)
    //@ decreases units.length - end
    end = end + 1;
  }
  return end < units.length ? end : units.length;
}

/** The offset just past the first `*\/` from `at`, or the end. */
function closeEnd(units: string, at: Offset): Offset {
  //@ ensures \result === closeRule(units, at)
  let scan: Offset = at;
  while (scan + 1 < units.length && !(units.slice(scan, scan + 1) === "*" && units.slice(scan + 1, scan + 2) === "/")) {
    //@ invariant closeRule(units, scan) === closeRule(units, at)
    //@ decreases units.length - scan
    scan = scan + 1;
  }
  return scan + 1 < units.length ? scan + 2 : units.length;
}

/** The offset just past the string or char literal that opens with the quote at `at`. */
function quoteEnd(units: string, at: Offset): Offset {
  //@ ensures \result === quoteRule(units, at, at + 1)
  let scan: Offset = at + 1;
  while (scan < units.length && units.slice(scan, scan + 1) !== units.slice(at, at + 1) && units.slice(scan, scan + 1) !== "\n") {
    //@ invariant quoteRule(units, at, scan) === quoteRule(units, at, at + 1)
    //@ decreases units.length + 1 - scan
    scan = scan + (unitAt(units, scan) === "\\" ? 2 : 1);
  }
  return scan < units.length ? scan + 1 : units.length;
}

/** The offset just past the name characters from `at`. */
function nameEnd(units: string, names: string, wides: string, at: Offset): Offset {
  //@ ensures \result === nameRule(units, names, wides, at)
  let end: Offset = at;
  while (end < units.length && names.slice(end, end + 1) === "1") {
    //@ invariant nameRule(units, names, wides, end) === nameRule(units, names, wides, at)
    //@ decreases units.length - end
    end = end + (flagAt(wides, end) && end + 1 < units.length ? 2 : 1);
  }
  return end;
}

/** Where what C reads at `at` ends, found by scanning: what {@link endAt} says. */
function segmentEnd(units: string, names: string, wides: string, at: Offset): Offset {
  //@ ensures \result === endAt(units, names, wides, at)
  if (pairAt(units, at, "/", "/")) {
    return lineEnd(units, at);
  }
  if (pairAt(units, at, "/", "*")) {
    return closeEnd(units, at + 2);
  }
  if (unitAt(units, at) === "\"" || unitAt(units, at) === "'") {
    return quoteEnd(units, at);
  }
  if (at < units.length && flagAt(names, at)) {
    if (pairAt(units, at, "r", "#") && at + 2 < units.length && flagAt(names, at + 2)) {
      return nameEnd(units, names, wides, at + 2);
    }
    return nameEnd(units, names, wides, at);
  }
  return at + punctLength(units, at);
}

/**
 * The C scanner's reading of `units`, a spliced text, left to right: past white space, then a comment, a literal, a name
 * or punctuation, as {@link kindAt} and {@link endAt} decide, then on from its end. `names` says which offsets start a
 * name character and `wides` which start one of two units.
 */
export function cSegments(units: string, names: string, wides: string): CSegments {
  // The C scanner reads a spliced text as segments in order, each starting at the first offset past the one before that isn't white space, as kindAt and endAt say it reads there
  //@ ensures \result.starts.length === \result.ends.length && \result.starts.length === \result.kinds.length
  //@ ensures \result.starts.length === 0 ==> skipRule(units, 0) === units.length
  //@ ensures \result.starts.length > 0 ==> \result.starts[0] === skipRule(units, 0)
  //@ ensures forall(k: nat, forall(e: nat, k + 1 < \result.starts.length && e === \result.ends[k] ==> \result.starts[k + 1] === skipRule(units, e)))
  //@ ensures forall(e: nat, \result.starts.length > 0 && e === \result.ends[\result.ends.length - 1] ==> skipRule(units, e) === units.length)
  //@ ensures forall(k: nat, forall(s: nat, k < \result.starts.length && s === \result.starts[k] ==> s < \result.ends[k] && \result.ends[k] <= units.length && \result.kinds[k] === kindAt(units, names, s) && \result.ends[k] === endAt(units, names, wides, s)))
  const starts: number[] = [];
  const ends: number[] = [];
  const kinds: string[] = [];
  let at: Offset = 0;
  while (at < units.length) {
    //@ invariant at <= units.length
    //@ invariant starts.length === ends.length && starts.length === kinds.length
    //@ invariant starts.length === 0 ==> skipRule(units, at) === skipRule(units, 0)
    //@ invariant starts.length > 0 ==> starts[0] === skipRule(units, 0)
    //@ invariant forall(k: nat, forall(e: nat, k + 1 < starts.length && e === ends[k] ==> starts[k + 1] === skipRule(units, e)))
    //@ invariant forall(e: nat, starts.length > 0 && e === ends[ends.length - 1] ==> skipRule(units, e) === skipRule(units, at))
    //@ invariant forall(k: nat, forall(s: nat, k < starts.length && s === starts[k] ==> s < ends[k] && ends[k] <= units.length && kinds[k] === kindAt(units, names, s) && ends[k] === endAt(units, names, wides, s)))
    //@ decreases units.length - at
    if (spaceAt(units, at)) {
      at = at + 1;
    } else {
      const end = segmentEnd(units, names, wides, at);
      starts.push(at);
      ends.push(end);
      kinds.push(kindAt(units, names, at));
      at = end;
    }
  }
  return { starts, ends, kinds };
}

// pdd_spot: a line splice is left out: of `a`, a backslash, a newline and `b`, C reads offsets 0 and 3.
//@ ensures \result === 3
export function spotSpliceLeftOut(): number {
  const offsets = spliceOffsets("a\\\nb");
  return offsets[1]!;
}

// pdd_spot: a backslash before a CR and a newline is a splice too, so C reads nothing of the three.
//@ ensures \result === 0
export function spotCrLfSpliceLeftOut(): number {
  const offsets = spliceOffsets("\\\r\n");
  return offsets.length;
}

// pdd_spot: of two backslashes and a newline, the second backslash and the newline are the splice, and C reads the first.
//@ ensures \result === 1
export function spotBackslashBeforeSpliceKept(): number {
  const offsets = spliceOffsets("\\\\\n");
  return offsets.length;
}

// pdd_spot: white space is no segment: in two spaces and `x`, the first segment starts at unit 2.
//@ ensures \result === 2
export function spotWhiteSpaceIsSkipped(): number {
  const segments = cSegments("  x", "001", "000");
  return segments.starts[0]!;
}

// pdd_spot: a text of white space alone has no segment.
//@ ensures \result === 0
export function spotOnlyWhiteSpaceHasNoSegment(): number {
  const segments = cSegments(" \t\n", "000", "000");
  return segments.starts.length;
}

// pdd_spot: a `//` comment ends at its line's newline, unit 3, which it leaves out.
//@ ensures \result === 3
export function spotLineCommentEndsBeforeNewline(): number {
  const segments = cSegments("//x\ny", "00101", "00000");
  return segments.ends[0]!;
}

// pdd_spot: a block comment closes at its first `*\/`: `/**/*\/` ends at unit 4.
//@ ensures \result === 4
export function spotBlockCommentClosesAtFirstClose(): number {
  const segments = cSegments("/**/*/", "000000", "000000");
  return segments.ends[0]!;
}

// pdd_spot: an escaped quote doesn't close a string: `"\""` is one literal, four units long.
//@ ensures \result === 4
export function spotEscapedQuoteStaysInString(): number {
  const segments = cSegments("\"\\\"\"", "0000", "0000");
  return segments.ends[0]!;
}

// pdd_spot: a char literal left open runs to its line's end and takes the newline: `'a`, a newline and `b` ends at unit 3.
//@ ensures \result === 3
export function spotOpenCharTakesItsNewline(): number {
  const segments = cSegments("'a\nb", "0101", "0000");
  return segments.ends[0]!;
}

// pdd_spot: punctuation is the longest that starts there: `<==>x` starts with four units of it.
//@ ensures \result === 4
export function spotLongestPunctuation(): number {
  const segments = cSegments("<==>x", "00001", "00000");
  return segments.ends[0]!;
}

// pdd_spot: a name character marked wide takes the unit after it, so a name of a wide character, as `~~`, and `c` ends at unit 3.
//@ ensures \result === 3
export function spotWideNameCharacterTakesTwoUnits(): number {
  const segments = cSegments("~~c ", "1010", "1000");
  return segments.ends[0]!;
}

// pdd_spot: `r#x` reads as one name, ending at unit 3.
//@ ensures \result === 3
export function spotRawNameIsOneWord(): number {
  const segments = cSegments("r#x ", "1010", "0000");
  return segments.ends[0]!;
}

// pdd_spot: in `a->b` the arrow is its own token, from unit 1 to unit 3.
//@ ensures \result === 3
export function spotArrowIsOneToken(): number {
  const segments = cSegments("a->b", "1001", "0000");
  return segments.ends[1]!;
}

// pdd_spot: `x //y`, a newline, `"s"->z` reads as a word, a comment, a literal, punctuation and a word, starting at units
// 0, 2, 6, 9 and 11.
//@ ensures \result === true
export function spotMixedTextSegments(): boolean {
  const segments = cSegments("x //y\n\"s\"->z", "100010010001", "000000000000");
  return segments.kinds.join(" ") === "word comment literal punct word" && segments.starts.length === 5
    && segments.starts[0] === 0 && segments.starts[1] === 2 && segments.starts[2] === 6 && segments.starts[3] === 9
    && segments.starts[4] === 11;
}

// pdd_spot: the kinds of `x //y`, a newline, `"s"->z`, in order.
//@ ensures \result === "word comment literal punct word"
export function spotMixedTextKinds(): string {
  const segments = cSegments("x //y\n\"s\"->z", "100010010001", "000000000000");
  return segments.kinds.join(" ");
}
