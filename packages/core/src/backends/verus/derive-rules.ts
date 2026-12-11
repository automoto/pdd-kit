/**
 * The rules the derive account reads rustc's record and a source's derives by, apart from the I/O and maps around them
 * so that they are proved with LemmaScript: where a derive's list opens and what each of its entries says, which
 * syntax context an impl's `automatically_derived` names, how a span and a local expansion read, which token a record's
 * comparison drops, which place lies around a stretch, and where an offset in a marked text came from. The proofs read
 * strings as Unicode characters and Node reads them as UTF-16 code units. The rules compare characters only with ASCII
 * or with one-character texts JavaScript's `\s` matches, all of them below U+FFFF. So on a well-formed string the two
 * readings find the same characters at the same character boundaries, each giving offsets in its own units: in
 * `😀 derive (X)` the `(` is at 10 in UTF-16 code units and at 9 in characters. The tests check lone surrogates in Node.
 * A syntax context and an expansion's number come back as their digits, which the caller reads with `Number` as
 * before; every other number is an offset, a length or an index, whole and below 2^53 where Node counts them exactly.
 */

/** Whether `c` is one character JavaScript's `\s` matches: a white space or a line terminator, all that `trim` removes. */
//@ pure
export function isSpace(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isSpace(c)
  return c.length === 1 && " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}

/** Whether `c` is one ASCII letter, digit or `_`, a character `\w` matches. */
//@ pure
export function isAsciiWordChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isAsciiWordChar(c)
  return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** The value of `c` as a decimal digit, or -1 when it is none of 0 to 9. */
//@ pure
export function digitOf(c: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === digitOf(c)
  if (c.length !== 1) return 0 - 1;
  return "0123456789".indexOf(c);
}

/** Where the spaces from `i` of `text` end: the first offset from `i` on that holds no space, or the length of `text`. */
//@ pure
export function spacesEnd(text: string, i: number): number {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (!isSpace(text.slice(i, i + 1))) return i;
  return spacesEnd(text, i + 1);
}

/** Where the digits from `i` of `text` end: the first offset from `i` on that holds no digit, or the length of `text`. */
//@ pure
export function digitsEnd(text: string, i: number): number {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (digitOf(text.slice(i, i + 1)) < 0) return i;
  return digitsEnd(text, i + 1);
}

/** The first offset from `i` that holds no space, read with a loop. */
export function skipSpaces(text: string, i: number): number {
  //@ type i nat
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long text can't exhaust the stack.
  //@ ensures \result === spacesEnd(text, i)
  let pos = i;
  let more = pos < text.length && isSpace(text.slice(pos, pos + 1));
  while (more) {
    //@ invariant spacesEnd(text, i) === spacesEnd(text, pos)
    //@ invariant more === (pos < text.length && isSpace(text.slice(pos, pos + 1)))
    //@ decreases text.length - pos
    pos = pos + 1;
    more = pos < text.length && isSpace(text.slice(pos, pos + 1));
  }
  return pos;
}

/** The first offset from `i` that holds no digit, read with a loop. */
export function skipDigits(text: string, i: number): number {
  //@ type i nat
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long text can't exhaust the stack.
  //@ ensures \result === digitsEnd(text, i)
  let pos = i;
  let more = pos < text.length && digitOf(text.slice(pos, pos + 1)) >= 0;
  while (more) {
    //@ invariant digitsEnd(text, i) === digitsEnd(text, pos)
    //@ invariant more === (pos < text.length && digitOf(text.slice(pos, pos + 1)) >= 0)
    //@ decreases text.length - pos
    pos = pos + 1;
    more = pos < text.length && digitOf(text.slice(pos, pos + 1)) >= 0;
  }
  return pos;
}

/** Whether the word `derive` starts at `i` of `text`, with no letter, digit or `_` right before or after it. */
//@ pure
export function deriveWordAt(text: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === deriveWordAt(text, i)
  //@ type i nat
  return text.slice(i, i + 6) === "derive" && (i === 0 || !isAsciiWordChar(text.slice(i - 1, i))) && !isAsciiWordChar(text.slice(i + 6, i + 7));
}

/** Where the list of a `derive` at `at` of masked Rust `text` opens: the `(` after the word and any spaces, or -1. */
export function deriveListOpen(text: string, at: number): number {
  //@ type at nat
  // A derive's list opens at the ( right after the word derive and any spaces, where no letter, digit or _ touches the word
  //@ ensures deriveWordAt(text, at) && text.slice(spacesEnd(text, at + 6), spacesEnd(text, at + 6) + 1) === "(" ==> \result === spacesEnd(text, at + 6)
  //@ ensures !(deriveWordAt(text, at) && text.slice(spacesEnd(text, at + 6), spacesEnd(text, at + 6) + 1) === "(") ==> \result === 0 - 1
  if (!deriveWordAt(text, at)) return 0 - 1;
  const paren = skipSpaces(text, at + 6);
  if (text.slice(paren, paren + 1) !== "(") return 0 - 1;
  return paren;
}

/** The characters of `text` from `from` to `to` that aren't spaces, in order. */
//@ pure
export function withoutSpaces(text: string, from: number, to: number): string {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return "";
  const c = text.slice(to - 1, to);
  if (isSpace(c)) return withoutSpaces(text, from, to - 1);
  return withoutSpaces(text, from, to - 1) + c;
}

/** The first offset from `i` before `to` that holds no space in `text`, or `to` when there is none. */
//@ pure
export function firstNonSpace(text: string, i: number, to: number): number {
  //@ type i nat
  //@ type to nat
  //@ decreases to - i
  if (i >= to) return i;
  if (!isSpace(text.slice(i, i + 1))) return i;
  return firstNonSpace(text, i + 1, to);
}

/** Where the spaces that end the stretch of `text` from `from` to `to` start: past its last character that isn't one. */
//@ pure
export function spacesStart(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return to;
  if (!isSpace(text.slice(to - 1, to))) return to;
  return spacesStart(text, from, to - 1);
}

/** Where the last of `path`'s pieces starts, splitting it at `::` from the left as `split` does, looking from `i` with the piece that starts at `start`. */
//@ pure
export function lastPieceFrom(path: string, i: number, start: number): number {
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return start;
  if (path.slice(i, i + 2) === "::") return lastPieceFrom(path, i + 2, i + 2);
  return lastPieceFrom(path, i + 1, start);
}

/** One derive written in a `derive(…)`: the path, spaces left out, its last piece, and where the path is in the code. */
export type EntryRead = { path: string; name: string; start: number; end: number };

/**
 * The derive written from `from` to `to` of masked Rust `text`, between two commas of a `derive(…)` list or a comma and
 * the list's end: its path with the spaces left out, the piece of it after its last `::`, and where it starts and ends.
 * A stretch of spaces alone reads as an empty path.
 */
export function entryAt(text: string, from: number, to: number): EntryRead {
  //@ type from nat
  //@ type to nat
  //@ type pos nat
  //@ type start nat
  //@ type back nat
  //@ type i nat
  //@ requires from <= to
  // A derive's entry is its path with the spaces left out, the piece of it after its last ::, and where its first and last characters that aren't spaces are
  //@ ensures \result.path === withoutSpaces(text, from, to)
  //@ ensures \result.name === \result.path.slice(lastPieceFrom(\result.path, 0, 0), \result.path.length)
  //@ ensures \result.start === firstNonSpace(text, from, to)
  //@ ensures \result.end === spacesStart(text, from, to)
  let path = "";
  let pos = from;
  while (pos < to) {
    //@ invariant from <= pos && pos <= to
    //@ invariant path === withoutSpaces(text, from, pos)
    //@ decreases to - pos
    const c = text.slice(pos, pos + 1);
    if (!isSpace(c)) path = path + c;
    pos = pos + 1;
  }
  let start = from;
  let more = start < to && isSpace(text.slice(start, start + 1));
  while (more) {
    //@ invariant firstNonSpace(text, from, to) === firstNonSpace(text, start, to)
    //@ invariant more === (start < to && isSpace(text.slice(start, start + 1)))
    //@ decreases to - start
    start = start + 1;
    more = start < to && isSpace(text.slice(start, start + 1));
  }
  let back = to;
  let less = back > from && isSpace(text.slice(back - 1, back));
  while (less && back > from) {
    //@ invariant spacesStart(text, from, to) === spacesStart(text, from, back)
    //@ invariant less === (back > from && isSpace(text.slice(back - 1, back)))
    //@ decreases back
    back = back - 1;
    less = back > from && isSpace(text.slice(back - 1, back));
  }
  let piece = 0;
  let i = 0;
  while (i < path.length) {
    //@ invariant lastPieceFrom(path, 0, 0) === lastPieceFrom(path, i, piece)
    //@ decreases path.length - i
    if (path.slice(i, i + 2) === "::") {
      piece = i + 2;
      i = i + 2;
    } else i = i + 1;
  }
  return { path: path, name: path.slice(piece, path.length), start: start, end: back };
}

/** Whether the word `automatically_derived` starts at `i` of `text`, with no letter, digit or `_` right before it. */
//@ pure
export function derivedWordAt(text: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === derivedWordAt(text, i)
  //@ type i nat
  return text.slice(i, i + 21) === "automatically_derived" && (i === 0 || !isAsciiWordChar(text.slice(i - 1, i)));
}

/**
 * What follows the word `automatically_derived`, read from `i` of `text` in `state` with the context's digits so far in
 * `digits`, as rustc's record writes it: spaces, `/*`, spaces, digits, `#`, the context's digits, spaces, `*\/`, spaces
 * and `]`. The context's digits, or "" when the text from `i` isn't that shape. The states: 0 spaces before the `/`, 1
 * the `*`, 2 spaces before the digits, 3 the digits before the `#`, 4 the context's first digit, 5 its digits, 6 spaces
 * before the `*`, 7 the `/`, 8 spaces before the `]`.
 */
//@ pure
export function contextFrom(text: string, i: number, state: number, digits: string): string {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return "";
  const c = text.slice(i, i + 1);
  const digit = digitOf(c);
  const space = isSpace(c);
  if (state === 0 && space) return contextFrom(text, i + 1, 0, digits);
  if (state === 0 && c === "/") return contextFrom(text, i + 1, 1, digits);
  if (state === 1 && c === "*") return contextFrom(text, i + 1, 2, digits);
  if (state === 2 && space) return contextFrom(text, i + 1, 2, digits);
  if (state === 2 && digit >= 0) return contextFrom(text, i + 1, 3, digits);
  if (state === 3 && digit >= 0) return contextFrom(text, i + 1, 3, digits);
  if (state === 3 && c === "#") return contextFrom(text, i + 1, 4, digits);
  if (state === 4 && digit >= 0) return contextFrom(text, i + 1, 5, c);
  if (state === 5 && digit >= 0) return contextFrom(text, i + 1, 5, digits + c);
  if (state === 5 && space) return contextFrom(text, i + 1, 6, digits);
  if (state === 5 && c === "*") return contextFrom(text, i + 1, 7, digits);
  if (state === 6 && space) return contextFrom(text, i + 1, 6, digits);
  if (state === 6 && c === "*") return contextFrom(text, i + 1, 7, digits);
  if (state === 7 && c === "/") return contextFrom(text, i + 1, 8, digits);
  if (state === 8 && space) return contextFrom(text, i + 1, 8, digits);
  if (state === 8 && c === "]") return digits;
  return "";
}

/** The digits of the syntax context the word `automatically_derived` at `i` of `text` names, as contextFrom reads what follows it, or "". */
//@ pure
export function derivedContextAt(text: string, i: number): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === derivedContextAt(text, i)
  //@ type i nat
  if (!derivedWordAt(text, i)) return "";
  return contextFrom(text, i + 21, 0, "");
}

