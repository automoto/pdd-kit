/**
 * The rules for reading Rust source as rustc lexes it, as functions of plain values: which code points are a comment, a
 * string, byte-string, C-string or raw-string literal, or a char literal, and which are code; and, in masked code, which
 * bracket closes another, which line an offset is on, and which identifier ends at an offset. The caller passes the
 * source as its code points (what `Array.from` gives) and turns the spans back into offsets in the text.
 *
 * The functions marked "a rule" restate a loop as a recursive definition. The contracts use them; the caller never calls them.
 */

/** An index into the source's code points, or a count of them. */
//@ type nat
export type Offset = number;

/** One comment or literal of the source: its first and past-the-end code points, the line it starts on, and its kind. */
export interface RustSpan {
  start: number; //@ type nat
  end: number; //@ type nat
  line: number; //@ type nat
  comment: boolean;
  lineComment: boolean;
}

/** Where the comment or literal starting at a code point ends and what it is, or an end at that same point when code starts there. */
export interface SpanEnd {
  end: number; //@ type nat
  comment: boolean;
  lineComment: boolean;
}

/** The code point at `i` of `chars`, or "" past its end. */
export function charAt(chars: string[], i: number): string {
  //@ type i nat
  return i >= 0 && i < chars.length ? chars.slice(i, i + 1)[0]! : "";
}

/** Whether `c` is one ASCII letter, digit or underscore. */
export function isAsciiWordChar(c: string): boolean {
  return c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_");
}

/** Whether `c` is one ASCII hexadecimal digit. */
export function isHexDigit(c: string): boolean {
  return c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F");
}

/** A rule: how many newlines the first `n` code points of `chars` hold. */
export function newlinesBefore(chars: string[], n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return newlinesBefore(chars, n - 1) + (charAt(chars, n - 1) === "\n" ? 1 : 0);
}

/** How many of the next `max` code points from `j` are hexadecimal digits or `_` before one that isn't. */
export function hexDigitsFrom(chars: string[], j: number, max: number): Offset {
  //@ type j nat
  //@ type max nat
  //@ decreases max
  if (max === 0) return 0;
  const c = charAt(chars, j);
  if (isHexDigit(c) || c === "_") return 1 + hexDigitsFrom(chars, j + 1, max - 1);
  return 0;
}

/**
 * How many code points the char literal starting at `at` takes, or 0 when none starts there: one code point, or one
 * escape, between quotes. An escape is `\u{…}` with at most 10 hexadecimal digits and underscores, `\x` with two
 * hexadecimal digits, or a backslash and any code point but a line break.
 */
export function charLiteralLength(chars: string[], at: number): Offset {
  //@ type at nat
  if (charAt(chars, at) !== "'") return 0;
  const first = charAt(chars, at + 1);
  if (first === "\\") {
    const kind = charAt(chars, at + 2);
    if (kind === "u" && charAt(chars, at + 3) === "{") {
      const digits = hexDigitsFrom(chars, at + 4, 10);
      if (charAt(chars, at + 4 + digits) === "}" && charAt(chars, at + 5 + digits) === "'") return 6 + digits;
    }
    if (kind === "x" && isHexDigit(charAt(chars, at + 3)) && isHexDigit(charAt(chars, at + 4)) && charAt(chars, at + 5) === "'") return 6;
    if (kind !== "" && kind !== "\n" && kind !== "\r" && kind !== "\u2028" && kind !== "\u2029" && charAt(chars, at + 3) === "'") return 4;
    return 0;
  }
  if (first !== "" && first !== "'" && first !== "\n" && charAt(chars, at + 2) === "'") return 3;
  return 0;
}

/** Whether a comment opens at `i`: `/` and then `/` or `*`. */
export function opensComment(chars: string[], i: number): boolean {
  //@ type i nat
  return charAt(chars, i) === "/" && (charAt(chars, i + 1) === "/" || charAt(chars, i + 1) === "*");
}

/** Whether the code point at `i` can be code: no quote is there, and no comment or char literal starts there. */
export function startsNothing(chars: string[], i: number): boolean {
  //@ type i nat
  return charAt(chars, i) !== "\"" && !opensComment(chars, i) && charLiteralLength(chars, i) === 0;
}

/** A rule: the first newline from `end` on, or the source's end. */
export function lineEndFrom(chars: string[], end: number): Offset {
  //@ type end nat
  //@ decreases chars.length - end
  if (end >= chars.length) return chars.length;
  if (charAt(chars, end) === "\n") return end;
  return lineEndFrom(chars, end + 1);
}

/** A rule: just past the `*` and `/` that bring a block comment `depth` deep back to 0, reading from `end`, or the source's end. */
export function blockEndFrom(chars: string[], end: number, depth: number): Offset {
  //@ type end nat
  //@ type depth nat
  //@ decreases chars.length - end
  if (end >= chars.length) return chars.length;
  if (charAt(chars, end) === "/" && charAt(chars, end + 1) === "*") return blockEndFrom(chars, end + 2, depth + 1);
  if (charAt(chars, end) === "*" && charAt(chars, end + 1) === "/") {
    if (depth <= 1) return end + 2;
    return blockEndFrom(chars, end + 2, depth - 1);
  }
  return blockEndFrom(chars, end + 1, depth);
}

