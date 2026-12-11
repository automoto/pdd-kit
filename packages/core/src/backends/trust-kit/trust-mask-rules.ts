/**
 * The masking the trust gates read a source by, as functions of plain values: which characters of a TypeScript, C or C#
 * source are comments, literal contents and code, and which lines of C# code hold only attributes. `sites.ts` passes
 * the text in and builds its SourceText from what comes back.
 *
 * The functions marked "a rule" state a scan as a recursive definition. The contracts use them; the masking calls only
 * tokenKindRule and charLiteralRule, whose recursion is a few characters deep, and scans the rest with loops, since a
 * recursion as deep as a source is long would outgrow Node's stack.
 */

/** An index into the text, or a count of its characters. */
//@ type nat
export type Offset = number;

/** Whether `c` is one ASCII hexadecimal digit. */
export function isHexDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "A" && c <= "F" || c >= "a" && c <= "f"))
  return c.length === 1 && (c >= "0" && c <= "9" || c >= "A" && c <= "F" || c >= "a" && c <= "f");
}

/** Whether `c` is one octal digit. */
export function isOctalDigit(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && c >= "0" && c <= "7")
  return c.length === 1 && c >= "0" && c <= "7";
}

/** A rule: how many characters from `k` on, at most `most`, are hexadecimal digits (`hex`) or else octal digits. */
export function digitsRule(text: string, k: number, most: number, hex: boolean): Offset {
  //@ type k nat
  //@ type most nat
  //@ decreases most
  if (most === 0) return 0;
  const c = text.slice(k, k + 1);
  if (hex ? isHexDigit(c) : isOctalDigit(c)) return 1 + digitsRule(text, k + 1, most - 1, hex);
  return 0;
}

/** A rule: the first index at or after `k` where `text` holds `needle`, or -1 when none does. */
export function findRule(text: string, needle: string, k: number): number {
  //@ type k nat
  //@ decreases text.length + 1 - k
  if (k + needle.length > text.length) return 0 - 1;
  if (text.slice(k, k + needle.length) === needle) return k;
  return findRule(text, needle, k + 1);
}

/**
 * Whether `c` ends a line: a line feed, and in TypeScript (not `cLike`) a line or paragraph separator (U+2028, U+2029)
 * too, as TypeScript ends a comment and counts its lines. (sites.ts makes C#'s other line ends line feeds before it masks.)
 */
export function isLineBreak(c: string, cLike: boolean): boolean {
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === isLineBreak(c, cLike)
  return c === "\n" || (!cLike && (c === "\u2028" || c === "\u2029"));
}

/** A rule: where the line that holds `k` ends: the first line break (isLineBreak) from `k` on, or the end of the text. */
export function lineEndRule(text: string, cLike: boolean, k: number): number {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length) return text.length;
  if (isLineBreak(text.slice(k, k + 1), cLike)) return k;
  return lineEndRule(text, cLike, k + 1);
}

/** A rule: where a C preprocessor line read from `e` ends: the first newline from `e` on that no backslash (or backslash and `\r`) continues, or the end of the text. */
export function directiveEndRule(text: string, e: number): Offset {
  //@ type e nat
  //@ decreases text.length - e
  if (e >= text.length) return text.length;
  if (text.slice(e, e + 1) === "\n" && text.slice(e - 1, e) !== "\\" && !(text.slice(e - 1, e) === "\r" && text.slice(e - 2, e - 1) === "\\")) return e;
  return directiveEndRule(text, e + 1);
}

/** A rule: how many double quotes run from `k`. */
export function quoteRunRule(text: string, k: number): Offset {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length || text.slice(k, k + 1) !== "\"") return 0;
  return 1 + quoteRunRule(text, k + 1);
}

/** A rule: the first index at or after `k` where `n` double quotes run, or -1 when none does. */
export function quotesFromRule(text: string, n: number, k: number): number {
  //@ type k nat
  //@ decreases text.length + 1 - k
  if (k + n > text.length) return 0 - 1;
  if (quoteRunRule(text, k) >= n) return k;
  return quotesFromRule(text, n, k + 1);
}

/** A rule: where a C# verbatim literal ends, read from `j`: past the first quote that no second quote doubles, or the end of the text. */
export function verbatimEndRule(text: string, j: number): Offset {
  //@ type j nat
  //@ decreases text.length - j
  if (j >= text.length) return text.length;
  if (text.slice(j, j + 1) === "\"" && text.slice(j + 1, j + 2) !== "\"") return j + 1;
  if (text.slice(j, j + 1) === "\"") return verbatimEndRule(text, j + 2);
  return verbatimEndRule(text, j + 1);
}

/** A rule: where a literal on `quote` ends, read from `j`: past the first quote (or newline, unless the quote is a backtick) no backslash escapes, or the end of the text. */
export function closeQuoteRule(text: string, quote: string, j: number): Offset {
  //@ type j nat
  //@ decreases text.length - j
  if (j >= text.length) return text.length;
  const c = text.slice(j, j + 1);
  if (c === quote || (quote !== "`" && c === "\n")) return j + 1;
  if (c === "\\") return closeQuoteRule(text, quote, j + 2);
  return closeQuoteRule(text, quote, j + 1);
}

/** A rule: how many line breaks (isLineBreak) the first `n` characters of `text` hold. */
export function newlinesBefore(text: string, cLike: boolean, n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return newlinesBefore(text, cLike, n - 1) + (isLineBreak(text.slice(n - 1, n), cLike) ? 1 : 0);
}

/**
 * A rule: the length of the C or C# character literal that opens at `at`, or 0 when none does: one character, or a
 * backslash and an escape (x and 1 to 4 hexadecimal digits, u and 4, 1 to 3 octal digits, or any one character but a
 * newline), between quotes, as `/^'(?:\\(?:x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|[0-7]{1,3}|[^\n])|[^\\'\n])'/` reads it.
 */
