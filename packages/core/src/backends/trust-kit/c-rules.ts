/**
 * Which characters of a C source are comments, literal contents and preprocessor lines, as every C dialect gcc and clang
 * lex reads them alike. Dialects disagree on what decides a comment: GNU C reads raw strings (`R"x(...)x"`), ISO C
 * before C23 reads trigraphs (`??/` is a backslash), and C23 reads a quote inside a number as a digit separator
 * (`1'000`) where C before it reads a character constant. gcc's and clang's lexers also differ from each other and the
 * standard on line splices and raw-string delimiters. The gates can't tell which dialect and compiler a build uses, so
 * the source is read twelve times, as ISO C17, GNU C17, ISO C23 and GNU C23 each with the standard's, gcc's and clang's
 * lexer, and agreeReadings counts a line comment only where all twelve record it from the same slash to the same newline,
 * and blanks a character only where all twelve blank it: a TRUSTED comment can't be forged in a literal one reading sees.
 * Where a raw string or a C23 number turns on a character gcc's and clang's versions read differently, a reading stops,
 * and no comment after it counts. It imports nothing, since the committed trust gate carries it.
 *
 * The rules come first: recursive definitions, each its own statement, pinned by the SPOTs after them. The loops after
 * the SPOTs read as the rules do, one UTF-16 code unit at a time, and are proved to; a recursion as deep as a source is
 * long would outgrow Node's stack.
 */

/** An index into the text, or a count of its characters. */
//@ type nat
export type Offset = number;

/**
 * A reading of C: whether it takes trigraphs (ISO C17), GNU raw strings and C23 digit separators, and whose lexer reads
 * it: 0 the standard's, 1 gcc's, 2 clang's.
 */
export type CRead = { trigraphs: boolean; rawStrings: boolean; digitSeparators: boolean; lexer: number };

/** A rule: the character the trigraph `??c` stands for, or the empty text when `c` makes none. */
export function trigraphChar(c: string): string {
  //@ ensures \result === trigraphChar(c)
  if (c === "=") return "#";
  if (c === "/") return "\\";
  if (c === "'") return "^";
  if (c === "(") return "[";
  if (c === ")") return "]";
  if (c === "!") return "|";
  if (c === "<") return "{";
  if (c === ">") return "}";
  if (c === "-") return "~";
  return "";
}

/** A rule: how many characters the newline at `p` takes: two for a carriage return and line feed, one for either alone, none for anything else. */
export function newlineLength(text: string, p: number): Offset {
  //@ type p nat
  //@ ensures \result === newlineLength(text, p)
  const c = text.slice(p, p + 1);
  if (c === "\r" && text.slice(p + 1, p + 2) === "\n") return 2;
  if (c === "\r" || c === "\n") return 1;
  return 0;
}

/** A rule: how many spaces, tabs, vertical tabs and form feeds run from `p`. */
export function blanksLength(text: string, p: number): Offset {
  //@ type p nat
  //@ ensures \result === blanksLength(text, p)
  //@ decreases text.length - p
  if (p >= text.length) return 0;
  const c = text.slice(p, p + 1);
  if (c === " " || c === "\t" || c === "\v" || c === "\f") return 1 + blanksLength(text, p + 1);
  return 0;
}

/** A rule: how many characters the backslash of a line splice at `p` takes: one for a backslash, three for `??/` where the reading takes trigraphs, none otherwise. */
export function backslashLength(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  //@ ensures \result === backslashLength(text, r, p)
  if (text.slice(p, p + 1) === "\\") return 1;
  if (r.trigraphs && text.slice(p, p + 3) === "??/") return 3;
  return 0;
}

/**
 * A rule: how many characters the line splice at `p` takes, `blanks` being how many blanks follow its backslash, or 0
 * when none starts there: a backslash (or `??/` where the reading takes trigraphs), then, for gcc and clang, the blanks,
 * then a newline; clang takes a line feed and a carriage return after the backslash as one newline.
 */
export function spliceWith(text: string, r: CRead, p: number, blanks: number): Offset {
  //@ type p nat
  //@ type blanks nat
  //@ ensures \result === spliceWith(text, r, p, blanks)
  const backslash = backslashLength(text, r, p);
  if (backslash === 0) return 0;
  const spaced = r.lexer === 0 ? 0 : blanks;
  const after = p + backslash + spaced;
  const newline = r.lexer === 2 && text.slice(after, after + 1) === "\n" && text.slice(after + 1, after + 2) === "\r" ? 2 : newlineLength(text, after);
  return newline === 0 ? 0 : backslash + spaced + newline;
}

/** A rule: how many characters the line splice at `p` takes, or 0 when none starts there, its blanks as blanksLength counts them. */
export function spliceLength(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  //@ ensures \result === spliceLength(text, r, p)
  return spliceWith(text, r, p, blanksLength(text, p + backslashLength(text, r, p)));
}

/**
 * A rule: how many characters the line splices that run from `p` take, `left` characters of the one before `p` still to
 * come.
 */
export function splicesFrom(text: string, r: CRead, p: number, left: number): Offset {
  //@ type p nat
  //@ type left nat
  //@ decreases text.length - p
  if (p >= text.length) return 0;
  if (left > 0) return 1 + splicesFrom(text, r, p + 1, left - 1);
  if (spliceLength(text, r, p) === 0) return 0;
  return 1 + splicesFrom(text, r, p + 1, spliceLength(text, r, p) - 1);
}

/** A rule: whether a trigraph that the reading takes starts at `p`. */
export function trigraphAt(text: string, r: CRead, p: number): boolean {
  //@ type p nat
  return r.trigraphs && text.slice(p, p + 2) === "??" && trigraphChar(text.slice(p + 2, p + 3)) !== "";
}

/** A rule: the logical character that starts at `p`: a trigraph's character, a line feed for any newline, or the text's own. */
export function logicalChar(text: string, r: CRead, p: number): string {
  //@ type p nat
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === logicalChar(text, r, p)
  if (trigraphAt(text, r, p)) return trigraphChar(text.slice(p + 2, p + 3));
  if (text.slice(p, p + 1) === "\r") return "\n";
  return text.slice(p, p + 1);
}

/** A rule: how many characters the logical character at `p` takes: three for a trigraph, two for a carriage return and line feed, one otherwise. */
export function charLength(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  //@ ensures \result === charLength(text, r, p)
  if (trigraphAt(text, r, p)) return 3;
  if (text.slice(p, p + 1) === "\r" && text.slice(p + 1, p + 2) === "\n") return 2;
  return 1;
}

/** A rule: where the logical character after the one at `p` starts: past it and the line splices after it. */
export function logicalNext(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === logicalNext(text, r, p)
  return p + charLength(text, r, p) + splicesFrom(text, r, p + charLength(text, r, p), 0);
}

/** Whether `c` is one character of a C identifier or number: an ASCII letter, digit or underscore. */
export function isWordChar(c: string): boolean {
  //@ ensures \result === isWordChar(c)
  return c.length === 1 && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_");
}

/** Whether `c` is one ASCII digit. */
export function isDigitChar(c: string): boolean {
  //@ ensures \result === isDigitChar(c)
  return c.length === 1 && c >= "0" && c <= "9";
}

/** Whether `c` is one hexadecimal digit. */
export function isHexChar(c: string): boolean {
  return c.length === 1 && ((c >= "0" && c <= "9") || (c >= "a" && c <= "f") || (c >= "A" && c <= "F"));
}

/** What the logical characters before a place end in, as prevAfter reads them. */
//@ type nat
export type Prev = number;

/**
 * A rule: what the logical characters up to and including `c` say of an identifier or number after them, `prev` being
 * what those before `c` say: 0 nothing, 1 a letter, digit or underscore ends them, 2 a `$`, a `}` or a character past
 * ASCII, which gcc and clang may differ on, 3 a backslash, 4 to 7 a `\u` and 0 to 3 hexadecimal digits, 8 to 15 a `\U`
 * and 0 to 7, and 16 a whole universal character name.
 */
export function prevAfter(prev: Prev, c: string): Prev {
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === prevAfter(prev, c)
  if (c === "\\") return 3;
  if (prev === 3 && c === "u") return 4;
  if (prev === 3 && c === "U") return 8;
  if (isHexChar(c) && ((prev >= 4 && prev < 7) || (prev >= 8 && prev < 15))) return prev + 1;
  if (isHexChar(c) && (prev === 7 || prev === 15)) return 16;
  if (isWordChar(c)) return 1;
  if (c === "$" || c === "}" || c > "\u007f") return 2;
  return 0;
}

/** A rule: whether an identifier goes on past the logical characters `prev` says of: they end in a letter, digit or underscore. */
export function wordBefore(prev: Prev): boolean {
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === wordBefore(prev)
  return prev === 1 || prev >= 4;
}

/**
 * A rule: whether gcc and clang may differ on whether an identifier goes on past the logical characters `prev` says of
 * into `c`: after a `$`, a `}`, a character past ASCII or a universal character name, or a backslash before a `u` or
 * `U` that may open one. (A raw string's prefix or a digit is all that is asked about, so no `N` comes here.)
 */
export function unsettledBefore(prev: Prev, c: string): boolean {
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === unsettledBefore(prev, c)
  return prev === 2 || prev === 16 || (prev === 3 && (c === "u" || c === "U"));
}

/**
 * A rule: whether gcc and clang may differ on whether a number goes on into the logical character `c`, `after` being the
 * one after it: a `$`, a character past ASCII, or a backslash that may open a universal character name.
 */
export function unsettledChars(c: string, after: string): boolean {
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === unsettledChars(c, after)
  return c === "$" || c > "\u007f" || (c === "\\" && (after === "u" || after === "U" || after === "N"));
}