/** A rule: just past the first `quote` from `end` on that no backslash escapes, or the source's end. */
export function closeQuoteFrom(chars: string[], quote: string, end: number): Offset {
  //@ type end nat
  //@ decreases chars.length - end
  if (end >= chars.length) return chars.length;
  if (charAt(chars, end) === quote) return end + 1;
  if (charAt(chars, end) === "\\") return closeQuoteFrom(chars, quote, end + 2);
  return closeQuoteFrom(chars, quote, end + 1);
}

/** A rule: how many `#`s follow one another from `p` on. */
export function hashesFrom(chars: string[], p: number): Offset {
  //@ type p nat
  //@ decreases chars.length - p
  if (p >= chars.length || charAt(chars, p) !== "#") return 0;
  return 1 + hashesFrom(chars, p + 1);
}

/** A rule: whether the `n` code points from `from` on are all `#`. */
export function allHashes(chars: string[], from: number, n: number): boolean {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  return charAt(chars, from) === "#" && allHashes(chars, from + 1, n - 1);
}

/** A rule: just past the first `"` and `hashes` `#`s from `j` on, or the source's end. */
export function rawCloseFrom(chars: string[], j: number, hashes: number): Offset {
  //@ type j nat
  //@ type hashes nat
  //@ decreases chars.length - j
  if (j >= chars.length) return chars.length;
  if (charAt(chars, j) === "\"" && allHashes(chars, j + 1, hashes)) return j + 1 + hashes;
  return rawCloseFrom(chars, j + 1, hashes);
}

/** A rule: where the raw string's `#`s start when one starts at `at` (after `r`, `br` or `cr`), or 0 when none can. */
export function rawPrefixEnd(chars: string[], at: number): Offset {
  //@ type at nat
  const c = charAt(chars, at);
  if (c === "r") return at + 1;
  if ((c === "b" || c === "c") && charAt(chars, at + 1) === "r") return at + 2;
  return 0;
}

/**
 * A rule: the end of the raw string starting at `at` (`r"…"`, `br#"…"#` or `cr#"…"#`, with any number of `#`s and its
 * opening quote within its first 260 code points), just past its closing quote and `#`s or the source's end, or 0 when none starts there.
 */
export function rawEndRule(chars: string[], at: number): Offset {
  //@ type at nat
  const hashStart = rawPrefixEnd(chars, at);
  if (hashStart === 0) return 0;
  const hashes = hashesFrom(chars, hashStart);
  if (hashStart + hashes >= at + 260 || charAt(chars, hashStart + hashes) !== "\"") return 0;
  return rawCloseFrom(chars, hashStart + hashes + 1, hashes);
}

/** A rule: whether a byte string, C string or byte char starts at `at`: `b"`, `c"` or `b'`. */
export function opensByteLiteral(chars: string[], at: number): boolean {
  //@ type at nat
  const c = charAt(chars, at);
  const next = charAt(chars, at + 1);
  return (c === "b" || c === "c") && next === "\"" || c === "b" && next === "'";
}

/** A rule: the comment or literal that starts at `at` as rustc lexes one, or an end of `at` when code starts there. */
export function spanRule(chars: string[], at: number): SpanEnd {
  //@ type at nat
  const c = charAt(chars, at);
  const next = charAt(chars, at + 1);
  if (c === "/" && next === "/") return { end: lineEndFrom(chars, at), comment: true, lineComment: true };
  if (c === "/" && next === "*") return { end: blockEndFrom(chars, at + 2, 1), comment: true, lineComment: false };
  if ((c === "r" || c === "b" || c === "c") && !(at > 0 && isAsciiWordChar(charAt(chars, at - 1)))) {
    const raw = rawEndRule(chars, at);
    if (raw > 0) return { end: raw, comment: false, lineComment: false };
    if (opensByteLiteral(chars, at)) return { end: closeQuoteFrom(chars, charAt(chars, at + 1), at + 2), comment: false, lineComment: false };
    return { end: at, comment: false, lineComment: false };
  }
  if (c === "\"") return { end: closeQuoteFrom(chars, "\"", at + 1), comment: false, lineComment: false };
  if (c === "'") return { end: at + charLiteralLength(chars, at), comment: false, lineComment: false };
  return { end: at, comment: false, lineComment: false };
}

/** How many newlines `chars` holds from `from` up to `to`: none when `to` comes before `from`. */
export function newlinesBetween(chars: string[], from: number, to: number): Offset {
  //@ type from nat
  //@ type to nat
  //@ type k nat
  //@ type count nat
  //@ ensures from <= to ==> \result + newlinesBefore(chars, from) === newlinesBefore(chars, to)
  //@ ensures to < from ==> \result === 0
  if (to < from) return 0;
  let count = 0;
  let k = from;
  while (k < to) {
    //@ invariant from <= k && k <= to
    //@ invariant count + newlinesBefore(chars, from) === newlinesBefore(chars, k)
    //@ decreases to - k
    if (charAt(chars, k) === "\n") count = count + 1;
    k = k + 1;
  }
  return count;
}

/** The end of the line comment that starts at `at`: the next newline, or the source's end. */
export function lineCommentEnd(chars: string[], at: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === lineEndFrom(chars, at)
  let end = at;
  while (end < chars.length && chars.slice(end, end + 1)[0] !== "\n") {
    //@ invariant at <= end
    //@ invariant lineEndFrom(chars, end) === lineEndFrom(chars, at)
    //@ decreases chars.length - end
    end = end + 1;
  }
  return end < chars.length ? end : chars.length;
}