/** The context at `i`, as derivedContextAt says, read with a loop so that a long text can't exhaust the stack. */
export function readDerivedContextAt(text: string, i: number): string {
  //@ type i nat
  //@ type pos nat
  // Note: the rule itself, read with a loop so that a long text can't exhaust the stack.
  //@ ensures \result === derivedContextAt(text, i)
  if (!derivedWordAt(text, i)) return "";
  let state = 0;
  let digits = "";
  let done = false;
  let result = "";
  let pos = i + 21;
  while (pos < text.length && !done) {
    //@ invariant contextFrom(text, i + 21, 0, "") === (done ? result : contextFrom(text, pos, state, digits))
    //@ decreases text.length - pos
    const c = text.slice(pos, pos + 1);
    const digit = digitOf(c);
    const space = isSpace(c);
    if (state === 0 && space) state = 0;
    else if (state === 0 && c === "/") state = 1;
    else if (state === 1 && c === "*") state = 2;
    else if (state === 2 && space) state = 2;
    else if (state === 2 && digit >= 0) state = 3;
    else if (state === 3 && digit >= 0) state = 3;
    else if (state === 3 && c === "#") state = 4;
    else if (state === 4 && digit >= 0) {
      state = 5;
      digits = c;
    } else if (state === 5 && digit >= 0) digits = digits + c;
    else if (state === 5 && space) state = 6;
    else if (state === 5 && c === "*") state = 7;
    else if (state === 6 && space) state = 6;
    else if (state === 6 && c === "*") state = 7;
    else if (state === 7 && c === "/") state = 8;
    else if (state === 8 && space) state = 8;
    else if (state === 8 && c === "]") {
      result = digits;
      done = true;
    } else {
      result = "";
      done = true;
    }
    pos = pos + 1;
  }
  if (!done) return "";
  return result;
}