/**
 * A rule: where the logical line that holds `p` ends: at the first logical newline from `p` on, or at the end of the
 * text. `next` is where the logical character at or after `p` starts.
 */
export function lineEndFrom(text: string, r: CRead, p: number, next: number): Offset {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return text.length;
  if (p < next) return lineEndFrom(text, r, p + 1, next);
  if (logicalChar(text, r, p) === "\n") return p;
  return lineEndFrom(text, r, p + 1, logicalNext(text, r, p));
}

/**
 * A rule: where a block comment whose contents start at `p` ends: past the first logical star and slash, or at the end
 * of the text. `star` says whether the logical character before `p` is a star of the contents.
 */
export function blockEndFrom(text: string, r: CRead, p: number, next: number, star: boolean): Offset {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return text.length;
  if (p < next) return blockEndFrom(text, r, p + 1, next, star);
  if (star && logicalChar(text, r, p) === "/") return logicalNext(text, r, p);
  return blockEndFrom(text, r, p + 1, logicalNext(text, r, p), logicalChar(text, r, p) === "*");
}

/**
 * A rule: where the contents of a literal on `quote` that start at `p` end: at its closing quote, at the logical newline
 * no quote comes before, or at the end of the text. A backslash escapes the logical character after it; `escaped` says
 * whether the one at `p` is.
 */
export function quoteCloseFrom(text: string, r: CRead, quote: string, p: number, next: number, escaped: boolean): Offset {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return text.length;
  if (p < next) return quoteCloseFrom(text, r, quote, p + 1, next, escaped);
  const c = logicalChar(text, r, p);
  if (escaped) return quoteCloseFrom(text, r, quote, p + 1, logicalNext(text, r, p), false);
  if (c === "\n" || c === quote) return p;
  return quoteCloseFrom(text, r, quote, p + 1, logicalNext(text, r, p), c === "\\");
}

/**
 * A rule: what a number does at its logical character `c`, `after` being the logical character after it: 2 when it
 * takes `c` and `after` with it (an exponent letter and its sign, or in C23, `digitSeparators`, a quote before a letter,
 * digit or underscore), 1 when it takes `c` alone (a letter, digit, underscore or dot), and 0 when it ends before `c`.
 */
export function numberStep(c: string, after: string, digitSeparators: boolean): number {
  //@ ensures \result === numberStep(c, after, digitSeparators)
  if ((c === "e" || c === "E" || c === "p" || c === "P") && (after === "+" || after === "-")) return 2;
  if (isWordChar(c) || c === ".") return 1;
  if (digitSeparators && c === "'" && isWordChar(after)) return 2;
  return 0;
}

/**
 * A rule: where a number read from `p` ends: past what numberStep takes at each of its logical characters. `skip` says
 * whether the logical character at `p` is one a pair already took.
 */
export function numberEndFrom(text: string, r: CRead, p: number, next: number, skip: boolean): Offset {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return text.length;
  if (p < next) return numberEndFrom(text, r, p + 1, next, skip);
  if (skip) return numberEndFrom(text, r, p + 1, logicalNext(text, r, p), false);
  const step = numberStep(logicalChar(text, r, p), logicalChar(text, r, logicalNext(text, r, p)), r.digitSeparators);
  if (step === 0) return p;
  return numberEndFrom(text, r, p + 1, logicalNext(text, r, p), step === 2);
}

/** Whether `c` may stand in a GNU raw string's delimiter, as `r`'s lexer reads it: printable ASCII but space, parentheses and a backslash, and for all but clang's lexer, but `$`, `@` and a backtick. */
export function isDelimiterChar(r: CRead, c: string): boolean {
  return c.length === 1 && c > " " && c <= "~" && c !== "(" && c !== ")" && c !== "\\" && (r.lexer === 2 || (c !== "$" && c !== "@" && c !== "`"));
}

/** A rule: where the delimiter of a raw string whose contents start at `start` ends, read from `p` in the text as written: at most 16 characters the lexer takes in a delimiter. */
export function delimiterEndFrom(text: string, r: CRead, start: number, p: number): Offset {
  //@ type start nat
  //@ type p nat
  // Note: the rule itself; its recursion is at most 16 deep, so the reading calls it as it stands.
  //@ ensures \result === delimiterEndFrom(text, r, start, p)
  //@ decreases text.length - p
  if (p >= text.length || p >= start + 16 || !isDelimiterChar(r, text.slice(p, p + 1))) return p;
  return delimiterEndFrom(text, r, start, p + 1);
}

/** A rule: the first index at or after `p` where `text` holds `needle`, or the text's length when none does. */
export function findFrom(text: string, needle: string, p: number): Offset {
  //@ type p nat
  //@ decreases text.length + 1 - p
  if (p + needle.length > text.length) return text.length;
  if (text.slice(p, p + needle.length) === needle) return p;
  return findFrom(text, needle, p + 1);
}

/**
 * A rule: where the opening quote of a GNU raw string's prefix that starts at `p` stands, read in logical characters
 * (`R"`, `uR"`, `UR"`, `LR"` or `u8R"`), or 0 when none starts there.
 */
export function rawQuoteAt(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  const p1 = logicalNext(text, r, p);
  const p2 = logicalNext(text, r, p1);
  const p3 = logicalNext(text, r, p2);
  const c0 = logicalChar(text, r, p);
  const c1 = logicalChar(text, r, p1);
  const c2 = logicalChar(text, r, p2);
  const c3 = logicalChar(text, r, p3);
  if (c0 === "u" && c1 === "8" && c2 === "R" && c3 === "\"") return p3;
  if ((c0 === "u" || c0 === "U" || c0 === "L") && c1 === "R" && c2 === "\"") return p2;
  if (c0 === "R" && c1 === "\"") return p1;
  return 0;
}

/**
 * A rule: whether a token that starts with the logical character `c` after what `prev` says of, its raw string's opening
 * quote (if any) at `quoteAt`, starts where gcc and clang may differ on whether an identifier goes on: a raw string in GNU
 * C, or a digit in C23.
 */
export function startStops(r: CRead, prev: Prev, c: string, quoteAt: number): boolean {
  //@ type quoteAt nat
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === startStops(r, prev, c, quoteAt)
  return ((r.rawStrings && quoteAt > 0) || (r.digitSeparators && isDigitChar(c))) && unsettledBefore(prev, c);
}

/** A rule: whether, in C23 (`digitSeparators`), a number starts at the logical character `c` after what `prev` says of, `c1` coming after it. */
export function separatedNumber(r: CRead, prev: Prev, c: string, c1: string): boolean {
  // Note: the rule itself, so a loop that calls it can read it.
  //@ ensures \result === separatedNumber(r, prev, c, c1)
  return r.digitSeparators && ((isDigitChar(c) && !wordBefore(prev)) || (c === "." && isDigitChar(c1)));
}

/**
 * A rule: whether the reading stops at `p`, `prev` saying what the logical characters before it end in. It stops where
 * whether a raw string (in GNU C) or a number (in C23, where a quote may separate its digits) starts or goes on turns on
 * a character gcc and clang may differ on, by version and dialect: from there on it records no comment and blanks
 * nothing, so the readings agree on no comment after it.
 */
export function stopsAt(text: string, r: CRead, p: number, prev: Prev): boolean {
  //@ type p nat
  const c = logicalChar(text, r, p);
  const p1 = logicalNext(text, r, p);
  if (startStops(r, prev, c, rawQuoteAt(text, r, p))) return true;
  if (!separatedNumber(r, prev, c, logicalChar(text, r, p1))) return false;
  const numberEndAt = numberEndFrom(text, r, p1, p1, false);
  return unsettledChars(logicalChar(text, r, numberEndAt), logicalChar(text, r, logicalNext(text, r, numberEndAt)));
}

/**
 * One token of a C reading: where the next token starts, which of its characters masking blanks (`from` to `to`),
 * whether they are a comment (blanked in the uncommented text too) and a line comment, and whether the next token
 * starts its logical line.
 */
export type CToken = { end: number; from: number; to: number; comment: boolean; lineComment: boolean; lineStart: boolean };

/**
 * A rule: which kind of token of `text` starts at `p` as `r` reads it, but a preprocessor line: 0 a newline, 1 a space,
 * tab, vertical tab or form feed, 2 a line comment, 3 a block comment, 4 a GNU raw string, 5 a string or character
 * literal, 6 a number, 7 any other one character, and 8 where the reading stops (stopsAt). `prev` says what the logical
 * characters before `p` end in (prevAfter).
 */
export function plainKind(text: string, r: CRead, p: number, prev: Prev): number {
  //@ type p nat
  const c = logicalChar(text, r, p);
  const c1 = logicalChar(text, r, logicalNext(text, r, p));
  if (c === "\n") return 0;
  if (c === " " || c === "\t" || c === "\v" || c === "\f") return 1;
  if (c === "/" && c1 === "/") return 2;
  if (c === "/" && c1 === "*") return 3;
  if (stopsAt(text, r, p, prev)) return 8;
  if (r.rawStrings && !wordBefore(prev) && rawQuoteAt(text, r, p) > 0) return 4;
  if (c === "\"" || c === "'") return 5;
  if ((isDigitChar(c) && !wordBefore(prev)) || (c === "." && isDigitChar(c1))) return 6;
  return 7;
}

/**
 * A rule: the token of `text` that starts at `p` as `r` reads it, but a preprocessor line, of the kind plainKind reads
 * there: `lineStart` says whether only white space and block comments come before it on its logical line, and `prev`
 * what the logical characters before it end in (prevAfter). Where the reading stops, the token runs to the end of the
 * text and blanks nothing.
 */