/** Just past the `*` and `/` that close the block comment opening at `at`, block comments nesting, or the source's end. */
export function blockCommentEnd(chars: string[], at: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ type depth nat
  //@ ensures \result === blockEndFrom(chars, at + 2, 1)
  let depth = 1;
  let end = at + 2;
  let open = true;
  while (open && end < chars.length) {
    //@ invariant depth >= 1
    //@ invariant open ==> blockEndFrom(chars, end, depth) === blockEndFrom(chars, at + 2, 1)
    //@ invariant !open ==> end === blockEndFrom(chars, at + 2, 1)
    //@ decreases chars.length - end
    // Note: the next character is read before the tests, so lsc's Lean calls charAt on both sides of each && as the proof reads it.
    const next = charAt(chars, end + 1);
    if (chars.slice(end, end + 1)[0] === "/" && next === "*") {
      depth = depth + 1;
      end = end + 2;
    } else if (chars.slice(end, end + 1)[0] === "*" && next === "/") {
      end = end + 2;
      if (depth === 1) open = false;
      else depth = depth - 1;
    } else {
      end = end + 1;
    }
  }
  return open ? chars.length : end;
}

/** Just past the quote that closes the literal opening with the quote at `at`, honouring backslash escapes, or the source's end. */
export function quotedEnd(chars: string[], at: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === closeQuoteFrom(chars, charAt(chars, at), at + 1)
  const quote = charAt(chars, at);
  let end = at + 1;
  while (end < chars.length && chars.slice(end, end + 1)[0] !== quote) {
    //@ invariant closeQuoteFrom(chars, quote, end) === closeQuoteFrom(chars, quote, at + 1)
    //@ decreases chars.length + 1 - end
    end = chars.slice(end, end + 1)[0] === "\\" ? end + 2 : end + 1;
  }
  return end < chars.length ? end + 1 : chars.length;
}

/** Whether the `n` code points of `chars` from `from` are all `#`. */
export function hashRun(chars: string[], from: number, n: number): boolean {
  //@ type from nat
  //@ type n nat
  //@ type k nat
  //@ ensures \result === allHashes(chars, from, n)
  let all = true;
  let k = 0;
  while (all && k < n) {
    //@ invariant k <= n
    //@ invariant allHashes(chars, from, n) === (all && allHashes(chars, from + k, n - k))
    //@ decreases n - k
    if (charAt(chars, from + k) !== "#") all = false;
    k = k + 1;
  }
  return all;
}

/** The end of the raw string starting at `at`, just past its closing quote and `#`s or the source's end, or 0 when none starts there. */
export function rawStringEnd(chars: string[], at: number): Offset {
  //@ type at nat
  //@ type p nat
  //@ type hashes nat
  //@ type j nat
  //@ ensures \result === rawEndRule(chars, at)
  const hashStart = rawPrefixEnd(chars, at);
  if (hashStart === 0) return 0;
  let p = hashStart;
  let hashes = 0;
  while (p < chars.length && chars.slice(p, p + 1)[0] === "#") {
    //@ invariant hashStart <= p && p === hashStart + hashes
    //@ invariant hashesFrom(chars, hashStart) === hashes + hashesFrom(chars, p)
    //@ decreases chars.length - p
    p = p + 1;
    hashes = hashes + 1;
  }
  // Note: the quote is read before the test, so lsc's Lean calls charAt on both sides of the || as the proof reads it.
  const quote = charAt(chars, p);
  if (p >= at + 260 || quote !== "\"") return 0;
  let j = p + 1;
  let closed = false;
  while (!closed && j < chars.length) {
    //@ invariant closed ==> j + hashes === rawCloseFrom(chars, p + 1, hashes)
    //@ invariant !closed ==> rawCloseFrom(chars, j, hashes) === rawCloseFrom(chars, p + 1, hashes)
    //@ decreases chars.length - j
    // The run of #s is read only after a quote, so a long raw string costs one pass and not one per #.
    if (chars.slice(j, j + 1)[0] === "\"") {
      if (hashRun(chars, j + 1, hashes)) closed = true;
    }
    j = j + 1;
  }
  return closed ? j + hashes : chars.length;
}

/** The comment or literal that starts at `at`, which follows code, read as rustc reads it; or an end of `at` when code starts there. */
export function spanEndAt(chars: string[], at: number): SpanEnd {
  //@ type at nat
  //@ ensures \result === spanRule(chars, at)
  const c = charAt(chars, at);
  const next = charAt(chars, at + 1);
  if (c === "/" && next === "/") return { end: lineCommentEnd(chars, at), comment: true, lineComment: true };
  if (c === "/" && next === "*") return { end: blockCommentEnd(chars, at), comment: true, lineComment: false };
  // Note: the character before is read before the test, so lsc's Lean calls isAsciiWordChar on both sides of the && as the proof reads it.
  const wordCharBefore = isAsciiWordChar(charAt(chars, at - 1));
  if ((c === "r" || c === "b" || c === "c") && !(at > 0 && wordCharBefore)) {
    const raw = rawStringEnd(chars, at);
    if (raw > 0) return { end: raw, comment: false, lineComment: false };
    if (opensByteLiteral(chars, at)) return { end: quotedEnd(chars, at + 1), comment: false, lineComment: false };
    return { end: at, comment: false, lineComment: false };
  }
  if (c === "\"") return { end: quotedEnd(chars, at), comment: false, lineComment: false };
  if (c === "'") return { end: at + charLiteralLength(chars, at), comment: false, lineComment: false };
  return { end: at, comment: false, lineComment: false };
}