export function charLiteralRule(text: string, at: number): Offset {
  //@ type at nat
  // Note: the rule itself, and what the masking needs of it besides: a literal is at least a quote, a character and a quote, inside the text.
  //@ ensures \result === charLiteralRule(text, at)
  //@ ensures \result === 0 || (\result >= 3 && at + \result <= text.length)
  if (text.slice(at, at + 1) !== "'") return 0;
  const first = text.slice(at + 1, at + 2);
  if (first !== "\\") return first.length === 1 && first !== "'" && first !== "\n" && text.slice(at + 2, at + 3) === "'" ? 3 : 0;
  const escape = text.slice(at + 2, at + 3);
  const hexDigits = digitsRule(text, at + 3, 4, true);
  if (escape === "x" && hexDigits >= 1 && text.slice(at + 3 + hexDigits, at + 4 + hexDigits) === "'") return 4 + hexDigits;
  if (escape === "u" && hexDigits === 4 && text.slice(at + 7, at + 8) === "'") return 8;
  const octal = digitsRule(text, at + 2, 3, false);
  if (octal >= 1 && text.slice(at + 2 + octal, at + 3 + octal) === "'") return 3 + octal;
  return escape.length === 1 && escape !== "\n" && text.slice(at + 3, at + 4) === "'" ? 4 : 0;
}

/** Whether a C# verbatim or interpolated verbatim literal opens at `at`: `@`, `$` or two of them, then a quote, with an `@` among the first three characters. */
export function opensVerbatim(text: string, at: number): boolean {
  //@ type at nat
  // Note: the rule itself, so the masking's proof can read where the literal's quote is.
  //@ ensures \result <==> ((text.slice(at, at + 1) === "@" || text.slice(at, at + 1) === "$") && (text.slice(at + 1, at + 2) === "\"" || ((text.slice(at + 1, at + 2) === "@" || text.slice(at + 1, at + 2) === "$") && text.slice(at + 2, at + 3) === "\"")) && (text.slice(at, at + 1) === "@" || text.slice(at + 1, at + 2) === "@" || text.slice(at + 2, at + 3) === "@"))
  const a = text.slice(at, at + 1);
  const b = text.slice(at + 1, at + 2);
  const c = text.slice(at + 2, at + 3);
  const shaped = (a === "@" || a === "$") && (b === "\"" || ((b === "@" || b === "$") && c === "\""));
  return shaped && (a === "@" || b === "@" || c === "@");
}

/**
 * One token of a source: where it ends, which of its characters masking blanks (`from` to `to`), whether they are a
 * comment (blanked in the uncommented text too) and a line comment, and whether the next token starts a line.
 */
export type Token = { end: number; from: number; to: number; comment: boolean; lineComment: boolean; lineStart: boolean };

/**
 * A rule: which kind of token of `text` starts at `k`, `lineStart` saying whether only spaces and tabs come before it on
 * its line: 0 a newline, 1 a space or tab that opens a line, 2 a line comment, 3 a block comment, 4 a C preprocessor
 * line, 5 a C# raw string, 6 a C# verbatim string, 7 an ordinary string (or a string or template in TypeScript), 8 a C
 * or C# character literal, 9 any other one character.
 */
export function tokenKindRule(text: string, k: number, cLike: boolean, csharp: boolean, lineStart: boolean): number {
  //@ type k nat
  // Note: the rule itself, so the masking's proof can read which kind a token is.
  //@ ensures \result === tokenKindRule(text, k, cLike, csharp, lineStart)
  const c = text.slice(k, k + 1);
  const next = text.slice(k + 1, k + 2);
  if (c === "\n") return 0;
  if (lineStart && (c === " " || c === "\t")) return 1;
  if (c === "/" && next === "/") return 2;
  if (c === "/" && next === "*") return 3;
  if (cLike && lineStart && c === "#") return 4;
  if (csharp && text.slice(k, k + 3) === "\"\"\"") return 5;
  if (csharp && (c === "@" || c === "$") && opensVerbatim(text, k)) return 6;
  if (c === "\"" || (!cLike && (c === "'" || c === "`"))) return 7;
  if (c === "'" && charLiteralRule(text, k) > 0) return 8;
  return 9;
}

/**
 * A rule: the token of `text` that starts at `k`, `lineStart` saying whether only spaces and tabs come before it on its
 * line, of the kind tokenKindRule reads there: where it ends, which of its characters masking blanks (`from` to `to`),
 * whether it is a comment and a line comment, and whether the token after it starts a line.
 */
export function spanRule(text: string, k: number, cLike: boolean, csharp: boolean, lineStart: boolean): Token {
  //@ type k nat
  const kind = tokenKindRule(text, k, cLike, csharp, lineStart);
  if (kind <= 1) return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: true };
  if (kind === 2) {
    const lineEnd = lineEndRule(text, cLike, k);
    return { end: lineEnd, from: k, to: lineEnd, comment: true, lineComment: true, lineStart: text.slice(lineEnd - 1, lineEnd) === "\n" };
  }
  if (kind === 3) {
    const close = findRule(text, "*/", k + 2);
    const blockEnd = close >= 0 ? close + 2 : text.length;
    return { end: blockEnd, from: k, to: blockEnd, comment: true, lineComment: false, lineStart: text.slice(blockEnd - 1, blockEnd) === "\n" };
  }
  if (kind === 4) {
    const directive = directiveEndRule(text, k);
    return { end: directive, from: k, to: directive, comment: false, lineComment: false, lineStart: text.slice(directive - 1, directive) === "\n" };
  }
  if (kind === 5) {
    const quotes = quoteRunRule(text, k);
    const close = quotesFromRule(text, quotes, k + quotes);
    const raw = close >= 0 ? close + quotes : text.length;
    return { end: raw, from: k + 1, to: raw - 1, comment: false, lineComment: false, lineStart: text.slice(raw - 1, raw) === "\n" };
  }
  if (kind === 6) {
    const quoteAt = text.slice(k + 1, k + 2) === "\"" ? k + 1 : k + 2;
    const verbatim = verbatimEndRule(text, quoteAt + 1);
    return { end: verbatim, from: quoteAt + 1, to: verbatim - 1, comment: false, lineComment: false, lineStart: text.slice(verbatim - 1, verbatim) === "\n" };
  }
  if (kind === 7) {
    const quoted = closeQuoteRule(text, text.slice(k, k + 1), k + 1);
    return { end: quoted, from: k + 1, to: quoted - 1, comment: false, lineComment: false, lineStart: text.slice(quoted - 1, quoted) === "\n" };
  }
  if (kind === 8) {
    const literal = charLiteralRule(text, k);
    return { end: k + literal, from: k + 1, to: k + literal - 1, comment: false, lineComment: false, lineStart: text.slice(k + literal - 1, k + literal) === "\n" };
  }
  return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: false };
}