export function plainSpan(text: string, r: CRead, p: number, lineStart: boolean, prev: Prev): CToken {
  //@ type p nat
  const kind = plainKind(text, r, p, prev);
  const p1 = logicalNext(text, r, p);
  if (kind === 0) return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: true };
  if (kind === 1) return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: lineStart };
  if (kind === 2) {
    const lineEndAt = lineEndFrom(text, r, p, p);
    return { end: lineEndAt, from: p, to: lineEndAt, comment: true, lineComment: true, lineStart: false };
  }
  if (kind === 3) {
    const contents = logicalNext(text, r, p1);
    const blockEndAt = blockEndFrom(text, r, contents, contents, false);
    return { end: blockEndAt, from: p, to: blockEndAt, comment: true, lineComment: false, lineStart: lineStart };
  }
  if (kind === 8) return { end: text.length, from: p, to: p, comment: false, lineComment: false, lineStart: false };
  if (kind === 4) {
    const contentsStart = rawQuoteAt(text, r, p) + 1;
    const delimiterEnd = delimiterEndFrom(text, r, contentsStart, contentsStart);
    const valid = text.slice(delimiterEnd, delimiterEnd + 1) === "(";
    const close = valid ? ")" + text.slice(contentsStart, delimiterEnd) + "\"" : "\"";
    const closing = findFrom(text, close, valid ? delimiterEnd : contentsStart);
    const rawEnd = closing >= text.length ? text.length : closing + close.length;
    return { end: rawEnd + splicesFrom(text, r, rawEnd, 0), from: contentsStart, to: closing >= text.length ? text.length : rawEnd - 1, comment: false, lineComment: false, lineStart: false };
  }
  if (kind === 5) {
    const quote = logicalChar(text, r, p);
    const contentsEnd = quoteCloseFrom(text, r, quote, p1, p1, false);
    const quoted = contentsEnd < text.length && logicalChar(text, r, contentsEnd) === quote ? logicalNext(text, r, contentsEnd) : contentsEnd;
    return { end: quoted, from: p1, to: contentsEnd, comment: false, lineComment: false, lineStart: false };
  }
  if (kind === 6) {
    const numberEndAt = numberEndFrom(text, r, p1, p1, false);
    return { end: numberEndAt, from: p, to: p, comment: false, lineComment: false, lineStart: false };
  }
  return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: false };
}

/**
 * A rule: where a preprocessor line read from `p` ends: at the first logical newline that starts no token's middle, or
 * at the end of the text, or where the reading stops. `tokenEnd` is where the token `p` is in ends, `next` where the
 * logical character at or after `p` starts, and `prev` what the logical characters before `p` end in (prevAfter).
 */
export function directiveEndFrom(text: string, r: CRead, p: number, tokenEnd: number, next: number, prev: Prev): Offset {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return text.length;
  if (p < next) return directiveEndFrom(text, r, p + 1, tokenEnd, next, prev);
  const c = logicalChar(text, r, p);
  if (p < tokenEnd) return directiveEndFrom(text, r, p + 1, tokenEnd, logicalNext(text, r, p), prevAfter(prev, c));
  if (c === "\n" || stopsAt(text, r, p, prev)) return p;
  const t = plainSpan(text, r, p, false, prev);
  return directiveEndFrom(text, r, p + 1, t.end, logicalNext(text, r, p), prevAfter(prev, c));
}

/**
 * A rule: the token of `text` that starts at `p` as `r` reads it: a preprocessor line, opened by `#` or its digraph `%:`
 * first on its logical line, runs to the newline that ends it, and where the reading stops inside one, it runs to the end
 * of the text and blanks nothing; any other token is plainSpan's.
 */
export function cSpan(text: string, r: CRead, p: number, lineStart: boolean, prev: Prev): CToken {
  //@ type p nat
  const c = logicalChar(text, r, p);
  const p1 = logicalNext(text, r, p);
  if (lineStart && (c === "#" || (c === "%" && logicalChar(text, r, p1) === ":"))) {
    const name = c === "#" ? p1 : logicalNext(text, r, p1);
    const directiveEnd = directiveEndFrom(text, r, name, name, name, 0);
    const stopped = directiveEnd < text.length && logicalChar(text, r, directiveEnd) !== "\n";
    return { end: stopped ? text.length : directiveEnd, from: p, to: stopped ? p : directiveEnd, comment: false, lineComment: false, lineStart: false };
  }
  return plainSpan(text, r, p, lineStart, prev);
}

/**
 * A rule: where the line comments `r` reads from `p` on start. `tokenEnd` is where the token `p` is in ends, `next`
 * where the logical character at or after `p` starts, `lineStart` whether the next token starts its logical line, and
 * `prev` what the logical characters before `p` end in (prevAfter).
 */
export function commentsFrom(text: string, r: CRead, p: number, tokenEnd: number, next: number, lineStart: boolean, prev: Prev): Offset[] {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return [];
  if (p < next) return commentsFrom(text, r, p + 1, tokenEnd, next, lineStart, prev);
  const c = logicalChar(text, r, p);
  if (p < tokenEnd) return commentsFrom(text, r, p + 1, tokenEnd, logicalNext(text, r, p), lineStart, prevAfter(prev, c));
  const t = cSpan(text, r, p, lineStart, prev);
  const rest = commentsFrom(text, r, p + 1, t.end, logicalNext(text, r, p), t.lineStart, prevAfter(prev, c));
  return t.lineComment ? [p].concat(rest) : rest;
}

/**
 * A rule: `text` from `p` on with each character `r` blanks a space: in the code, every character of a comment, a
 * literal's contents or a preprocessor line; in the uncommented text (`commentsOnly`), a comment's. Newlines and
 * carriage returns stay. `from`, `to` and `comment` are those of the token `p` is in.
 */
export function maskFrom(text: string, r: CRead, commentsOnly: boolean, p: number, tokenEnd: number, next: number, lineStart: boolean, prev: Prev, from: number, to: number, comment: boolean): string {
  //@ type p nat
  //@ type next nat
  //@ decreases text.length - p
  if (p >= text.length) return "";
  const ch = text.slice(p, p + 1);
  const keep = ch === "\n" || ch === "\r";
  if (p < next) return ((!keep && p >= from && p < to && (comment || !commentsOnly)) ? " " : ch) + maskFrom(text, r, commentsOnly, p + 1, tokenEnd, next, lineStart, prev, from, to, comment);
  const c = logicalChar(text, r, p);
  if (p < tokenEnd) return ((!keep && p >= from && p < to && (comment || !commentsOnly)) ? " " : ch) + maskFrom(text, r, commentsOnly, p + 1, tokenEnd, logicalNext(text, r, p), lineStart, prevAfter(prev, c), from, to, comment);
  const t = cSpan(text, r, p, lineStart, prev);
  return ((!keep && p >= t.from && p < t.to && (t.comment || !commentsOnly)) ? " " : ch) + maskFrom(text, r, commentsOnly, p + 1, t.end, logicalNext(text, r, p), t.lineStart, prevAfter(prev, c), t.from, t.to, t.comment);
}

/** A rule: where the line comments `r` reads in `text` start. */
export function readComments(text: string, r: CRead): Offset[] {
  return commentsFrom(text, r, 0, 0, splicesFrom(text, r, 0, 0), true, 0);
}

/** A rule: `text` with each character `r` blanks in the code (or, with `commentsOnly`, in the uncommented text) a space. */
export function readMask(text: string, r: CRead, commentsOnly: boolean): string {
  return maskFrom(text, r, commentsOnly, 0, 0, splicesFrom(text, r, 0, 0), true, 0, 0, 0, false);
}

/** A rule: ISO C17 as `lexer` reads it: trigraphs, no raw strings, no digit separators. */
export function isoC17(lexer: number): CRead {
  return { trigraphs: true, rawStrings: false, digitSeparators: false, lexer: lexer };
}

/** A rule: GNU C17 as `lexer` reads it: raw strings, no trigraphs, no digit separators. */
export function gnuC17(lexer: number): CRead {
  return { trigraphs: false, rawStrings: true, digitSeparators: false, lexer: lexer };
}

/** A rule: ISO C23 as `lexer` reads it: digit separators, no trigraphs, no raw strings. */
export function isoC23(lexer: number): CRead {
  return { trigraphs: false, rawStrings: false, digitSeparators: true, lexer: lexer };
}

/** A rule: GNU C23 as `lexer` reads it: raw strings and digit separators, no trigraphs. */
export function gnuC23(lexer: number): CRead {
  return { trigraphs: false, rawStrings: true, digitSeparators: true, lexer: lexer };
}

// pdd_spot: a raw string's u prefix opens it as well.
//@ ensures \result === 0
export function spotURawPrefix(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("uR\"(\n// t )\"", gnu17).length;
}

// pdd_spot: a raw string's U prefix opens it as well.
//@ ensures \result === 0
export function spotUpperURawPrefix(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("UR\"(\n// t )\"", gnu17).length;
}

// pdd_spot: a raw string's L prefix opens it as well.
//@ ensures \result === 0
export function spotLRawPrefix(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("LR\"(\n// t )\"", gnu17).length;
}

// pdd_spot: an R that ends an identifier opens no raw string, so the string ends at its line and the slashes after it open a comment.
//@ ensures \result === 1
export function spotRawAfterIdentifier(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("xR\"(\n// t )\"", gnu17).length;
}

// pdd_spot: gcc and clang refuse a space in a raw string's delimiter, so the string ends at the next quote and a comment after it counts.
//@ ensures \result === 1
export function spotSpaceDelimiter(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("R\"a b(\n\"\n// t )a b\"", gnu17).length;
}