/** The digits of the syntax context an impl's attributes name after their first `automatically_derived` in that shape, or "". */
export function derivedContext(attributes: string): string {
  //@ type pos nat
  // An impl's derive is read from the context's digits after the first automatically_derived its attributes write as automatically_derived /* n#c */ ], c
  //@ ensures \result !== "" ==> exists(i: nat, i < attributes.length && derivedContextAt(attributes, i) === \result && forall(j: nat, j < i ==> derivedContextAt(attributes, j) === ""))
  //@ ensures \result === "" ==> forall(j: nat, j < attributes.length ==> derivedContextAt(attributes, j) === "")
  let found = "";
  let pos = 0;
  while (pos < attributes.length && found === "") {
    //@ invariant pos <= attributes.length
    //@ invariant found !== "" ==> exists(i: nat, i < pos && derivedContextAt(attributes, i) === found && forall(j: nat, j < i ==> derivedContextAt(attributes, j) === ""))
    //@ invariant found === "" ==> forall(j: nat, j < pos ==> derivedContextAt(attributes, j) === "")
    //@ decreases attributes.length - pos
    found = readDerivedContextAt(attributes, pos);
    pos = pos + 1;
  }
  return found;
}

/** A span as rustc prints it, read: the file, the digits of its first line and column, of the line and column past its end, and of its syntax context. */
export type SpanRead = { ok: boolean; file: string; fromLine: string; fromColumn: string; toLine: string; toColumn: string; context: string };