/**
 * Every comment and literal of Rust source `chars`, its code points, in order: line and block comments (block comments
 * nest), string, byte-string and C-string literals, raw strings and char literals, as rustc lexes them.
 */
export function rustSpans(chars: string[]): RustSpan[] {
  //@ type at nat
  //@ type line nat
  // The Rust lexing rule gives its comments and literals in order, each inside the source and none overlapping the next
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < \result[k].end && \result[k].end <= chars.length)
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].end <= \result[k + 1].start)
  // The Rust lexing rule leaves no quote, comment opener or char literal outside the comments and literals it finds
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> startsNothing(chars, i))
  // Each comment and literal the Rust lexing rule finds is the one the lexing rule reads where it starts, and it leaves as code only the points where none starts
  //@ ensures forall(i: nat, i < chars.length && !exists(k: nat, k < \result.length && \result[k].start <= i && i < \result[k].end) ==> spanRule(chars, i).end === i)
  //@ ensures forall(k: nat, k < \result.length ==> spanRule(chars, \result[k].start).end === \result[k].end && spanRule(chars, \result[k].start).comment === \result[k].comment && spanRule(chars, \result[k].start).lineComment === \result[k].lineComment)
  // Each comment and literal's line is one more than the number of newlines before it
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].line === 1 + newlinesBefore(chars, \result[k].start))
  const spans: RustSpan[] = [];
  let line = 1;
  let at = 0;
  while (at < chars.length) {
    //@ invariant at <= chars.length
    //@ invariant line === 1 + newlinesBefore(chars, at)
    //@ invariant forall(k: nat, k < spans.length ==> spans[k].start < spans[k].end && spans[k].end <= at)
    //@ invariant forall(k: nat, k + 1 < spans.length ==> spans[k].end <= spans[k + 1].start)
    //@ invariant forall(i: nat, i < at && !exists(k: nat, k < spans.length && spans[k].start <= i && i < spans[k].end) ==> startsNothing(chars, i))
    //@ invariant forall(i: nat, i < at && !exists(k: nat, k < spans.length && spans[k].start <= i && i < spans[k].end) ==> spanRule(chars, i).end === i)
    //@ invariant forall(k: nat, k < spans.length ==> spanRule(chars, spans[k].start).end === spans[k].end && spanRule(chars, spans[k].start).comment === spans[k].comment && spanRule(chars, spans[k].start).lineComment === spans[k].lineComment)
    //@ invariant forall(k: nat, k < spans.length ==> spans[k].line === 1 + newlinesBefore(chars, spans[k].start))
    //@ decreases chars.length - at
    const span = spanEndAt(chars, at);
    if (span.end > at) {
      spans.push({ start: at, end: span.end, line, comment: span.comment, lineComment: span.lineComment });
      line = line + newlinesBetween(chars, at, span.end);
      at = span.end;
    } else {
      if (charAt(chars, at) === "\n") line = line + 1;
      at = at + 1;
    }
  }
  return spans;
}

/** Whether `c` opens a bracket: `(`, `[` or `{`. */
export function opensBracket(c: string): boolean {
  return c === "(" || c === "[" || c === "{";
}

/** Whether `c` closes a bracket: `)`, `]` or `}`. */
export function closesBracket(c: string): boolean {
  return c === ")" || c === "]" || c === "}";
}

/** The bracket depth of `code` from `from` up to `to`: one more for each opening bracket and one fewer for each closing one. */
export function bracketDepth(code: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return 0;
  const c = code.slice(to - 1, to);
  return bracketDepth(code, from, to - 1) + (opensBracket(c) ? 1 : closesBracket(c) ? 0 - 1 : 0);
}

/** A rule: just past the first closing bracket from `at` on at which the brackets of `code` from `open` balance, or the code's end. */
export function closeRule(code: string, open: number, at: number): Offset {
  //@ type open nat
  //@ type at nat
  //@ decreases code.length - at
  if (at >= code.length) return code.length;
  if (closesBracket(code.slice(at, at + 1)) && bracketDepth(code, open, at + 1) === 0) return at + 1;
  return closeRule(code, open, at + 1);
}

/** The offset just past the bracket that closes the one at `open` in masked code, or the code's end. */
export function closingBracket(code: string, open: number): Offset {
  //@ type open nat
  //@ type at nat
  // The bracket rule ends just past the first closing bracket at which the brackets from the opening one balance, or at the code's end when none does
  //@ ensures \result === code.length || open < \result && \result <= code.length && closesBracket(code.slice(\result - 1, \result)) && bracketDepth(code, open, \result) === 0
  //@ ensures forall(m: nat, open < m && m <= code.length && m < \result && closesBracket(code.slice(m - 1, m)) ==> bracketDepth(code, open, m) !== 0)
  //@ ensures \result === closeRule(code, open, open)
  let depth = 0;
  let at = open;
  let found = false;
  while (!found && at < code.length) {
    //@ invariant open <= at && at <= code.length || at === open
    //@ invariant depth === bracketDepth(code, open, at)
    //@ invariant found ==> open < at && closesBracket(code.slice(at - 1, at)) && depth === 0
    //@ invariant !found && open < at && closesBracket(code.slice(at - 1, at)) ==> depth !== 0
    //@ invariant !found ==> closeRule(code, open, at) === closeRule(code, open, open)
    //@ invariant found ==> at === closeRule(code, open, open)
    //@ invariant forall(m: nat, open < m && m < at && closesBracket(code.slice(m - 1, m)) ==> bracketDepth(code, open, m) !== 0)
    //@ decreases code.length - at
    const c = code.slice(at, at + 1);
    if (opensBracket(c)) {
      depth = depth + 1;
    } else if (closesBracket(c)) {
      depth = depth - 1;
      if (depth === 0) found = true;
    }
    at = at + 1;
  }
  return found ? at : code.length;
}