// pdd_spot: gcc refuses an at sign in a raw string's delimiter, so the string ends at the next quote and a comment after it counts.
//@ ensures \result === 1
export function spotAtDelimiterGcc(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("R\"@(\n\"\n// t )@\"", gnu17).length;
}

// pdd_spot: clang takes an at sign in a raw string's delimiter, so the same comment lies inside it.
//@ ensures \result === 0
export function spotAtDelimiterClang(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("R\"@(\n\"\n// t )@\"", gnu17).length;
}

// pdd_spot: gcc refuses a backtick in a raw string's delimiter, so the string ends at the next quote and a comment after it counts.
//@ ensures \result === 1
export function spotBacktickDelimiterGcc(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("R\"`(\n\"\n// t )`\"", gnu17).length;
}

// pdd_spot: clang takes a backtick in a raw string's delimiter, so the same comment lies inside it.
//@ ensures \result === 0
export function spotBacktickDelimiterClang(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("R\"`(\n\"\n// t )`\"", gnu17).length;
}

// pdd_spot: gcc splices a backslash that a tab, a vertical tab and a form feed part from its newline, so the two line comments are one.
//@ ensures \result === 1
export function spotTabVtFfSplice(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("// a \\\t\v\f\n// b", gnu17).length;
}

// pdd_spot: the standard splices only a bare backslash, so the same two line comments stay two.
//@ ensures \result === 2
export function spotTabVtFfBareOnly(): number {
  const gnu17: CRead = gnuC17(0);
  return readComments("// a \\\t\v\f\n// b", gnu17).length;
}

// pdd_spot: a # after code on its line opens no preprocessor line, so the slashes after it open a comment.
//@ ensures \result === 1
export function spotMidLineHashNotDirective(): number {
  const c23: CRead = isoC23(1);
  return readComments("x # // t", c23).length;
}

// pdd_spot: ISO C17 reads ??= as #, which opens a preprocessor line whose slashes are no comment.
//@ ensures \result === 0
export function spotTrigraphDirective(): number {
  const c17: CRead = isoC17(1);
  return readComments("??=define M // t", c17).length;
}

// pdd_spot: C23 reads no trigraphs, so ??= opens nothing and the slashes after it open a comment.
//@ ensures \result === 1
export function spotNoTrigraphDirective(): number {
  const c23: CRead = isoC23(1);
  return readComments("??=define M // t", c23).length;
}

// pdd_spot: a digit after a letter continues its identifier, so the quote after it opens a constant and the comment after that counts.
//@ ensures \result === 1
export function spotDigitAfterLetter(): number {
  const c23: CRead = isoC23(1);
  return readComments("a1'0' // t'", c23).length;
}

// pdd_spot: a dot and a digit open a number, so its C23 separator holds and the quote after it hides the slashes.
//@ ensures \result === 0
export function spotDotDigitNumber(): number {
  const c23: CRead = isoC23(1);
  return readComments(".1'0' // t'", c23).length;
}

// pdd_spot: an exponent's sign stays in its number, so its C23 separator holds and the quote after it hides the slashes.
//@ ensures \result === 0
export function spotExponentSign(): number {
  const c23: CRead = isoC23(1);
  return readComments("1e+0'1' // t'", c23).length;
}

// pdd_spot: a run of blanks that reaches the text's end counts only its own characters.
//@ ensures \result === 2
export function spotBlanksToTextEnd(): Offset {
  return blanksLength(" \t", 0);
}

// pdd_spot: a newline is a token of its own and no comment.
//@ ensures \result === false
export function spotNewlineToken(): boolean {
  const gnu17: CRead = gnuC17(1);
  const t = plainSpan("\nx", gnu17, 0, false, 0);
  return t.comment;
}

// pdd_spot: a line splice that ends the text still takes its two characters, and no more.
//@ ensures \result === 2
export function spotSpliceAtTextEnd(): Offset {
  const gnu17: CRead = gnuC17(1);
  return splicesFrom("a\\\n", gnu17, 1, 0);
}

// pdd_spot: a carriage return and line feed is one logical character, so the next one starts past both.
//@ ensures \result === 2
export function spotCrLfOneCharacter(): Offset {
  const gnu17: CRead = gnuC17(1);
  return logicalNext("\r\nx", gnu17, 0);
}

// pdd_spot: a backslash before a carriage return and line feed splices the lines, so the slashes on the next line are inside the comment.
//@ ensures \result === 1
export function spotCrLfSplice(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("// a\\\r\nb // c", gnu17).length;
}

// pdd_spot: a number ends before a quote even when a sign follows it, so the quote opens a string that hides the slashes.
//@ ensures \result === 0
export function spotNumberStopsAtQuote(): number {
  const c23: CRead = isoC23(1);
  return readComments("1\"+ // a\"", c23).length;
}

// pdd_spot: a tilde may stand in a raw string's delimiter, so the quote inside the string ends nothing and the slashes are no comment.
//@ ensures \result === 0
export function spotTildeDelimiter(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("R\"~(\n\"\n// t )~\"", gnu17).length;
}

// pdd_spot: GNU C reads a raw string, which runs past its newline, so the slashes inside it are no comment.
//@ ensures \result === 0
export function spotRawStringHidesComment(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("R\"x(\n// t )x\"", gnu17).length;
}

// pdd_spot: ISO C17 reads no raw strings, so the same slashes open a comment.
//@ ensures \result === 1
export function spotNoRawStringInIsoC(): number {
  const c17: CRead = isoC17(1);
  return readComments("R\"x(\n// t )x\"", c17).length;
}

// pdd_spot: a raw string's u8 prefix opens it as well.
//@ ensures \result === 0
export function spotPrefixedRawString(): number {
  const gnu23: CRead = gnuC23(2);
  return readComments("u8R\"(\n// t )\"", gnu23).length;
}

// pdd_spot: a line splice between a raw string's R and its quote still opens it.
//@ ensures \result === 0
export function spotSplicedRawPrefix(): number {
  const gnu17: CRead = gnuC17(0);
  return readComments("R\\\n\"x(\n// t )x\"", gnu17).length;
}

// pdd_spot: a raw string whose delimiter is longer than 16 characters runs to the next quote.
//@ ensures \result === 0
export function spotRefusedDelimiter(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("R\"0123456789abcdef0(\n// t\n\"", gnu17).length;
}

// pdd_spot: gcc refuses a dollar sign in a raw string's delimiter, so the string ends at the next quote and a comment after it counts.
//@ ensures \result === 1
export function spotDollarDelimiterGcc(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("R\"$(\n\"\n// t )$\"", gnu17).length;
}

// pdd_spot: clang takes a dollar sign in a raw string's delimiter, so the same comment lies inside it.
//@ ensures \result === 0
export function spotDollarDelimiterClang(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("R\"$(\n\"\n// t )$\"", gnu17).length;
}

// pdd_spot: a multi-character constant ends at its second quote, so the string after it hides the slashes.
//@ ensures \result === 0
export function spotMultiCharConstant(): number {
  const c23: CRead = isoC23(1);
  return readComments("'ab'\"' // x", c23).length;
}

// pdd_spot: C23 reads a quote between digits as a separator, so the quote after the number opens a constant that hides the slashes.
//@ ensures \result === 0
export function spotDigitSeparator(): number {
  const c23: CRead = isoC23(1);
  return readComments("1'0' // x'", c23).length;
}

// pdd_spot: C17 reads the same quote as opening a constant, so the slashes after it open a comment.
//@ ensures \result === 1
export function spotNoDigitSeparator(): number {
  const c17: CRead = isoC17(1);
  return readComments("1'0' // x'", c17).length;
}

// pdd_spot: GNU C17 reads no digit separator either, so the quote after a number opens a constant and the slashes after it open a comment.
//@ ensures \result === 1
export function spotGnu17NoDigitSeparator(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("1'0' // x'", gnu17).length;
}

// pdd_spot: ISO C17 reads ??/ as a backslash, which escapes the quote, so the string hides the slashes.
//@ ensures \result === 0
export function spotTrigraphEscape(): number {
  const c17: CRead = isoC17(0);
  return readComments("\"??/\" // x\"", c17).length;
}

// pdd_spot: ??/ before a newline splices the lines in ISO C17, so the two line comments are one.
//@ ensures \result === 1
export function spotTrigraphSplice(): number {
  const c17: CRead = isoC17(1);
  return readComments("// a ??/\n// b", c17).length;
}

// pdd_spot: gcc splices a backslash that a space parts from its newline, so the two line comments are one.
//@ ensures \result === 1
export function spotSpacedSplice(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("// a \\ \n// b", gnu17).length;
}

// pdd_spot: the standard splices only a bare backslash, so the same two line comments stay two.
//@ ensures \result === 2
export function spotBareSpliceOnly(): number {
  const gnu17: CRead = gnuC17(0);
  return readComments("// a \\ \n// b", gnu17).length;
}

// pdd_spot: clang takes a line feed and a carriage return after a backslash as one newline, so the two line comments are one.
//@ ensures \result === 1
export function spotLfCrSpliceClang(): number {
  const c23: CRead = isoC23(2);
  return readComments("// a \\\n\r// b", c23).length;
}

// pdd_spot: gcc ends the spliced line at the line feed, so the carriage return ends another line and the two comments stay two.
//@ ensures \result === 2
export function spotLfCrSpliceGcc(): number {
  const c23: CRead = isoC23(1);
  return readComments("// a \\\n\r// b", c23).length;
}

// pdd_spot: a preprocessor line opened by %: runs on past its splice, and its comments count for nothing.
//@ ensures \result === 0
export function spotDigraphDirective(): number {
  const c17: CRead = isoC17(1);
  return readComments("%:define M \\\n// t", c17).length;
}