/** Whether `text` is one or more decimal digits. */
//@ pure
export function allDigits(text: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === allDigits(text)
  return text.length > 0 && digitsEnd(text, 0) === text.length;
}

/** Whether `c` ends a line for a regular expression's `.`: a line feed, a carriage return, or U+2028 or U+2029. */
//@ pure
export function isLineEnd(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}

/** Where the run of digits that ends at `to` of `text` starts: the run is all digits, and the character before it, if any, isn't one. */
export function digitRunStart(text: string, to: number): number {
  //@ type d nat
  //@ requires 0 <= to && to <= text.length
  // Note: one step of reading a span back from its end.
  //@ ensures 0 <= \result && \result <= to
  //@ ensures forall(k: nat, \result <= k && k < to ==> digitOf(text.slice(k, k + 1)) >= 0)
  //@ ensures \result === 0 || digitOf(text.slice(\result - 1, \result)) < 0
  let d = 0;
  let more = d < to && digitOf(text.slice(to - d - 1, to - d)) >= 0;
  while (more) {
    //@ invariant d <= to
    //@ invariant forall(k: nat, to - d <= k && k < to ==> digitOf(text.slice(k, k + 1)) >= 0)
    //@ invariant more === (d < to && digitOf(text.slice(to - d - 1, to - d)) >= 0)
    //@ decreases text.length - d
    d = d + 1;
    more = d < to && digitOf(text.slice(to - d - 1, to - d)) >= 0;
  }
  return to - d;
}

/** Whether the first `to` characters of `text` hold no line end. */
export function oneLineUpTo(text: string, to: number): boolean {
  //@ type j nat
  //@ requires 0 <= to && to <= text.length
  // Note: one step of reading a span's file.
  //@ ensures \result === forall(k: nat, k < to ==> !isLineEnd(text.slice(k, k + 1)))
  let oneLine = true;
  let j = 0;
  while (j < to) {
    //@ invariant j <= to
    //@ invariant oneLine === forall(k: nat, k < j ==> !isLineEnd(text.slice(k, k + 1)))
    //@ decreases text.length - j
    if (isLineEnd(text.slice(j, j + 1))) oneLine = false;
    j = j + 1;
  }
  return oneLine;
}

/**
 * `text`, trimmed, read as rustc prints a span, `file:line:column: line:column (#context)`, from its end back: the
 * file is everything before the colon its four numbers follow.
 */