/**
 * A rule: where the line comments masking records from `k` on start, reading the text one character at a time: inside a
 * token that ends at `tokenEnd`, a character starts nothing; past it, the next token starts, `lineStart` saying whether
 * only spaces and tabs come before it on its line.
 */
export function lineCommentsRule(text: string, cLike: boolean, csharp: boolean, k: number, tokenEnd: number, lineStart: boolean): Offset[] {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length) return [];
  if (k < tokenEnd) return lineCommentsRule(text, cLike, csharp, k + 1, tokenEnd, lineStart);
  const t = spanRule(text, k, cLike, csharp, lineStart);
  const rest = lineCommentsRule(text, cLike, csharp, k + 1, t.end, t.lineStart);
  return t.lineComment ? [k].concat(rest) : rest;
}

/**
 * A rule: the uncommented text from `k` on: each character of a comment token but a line break is a space, and every other
 * character is the text's own. `comment` says whether the token that ends at `tokenEnd` is a comment.
 */
export function uncommentedRule(text: string, cLike: boolean, csharp: boolean, k: number, tokenEnd: number, lineStart: boolean, comment: boolean): string {
  //@ type k nat
  //@ decreases text.length - k
  if (k >= text.length) return "";
  const c = text.slice(k, k + 1);
  if (k < tokenEnd) return (comment && !isLineBreak(c, cLike) ? " " : c) + uncommentedRule(text, cLike, csharp, k + 1, tokenEnd, lineStart, comment);
  const t = spanRule(text, k, cLike, csharp, lineStart);
  return (t.comment && !isLineBreak(c, cLike) ? " " : c) + uncommentedRule(text, cLike, csharp, k + 1, t.end, t.lineStart, t.comment);
}

/** The first index at or after `from` where `text` holds `needle`, or -1 when none does. */
export function findFrom(text: string, needle: string, from: number): number {
  //@ type from nat
  //@ type k nat
  // Note: the rule itself, and the facts of it the masking's proof reads.
  //@ ensures \result === findRule(text, needle, from)
  //@ ensures \result === 0 - 1 || (\result >= from && \result + needle.length <= text.length && text.slice(\result, \result + needle.length) === needle)
  let k = from;
  let found = false;
  while (!found && k + needle.length <= text.length) {
    //@ invariant k >= from
    //@ invariant found ==> (k + needle.length <= text.length && text.slice(k, k + needle.length) === needle)
    //@ invariant findRule(text, needle, k) === findRule(text, needle, from)
    //@ decreases text.length + 1 - k + (found ? 0 : 1)
    if (text.slice(k, k + needle.length) === needle) found = true;
    else k = k + 1;
  }
  return found ? k : 0 - 1;
}

/** Where the line that holds `from` ends, as lineEndRule reads it, scanned in a loop. */
export function lineEnd(text: string, cLike: boolean, from: number): number {
  //@ type from nat
  //@ type k nat
  //@ requires from <= text.length
  // Note: the rule itself, and the facts of it the masking's proof reads.
  //@ ensures \result === lineEndRule(text, cLike, from)
  //@ ensures \result >= from && \result <= text.length
  //@ ensures \result === text.length || isLineBreak(text.slice(\result, \result + 1), cLike)
  //@ ensures forall(i: nat, i >= from && i < \result ==> !isLineBreak(text.slice(i, i + 1), cLike))
  let k = from;
  let found = false;
  while (!found && k < text.length) {
    //@ invariant k >= from && k <= text.length
    //@ invariant lineEndRule(text, cLike, k) === lineEndRule(text, cLike, from)
    //@ invariant found ==> (k < text.length && isLineBreak(text.slice(k, k + 1), cLike))
    //@ invariant forall(i: nat, i >= from && i < k ==> !isLineBreak(text.slice(i, i + 1), cLike))
    //@ decreases text.length - k + (found ? 0 : 1)
    if (isLineBreak(text.slice(k, k + 1), cLike)) found = true;
    else k = k + 1;
  }
  return found ? k : text.length;
}

/** Where a C preprocessor line that starts at `at` ends: at the first newline no backslash (or backslash and `\r`) continues, or at the end of the text. */
export function directiveEnd(text: string, at: number): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === directiveEndRule(text, at)
  let end = at;
  let open = true;
  while (open && end < text.length) {
    //@ invariant end >= at
    //@ invariant open ==> directiveEndRule(text, end) === directiveEndRule(text, at)
    //@ invariant !open ==> end === directiveEndRule(text, at)
    //@ decreases text.length - end + (open ? 1 : 0)
    if (text.slice(end, end + 1) === "\n" && text.slice(end - 1, end) !== "\\" && !(text.slice(end - 1, end) === "\r" && text.slice(end - 2, end - 1) === "\\")) open = false;
    else end = end + 1;
  }
  return open ? text.length : end;
}