// pdd_spot: a # after a block comment that opens its line still opens a preprocessor line.
//@ ensures \result === 0
export function spotBlockBeforeHash(): number {
  const c23: CRead = isoC23(1);
  return readComments("/* a */ # x // t", c23).length;
}

// pdd_spot: a lone carriage return ends a line, so a line comment after it is one of its own.
//@ ensures \result === 2
export function spotLoneCarriageReturn(): number {
  const c23: CRead = isoC23(1);
  return readComments("// a\r// b", c23).length;
}

// pdd_spot: the code blanks a string's contents, a comment and a preprocessor line, and keeps every newline.
//@ ensures \result === "\"  \"       \n        \nx"
export function spotMaskedCode(): string {
  const c23: CRead = isoC23(1);
  return readMask("\"ab\" // c d\n# define\nx", c23, false);
}

// pdd_spot: the uncommented text blanks only the comment.
//@ ensures \result === "\"ab\"       \n# define\nx"
export function spotMaskedComments(): string {
  const c23: CRead = isoC23(1);
  return readMask("\"ab\" // c d\n# define\nx", c23, true);
}

// pdd_spot: a $ before a raw string's R makes it an identifier's to gcc and clang, so the reading stops there, and the comment the raw string after it holds counts for nothing.
//@ ensures \result === 0
export function spotDollarBeforeRaw(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("$R\"\nR\"(\n// t\n)\"", gnu17).length;
}

// pdd_spot: a letter past ASCII before a raw string's R makes it an identifier's to gcc and clang, so the reading stops there.
//@ ensures \result === 0
export function spotNonAsciiBeforeRaw(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("\u00e9R\"\nR\"(\n// t\n)\"", gnu17).length;
}

// pdd_spot: a } may close a universal character name an identifier holds, so before a raw string's R the reading stops.
//@ ensures \result === 0
export function spotBraceBeforeRaw(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("}R\"\nR\"(\n// t\n)\"", gnu17).length;
}

// pdd_spot: clang keeps a universal character name an identifier can't hold out of it, so after one the reading stops rather than read a raw string's R as an identifier's.
//@ ensures \result === 0
export function spotUcnBeforeRaw(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("\\u00A9R\"(\n// t )\"", gnu17).length;
}

// pdd_spot: a backslash, u and two hexadecimal digits are no universal character name, so the R after them ends an identifier and opens no raw string.
//@ ensures \result === 1
export function spotPartUcnBeforeRaw(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("\\u00R\"(\n// t )\"", gnu17).length;
}

// pdd_spot: in C23 a number runs on through a letter past ASCII, so the reading stops where it reaches one, and the string after it holds the slashes.
//@ ensures \result === 0
export function spotNonAsciiInNumber(): number {
  const c23: CRead = isoC23(1);
  return readComments("1\u00e9'a \"' // t\"", c23).length;
}

// pdd_spot: in C23 gcc's number runs on through a $, so the reading stops where it reaches one.
//@ ensures \result === 0
export function spotDollarInNumber(): number {
  const c23: CRead = isoC23(1);
  return readComments("1$'a \"' // t\"", c23).length;
}

// pdd_spot: in C23 a number runs on through a universal character name, so the reading stops at its backslash.
//@ ensures \result === 0
export function spotUcnInNumber(): number {
  const c23: CRead = isoC23(1);
  return readComments("1\\u00e9'a \"' // t\"", c23).length;
}

// pdd_spot: in C23, after a universal character name clang keeps out of an identifier, a number starts, so the reading stops there.
//@ ensures \result === 0
export function spotUcnBeforeNumber(): number {
  const c23: CRead = isoC23(2);
  return readComments("\\u00A91'a \"' // t\"", c23).length;
}

// pdd_spot: before C23 a quote after a number opens a character constant whatever the number runs into, so the reading goes on and the comment after the constant counts.
//@ ensures \result === 1
export function spotNoStopInC17(): number {
  const c17: CRead = isoC17(1);
  return readComments("1\u00e9'a \"' // t\"", c17).length;
}

// pdd_spot: where the reading stops inside a preprocessor line, it blanks none of the line.
//@ ensures \result === "#d $R\"\nx"
export function spotStopInDirective(): string {
  const gnu17: CRead = gnuC17(1);
  return readMask("#d $R\"\nx", gnu17, false);
}

// pdd_spot: in C23 a number that starts with a dot runs on through a $ for gcc as well, so the reading stops at its dot.
//@ ensures \result === 0
export function spotDotNumberStops(): number {
  const c23: CRead = isoC23(1);
  return readComments(".1$'a \"' // t\"", c23).length;
}

// pdd_spot: a backslash, U and eight hexadecimal digits are a universal character name too, so after one the reading stops before a raw string's R.
//@ ensures \result === 0
export function spotLongUcnBeforeRaw(): number {
  const gnu17: CRead = gnuC17(2);
  return readComments("\\U0001F600R\"(\n// t )\"", gnu17).length;
}

// pdd_spot: in C23 a number runs on through a backslash and U, so the reading stops there.
//@ ensures \result === 0
export function spotLongUcnInNumber(): number {
  const c23: CRead = isoC23(1);
  return readComments("1\\U0001F600'a \"' // t\"", c23).length;
}

// pdd_spot: in C23 a number runs on through a named universal character name, a backslash and N, so the reading stops there.
//@ ensures \result === 0
export function spotNamedUcnInNumber(): number {
  const c23: CRead = isoC23(1);
  return readComments("1\\N{X}'a \"' // t\"", c23).length;
}

// pdd_spot: a backslash before a raw string's uR may open a universal character name, so the reading stops rather than read a raw string whose refused delimiter runs it to the next one's quote.
//@ ensures \result === 0
export function spotBackslashBeforeURaw(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("\\uR\"\nR\"(\n// t\n)\"", gnu17).length;
}

// pdd_spot: a backslash before a raw string's UR may open a universal character name too, so the reading stops there.
//@ ensures \result === 0
export function spotBackslashBeforeUpperURaw(): number {
  const gnu17: CRead = gnuC17(1);
  return readComments("\\UR\"\nR\"(\n// t\n)\"", gnu17).length;
}

// pdd_spot: a literal inside a preprocessor line the reading stops in is blanked no more than the line.
//@ ensures \result === "#d \"ab\" $R\"\nx"
export function spotStopInDirectiveLiteral(): string {
  const gnu17: CRead = gnuC17(1);
  return readMask("#d \"ab\" $R\"\nx", gnu17, false);
}

// pdd_spot: ISO C23 reads no raw strings either, so the string ends at its line and the slashes after it open a comment.
//@ ensures \result === 1
export function spotNoRawStringInIsoC23(): number {
  const c23: CRead = isoC23(1);
  return readComments("R\"(\n// t )\"", c23).length;
}

// pdd_spot: a raw string no close ends runs to the end of the text, and the token after it starts there.
//@ ensures \result === 6
export function spotUnclosedRawEnd(): number {
  const gnu17: CRead = gnuC17(1);
  const t = plainSpan("R\"x(ab", gnu17, 0, false, 0);
  return t.end;
}

// pdd_spot: where the reading stops, its token is no comment.
//@ ensures \result === false
export function spotStopToken(): boolean {
  const c23: CRead = isoC23(1);
  const t = plainSpan("$1", c23, 1, false, 2);
  return t.comment;
}


/** How many blanks run from `from`, as blanksLength counts them, counted in a loop. */
export function blanksRun(text: string, from: number): Offset {
  //@ type from nat
  //@ type p nat
  //@ type count nat
  //@ ensures \result === blanksLength(text, from)
  let p = from;
  let count = 0;
  let done = false;
  while (p < text.length && !done) {
    //@ invariant count + blanksLength(text, p) === blanksLength(text, from)
    //@ invariant done ==> blanksLength(text, p) === 0
    //@ decreases text.length - p + (done ? 0 : 1)
    const c = text.slice(p, p + 1);
    if (c === " " || c === "\t" || c === "\v" || c === "\f") {
      count = count + 1;
      p = p + 1;
    } else {
      done = true;
    }
  }
  return count;
}

/** How many characters the line splice at `p` takes, as spliceLength reads it, with its blanks counted in a loop. */
export function spliceAt(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  //@ ensures \result === spliceLength(text, r, p)
  return spliceWith(text, r, p, blanksRun(text, p + backslashLength(text, r, p)));
}

/** How many characters the line splices that run from `from` take, as splicesFrom counts them, counted in a loop. */
export function splicesRun(text: string, r: CRead, from: number): Offset {
  //@ type from nat
  //@ type p nat
  //@ type left nat
  //@ type count nat
  //@ ensures \result === splicesFrom(text, r, from, 0)
  let p = from;
  let left = 0;
  let count = 0;
  let done = false;
  while (p < text.length && !done) {
    //@ invariant count + splicesFrom(text, r, p, left) === splicesFrom(text, r, from, 0)
    //@ invariant done ==> splicesFrom(text, r, p, left) === 0
    //@ decreases text.length - p + (done ? 0 : 1)
    if (left > 0) {
      left = left - 1;
      count = count + 1;
      p = p + 1;
    } else {
      const n = spliceAt(text, r, p);
      if (n === 0) {
        done = true;
      } else {
        left = n - 1;
        count = count + 1;
        p = p + 1;
      }
    }
  }
  return count;
}

/** Where the logical character after the one at `p` starts, as logicalNext reads it, its splices counted in a loop. */
export function nextLogical(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  //@ ensures \result === logicalNext(text, r, p)
  const width = charLength(text, r, p);
  return p + width + splicesRun(text, r, p + width);
}