export function readSpanText(text: string): SpanRead {
  //@ type n nat
  // A span reads exactly when the text is file:line:column: line:column (#context) with each number and the context digits and the file one line, and then reads as those
  //@ ensures \result.ok ==> text === \result.file + ":" + \result.fromLine + ":" + \result.fromColumn + ": " + \result.toLine + ":" + \result.toColumn + " (#" + \result.context + ")"
  //@ ensures \result.ok ==> allDigits(\result.fromLine) && allDigits(\result.fromColumn) && allDigits(\result.toLine) && allDigits(\result.toColumn) && allDigits(\result.context)
  //@ ensures \result.ok ==> \result.file.length > 0 && forall(k: nat, k < \result.file.length ==> !isLineEnd(\result.file.slice(k, k + 1)))
  //@ ensures forall(file: string, forall(a: string, forall(b: string, forall(c: string, forall(d: string, forall(x: string, text === file + ":" + a + ":" + b + ": " + c + ":" + d + " (#" + x + ")" && file.length > 0 && forall(k: nat, k < file.length ==> !isLineEnd(file.slice(k, k + 1))) && allDigits(a) && allDigits(b) && allDigits(c) && allDigits(d) && allDigits(x) ==> \result.ok && \result.file === file && \result.fromLine === a && \result.fromColumn === b && \result.toLine === c && \result.toColumn === d && \result.context === x))))))
  const none: SpanRead = { ok: false, file: "", fromLine: "", fromColumn: "", toLine: "", toColumn: "", context: "" };
  const n = text.length;
  if (n < 1 || text.slice(n - 1, n) !== ")") return none;
  const c0 = digitRunStart(text, n - 1);
  if (c0 === n - 1 || c0 < 3 || text.slice(c0 - 3, c0) !== " (#") return none;
  const t0 = digitRunStart(text, c0 - 3);
  if (t0 === c0 - 3 || t0 < 1 || text.slice(t0 - 1, t0) !== ":") return none;
  const l0 = digitRunStart(text, t0 - 1);
  if (l0 === t0 - 1 || l0 < 2 || text.slice(l0 - 2, l0) !== ": ") return none;
  const f0 = digitRunStart(text, l0 - 2);
  if (f0 === l0 - 2 || f0 < 1 || text.slice(f0 - 1, f0) !== ":") return none;
  const e0 = digitRunStart(text, f0 - 1);
  if (e0 === f0 - 1 || e0 < 2 || text.slice(e0 - 1, e0) !== ":") return none;
  if (!oneLineUpTo(text, e0 - 1)) return none;
  return { ok: true, file: text.slice(0, e0 - 1), fromLine: text.slice(e0, f0 - 1), fromColumn: text.slice(f0, l0 - 2), toLine: text.slice(l0, t0 - 1), toColumn: text.slice(t0, c0 - 3), context: text.slice(c0, n - 1) };
}

/** The digits of a local expansion's number as rustc prints its id, `crate0::{{expn12}}` with no spaces around it, or "" for another crate's. */
export function localExpansionOf(text: string): string {
  //@ type n nat
  // A local expansion's number is read only from crate0::{{expn digits }}, as those digits, and any other id reads as none
  //@ ensures \result === (text.length > 16 && text.slice(0, 14) === "crate0::{{expn" && text.slice(text.length - 2, text.length) === "}}" && allDigits(text.slice(14, text.length - 2)) ? text.slice(14, text.length - 2) : "")
  const n = text.length;
  if (n <= 16 || text.slice(0, 14) !== "crate0::{{expn" || text.slice(n - 2, n) !== "}}") return "";
  const digits = text.slice(14, n - 2);
  if (skipDigits(digits, 0) !== digits.length) return "";
  return digits;
}

/** Whether the token at `i` of `tokens` is kept when an expansion is compared: all but a comma right before a closing brace. */
//@ pure
export function keptToken(tokens: string[], i: number): boolean {
  //@ type i nat
  // An expansion is compared token by token, leaving out only a comma right before a closing brace
  //@ ensures \result === !(tokens[i] === "," && i + 1 < tokens.length && tokens[i + 1] === "}")
  return !(tokens[i] === "," && i + 1 < tokens.length && tokens[i + 1] === "}");
}

/** How many of the first `n` of `starts` are at or before `offset`. */
//@ pure
export function countAtOrBefore(starts: number[], offset: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (n <= starts.length && starts[n - 1]! <= offset) return countAtOrBefore(starts, offset, n - 1) + 1;
  return countAtOrBefore(starts, offset, n - 1);
}