/** How many newlines the first `n` characters of `text` hold: the contracts' measure of lines, never called at run time. */
export function newlinesBeforeText(text: string, n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return newlinesBeforeText(text, n - 1) + (n <= text.length && text.slice(n - 1, n) === "\n" ? 1 : 0);
}

/** The line (1-based) of offset `at` of `text`. */
export function lineOf(text: string, at: number): Offset {
  //@ type at nat
  //@ type index nat
  //@ type line nat
  // The line rule gives an offset's line as one more than the number of newlines before it
  //@ ensures \result === 1 + newlinesBeforeText(text, at)
  let line = 1;
  let index = 0;
  while (index < at && index < text.length) {
    //@ invariant index <= at
    //@ invariant line === 1 + newlinesBeforeText(text, index)
    //@ decreases at - index
    if (text.slice(index, index + 1) === "\n") line = line + 1;
    index = index + 1;
  }
  return line;
}

/** The identifier of masked Rust `code` that ends just before offset `stop`, read backwards, or "" when none does. */
export function wordBefore(code: string, stop: number): string {
  //@ type stop nat
  //@ type start nat
  //@ requires stop <= code.length
  // The word rule reads back from an offset over ASCII letters, digits and underscores, and stops before the first character that isn't one
  //@ ensures exists(s: nat, s <= stop && \result === code.slice(s, stop) && forall(j: nat, s <= j && j < stop ==> isAsciiWordChar(code.slice(j, j + 1))) && (s === 0 || !isAsciiWordChar(code.slice(s - 1, s))))
  let start = stop;
  let more = true;
  while (more && start > 0) {
    //@ invariant start <= stop
    //@ invariant forall(j: nat, start <= j && j < stop ==> isAsciiWordChar(code.slice(j, j + 1)))
    //@ invariant !more ==> start > 0 && !isAsciiWordChar(code.slice(start - 1, start))
    //@ decreases start + (more ? 1 : 0)
    if (isAsciiWordChar(code.slice(start - 1, start))) start = start - 1;
    else more = false;
  }
  return code.slice(start, stop);
}

/** Whether `c` is one character JavaScript's `\s` matches: a JavaScript white space or line terminator. */
export function isJsSpace(c: string): boolean {
  return c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" ||
    c.length === 1 && c >= "\u2000" && c <= "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" ||
    c === "\u3000" || c === "\ufeff";
}

/** A rule: the first offset of `code` from `from` on that isn't a space as `\s` reads one, or `from` once past the code's end. */
export function spacesFrom(code: string, from: number): Offset {
  //@ type from nat
  //@ decreases code.length - from
  if (from >= code.length) return from;
  if (isJsSpace(code.slice(from, from + 1))) return spacesFrom(code, from + 1);
  return from;
}

/** The first offset of `code` from `from` on that isn't a space as JavaScript's `\s` reads one, or the code's end. */
export function skipSpaces(code: string, from: number): Offset {
  //@ type from nat
  //@ type at nat
  //@ ensures \result === spacesFrom(code, from)
  let at = from;
  let more = true;
  while (more && at < code.length) {
    //@ invariant from <= at
    //@ invariant spacesFrom(code, at) === spacesFrom(code, from)
    //@ invariant !more ==> at === spacesFrom(code, from)
    //@ decreases code.length - at + (more ? 1 : 0)
    if (isJsSpace(code.slice(at, at + 1))) at = at + 1;
    else more = false;
  }
  return at;
}

/** A rule: the offset of the `{` of a `verus!` macro whose name starts at `i` in masked code, as `\bverus\s*!\s*\{` reads one, or 0 when none starts there. */
export function verusOpenRule(code: string, i: number): Offset {
  //@ type i nat
  if (i > 0 && isAsciiWordChar(code.slice(i - 1, i))) return 0;
  if (code.slice(i, i + 5) !== "verus") return 0;
  const bang = spacesFrom(code, i + 5);
  if (code.slice(bang, bang + 1) !== "!") return 0;
  const brace = spacesFrom(code, bang + 1);
  return code.slice(brace, brace + 1) === "{" ? brace : 0;
}

/** The offset of the `{` of a `verus!` macro whose name starts at `i` in masked code, or 0 when none starts there. */
export function verusOpenAt(code: string, i: number): Offset {
  //@ type i nat
  //@ ensures \result === verusOpenRule(code, i)
  // Note: the character before is read before the test, so lsc's Lean calls isAsciiWordChar on both sides of the && as the proof reads it.
  const wordCharBefore = isAsciiWordChar(code.slice(i - 1, i));
  if (i > 0 && wordCharBefore) return 0;
  if (code.slice(i, i + 5) !== "verus") return 0;
  const bang = skipSpaces(code, i + 5);
  if (code.slice(bang, bang + 1) !== "!") return 0;
  const brace = skipSpaces(code, bang + 1);
  return code.slice(brace, brace + 1) === "{" ? brace : 0;
}