/** How many double quotes run from `at`. */
export function quoteRun(text: string, at: number): Offset {
  //@ type at nat
  //@ type n nat
  //@ ensures \result === quoteRunRule(text, at)
  let n = 0;
  let going = true;
  while (going && at + n < text.length) {
    //@ invariant going ==> n + quoteRunRule(text, at + n) === quoteRunRule(text, at)
    //@ invariant !going ==> n === quoteRunRule(text, at)
    //@ decreases text.length - (at + n) + (going ? 1 : 0)
    if (text.slice(at + n, at + n + 1) === "\"") n = n + 1;
    else going = false;
  }
  return n;
}

/** The first index at or after `from` where `n` double quotes run, or -1 when none does. */
export function findQuotes(text: string, n: number, from: number): number {
  //@ type n nat
  //@ type from nat
  //@ type k nat
  //@ ensures \result === quotesFromRule(text, n, from)
  let k = from;
  let found = false;
  while (!found && k + n <= text.length) {
    //@ invariant k >= from
    //@ invariant !found ==> quotesFromRule(text, n, k) === quotesFromRule(text, n, from)
    //@ invariant found ==> k === quotesFromRule(text, n, from)
    //@ decreases text.length + 1 - k + (found ? 0 : 1)
    if (quoteRun(text, k) >= n) found = true;
    else k = k + 1;
  }
  return found ? k : 0 - 1;
}

/** Where a C# verbatim literal ends whose opening quote is at `open`: past its closing quote, two quotes standing for one. */
export function verbatimEnd(text: string, open: number): Offset {
  //@ type open nat
  //@ type j nat
  //@ ensures \result === verbatimEndRule(text, open + 1)
  let j = open + 1;
  let going = true;
  while (going && j < text.length) {
    //@ invariant going ==> verbatimEndRule(text, j) === verbatimEndRule(text, open + 1)
    //@ invariant !going ==> (j < text.length && j + 1 === verbatimEndRule(text, open + 1))
    //@ decreases text.length + 1 - j + (going ? 1 : 0)
    if (text.slice(j, j + 1) === "\"" && text.slice(j + 1, j + 2) !== "\"") going = false;
    else j = j + (text.slice(j, j + 1) === "\"" ? 2 : 1);
  }
  return going ? text.length : j + 1;
}

/**
 * Where a literal on `quote` that opens at `at` ends: past its closing quote, a backslash escaping the next character; a
 * literal on a quote other than a backtick also ends at the end of its line, and any literal at the end of the text.
 */
export function quoteEnd(text: string, at: number, quote: string): Offset {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === closeQuoteRule(text, quote, at + 1)
  let end = at + 1;
  let open = true;
  while (open && end < text.length) {
    //@ invariant open ==> closeQuoteRule(text, quote, end) === closeQuoteRule(text, quote, at + 1)
    //@ invariant !open ==> (end < text.length && end + 1 === closeQuoteRule(text, quote, at + 1))
    //@ decreases text.length + 1 - end + (open ? 1 : 0)
    const char = text.slice(end, end + 1);
    if (char === quote || (quote !== "`" && char === "\n")) open = false;
    else end = end + (char === "\\" ? 2 : 1);
  }
  return open ? text.length : end + 1;
}

/** The token of `text` that starts at `k`, as spanRule reads it, `lineStart` saying whether only spaces and tabs come before it on its line. */
export function token(text: string, k: number, cLike: boolean, csharp: boolean, lineStart: boolean): Token {
  //@ type k nat
  //@ requires k < text.length
  // Note: the rule itself, and what the masking needs of it besides: a token ends past where it starts, and a line comment runs from its two slashes to the end of its line.
  //@ ensures \result.end === spanRule(text, k, cLike, csharp, lineStart).end && \result.from === spanRule(text, k, cLike, csharp, lineStart).from && \result.to === spanRule(text, k, cLike, csharp, lineStart).to
  //@ ensures \result.comment === spanRule(text, k, cLike, csharp, lineStart).comment && \result.lineComment === spanRule(text, k, cLike, csharp, lineStart).lineComment && \result.lineStart === spanRule(text, k, cLike, csharp, lineStart).lineStart
  //@ ensures \result.end >= k + 1
  //@ ensures \result.comment ==> (\result.from === k && \result.to === \result.end)
  //@ ensures \result.lineComment ==> (\result.from === k && \result.to === \result.end && \result.comment && \result.end <= text.length && text.slice(k, k + 2) === "//" && (\result.end === text.length || isLineBreak(text.slice(\result.end, \result.end + 1), cLike)) && forall(i: nat, i >= k && i < \result.end ==> !isLineBreak(text.slice(i, i + 1), cLike)))
  const kind = tokenKindRule(text, k, cLike, csharp, lineStart);
  if (kind <= 1) return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: true };
  if (kind === 2) {
    const lineEndAt = lineEnd(text, cLike, k);
    return { end: lineEndAt, from: k, to: lineEndAt, comment: true, lineComment: true, lineStart: text.slice(lineEndAt - 1, lineEndAt) === "\n" };
  }
  if (kind === 3) {
    const close = findFrom(text, "*/", k + 2);
    const blockEnd = close >= 0 ? close + 2 : text.length;
    return { end: blockEnd, from: k, to: blockEnd, comment: true, lineComment: false, lineStart: text.slice(blockEnd - 1, blockEnd) === "\n" };
  }
  if (kind === 4) {
    const directive = directiveEnd(text, k);
    return { end: directive, from: k, to: directive, comment: false, lineComment: false, lineStart: text.slice(directive - 1, directive) === "\n" };
  }
  if (kind === 5) {
    const quotes = quoteRun(text, k);
    const close = findQuotes(text, quotes, k + quotes);
    const raw = close >= 0 ? close + quotes : text.length;
    return { end: raw, from: k + 1, to: raw - 1, comment: false, lineComment: false, lineStart: text.slice(raw - 1, raw) === "\n" };
  }
  if (kind === 6) {
    const quoteAt = text.slice(k + 1, k + 2) === "\"" ? k + 1 : k + 2;
    const verbatim = verbatimEnd(text, quoteAt);
    return { end: verbatim, from: quoteAt + 1, to: verbatim - 1, comment: false, lineComment: false, lineStart: text.slice(verbatim - 1, verbatim) === "\n" };
  }
  if (kind === 7) {
    const quoted = quoteEnd(text, k, text.slice(k, k + 1));
    return { end: quoted, from: k + 1, to: quoted - 1, comment: false, lineComment: false, lineStart: text.slice(quoted - 1, quoted) === "\n" };
  }
  if (kind === 8) {
    const literal = charLiteralRule(text, k);
    return { end: k + literal, from: k + 1, to: k + literal - 1, comment: false, lineComment: false, lineStart: text.slice(k + literal - 1, k + literal) === "\n" };
  }
  return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: false };
}