/** How many of `starts`, which never decrease, are at or before `offset`, found by a binary search. */
export function countStartsUpTo(starts: number[], offset: number): number {
  //@ type low nat
  //@ type high nat
  //@ type middle nat
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  // Note: the count the lookups below read, found in log time.
  //@ ensures \result >= 0 && \result <= starts.length
  //@ ensures forall(j: nat, j < \result ==> starts[j] <= offset)
  //@ ensures forall(j: nat, \result <= j && j < starts.length ==> starts[j] > offset)
  let low = 0;
  let high = starts.length;
  while (low < high) {
    //@ invariant low <= high && high <= starts.length
    //@ invariant forall(j: nat, j < low ==> starts[j] <= offset)
    //@ invariant forall(j: nat, high <= j && j < starts.length ==> starts[j] > offset)
    //@ decreases high - low
    const middle = Math.floor((low + high) / 2);
    if (middle < starts.length && starts[middle]! <= offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * For each place, in the order of their starts, the index of the place among it and those before it that differs and
 * ends last, the first of those that end last, or -1 when none of them differs.
 */
export function furthestDiffering(ends: number[], differs: boolean[]): number[] {
  //@ type k nat
  //@ requires ends.length === differs.length
  // Note: what the lookup of a place around a stretch reads, built once.
  //@ ensures \result.length === ends.length
  //@ ensures forall(k: nat, k < ends.length ==> \result[k] >= 0 - 1 && \result[k] <= k)
  //@ ensures forall(k: nat, k < ends.length && \result[k] >= 0 ==> differs[\result[k]])
  //@ ensures forall(k: nat, forall(j: nat, j <= k && k < ends.length && differs[j] ==> \result[k] >= 0 && ends[j] <= ends[\result[k]]))
  //@ ensures forall(k: nat, forall(j: nat, k < ends.length && j < \result[k] && differs[j] ==> ends[j] < ends[\result[k]]))
  const result: number[] = [];
  let best = 0 - 1;
  let k = 0;
  while (k < ends.length) {
    //@ invariant k <= ends.length && result.length === k
    //@ invariant best >= 0 - 1 && best < k
    //@ invariant best >= 0 ==> differs[best]
    //@ invariant forall(j: nat, j < k && differs[j] ==> best >= 0 && ends[j] <= ends[best])
    //@ invariant forall(j: nat, j < best && differs[j] ==> ends[j] < ends[best])
    //@ invariant forall(i: nat, i < k ==> result[i] >= 0 - 1 && result[i] <= i)
    //@ invariant forall(i: nat, i < k && result[i] >= 0 ==> differs[result[i]])
    //@ invariant forall(i: nat, forall(j: nat, j <= i && i < k && differs[j] ==> result[i] >= 0 && ends[j] <= ends[result[i]]))
    //@ invariant forall(i: nat, forall(j: nat, i < k && j < result[i] && differs[j] ==> ends[j] < ends[result[i]]))
    //@ decreases ends.length - k
    if (differs[k]! && (best < 0 || ends[k]! > ends[best]!)) best = k;
    result.push(best);
    k = k + 1;
  }
  return result;
}

/**
 * Among places whose `starts` never decrease, with `furthest` from furthestDiffering, the index of one that differs and
 * lies around the stretch from `start` to `end`, starting at or before `start` and ending at or after `end`, or -1.
 */
export function aroundOf(starts: number[], ends: number[], differs: boolean[], furthest: number[], start: number, end: number): number {
  //@ requires ends.length === starts.length && differs.length === starts.length && furthest.length === starts.length
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  //@ requires forall(k: nat, k < starts.length ==> furthest[k] >= 0 - 1 && furthest[k] <= k)
  //@ requires forall(k: nat, k < starts.length && furthest[k] >= 0 ==> differs[furthest[k]])
  //@ requires forall(k: nat, forall(j: nat, j <= k && k < starts.length && differs[j] ==> furthest[k] >= 0 && ends[j] <= ends[furthest[k]]))
  // A place lies around a stretch exactly when one that differs starts at or before the stretch's start and ends at or after its end
  //@ ensures \result >= 0 - 1
  //@ ensures \result >= 0 ==> \result < starts.length && differs[\result] && starts[\result] <= start && ends[\result] >= end
  //@ ensures \result < 0 ==> forall(j: nat, j < starts.length && differs[j] && starts[j] <= start ==> ends[j] < end)
  const count = countStartsUpTo(starts, start);
  if (count <= 0 || count > furthest.length) return 0 - 1;
  const best = furthest[count - 1]!;
  // The key is best - 0, a number by how it is built, for the backend's check of element reads: best comes from a lookup.
  if (best < 0 || best >= ends.length || ends[best - 0]! < end) return 0 - 1;
  return best;
}

/** The sum of the first `k` of `lengths`. */
//@ pure
export function lengthsBefore(lengths: number[], k: number): number {
  //@ type k nat
  //@ decreases k
  if (k === 0) return 0;
  return lengthsBefore(lengths, k - 1) + (k <= lengths.length ? lengths[k - 1]! : 0);
}

/** Where each mark starts in the text with the marks put in: its offset in the text without them, plus the lengths of the marks before it. */
export function markedStarts(ats: number[], lengths: number[]): number[] {
  //@ type k nat
  //@ requires ats.length === lengths.length
  // Note: what the lookup of an offset in a marked text reads, built once.
  //@ ensures \result.length === ats.length
  //@ ensures forall(k: nat, k < ats.length ==> \result[k] === ats[k] + lengthsBefore(lengths, k))
  const result: number[] = [];
  let shift = 0;
  let k = 0;
  while (k < ats.length) {
    //@ invariant k <= ats.length && result.length === k
    //@ invariant shift === lengthsBefore(lengths, k)
    //@ invariant forall(i: nat, i < k ==> result[i] === ats[i] + lengthsBefore(lengths, i))
    //@ decreases ats.length - k
    result.push(ats[k]! + shift);
    shift = shift + lengths[k]!;
    k = k + 1;
  }
  return result;
}

/** An offset in the text without marks, or none when the offset in the marked text is inside a mark. */
export type Unmarked = { inside: boolean; offset: number };

/**
 * For marks put in a text, `ats` and `lengths` in the order of `ats`, with `starts` from markedStarts, the offset in the
 * text without the marks of `offset` in the text with them, or none when it falls inside a mark.
 */
export function unmarkedAt(ats: number[], lengths: number[], starts: number[], offset: number): Unmarked {
  //@ requires lengths.length === ats.length && starts.length === ats.length
  //@ requires forall(k: nat, k < ats.length ==> starts[k] === ats[k] + lengthsBefore(lengths, k))
  //@ requires forall(k: nat, k + 1 < starts.length ==> starts[k] <= starts[k + 1])
  // An offset in a marked text reads back as itself less the lengths of the marks that start at or before it, or as none when it is inside the last of them
  //@ ensures \result.inside === (countAtOrBefore(starts, offset, starts.length) > 0 && offset < starts[countAtOrBefore(starts, offset, starts.length) - 1] + lengths[countAtOrBefore(starts, offset, starts.length) - 1])
  //@ ensures !\result.inside ==> forall(c: nat, c === countAtOrBefore(starts, offset, starts.length) ==> \result.offset === offset - lengthsBefore(lengths, c))
  //@ ensures countAtOrBefore(starts, offset, starts.length) <= starts.length
  const count = countStartsUpTo(starts, offset);
  if (count <= 0 || count > starts.length) return { inside: false, offset: offset };
  const last = count - 1;
  if (offset < starts[last]! + lengths[last]!) return { inside: true, offset: 0 };
  return { inside: false, offset: offset - (starts[last]! - ats[last]!) - lengths[last]! };
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by derive-rules.test.ts.
// They sit here, beside the helpers their contracts name: lsc writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in derive-rules.test.ts can't build.

// pdd_spot: a text that isn't one character is no digit.
//@ ensures \result === 0 - 1
export function spotEmptyIsNoDigit(): number {
  return digitOf("");
}

// pdd_spot: a derive's list opens at the ( after the word and its spaces.
//@ ensures \result === 9
export function spotListOpensAfterSpaces(): number {
  return deriveListOpen("#[derive (Clone)]", 2);
}

// pdd_spot: a word that only ends in derive opens no list.
//@ ensures \result === 0 - 1
export function spotLongerWordOpensNone(): number {
  return deriveListOpen("#[my_derive(Clone)]", 5);
}

// pdd_spot: a word character right before derive at 1 keeps it from being the word.
//@ ensures \result === 0 - 1
export function spotWordCharBeforeOpensNone(): number {
  return deriveListOpen("_derive(A)", 1);
}

// pdd_spot: the word derive with no ( after it opens no list.
//@ ensures \result === 0 - 1
export function spotDeriveWithoutListOpensNone(): number {
  return deriveListOpen("derive = 1", 0);
}

// pdd_spot: an entry's path leaves its spaces out, and its name is the piece after the last ::.
//@ ensures \result.path === "core::cmp::Eq" && \result.name === "Eq" && \result.start === 1 && \result.end === 18
export function spotEntryPathAndName(): EntryRead {
  return entryAt(" core :: cmp :: Eq ", 0, 19);
}

// pdd_spot: a path split at :: from the left, as split does, keeps the third colon in its last piece.
//@ ensures \result.name === ":b"
export function spotTripleColonName(): EntryRead {
  return entryAt("a:::b", 0, 5);
}

// pdd_spot: automatically_derived's comment names the syntax context after its #.
//@ ensures \result === "4"
export function spotDerivedContext(): string {
  return derivedContext("#[automatically_derived /* 442#4 */]");
}

// pdd_spot: a longer word that ends in automatically_derived names no context.
//@ ensures \result === ""
export function spotPrefixedWordNamesNone(): string {
  return derivedContext("#[not_automatically_derived /* 1#2 */]");
}

// pdd_spot: automatically_derived with no comment names no context.
//@ ensures \result === ""
export function spotNoCommentNamesNone(): string {
  return derivedContext("#[automatically_derived]");
}

// pdd_spot: a span reads its file, numbers and context from the end back.
//@ ensures \result.ok && \result.file === "src/lib.rs" && \result.fromLine === "22" && \result.toColumn === "47" && \result.context === "9"
export function spotSpanRead(): SpanRead {
  return readSpanText("src/lib.rs:22:42: 22:47 (#9)");
}

// pdd_spot: a file whose name holds colons keeps them.
//@ ensures \result.ok && \result.file === "C:/w/a:b.rs"
export function spotSpanFileWithColons(): SpanRead {
  return readSpanText("C:/w/a:b.rs:3:14: 3:19 (#0)");
}

// pdd_spot: a text with no numbers reads as no span.
//@ ensures !\result.ok
export function spotNoSpan(): SpanRead {
  return readSpanText("no-location (#0)");
}

// pdd_spot: a local expansion's id reads as its number's digits.
//@ ensures \result === "12"
export function spotLocalExpansion(): string {
  return localExpansionOf("crate0::{{expn12}}");
}

// pdd_spot: another crate's expansion reads as none.
//@ ensures \result === ""
export function spotOtherCrateExpansion(): string {
  return localExpansionOf("crate1::{{expn12}}");
}

// pdd_spot: a comma right before a closing brace is left out.
//@ ensures \result === false
export function spotCommaBeforeBraceDropped(): boolean {
  return keptToken(["x", ",", "}"], 1);
}

// pdd_spot: a comma before anything else is kept.
//@ ensures \result === true
export function spotCommaBeforeParenKept(): boolean {
  return keptToken([",", ")"], 0);
}

// pdd_spot: a place that differs and lies around the stretch is found.
//@ ensures \result === 1
export function spotPlaceAround(): number {
  const ends = [10, 4, 6];
  const differs = [false, true, true];
  return aroundOf([0, 2, 5], ends, differs, furthestDiffering(ends, differs), 3, 4);
}

// pdd_spot: of places that differ and end alike, the first is the one that ends last.
//@ ensures \result === 0
export function spotEarliestOfEqualEnds(): number {
  const furthest = furthestDiffering([5, 5], [true, true]);
  return furthest.length > 1 ? furthest[1]! : 1;
}

// pdd_spot: a place around the stretch that doesn't differ is never found.
//@ ensures \result === 0 - 1
export function spotSamePlaceNotFound(): number {
  const ends = [10, 4, 6];
  const differs = [false, true, true];
  return aroundOf([0, 2, 5], ends, differs, furthestDiffering(ends, differs), 3, 5);
}

// pdd_spot: an offset after marks reads back less their lengths.
//@ ensures !\result.inside && \result.offset === 3
export function spotOffsetAfterMarks(): Unmarked {
  const ats = [0, 3, 3, 10];
  const lengths = [2, 3, 1, 2];
  return unmarkedAt(ats, lengths, markedStarts(ats, lengths), 9);
}

// pdd_spot: an offset inside a mark reads back as none.
//@ ensures \result.inside
export function spotOffsetInsideMark(): Unmarked {
  const ats = [0, 3, 3, 10];
  const lengths = [2, 3, 1, 2];
  return unmarkedAt(ats, lengths, markedStarts(ats, lengths), 6);
}