/** Where a block comment whose contents start at `contents` ends, as blockEndFrom reads it, scanned in a loop. */
export function blockEnd(text: string, r: CRead, contents: number): Offset {
  //@ type contents nat
  //@ type p nat
  //@ type next nat
  //@ type close nat
  //@ ensures \result === blockEndFrom(text, r, contents, contents, false)
  let p = contents;
  let next = contents;
  let star = false;
  let found = false;
  let close = 0;
  while (p < text.length && !found) {
    //@ invariant blockEndFrom(text, r, p, next, star) === blockEndFrom(text, r, contents, contents, false)
    //@ invariant found ==> blockEndFrom(text, r, p, next, star) === close
    //@ decreases text.length - p + (found ? 0 : 1)
    if (p < next) {
      p = p + 1;
    } else {
      const c = logicalChar(text, r, p);
      if (star && c === "/") {
        close = nextLogical(text, r, p);
        found = true;
      } else {
        next = nextLogical(text, r, p);
        star = c === "*";
        p = p + 1;
      }
    }
  }
  return found ? close : text.length;
}

/** Where the contents of a literal on `quote` that start at `contents` end, as quoteCloseFrom reads it, scanned in a loop. */
export function quoteClose(text: string, r: CRead, quote: string, contents: number): Offset {
  //@ type contents nat
  //@ type p nat
  //@ type next nat
  //@ ensures \result === quoteCloseFrom(text, r, quote, contents, contents, false)
  let p = contents;
  let next = contents;
  let escaped = false;
  let found = false;
  while (p < text.length && !found) {
    //@ invariant quoteCloseFrom(text, r, quote, p, next, escaped) === quoteCloseFrom(text, r, quote, contents, contents, false)
    //@ invariant found ==> quoteCloseFrom(text, r, quote, p, next, escaped) === p
    //@ decreases text.length - p + (found ? 0 : 1)
    if (p < next) {
      p = p + 1;
    } else {
      const c = logicalChar(text, r, p);
      if (escaped) {
        next = nextLogical(text, r, p);
        escaped = false;
        p = p + 1;
      } else if (c === "\n" || c === quote) {
        found = true;
      } else {
        next = nextLogical(text, r, p);
        escaped = c === "\\";
        p = p + 1;
      }
    }
  }
  return found ? p : text.length;
}

/** Where a number read from `from` ends, as numberEndFrom reads it, scanned in a loop. */
export function numberEnd(text: string, r: CRead, from: number): Offset {
  //@ type from nat
  //@ type p nat
  //@ type next nat
  //@ ensures \result === numberEndFrom(text, r, from, from, false)
  let p = from;
  let next = from;
  let skip = false;
  let found = false;
  while (p < text.length && !found) {
    //@ invariant numberEndFrom(text, r, p, next, skip) === numberEndFrom(text, r, from, from, false)
    //@ invariant found ==> numberEndFrom(text, r, p, next, skip) === p
    //@ decreases text.length - p + (found ? 0 : 1)
    if (p < next) {
      p = p + 1;
    } else if (skip) {
      next = nextLogical(text, r, p);
      skip = false;
      p = p + 1;
    } else {
      const after = nextLogical(text, r, p);
      const step = numberStep(logicalChar(text, r, p), logicalChar(text, r, after), r.digitSeparators);
      if (step === 0) {
        found = true;
      } else {
        next = after;
        skip = step === 2;
        p = p + 1;
      }
    }
  }
  return found ? p : text.length;
}

/** The first index at or after `from` where `text` holds `needle`, or the text's length, as findFrom reads it, found in a loop. */
export function findText(text: string, needle: string, from: number): Offset {
  //@ type from nat
  //@ type p nat
  //@ ensures \result === findFrom(text, needle, from)
  let p = from;
  let found = false;
  while (p + needle.length <= text.length && !found) {
    //@ invariant findFrom(text, needle, p) === findFrom(text, needle, from)
    //@ invariant found ==> findFrom(text, needle, p) === p
    //@ decreases text.length + 1 - p + (found ? 0 : 1)
    if (text.slice(p, p + needle.length) === needle) {
      found = true;
    } else {
      p = p + 1;
    }
  }
  return found ? p : text.length;
}

/** Where the logical line that holds `from` ends, as lineEndFrom reads it, scanned in a loop. */
export function lineEnd(text: string, r: CRead, from: number): Offset {
  //@ type from nat
  //@ type p nat
  //@ type next nat
  //@ ensures \result === lineEndFrom(text, r, from, from)
  let p = from;
  let next = from;
  let found = false;
  while (p < text.length && !found) {
    //@ invariant lineEndFrom(text, r, p, next) === lineEndFrom(text, r, from, from)
    //@ invariant found ==> (p < text.length && p >= next && logicalChar(text, r, p) === "\n")
    //@ decreases text.length - p + (found ? 0 : 1)
    if (p >= next && logicalChar(text, r, p) === "\n") {
      found = true;
    } else {
      if (p >= next) next = nextLogical(text, r, p);
      p = p + 1;
    }
  }
  return found ? p : text.length;
}

/** Where the opening quote of a GNU raw string's prefix that starts at `p` stands, as rawQuoteAt reads it, stepping with nextLogical. */
export function rawQuote(text: string, r: CRead, p: number): Offset {
  //@ type p nat
  //@ ensures \result === rawQuoteAt(text, r, p)
  const p1 = nextLogical(text, r, p);
  const p2 = nextLogical(text, r, p1);
  const p3 = nextLogical(text, r, p2);
  const c0 = logicalChar(text, r, p);
  const c1 = logicalChar(text, r, p1);
  const c2 = logicalChar(text, r, p2);
  const c3 = logicalChar(text, r, p3);
  if (c0 === "u" && c1 === "8" && c2 === "R" && c3 === "\"") return p3;
  if ((c0 === "u" || c0 === "U" || c0 === "L") && c1 === "R" && c2 === "\"") return p2;
  if (c0 === "R" && c1 === "\"") return p1;
  return 0;
}

/** Whether the reading stops at `p`, as stopsAt reads it, stepping with nextLogical. */
export function stopAt(text: string, r: CRead, p: number, prev: Prev): boolean {
  //@ type p nat
  //@ ensures \result === stopsAt(text, r, p, prev)
  const c = logicalChar(text, r, p);
  const p1 = nextLogical(text, r, p);
  if (startStops(r, prev, c, rawQuote(text, r, p))) return true;
  if (!separatedNumber(r, prev, c, logicalChar(text, r, p1))) return false;
  const numberEndAt = numberEnd(text, r, p1);
  return unsettledChars(logicalChar(text, r, numberEndAt), logicalChar(text, r, nextLogical(text, r, numberEndAt)));
}

/** Which kind of token starts at `p`, as plainKind reads it, stepping with nextLogical. */
export function kindAt(text: string, r: CRead, p: number, prev: Prev): number {
  //@ type p nat
  //@ ensures \result === plainKind(text, r, p, prev)
  const c = logicalChar(text, r, p);
  const c1 = logicalChar(text, r, nextLogical(text, r, p));
  if (c === "\n") return 0;
  if (c === " " || c === "\t" || c === "\v" || c === "\f") return 1;
  if (c === "/" && c1 === "/") return 2;
  if (c === "/" && c1 === "*") return 3;
  if (stopAt(text, r, p, prev)) return 8;
  if (r.rawStrings && !wordBefore(prev) && rawQuote(text, r, p) > 0) return 4;
  if (c === "\"" || c === "'") return 5;
  if ((isDigitChar(c) && !wordBefore(prev)) || (c === "." && isDigitChar(c1))) return 6;
  return 7;
}

/** The token of `text` that starts at `p` as plainSpan reads it, its scans run as loops. */
export function spanPlain(text: string, r: CRead, p: number, lineStart: boolean, prev: Prev): CToken {
  //@ type p nat
  //@ ensures \result === plainSpan(text, r, p, lineStart, prev)
  const kind = kindAt(text, r, p, prev);
  const p1 = nextLogical(text, r, p);
  if (kind === 0) return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: true };
  if (kind === 1) return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: lineStart };
  if (kind === 2) {
    const lineEndAt = lineEnd(text, r, p);
    return { end: lineEndAt, from: p, to: lineEndAt, comment: true, lineComment: true, lineStart: false };
  }
  if (kind === 3) {
    const contents = nextLogical(text, r, p1);
    const blockEndAt = blockEnd(text, r, contents);
    return { end: blockEndAt, from: p, to: blockEndAt, comment: true, lineComment: false, lineStart: lineStart };
  }
  if (kind === 8) return { end: text.length, from: p, to: p, comment: false, lineComment: false, lineStart: false };
  if (kind === 4) {
    const contentsStart = rawQuote(text, r, p) + 1;
    const delimiterEnd = delimiterEndFrom(text, r, contentsStart, contentsStart);
    const valid = text.slice(delimiterEnd, delimiterEnd + 1) === "(";
    const close = valid ? ")" + text.slice(contentsStart, delimiterEnd) + "\"" : "\"";
    const closing = findText(text, close, valid ? delimiterEnd : contentsStart);
    const rawEnd = closing >= text.length ? text.length : closing + close.length;
    return { end: rawEnd + splicesRun(text, r, rawEnd), from: contentsStart, to: closing >= text.length ? text.length : rawEnd - 1, comment: false, lineComment: false, lineStart: false };
  }
  if (kind === 5) {
    const quote = logicalChar(text, r, p);
    const contentsEnd = quoteClose(text, r, quote, p1);
    const quoted = contentsEnd < text.length && logicalChar(text, r, contentsEnd) === quote ? nextLogical(text, r, contentsEnd) : contentsEnd;
    return { end: quoted, from: p1, to: contentsEnd, comment: false, lineComment: false, lineStart: false };
  }
  if (kind === 6) {
    const numberEndAt = numberEnd(text, r, p1);
    return { end: numberEndAt, from: p, to: p, comment: false, lineComment: false, lineStart: false };
  }
  return { end: p1, from: p, to: p, comment: false, lineComment: false, lineStart: false };
}