/** The masked text: comments and literal contents blanked, the same with only comments blanked, and where each line comment starts and ends, with its line. */
export type Masked = { code: string; uncommented: string; starts: number[]; ends: number[]; lines: number[] };

/**
 * `text` with its comments and the contents of its string and character literals blanked to spaces (newlines kept), C's
 * preprocessor lines blanked too; the same with only the comments blanked; and its line comments. `cLike` is C or C#,
 * and `csharp` C# alone.
 */
export function maskText(text: string, cLike: boolean, csharp: boolean): Masked {
  // Masking keeps the text's length and every newline, changes a character only to a space, and blanks in the uncommented text only what it blanks in the code
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
  //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
  // The uncommented text is the text with each comment the masking rule reads blanked to spaces, newlines kept, and nothing else changed
  //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
  // Masking records a line comment exactly where the masking rule starts one, so never inside a literal or another comment, with its line and where that line ends
  //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
  // Each line comment that masking records runs from two slashes to the end of its line, and both masked texts blank it
  //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
  //@ type k nat
  //@ type line nat
  // Each masked text grows a character at a time in parts, joined onto what came before every 4096 characters: neither a
  // string node nor an array element is held a character.
  let codeDone = "";
  let plainDone = "";
  let codeParts: string[] = [];
  let plainParts: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const lines: number[] = [];
  let line = 1;
  let lineStart = true;
  let tokenEnd = 0;
  let from = 0;
  let to = 0;
  let comment = false;
  let k = 0;
  while (k < text.length) {
    //@ invariant k <= text.length && (codeDone + codeParts.join("")).length === k && (plainDone + plainParts.join("")).length === k
    //@ invariant forall(i: nat, i < k ==> ((codeDone + codeParts.join("")).slice(i, i + 1) === text.slice(i, i + 1) || ((codeDone + codeParts.join("")).slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
    //@ invariant forall(i: nat, i < k ==> ((plainDone + plainParts.join("")).slice(i, i + 1) === text.slice(i, i + 1) || ((plainDone + plainParts.join("")).slice(i, i + 1) === " " && (codeDone + codeParts.join("")).slice(i, i + 1) === " ")))
    //@ invariant ends.length === starts.length && lines.length === starts.length
    //@ invariant forall(c: nat, c < starts.length ==> (starts[c] >= 0 && starts[c] < k && starts[c] < ends[c] && ends[c] <= text.length && text.slice(starts[c], starts[c] + 2) === "//" && (ends[c] === text.length || isLineBreak(text.slice(ends[c], ends[c] + 1), cLike)) && forall(i: nat, i >= starts[c] && i < ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && (i < k ==> ((codeDone + codeParts.join("")).slice(i, i + 1) === " " && (plainDone + plainParts.join("")).slice(i, i + 1) === " "))))))
    //@ invariant forall(c: nat, c < starts.length ==> (ends[c] <= k || (from === starts[c] && to === ends[c] && comment && tokenEnd === ends[c])))
    //@ invariant forall(c: nat, c < starts.length ==> ends[c] <= tokenEnd)
    //@ invariant line === 1 + newlinesBefore(text, cLike, k)
    //@ invariant (comment && k < tokenEnd) ==> (from <= k && to === tokenEnd)
    //@ invariant (plainDone + plainParts.join("")) + uncommentedRule(text, cLike, csharp, k, tokenEnd, lineStart, comment) === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
    //@ invariant starts.length + lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart).length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length
    //@ invariant forall(c: nat, c < starts.length ==> starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])
    //@ invariant forall(c: nat, c < lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart).length ==> lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart)[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[starts.length + c])
    //@ invariant forall(c: nat, c < starts.length ==> (ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
    //@ decreases text.length - k
    if (k >= tokenEnd) {
      const t = token(text, k, cLike, csharp, lineStart);
      if (t.lineComment) {
        starts.push(k);
        ends.push(t.end);
        lines.push(line);
      }
      tokenEnd = t.end;
      from = t.from;
      to = t.to;
      comment = t.comment;
      lineStart = t.lineStart;
    }
    const ch = text.slice(k, k + 1);
    const breaks = isLineBreak(ch, cLike);
    const blank = k >= from && k < to && !breaks;
    codeParts.push(blank ? " " : ch);
    plainParts.push(blank && comment ? " " : ch);
    line = line + (breaks ? 1 : 0);
    k = k + 1;
    const full = codeParts.length === 4096;
    codeDone = full ? codeDone + codeParts.join("") : codeDone;
    plainDone = full ? plainDone + plainParts.join("") : plainDone;
    codeParts = full ? [] : codeParts;
    plainParts = full ? [] : plainParts;
  }
  return { code: codeDone + codeParts.join(""), uncommented: plainDone + plainParts.join(""), starts, ends, lines };
}

// pdd_spot: masking a C source keeps its length, comment and code alike.
//@ ensures \result === 11
export function spotMaskKeepsLength(): Offset {
  const masked = maskText("// a\nint b;", true, false);
  return masked.code.length;
}