/** A rule: the offset of the `[` of an attribute whose `#` is at `i` in masked code, as `#\s*!?\s*\[` reads one, or 0 when none starts there. */
export function attributeOpenRule(code: string, i: number): Offset {
  //@ type i nat
  if (code.slice(i, i + 1) !== "#") return 0;
  const first = spacesFrom(code, i + 1);
  const bracket = code.slice(first, first + 1) === "!" ? spacesFrom(code, first + 1) : first;
  return code.slice(bracket, bracket + 1) === "[" ? bracket : 0;
}

/** The offset of the `[` of an attribute (`#[…]` or `#![…]`, spaces allowed after `#` and `!`) whose `#` is at `i` in masked code, or 0 when none starts there. */
export function attributeOpenAt(code: string, i: number): Offset {
  //@ type i nat
  //@ type bracket nat
  //@ ensures \result === attributeOpenRule(code, i)
  if (code.slice(i, i + 1) !== "#") return 0;
  let bracket = skipSpaces(code, i + 1);
  if (code.slice(bracket, bracket + 1) === "!") bracket = skipSpaces(code, bracket + 1);
  return code.slice(bracket, bracket + 1) === "[" ? bracket : 0;
}

/** Where a bracketed part of masked code starts and ends. */
export interface CodeRange {
  start: number; //@ type nat
  end: number; //@ type nat
}

/** Every `verus! { … }` body in masked code, as offsets, the braces included; a body inside an earlier one is part of it. */
export function verusBlocks(code: string): CodeRange[] {
  //@ type i nat
  // The verus block rule gives, in order, each verus! macro body that no earlier one holds, from its brace to the bracket that closes it, and every other such body lies inside one it gives
  //@ ensures forall(k: nat, k < \result.length ==> exists(n: nat, n < code.length && verusOpenRule(code, n) > 0 && verusOpenRule(code, n) === \result[k].start) && \result[k].end === closeRule(code, \result[k].start, \result[k].start))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].start < \result[k + 1].start)
  //@ ensures forall(k: nat, forall(j: nat, j < k && k < \result.length ==> !(\result[j].start <= \result[k].start && \result[k].start < \result[j].end)))
  //@ ensures forall(n: nat, n < code.length && verusOpenRule(code, n) > 0 ==> exists(k: nat, k < \result.length && \result[k].start <= verusOpenRule(code, n) && verusOpenRule(code, n) < \result[k].end))
  const blocks: CodeRange[] = [];
  let i = 0;
  while (i < code.length) {
    //@ invariant i <= code.length
    //@ invariant forall(k: nat, k < blocks.length ==> exists(n: nat, n < i && verusOpenRule(code, n) > 0 && verusOpenRule(code, n) === blocks[k].start) && blocks[k].end === closeRule(code, blocks[k].start, blocks[k].start))
    //@ invariant forall(k: nat, k + 1 < blocks.length ==> blocks[k].start < blocks[k + 1].start)
    //@ invariant forall(k: nat, forall(j: nat, j < k && k < blocks.length ==> !(blocks[j].start <= blocks[k].start && blocks[k].start < blocks[j].end)))
    //@ invariant forall(n: nat, n < i && verusOpenRule(code, n) > 0 ==> exists(k: nat, k < blocks.length && blocks[k].start <= verusOpenRule(code, n) && verusOpenRule(code, n) < blocks[k].end))
    //@ invariant forall(k: nat, forall(j: nat, j < k && k < blocks.length ==> blocks[j].end <= blocks[k].end))
    //@ decreases code.length - i
    const brace = verusOpenAt(code, i);
    // The bodies found so far are in order and apart, and each brace comes after their starts, so only the last can hold it.
    if (brace > 0 && (blocks.length === 0 || blocks[blocks.length - 1]!.end <= brace)) blocks.push({ start: brace, end: closingBracket(code, brace) });
    i = i + 1;
  }
  return blocks;
}

/** One attribute in masked code: where its `#` is, where its `[` is, and just past its closing `]`. */
export interface AttributeRange {
  start: number; //@ type nat
  open: number; //@ type nat
  end: number; //@ type nat
}

/** Every outer and inner attribute in masked code, in order, the ones inside another included. */
export function attributeRanges(code: string): AttributeRange[] {
  //@ type i nat
  // The attribute rule gives every attribute of masked code in order, each from its hash to the bracket that closes its own, and nothing else
  //@ ensures forall(k: nat, k < \result.length ==> \result[k].start < code.length && \result[k].open === attributeOpenRule(code, \result[k].start) && \result[k].open > 0 && \result[k].end === closeRule(code, \result[k].open, \result[k].open))
  //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k].start < \result[k + 1].start)
  //@ ensures forall(n: nat, n < code.length && attributeOpenRule(code, n) > 0 ==> exists(k: nat, k < \result.length && \result[k].start === n))
  const found: AttributeRange[] = [];
  let i = 0;
  while (i < code.length) {
    //@ invariant i <= code.length
    //@ invariant forall(k: nat, k < found.length ==> found[k].start < i && found[k].open === attributeOpenRule(code, found[k].start) && found[k].open > 0 && found[k].end === closeRule(code, found[k].open, found[k].open))
    //@ invariant forall(k: nat, k + 1 < found.length ==> found[k].start < found[k + 1].start)
    //@ invariant forall(n: nat, n < i && attributeOpenRule(code, n) > 0 ==> exists(k: nat, k < found.length && found[k].start === n))
    //@ decreases code.length - i
    const bracket = attributeOpenAt(code, i);
    if (bracket > 0) found.push({ start: i, open: bracket, end: closingBracket(code, bracket) });
    i = i + 1;
  }
  return found;
}