/** Where a preprocessor line read from `name` ends, as directiveEndFrom reads it, scanned in a loop. */
export function directiveEnd(text: string, r: CRead, name: number): Offset {
  //@ type name nat
  //@ type p nat
  //@ type next nat
  //@ ensures \result === directiveEndFrom(text, r, name, name, name, 0)
  let p = name;
  let tokenEnd = name;
  let next = name;
  let prev: Prev = 0;
  let found = false;
  while (p < text.length && !found) {
    //@ invariant directiveEndFrom(text, r, p, tokenEnd, next, prev) === directiveEndFrom(text, r, name, name, name, 0)
    //@ invariant found ==> directiveEndFrom(text, r, p, tokenEnd, next, prev) === p
    //@ decreases text.length - p + (found ? 0 : 1)
    if (p < next) {
      p = p + 1;
    } else {
      const c = logicalChar(text, r, p);
      if (p < tokenEnd) {
        next = nextLogical(text, r, p);
        prev = prevAfter(prev, c);
        p = p + 1;
      } else if (c === "\n" || stopAt(text, r, p, prev)) {
        found = true;
      } else {
        const t = spanPlain(text, r, p, false, prev);
        tokenEnd = t.end;
        next = nextLogical(text, r, p);
        prev = prevAfter(prev, c);
        p = p + 1;
      }
    }
  }
  return found ? p : text.length;
}

/** The token of `text` that starts at `p` as cSpan reads it, its scans run as loops. */
export function spanAt(text: string, r: CRead, p: number, lineStart: boolean, prev: Prev): CToken {
  //@ type p nat
  //@ type name nat
  //@ ensures \result === cSpan(text, r, p, lineStart, prev)
  const c = logicalChar(text, r, p);
  const p1 = nextLogical(text, r, p);
  if (lineStart && (c === "#" || (c === "%" && logicalChar(text, r, p1) === ":"))) {
    let name = p1;
    if (c !== "#") name = nextLogical(text, r, p1);
    const directiveEndAt = directiveEnd(text, r, name);
    const stopped = directiveEndAt < text.length && logicalChar(text, r, directiveEndAt) !== "\n";
    return { end: stopped ? text.length : directiveEndAt, from: p, to: stopped ? p : directiveEndAt, comment: false, lineComment: false, lineStart: false };
  }
  return spanPlain(text, r, p, lineStart, prev);
}

/** One C reading of a text: where its line comments start and end, its code, and its uncommented text. */
export type CMasks = { starts: number[]; ends: number[]; code: string; uncommented: string };

/**
 * `text` as `r` reads it, in one loop that steps one UTF-16 code unit at a time: the line comments readComments reads,
 * and the code and uncommented text readMask reads.
 */
export function readCText(text: string, r: CRead): CMasks {
  //@ type p nat
  //@ type next nat
  // The reading records the line comments and blanks the characters its rules read
  //@ ensures \result.starts.length === readComments(text, r).length
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] === readComments(text, r)[i])
  //@ ensures \result.code === readMask(text, r, false)
  //@ ensures \result.uncommented === readMask(text, r, true)
  // The comments come in the order they start
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.starts.length ==> \result.starts[i] < \result.starts[j]))
  //@ ensures forall(i: nat, i < \result.starts.length ==> \result.starts[i] < text.length)
  // Each comment ends at the newline that ends its line
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(i: nat, i < \result.ends.length ==> \result.ends[i] === lineEndFrom(text, r, readComments(text, r)[i], readComments(text, r)[i]))
  const starts: number[] = [];
  const ends: number[] = [];
  // Each masked text grows a character at a time in parts, joined onto what came before every 4096 characters: neither a
  // string node nor an array element is held a character.
  let codeDone = "";
  let plainDone = "";
  let codeParts: string[] = [];
  let plainParts: string[] = [];
  let tokenEnd = 0 - 0;
  let next = splicesRun(text, r, 0);
  let lineStart = true;
  let prev: Prev = 0;
  let from = 0 - 0;
  let to = 0 - 0;
  let comment = false;
  let p = 0;
  while (p < text.length) {
    //@ invariant p <= text.length
    //@ invariant starts.length + commentsFrom(text, r, p, tokenEnd, next, lineStart, prev).length === readComments(text, r).length
    //@ invariant forall(i: nat, i < starts.length ==> starts[i] === readComments(text, r)[i])
    //@ invariant forall(i: nat, i < commentsFrom(text, r, p, tokenEnd, next, lineStart, prev).length ==> commentsFrom(text, r, p, tokenEnd, next, lineStart, prev)[i] === readComments(text, r)[starts.length + i])
    //@ invariant codeDone + codeParts.join("") + maskFrom(text, r, false, p, tokenEnd, next, lineStart, prev, from, to, comment) === readMask(text, r, false)
    //@ invariant plainDone + plainParts.join("") + maskFrom(text, r, true, p, tokenEnd, next, lineStart, prev, from, to, comment) === readMask(text, r, true)
    //@ invariant forall(i: nat, i < starts.length ==> starts[i] < p)
    //@ invariant ends.length === starts.length
    //@ invariant forall(i: nat, i < ends.length ==> ends[i] === lineEndFrom(text, r, readComments(text, r)[i], readComments(text, r)[i]))
    //@ invariant forall(i: nat, forall(j: nat, i < j && j < starts.length ==> starts[i] < starts[j]))
    //@ decreases text.length - p
    const ch = text.slice(p, p + 1);
    const keep = ch === "\n" || ch === "\r";
    if (p < next) {
      codeParts.push(!keep && p >= from && p < to ? " " : ch);
      plainParts.push(!keep && p >= from && p < to && comment ? " " : ch);
    } else {
      const c = logicalChar(text, r, p);
      const after = nextLogical(text, r, p);
      if (p >= tokenEnd) {
        const t = spanAt(text, r, p, lineStart, prev);
        if (t.lineComment) {
          starts.push(p);
          ends.push(t.end);
        }
        tokenEnd = t.end;
        from = t.from;
        to = t.to;
        comment = t.comment;
        lineStart = t.lineStart;
      }
      codeParts.push(!keep && p >= from && p < to ? " " : ch);
      plainParts.push(!keep && p >= from && p < to && comment ? " " : ch);
      next = after;
      prev = prevAfter(prev, c);
    }
    p = p + 1;
    if (codeParts.length === 4096) {
      codeDone = codeDone + codeParts.join("");
      plainDone = plainDone + plainParts.join("");
      codeParts = [];
      plainParts = [];
    }
  }
  return { starts: starts, ends: ends, code: codeDone + codeParts.join(""), uncommented: plainDone + plainParts.join("") };
}

/**
 * Two readings of `text` agreed: each UTF-16 code unit is a space where both masked texts `a` and `b` blank it to one,
 * and the text's own where either keeps it.
 */
export function agreeMask(text: string, a: string, b: string): string {
  //@ type k nat
  // Where both readings blank a character the agreed text blanks it, and elsewhere it keeps the text's own
  //@ ensures \result.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.slice(i, i + 1) === (a.slice(i, i + 1) === " " && b.slice(i, i + 1) === " " ? " " : text.slice(i, i + 1)))
  // The agreed text grows a character at a time in parts, joined onto what came before every 4096 characters.
  let done = "";
  let parts: string[] = [];
  let k = 0;
  while (k < text.length) {
    //@ invariant k <= text.length && (done + parts.join("")).length === k
    //@ invariant forall(i: nat, i < k ==> (done + parts.join("")).slice(i, i + 1) === (a.slice(i, i + 1) === " " && b.slice(i, i + 1) === " " ? " " : text.slice(i, i + 1)))
    //@ decreases text.length - k
    parts.push(a.slice(k, k + 1) === " " && b.slice(k, k + 1) === " " ? " " : text.slice(k, k + 1));
    k = k + 1;
    if (parts.length === 4096) {
      done = done + parts.join("");
      parts = [];
    }
  }
  return done + parts.join("");
}

/** Comments agreed so far: where each starts, and where it ends. */
export type CComments = { starts: number[]; ends: number[] };

/**
 * The comments of `starts` and `ends` that another reading also records, from the same slash (`rStarts`) to the same
 * newline (`rEnds`). Both start lists come in increasing order, and so does the result.
 */