// pdd_spot: the uncommented text of a TypeScript source keeps its length too.
//@ ensures \result === 9
export function spotUncommentedKeepsLength(): Offset {
  const masked = maskText("/* a */ b", false, false);
  return masked.uncommented.length;
}

// pdd_spot: a newline inside a block comment stays a newline in the code.
//@ ensures \result === "\n"
export function spotNewlineKept(): string {
  const masked = maskText("/* a\nb */", false, false);
  return masked.code.slice(4, 5);
}

// pdd_spot: a newline after a line comment stays a newline in the uncommented text.
//@ ensures \result === "\n"
export function spotNewlineKeptUncommented(): string {
  const masked = maskText("// a\nb", false, false);
  return masked.uncommented.slice(4, 5);
}

// pdd_spot: the one line comment of a line is recorded from its slashes to the newline that ends the line.
//@ ensures \result === true
export function spotCommentEndsAtLine(): boolean {
  const masked = maskText("a // b\nc", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 2 && masked.ends[0] === 6;
}

// pdd_spot: a line comment on the last line runs to the end of the text, and is recorded on its line, the second.
//@ ensures \result === true
export function spotCommentOnSecondLine(): boolean {
  const masked = maskText("a\nb // c", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 4 && masked.ends[0] === 8 && masked.lines[0] === 2;
}

// pdd_spot: a C# character literal may escape with \x and one hexadecimal digit, so the literal is five characters long.
//@ ensures \result === 5
export function spotSingleHexEscape(): Offset {
  return charLiteralRule("'\\x4'", 0);
}

// pdd_spot: a character literal may escape with \u and four hexadecimal digits, so the literal is eight characters long.
//@ ensures \result === 8
export function spotUnicodeEscape(): Offset {
  return charLiteralRule("'\\u0041'", 0);
}

// pdd_spot: a character literal may escape with a backslash and one character, so the literal is four characters long.
//@ ensures \result === 4
export function spotSimpleEscape(): Offset {
  return charLiteralRule("'\\n'", 0);
}

// pdd_spot: TypeScript ends a line comment at a line separator (U+2028), so the comment is the four characters before it, on line 1.
//@ ensures \result === true
export function spotLineSeparatorEndsComment(): boolean {
  const masked = maskText("// a\u2028b", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 0 && masked.ends[0] === 4 && masked.lines[0] === 1;
}

// pdd_spot: TypeScript counts a paragraph separator (U+2029) as a line's end, so the comment after one is on line 2.
//@ ensures \result === true
export function spotParagraphSeparatorLine(): boolean {
  const masked = maskText("a\u2029// b", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 2 && masked.ends[0] === 6 && masked.lines[0] === 2;
}

// pdd_spot: a TypeScript string holds a line separator, so the slashes after it, inside the string, are no comment.
//@ ensures \result === 0
export function spotLineSeparatorInString(): number {
  const masked = maskText("\"a\u2028// b\"", false, false);
  return masked.starts.length;
}

// pdd_spot: C reads a line separator as no line's end, so the line comment runs on past it to the end of the text.
//@ ensures \result === true
export function spotLineSeparatorInC(): boolean {
  const masked = maskText("// a\u2028b", true, false);
  return masked.starts.length === 1 && masked.ends[0] === 6 && masked.lines[0] === 1;
}

// pdd_spot: a line separator inside a block comment stays in the code, as a newline does, so the code's lines are the text's.
//@ ensures \result === true
export function spotLineSeparatorKept(): boolean {
  const text = "/* a\u2028b */";
  const masked = maskText(text, false, false);
  return masked.code.slice(4, 5) === text.slice(4, 5) && masked.uncommented.slice(4, 5) === text.slice(4, 5);
}

// pdd_spot: two slashes inside a string are no comment.
//@ ensures \result === 0
export function spotSlashesInString(): Offset {
  const masked = maskText("a = \"// b\";", false, false);
  return masked.starts.length;
}

// pdd_spot: a TypeScript template runs on past a newline, so two slashes on its second line are no comment.
//@ ensures \result === 0
export function spotSlashesInTemplate(): Offset {
  const masked = maskText("`a\n// b`", false, false);
  return masked.starts.length;
}

// pdd_spot: a C character literal of a double quote opens no string, so the comment after it is recorded.
//@ ensures \result === true
export function spotQuoteInCharLiteral(): boolean {
  const masked = maskText("c = '\"'; // x", true, false);
  return masked.starts.length === 1 && masked.starts[0] === 9;
}

// pdd_spot: in C, a # after the spaces that open a line starts a preprocessor line, and two slashes on it are no comment.
//@ ensures \result === 0
export function spotIndentedDirective(): Offset {
  const masked = maskText("  # a // b", true, false);
  return masked.starts.length;
}

// pdd_spot: in C, a # after code on its line opens nothing, so the line's comment is recorded.
//@ ensures \result === true
export function spotHashMidLine(): boolean {
  const masked = maskText("a # // b", true, false);
  return masked.starts.length === 1 && masked.starts[0] === 4;
}

// pdd_spot: a C preprocessor line ends at its newline, so a comment on the next line is recorded.
//@ ensures \result === true
export function spotDirectiveEndsAtNewline(): boolean {
  const masked = maskText("# a // b\n// c", true, false);
  return masked.starts.length === 1 && masked.starts[0] === 9;
}

// pdd_spot: a backslash before its newline continues a C preprocessor line, so two slashes on the next line are no comment.
//@ ensures \result === 0
export function spotDirectiveContinued(): Offset {
  const masked = maskText("# a \\\n// b", true, false);
  return masked.starts.length;
}

// pdd_spot: in TypeScript a single quote opens a string, and two slashes inside it are no comment.
//@ ensures \result === 0
export function spotSingleQuotedString(): Offset {
  const masked = maskText("'// b'", false, false);
  return masked.starts.length;
}

// pdd_spot: a C character literal of an escaped quote ends at its closing quote, so the comment after it is recorded.
//@ ensures \result === true
export function spotEscapedCharLiteral(): boolean {
  const masked = maskText("c = '\\''; // x", true, false);
  return masked.starts.length === 1 && masked.starts[0] === 10;
}

// pdd_spot: in C a quote that closes no character literal opens nothing, so the comment after it is recorded.
//@ ensures \result === true
export function spotLoneQuoteInC(): boolean {
  const masked = maskText("x' // y", true, false);
  return masked.starts.length === 1 && masked.starts[0] === 3;
}

// pdd_spot: a C# interpolated verbatim string ends at a quote after a backslash, so the comment after it is recorded.
//@ ensures \result === true
export function spotInterpolatedVerbatim(): boolean {
  const masked = maskText("$@\"a\\\" // b\"", true, true);
  return masked.starts.length === 1 && masked.starts[0] === 7;
}

// pdd_spot: a C# raw string opened by four quotes runs past three to its closing four, so two slashes inside it are no comment.
//@ ensures \result === 0
export function spotFourQuoteRaw(): Offset {
  const masked = maskText("\"\"\"\" \"\"\" // \"\"\"\"", true, true);
  return masked.starts.length;
}

// pdd_spot: a string not opened on a backtick ends at its line's newline, so a comment on the next line is recorded.
//@ ensures \result === true
export function spotStringEndsAtNewline(): boolean {
  const masked = maskText("\"a\n// b\"", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 3;
}

// pdd_spot: a block comment is blanked in the uncommented text, newlines aside, and in the code.
//@ ensures \result === true
export function spotBlockBlankedInBoth(): boolean {
  const masked = maskText("a /* b */ c", false, false);
  return masked.uncommented === "a         c" && masked.code.slice(5, 6) === " ";
}

// pdd_spot: two slashes inside a block comment are no line comment.
//@ ensures \result === 0
export function spotSlashesInBlock(): Offset {
  const masked = maskText("/* // */ a", true, false);
  return masked.starts.length;
}

// pdd_spot: a block comment ends at its first star and slash, so a line comment after it is recorded.
//@ ensures \result === true
export function spotCommentAfterBlock(): boolean {
  const masked = maskText("/* a */ // b", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 8;
}

// pdd_spot: in C, a line that opens with # is a preprocessor line, and two slashes on it are no comment.
//@ ensures \result === 0
export function spotSlashesInDirective(): Offset {
  const masked = maskText("# a // b", true, false);
  return masked.starts.length;
}

// pdd_spot: in TypeScript, # opens nothing, so the same line's comment is recorded.
//@ ensures \result === true
export function spotHashInTypeScript(): boolean {
  const masked = maskText("# a // b", false, false);
  return masked.starts.length === 1 && masked.starts[0] === 4;
}

// pdd_spot: a C# verbatim string ends at a quote after a backslash, so the comment after it is recorded.
//@ ensures \result === true
export function spotVerbatimBackslash(): boolean {
  const masked = maskText("s = @\"a\\\" // b\";", true, true);
  return masked.starts.length === 1 && masked.starts[0] === 10;
}

// pdd_spot: in C the same backslash escapes the quote, and the slashes stay inside the string.
//@ ensures \result === 0
export function spotEscapedQuoteInC(): Offset {
  const masked = maskText("s = @\"a\\\" // b\";", true, false);
  return masked.starts.length;
}

// pdd_spot: two quotes inside a C# verbatim string are one quote, and the string runs on past them.
//@ ensures \result === 0
export function spotVerbatimDoubledQuote(): Offset {
  const masked = maskText("@\"a\"\"// b\"", true, true);
  return masked.starts.length;
}

// pdd_spot: a C# raw string runs to its closing three quotes, past a lone quote, so two slashes inside it are no comment.
//@ ensures \result === 0
export function spotSlashesInRawString(): Offset {
  const masked = maskText("\"\"\" \" // \"\"\"", true, true);
  return masked.starts.length;
}

// pdd_spot: C has no raw strings: the lone quote closes a string, and the slashes after it open a comment.
//@ ensures \result === true
export function spotNoRawStringInC(): boolean {
  const masked = maskText("\"\"\" \" // \"\"\"", true, false);
  return masked.starts.length === 1 && masked.starts[0] === 6;
}

/** The characters JavaScript's `\\s` and `trim` count as white space, as site-rules.ts's spaceChars lists them. */
export function whiteChars(): string {
  return " \t\n\r\u000b\u000c\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
}

/** Whether `c` is one character JavaScript's `\\s` and `trim` count as white space. */
export function isWhite(c: string): boolean {
  // Note: the rule itself, so the attribute scan's proof can read it.
  //@ ensures \result === isWhite(c)
  //@ ensures \result <==> (c.length === 1 && whiteChars().indexOf(c) >= 0)
  return c.length === 1 && whiteChars().indexOf(c) >= 0;
}

/**
 * A rule: from `k` on, for each line of C# `code` (comments and literals blanked) that ends at a newline or at the end
 * of the code, whether it holds code and every character of code on it lies in an attribute list: a `[...]`, brackets
 * nested, that opens after only spaces and tabs on its line, or after such a list and white space. The scan at `k` is
 * in `state` (0 with only spaces and tabs before it on its line, 1 inside a list `depth` brackets deep, 2 past a list
 * with only white space since, 3 past other code); `sawCode` and `allInside` say whether the line's characters before
 * `k` hold code, and whether all of it lies in lists.
 */
export function attributeLinesRule(code: string, k: number, state: number, depth: number, sawCode: boolean, allInside: boolean): boolean[] {
  //@ type k nat
  //@ decreases code.length + 1 - k
  if (k > code.length) return [];
  const c = code.slice(k, k + 1);
  if (k === code.length) return [sawCode ? allInside : false];
  if (c === "\n") return [sawCode ? allInside : false].concat(attributeLinesRule(code, k + 1, state === 1 ? 1 : 0, depth, false, true));
  const white = isWhite(c);
  if (state === 1) return attributeLinesRule(code, k + 1, c === "]" && depth - 1 === 0 ? 2 : 1, c === "[" ? depth + 1 : c === "]" ? depth - 1 : depth, sawCode || !white, allInside);
  if (state !== 3 && c === "[") return attributeLinesRule(code, k + 1, 1, 1, true, allInside);
  if ((state === 0 && (c === " " || c === "\t")) || (state === 2 && white)) return attributeLinesRule(code, k + 1, state, depth, sawCode || !white, allInside && white);
  return attributeLinesRule(code, k + 1, 3, depth, sawCode || !white, allInside && white);
}

/**
 * Whether each line of C# `code` (comments and literals blanked) holds code and every character of code on it lies in
 * an attribute list, read in one pass that holds no flag a character.
 */
export function attributeLineFlags(code: string): boolean[] {
  //@ type k nat
  // A line is an attribute line exactly when it holds code and every character of code on it lies in a list opened after only spaces and tabs on its line, or after such a list and white space
  //@ ensures \result.length === attributeLinesRule(code, 0, 0, 0, false, true).length
  //@ ensures forall(i: nat, i < \result.length ==> \result[i] === attributeLinesRule(code, 0, 0, 0, false, true)[i])
  const only: boolean[] = [];
  let state = 0;
  let depth = 0;
  let sawCode = false;
  let allInside = true;
  let k = 0;
  while (k <= code.length) {
    //@ invariant k <= code.length + 1
    //@ invariant only.length + attributeLinesRule(code, k, state, depth, sawCode, allInside).length === attributeLinesRule(code, 0, 0, 0, false, true).length
    //@ invariant forall(i: nat, i < only.length ==> only[i] === attributeLinesRule(code, 0, 0, 0, false, true)[i])
    //@ invariant forall(i: nat, i < attributeLinesRule(code, k, state, depth, sawCode, allInside).length ==> attributeLinesRule(code, k, state, depth, sawCode, allInside)[i] === attributeLinesRule(code, 0, 0, 0, false, true)[only.length + i])
    //@ decreases code.length + 1 - k
    const c = code.slice(k, k + 1);
    if (k === code.length) {
      only.push(sawCode ? allInside : false);
    } else if (c === "\n") {
      only.push(sawCode ? allInside : false);
      if (state !== 1) state = 0;
      sawCode = false;
      allInside = true;
    } else {
      const white = isWhite(c);
      if (state === 1) {
        sawCode = sawCode || !white;
        if (c === "[") depth = depth + 1;
        else if (c === "]") {
          depth = depth - 1;
          if (depth === 0) state = 2;
        }
      } else if (state !== 3 && c === "[") {
        sawCode = true;
        state = 1;
        depth = 1;
      } else if ((state === 0 && (c === " " || c === "\t")) || (state === 2 && white)) {
        sawCode = sawCode || !white;
        allInside = allInside && white;
      } else {
        sawCode = sawCode || !white;
        allInside = allInside && white;
        state = 3;
      }
    }
    k = k + 1;
  }
  return only;
}

// pdd_spot: a character literal of a hexadecimal escape runs past both its digits to its closing quote.
//@ ensures \result === 6
export function spotHexEscapeLiteral(): Offset {
  return charLiteralRule("'\\x41'", 0);
}

// pdd_spot: a character literal of an octal escape runs past its three digits to its closing quote.
//@ ensures \result === 6
export function spotOctalEscapeLiteral(): Offset {
  return charLiteralRule("'\\101'", 0);
}

// pdd_spot: an octal escape takes at most three digits, so a fourth before the quote makes no character literal.
//@ ensures \result === 0
export function spotFourOctalDigits(): Offset {
  return charLiteralRule("'\\1012'", 0);
}

// pdd_spot: a bracket after code on its line opens no attribute list, so the line is no attribute line.
//@ ensures \result === true
export function spotBracketAfterCode(): boolean {
  const only = attributeLineFlags("x[0]");
  return only.length === 1 && only[0] === false;
}

// pdd_spot: a second attribute list right after the first one, on the line where it closes, is a list too.
//@ ensures \result === true
export function spotSecondAttributeList(): boolean {
  const only = attributeLineFlags("[A][B]");
  return only.length === 1 && only[0] === true;
}

// pdd_spot: a line of only an attribute list is an attribute line, and the line of code after it isn't.
//@ ensures \result === true
export function spotAttributeLine(): boolean {
  const only = attributeLineFlags("[A]\nx");
  return only.length === 2 && only[0] === true && only[1] === false;
}

// pdd_spot: a list after another and a space on the line where the first closes is a list too.
//@ ensures \result === true
export function spotSpaceBeforeSecondList(): boolean {
  const only = attributeLineFlags("[A] [B]");
  return only.length === 1 && only[0] === true;
}

// pdd_spot: a nested list runs on past a newline through its last closing bracket, so both its lines are attribute lines.
//@ ensures \result === true
export function spotNestedListSpansNewline(): boolean {
  const only = attributeLineFlags("[[\n]]");
  return only.length === 2 && only[0] === true && only[1] === true;
}

// pdd_spot: a line with a list and ordinary code after it is no attribute line.
//@ ensures \result === true
export function spotMixedLine(): boolean {
  const only = attributeLineFlags("[A] x");
  return only.length === 1 && only[0] === false;
}

// pdd_spot: a first list must follow only spaces and tabs, so one after a no-break space is no list and the line is no attribute line.
//@ ensures \result === true
export function spotListAfterNoBreakSpace(): boolean {
  const only = attributeLineFlags("\u00a0[A]");
  return only.length === 1 && only[0] === false;
}

// pdd_spot: white space past the last list, a no-break space among it, leaves the line an attribute line.
//@ ensures \result === true
export function spotWhiteAfterList(): boolean {
  const only = attributeLineFlags("[A]\u00a0 ");
  return only.length === 1 && only[0] === true;
}