// The spots sit here, beside the rules their contracts name: lsc writes an imported function's contract into the test
// module with those rules unqualified and without their module, so it can't build there.

// pdd_spot: a block comment holding another runs to the close that ends the outer one.
//@ ensures \result === 17
export function spotNestedComment(): Offset {
  const span = spanEndAt(["/", "*", " ", "a", " ", "/", "*", " ", "b", " ", "*", "/", " ", "c", " ", "*", "/", " ", "d"], 0);
  return span.end;
}

// pdd_spot: a line comment stops before its newline.
//@ ensures \result === 4
export function spotLineCommentEnd(): Offset {
  const span = spanEndAt(["/", "/", " ", "x", "\n", "y"], 0);
  return span.end;
}

// pdd_spot: a raw string with a hash runs past a plain quote inside it to the quote and hash that close it.
//@ ensures \result === 8
export function spotRawStringHashes(): Offset {
  const span = spanEndAt(["r", "#", "\"", "a", "\"", "b", "\"", "#", " ", "z"], 0);
  return span.end;
}

// pdd_spot: a string runs past a quote escaped with a backslash.
//@ ensures \result === 6
export function spotEscapedQuote(): Offset {
  const span = spanEndAt(["\"", "a", "\\", "\"", "b", "\"", " ", "c"], 0);
  return span.end;
}

// pdd_spot: one character between quotes is a char literal.
//@ ensures \result === 3
export function spotCharLiteral(): Offset {
  const span = spanEndAt(["'", "a", "'", " ", "b"], 0);
  return span.end;
}

// pdd_spot: a quote and a name with no closing quote is a lifetime, which is code.
//@ ensures \result === 0
export function spotLifetimeIsCode(): Offset {
  const span = spanEndAt(["'", "a", " ", "b"], 0);
  return span.end;
}

// pdd_spot: a Unicode escape between quotes is one char literal.
//@ ensures \result === 11
export function spotUnicodeEscapeChar(): Offset {
  const span = spanEndAt(["'", "\\", "u", "{", "1", "F", "6", "0", "0", "}", "'", " ", "x"], 0);
  return span.end;
}

// pdd_spot: a hexadecimal escape between quotes is one char literal.
//@ ensures \result === 6
export function spotHexEscapeChar(): Offset {
  const span = spanEndAt(["'", "\\", "x", "4", "1", "'", " "], 0);
  return span.end;
}

// pdd_spot: a byte raw string with a hash runs to its closing quote and hash.
//@ ensures \result === 7
export function spotByteRawString(): Offset {
  const span = spanEndAt(["b", "r", "#", "\"", "x", "\"", "#", " "], 0);
  return span.end;
}

// pdd_spot: a C raw string with a hash runs to its closing quote and hash.
//@ ensures \result === 7
export function spotCRawString(): Offset {
  const span = spanEndAt(["c", "r", "#", "\"", "x", "\"", "#"], 0);
  return span.end;
}

// pdd_spot: a C string runs from its c to its closing quote.
//@ ensures \result === 4
export function spotCString(): Offset {
  const span = spanEndAt(["c", "\"", "x", "\"", " "], 0);
  return span.end;
}

// pdd_spot: a byte char runs from its b to its closing quote.
//@ ensures \result === 4
export function spotByteChar(): Offset {
  const span = spanEndAt(["b", "'", "x", "'", " "], 0);
  return span.end;
}

// pdd_spot: an r that ends an identifier opens no raw string.
//@ ensures \result === 1
export function spotIdentifierEndingInR(): Offset {
  const span = spanEndAt(["a", "r", "\"", "x", "\""], 1);
  return span.end;
}

// pdd_spot: a byte string runs from its b to its closing quote.
//@ ensures \result === 4
export function spotByteString(): Offset {
  const span = spanEndAt(["b", "\"", "x", "\"", " ", "y"], 0);
  return span.end;
}

// pdd_spot: a string that never closes runs to the source's end.
//@ ensures \result === 4
export function spotUnclosedString(): Offset {
  const span = spanEndAt(["\"", "a", "b", "c"], 0);
  return span.end;
}

// pdd_spot: code with no quote, comment or char literal has no comments or literals.
//@ ensures \result === 0
export function spotPlainCodeNoSpans(): Offset {
  const found = rustSpans(["a", "b"]);
  return found.length;
}

// pdd_spot: a whole string is one literal, from its opening quote to just past its closing one.
//@ ensures \result === 3
export function spotStringSpanEnd(): Offset {
  const spans = rustSpans(["\"", "a", "\""]);
  return spans.length === 1 ? spans[0]!.end : 0;
}