export function agreeStarts(starts: number[], ends: number[], rStarts: number[], rEnds: number[]): CComments {
  //@ type i nat
  //@ type j nat
  //@ requires ends.length === starts.length && rEnds.length === rStarts.length
  //@ requires forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
  //@ requires forall(a: nat, forall(b: nat, a < b && b < rStarts.length ==> rStarts[a] < rStarts[b]))
  // A comment is kept exactly when the other reading records it from the same slash to the same newline, in the order the comments start
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> exists(a: nat, a < starts.length && starts[a] === \result.starts[k] && ends[a] === \result.ends[k]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> exists(b: nat, b < rStarts.length && rStarts[b] === \result.starts[k] && rEnds[b] === \result.ends[k]))
  //@ ensures forall(a: nat, a < starts.length ==> exists(b: nat, b < rStarts.length && rStarts[b] === starts[a] && rEnds[b] === ends[a]) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === starts[a] && \result.ends[k] === ends[a]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
  const keptStarts: number[] = [];
  const keptEnds: number[] = [];
  let i = 0;
  let j = 0;
  while (i < starts.length) {
    //@ invariant i <= starts.length && j <= rStarts.length && keptEnds.length === keptStarts.length
    //@ invariant i < starts.length ==> forall(m: nat, m < j ==> rStarts[m] < starts[i])
    //@ invariant forall(k: nat, k < keptStarts.length ==> exists(m: nat, m < i && starts[m] === keptStarts[k] && ends[m] === keptEnds[k]))
    //@ invariant forall(k: nat, k < keptStarts.length ==> exists(m: nat, m < rStarts.length && rStarts[m] === keptStarts[k] && rEnds[m] === keptEnds[k]))
    //@ invariant forall(m: nat, m < i ==> exists(n: nat, n < rStarts.length && rStarts[n] === starts[m] && rEnds[n] === ends[m]) ==> exists(k: nat, k < keptStarts.length && keptStarts[k] === starts[m] && keptEnds[k] === ends[m]))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < keptStarts.length ==> keptStarts[a] < keptStarts[b]))
    //@ invariant i < starts.length ==> forall(k: nat, k < keptStarts.length ==> keptStarts[k] < starts[i])
    //@ decreases starts.length - i + rStarts.length - j
    const start = starts[i]!;
    if (j < rStarts.length && rStarts[j]! < start) {
      j = j + 1;
    } else {
      if (j < rStarts.length && rStarts[j] === start && rEnds[j] === ends[i]) {
        keptStarts.push(start);
        keptEnds.push(ends[i]!);
      }
      i = i + 1;
    }
  }
  return { starts: keptStarts, ends: keptEnds };
}

/**
 * A rule: the reading numbered `n` of the twelve the trust gates agree: ISO C17, GNU C17, ISO C23 and GNU C23 in turn,
 * each read with the standard's lexer, gcc's and clang's.
 */
export function readingOf(n: number): CRead {
  //@ type n nat
  //@ ensures \result === readingOf(n)
  if (n < 3) return isoC17(n);
  if (n < 6) return gnuC17(n - 3);
  if (n < 9) return isoC23(n - 6);
  return gnuC23(n - 9);
}

/** A rule: whether readings 0 to `n` - 1 all blank character `i` of `text` (in the uncommented text, with `commentsOnly`). */
export function allBlank(text: string, commentsOnly: boolean, i: number, n: number): boolean {
  //@ type i nat
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  return allBlank(text, commentsOnly, i, n - 1) && readMask(text, readingOf(n - 1), commentsOnly).slice(i, i + 1) === " ";
}

/** The twelve readings of a C source agreed: its code, its uncommented text, and where each agreed line comment starts and ends. */
export type CAgreed = { code: string; uncommented: string; starts: number[]; ends: number[] };

/**
 * `text` read as the twelve readings, agreed one reading at a time: a character is blanked where every reading blanks
 * it, and a line comment counts where every reading records it from the same slash to the same newline.
 */
export function agreeReadings(text: string): CAgreed {
  //@ type n nat
  // A character is blanked exactly where every reading blanks it, and kept as the text's own elsewhere
  //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
  //@ ensures forall(i: nat, i < text.length ==> \result.code.slice(i, i + 1) === (allBlank(text, false, i, 12) ? " " : text.slice(i, i + 1)))
  //@ ensures forall(i: nat, i < text.length ==> \result.uncommented.slice(i, i + 1) === (allBlank(text, true, i, 12) ? " " : text.slice(i, i + 1)))
  // A line comment counts exactly when every reading records it from the same slash to the same newline
  //@ ensures \result.ends.length === \result.starts.length
  //@ ensures forall(k: nat, k < \result.starts.length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === \result.starts[k] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === \result.ends[k])))
  //@ ensures forall(a: nat, a < readComments(text, readingOf(0)).length ==> forall(q: nat, q < 12 ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === readComments(text, readingOf(0))[a] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a]))) ==> exists(k: nat, k < \result.starts.length && \result.starts[k] === readComments(text, readingOf(0))[a] && \result.ends[k] === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a])))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.starts.length ==> \result.starts[a] < \result.starts[b]))
  //@ ensures forall(k: nat, k < \result.starts.length ==> \result.starts[k] >= 0 && \result.starts[k] < text.length)
  const first = readCText(text, readingOf(0));
  let code = agreeMask(text, first.code, first.code);
  let uncommented = agreeMask(text, first.uncommented, first.uncommented);
  let starts = first.starts;
  let ends = first.ends;
  let n = 1;
  while (n < 12) {
    //@ invariant n >= 1 && n <= 12
    //@ invariant code.length === text.length && uncommented.length === text.length
    //@ invariant forall(i: nat, i < text.length ==> code.slice(i, i + 1) === (allBlank(text, false, i, n) ? " " : text.slice(i, i + 1)))
    //@ invariant forall(i: nat, i < text.length ==> uncommented.slice(i, i + 1) === (allBlank(text, true, i, n) ? " " : text.slice(i, i + 1)))
    //@ invariant ends.length === starts.length
    //@ invariant forall(k: nat, k < starts.length ==> forall(q: nat, q < n ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === starts[k] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === ends[k])))
    //@ invariant forall(a: nat, a < readComments(text, readingOf(0)).length ==> forall(q: nat, q < n ==> exists(b: nat, b < readComments(text, readingOf(q)).length && readComments(text, readingOf(q))[b] === readComments(text, readingOf(0))[a] && lineEndFrom(text, readingOf(q), readComments(text, readingOf(q))[b], readComments(text, readingOf(q))[b]) === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a]))) ==> exists(k: nat, k < starts.length && starts[k] === readComments(text, readingOf(0))[a] && ends[k] === lineEndFrom(text, readingOf(0), readComments(text, readingOf(0))[a], readComments(text, readingOf(0))[a])))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
    //@ invariant forall(k: nat, k < starts.length ==> starts[k] >= 0 && starts[k] < text.length)
    //@ decreases 12 - n
    const next = readCText(text, readingOf(n));
    code = agreeMask(text, code, next.code);
    uncommented = agreeMask(text, uncommented, next.uncommented);
    const kept = agreeStarts(starts, ends, next.starts, next.ends);
    starts = kept.starts;
    ends = kept.ends;
    n = n + 1;
  }
  return { code: code, uncommented: uncommented, starts: starts, ends: ends };
}

/** A rule: how many lines end in the first `n` characters of `text`: one at each carriage return, and at each line feed no carriage return comes before. */
export function lineBreaks(text: string, n: number): Offset {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  const c = text.slice(n - 1, n);
  return lineBreaks(text, n - 1) + (c === "\r" || (c === "\n" && (n < 2 || text.slice(n - 2, n - 1) !== "\r")) ? 1 : 0);
}

/** The 1-based line each of `starts` is on, where `\r\n`, a lone `\r` and `\n` each end a line, read in one pass over the text. */
export function commentLines(text: string, starts: number[]): number[] {
  //@ type k nat
  //@ type c nat
  //@ type line nat
  //@ requires forall(a: nat, forall(b: nat, a < b && b < starts.length ==> starts[a] < starts[b]))
  //@ requires forall(a: nat, a < starts.length ==> starts[a] >= 0 && starts[a] < text.length)
  // Each start's line is one more than the lines that end before it
  //@ ensures \result.length === starts.length
  //@ ensures forall(d: nat, d < starts.length ==> exists(j: nat, starts[d] === j && \result[d] === 1 + lineBreaks(text, j)))
  const lines: number[] = [];
  let line = 1;
  let c = 0;
  let k = 0;
  while (k < text.length) {
    //@ invariant k <= text.length && c <= starts.length && lines.length === c
    //@ invariant line === 1 + lineBreaks(text, k)
    //@ invariant c < starts.length ==> starts[c] >= k
    //@ invariant forall(d: nat, d < c ==> exists(j: nat, starts[d] === j && lines[d] === 1 + lineBreaks(text, j)))
    //@ decreases text.length - k
    if (c < starts.length && starts[c] === k) {
      lines.push(line);
      c = c + 1;
    }
    const ch = text.slice(k, k + 1);
    if (ch === "\r" || (ch === "\n" && (k < 1 || text.slice(k - 1, k) !== "\r"))) line = line + 1;
    k = k + 1;
  }
  return lines;
}

// pdd_spot: a comment after a carriage return and line feed and then a lone carriage return is on the third line.
//@ ensures \result === 3
export function spotCommentLineAfterCrLf(): number {
  const lines = commentLines("a\r\nb\r// c", [5]);
  return lines[0]!;
}

// pdd_spot: a comment a GNU raw string holds counts in no agreement, though ISO C reads one there.
//@ ensures \result === 0
export function spotAgreedRawStringHidesComment(): number {
  const agreed = agreeReadings("R\"(\n// t )\"");
  return agreed.starts.length;
}

// pdd_spot: a comment every reading records from the same slash to the same newline counts, where it starts.
//@ ensures \result === 2
export function spotAgreedComment(): number {
  const agreed = agreeReadings("x // t");
  return agreed.starts[0]!;
}

// pdd_spot: the agreed code blanks a string's contents, which every reading blanks.
//@ ensures \result === " "
export function spotAgreedCodeBlanksLiteral(): string {
  const agreed = agreeReadings("\"a\"");
  return agreed.code.slice(1, 2);
}

// pdd_spot: the agreed uncommented text keeps a string's contents, which no reading blanks there.
//@ ensures \result === "a"
export function spotAgreedUncommentedKeepsLiteral(): string {
  const agreed = agreeReadings("\"a\"");
  return agreed.uncommented.slice(1, 2);
}

// pdd_spot: the agreed comments start in order inside the text, so their lines are read as the trust gates read them, and a comment after a carriage return and line feed is on line 2.
//@ ensures \result === 2
export function spotAgreedCommentLine(): number {
  const agreed = agreeReadings("x\r\n// t");
  const lines = commentLines("x\r\n// t", agreed.starts);
  return lines[0]!;
}