// pdd_spot: a string after a newline is one literal on the second line.
//@ ensures \result === 2
export function spotStringOnSecondLine(): Offset {
  const spans = rustSpans(["\n", "\"", "a", "\""]);
  return spans.length === 1 ? spans[0]!.line : 0;
}

// pdd_spot: the bracket that closes a round one holding a square one is the last round one.
//@ ensures \result === 6
export function spotClosingBracket(): Offset {
  return closingBracket("(a[b])c", 0);
}

// pdd_spot: a bracket that never closes runs to the code's end.
//@ ensures \result === 2
export function spotUnclosedBracket(): Offset {
  return closingBracket("(a", 0);
}

// pdd_spot: an offset after two newlines is on the third line.
//@ ensures \result === 3
export function spotThirdLine(): Offset {
  return lineOf("a\nb\nc", 4);
}

// pdd_spot: the identifier before a space is the word that ends there, without the words before it.
//@ ensures \result === "foo"
export function spotWordBefore(): string {
  return wordBefore("let foo = 1", 7);
}

// pdd_spot: a digit is part of the identifier it ends.
//@ ensures \result === "a9"
export function spotWordWithDigit(): string {
  return wordBefore("let a9 = 1", 6);
}

// pdd_spot: a verus! macro with a space before its brace opens at the brace.
//@ ensures \result === 7
export function spotVerusOpen(): Offset {
  return verusOpenAt("verus! {", 0);
}

// pdd_spot: a tab and a newline are spaces around a verus! macro's bang.
//@ ensures \result === 8
export function spotVerusOpenAcrossSpaces(): Offset {
  return verusOpenAt("verus\t!\n{", 0);
}

// pdd_spot: verus at the end of a longer identifier is no verus! macro.
//@ ensures \result === 0
export function spotVerusInsideWord(): Offset {
  return verusOpenAt("xverus!{", 1);
}

// pdd_spot: an inner attribute with spaces after its hash and bang opens at its bracket.
//@ ensures \result === 4
export function spotAttributeOpen(): Offset {
  return attributeOpenAt("# ! [x]", 0);
}

// pdd_spot: a verus! body inside another is part of the outer one.
//@ ensures \result === 1
export function spotOuterBlockOnly(): Offset {
  const found = verusBlocks("verus!{ verus!{} }");
  return found.length;
}

// pdd_spot: an outer and an inner attribute are both attributes.
//@ ensures \result === 2
export function spotTwoAttributes(): Offset {
  const found = attributeRanges("#[a] #![b]");
  return found.length;
}

// pdd_spot: the outer verus! body runs from its brace at 6 to just past the brace that closes it, at 18.
//@ ensures \result === [6, 18]
export function spotOuterBlockRange(): Offset[] {
  const found = verusBlocks("verus!{ verus!{} }");
  return found.length === 1 ? [found[0]!.start, found[0]!.end] : [];
}

// pdd_spot: each attribute runs from its hash, through its own bracket, to just past the bracket that closes it.
//@ ensures \result === [0, 1, 4, 5, 7, 10]
export function spotAttributeRanges(): Offset[] {
  const found = attributeRanges("#[a] #![b]");
  return found.length === 2 ? [found[0]!.start, found[0]!.open, found[0]!.end, found[1]!.start, found[1]!.open, found[1]!.end] : [];
}

// pdd_spot: the word characters are the ASCII letters, digits and underscore, and the characters either side of each range aren't.
//@ ensures \result === [true, true, true, true, true, true, true, false, false, false, false, false, false, false, false, false]
export function spotAsciiWordChars(): boolean[] {
  return [isAsciiWordChar("A"), isAsciiWordChar("Z"), isAsciiWordChar("a"), isAsciiWordChar("z"), isAsciiWordChar("0"),
    isAsciiWordChar("9"), isAsciiWordChar("_"), isAsciiWordChar("@"), isAsciiWordChar("["), isAsciiWordChar("`"),
    isAsciiWordChar("{"), isAsciiWordChar("/"), isAsciiWordChar(":"), isAsciiWordChar("é"), isAsciiWordChar("ab"), isAsciiWordChar("")];
}

// pdd_spot: the hexadecimal digits are 0 to 9, a to f and A to F, and the characters either side of each range aren't.
//@ ensures \result === [true, true, true, true, true, true, false, false, false, false, false, false]
export function spotHexDigits(): boolean[] {
  return [isHexDigit("0"), isHexDigit("9"), isHexDigit("a"), isHexDigit("f"), isHexDigit("A"), isHexDigit("F"), isHexDigit("g"),
    isHexDigit("G"), isHexDigit("@"), isHexDigit("`"), isHexDigit("/"), isHexDigit(":")];
}

// pdd_spot: a backslash before a line break, a line or paragraph separator included, starts no char literal; one before t does.
//@ ensures \result === [0, 0, 0, 0, 4]
export function spotEscapedLineBreaks(): Offset[] {
  return [charLiteralLength(["'", "\\", "\u2028", "'"], 0), charLiteralLength(["'", "\\", "\u2029", "'"], 0),
    charLiteralLength(["'", "\\", "\n", "'"], 0), charLiteralLength(["'", "\\", "\r", "'"], 0), charLiteralLength(["'", "\\", "t", "'"], 0)];
}

// pdd_spot: a range that ends before it starts holds no newlines.
//@ ensures \result === 0
export function spotNewlinesBetweenReversed(): Offset {
  return newlinesBetween(["\n", "\n"], 2, 0);
}
