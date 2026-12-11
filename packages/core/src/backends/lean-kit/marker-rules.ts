/**
 * The rules of the Lean marker scan, as functions of plain values. `blankLean` blanks Lean's comments, strings and
 * character literals, and keeps every other character and every newline where it was, so the lines it gives are the
 * file's lines. The other rules read one blanked line: the watched words it uses, and whether it uses a local or scoped
 * instance or a set_option of a watched option. The last reads the file's own line, for a hidden character. markers.ts
 * splits the lines and reports what these find.
 */

/**
 * Where the scan is in Lean source: inside `depth` block comments, in a `mode` of {@link lexStep}'s, after a `word` of
 * code that tells how the next character reads, with the counts `count` and `seen` that some modes keep, inside the
 * `{…}` holes and braces that `stack` lists, innermost last (`h` for an interpolated string's hole, `b` for a brace in
 * one), and after the `name` code last read, its dotted parts, a name literal's backtick and a `»` included, kept past
 * spaces, line ends and comments, so `x.s!`, `` `s! `` and `«a».s!` are names, not the token `s!`.
 */
export type LexState = { depth: number; mode: number; word: number; count: number; seen: number; stack: string; name: string };

/** Whether `c` is a character of `\w`: an ASCII letter, a digit or `_`. */
//@ pure
function isWordCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordCharacter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** Whether `c` can be in a word: a character of `\w`, or `'`. */
//@ pure
function isNameCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isNameCharacter(c)
  return isWordCharacter(c) || c === "'";
}

/** Whether `c` is one ASCII digit. */
//@ pure
function isDigit(c: string): boolean {
  return c !== "" && "0123456789".indexOf(c) >= 0;
}

/** Whether `c` is one hexadecimal digit or `_`, what a number in base 16 is made of after its `0x`. */
//@ pure
function isBaseDigit(c: string): boolean {
  return c !== "" && "0123456789abcdefABCDEF_".indexOf(c) >= 0;
}

/** Whether `c` is half of a character outside the BMP, as Node reads such a character in two halves. */
//@ pure
function isHalf(c: string): boolean {
  return c > "\ud7ff" && c < "\ue000";
}

/** Whether `u`, one character, is one Lean reads as a letter in a name (`isLetterLike` in Lean's `Init/Meta/Defs.lean`). */
//@ pure
function isLetterLike(u: string): boolean {
  return (u >= "\u03b1" && u <= "\u03c9" && u !== "\u03bb") || (u >= "\u0391" && u <= "\u03a9" && u !== "\u03a0" && u !== "\u03a3") ||
    (u >= "\u03ca" && u <= "\u03fb") || (u >= "\u1f00" && u <= "\u1ffe") || (u >= "\u2100" && u <= "\u214f") ||
    (u >= "\u{1d49c}" && u <= "\u{1d59f}") || (u >= "\u00c0" && u <= "\u00ff" && u !== "\u00d7" && u !== "\u00f7") || (u >= "\u0100" && u <= "\u017f");
}

/** Whether `u`, one character, starts a Lean name: an ASCII letter, `_`, or a letter {@link isLetterLike} reads. */
//@ pure
function isNameStart(u: string): boolean {
  return (u !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_".indexOf(u) >= 0) || isLetterLike(u);
}

/** Whether `u`, one character, goes on a Lean name: what starts one, a digit, `'`, `!`, `?`, or a subscript letter or digit. */
//@ pure
function isNameRest(u: string): boolean {
  return isNameStart(u) || (u !== "" && "0123456789'!?".indexOf(u) >= 0) || (u >= "\u2080" && u <= "\u2089") || (u >= "\u2090" && u <= "\u209c") ||
    (u >= "\u1d62" && u <= "\u1d6a") || u === "\u2c7c";
}

/**
 * The word after `c`, whose next character is `next`, when `word` is a number's and `c` goes on with it, or 0 when the
 * number ends before `c`. Word 7 is a `0` before its base letter; 6, 8 and 9 the digits after `0x`, `0o` and `0b`; 2
 * the digits of a decimal, 3 the digits after its `.`, 4 its `e`, and 5 the exponent's sign and digits. It is looser
 * than Lean only in where `_` may stand among the digits, which Lean refuses, so a file it reads otherwise doesn't build.
 */
//@ pure
function numberWord(word: number, c: string, next: string): number {
  if (word === 7) return c === "x" || c === "X" ? 6 : c === "o" || c === "O" ? 8 : 9;
  if (word === 6) return isBaseDigit(c) ? 6 : 0;
  if (word === 8) return c !== "" && "01234567_".indexOf(c) >= 0 ? 8 : 0;
  if (word === 9) return c === "0" || c === "1" || c === "_" ? 9 : 0;
  if (word === 5) return isDigit(c) || c === "_" ? 5 : 0;
  if (word === 4) return isDigit(c) || c === "+" || c === "-" ? 5 : 0;
  if ((word === 2 || word === 3) && (c === "e" || c === "E") && (isDigit(next) || next === "+" || next === "-")) return 4;
  if (word === 3) return isDigit(c) || c === "_" ? 3 : 0;
  if (word === 2 && c === "." && next !== ".") return 3;
  if (word === 2) return isDigit(c) || c === "_" ? 2 : 0;
  return 0;
}

/**
 * Whether a string right after the token `name`, with only spaces, line ends or comments between, is an interpolated
 * string, whose `{…}` holds code: after `s!`, `f!` and `println!`, which every file but a `prelude` one loads with
 * `Init`, and which take an interpolated string in every syntax that has them. The pinned Lean's other interpolated
 * strings come after more than a token (`throwErrorAt`, `trace[…]`), from a module a file may not import (`m!` and
 * `throwError` come with `import Lean`), or after a token that also takes a plain string (the `dbg_trace` term takes
 * an interpolated string and the `dbg_trace` tactic a plain one), so only the syntax around them tells; the scan reads
 * those as plain strings and {@link braceCharacter} marks a brace in one.
 */
//@ pure
function interpolates(name: string): boolean {
  return name === "s!" || name === "f!" || name === "println!";
}

/**
 * The state after the code character `c`, whose next character is `next` ("" at the end), from `state`, in mode 0 and
 * outside comments. A word of 0 is the start of a token, 1 a name, 2 to 9 a number, 10 a name that ends with a `»`, 11
 * the first dot of `..`, 12 the digits of a field's index after a dot, as in `s.1`, and 13 a dot that starts no name;
 * `seen` of 1 says `c` is the second half of a character outside the BMP whose first half was read already. After a
 * name, a dot before a letter or `«` goes on the name, as Lean's lexer reads `Foo.r` and `«a».r`, so that `r` starts no
 * raw string. A number takes a dot first, as Lean's does (`0.` is a number), but a field's index after a dot is digits
 * only (`s.1.r`), and `..` is one token, after which `r"` starts a raw string. Anywhere else, Lean's grammar decides
 * what a dot before `r"` starts: a name where it takes one there (`.r`, `(x).r`, `s.1.r`, `?.r`), and a raw string
 * where it takes a string after a dot. The scan reads a name there, and {@link dotRaws} marks the dot, since it can't
 * tell. Nothing but a dot goes on a name after its `»`, so a prime there starts a character literal. A backtick before a letter or `«`
 * starts a name literal, so the `r` of `` `r"…" `` starts no raw string either.
 */
//@ pure
function codeStep(state: LexState, c: string, next: string): LexState {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === codeStep(state, c, next)
  const stack = state.stack;
  if (state.seen === 1) return { depth: state.depth, mode: 0, word: state.word, count: 0, seen: 0, stack: stack, name: state.name + c };
  if (c === "-" && next === "-") return { depth: state.depth, mode: 1, word: 0, count: 0, seen: 0, stack: stack, name: state.name };
  if (c === "\"") return { depth: state.depth, mode: interpolates(state.name) ? 14 : 2, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "{" && stack !== "") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: stack + "b", name: "" };
  if (c === "}" && stack.length > 0 && stack.slice(stack.length - 1) === "h") return { depth: state.depth, mode: 14, word: 0, count: 0, seen: 0, stack: stack.slice(0, stack.length - 1), name: "" };
  if (c === "}" && stack.length > 0) return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: stack.slice(0, stack.length - 1), name: "" };
  if (c === "\u00ab") return { depth: state.depth, mode: 5, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "'" && state.word === 1) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: 0, stack: stack, name: state.name + c };
  if (c === "`" && (isNameStart(next) || isHalf(next) || next === "\u00ab")) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: 0, stack: stack, name: c };
  if (c === "'" && next !== "'") return { depth: state.depth, mode: 6, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  const number = state.word >= 2 && state.word <= 9 ? numberWord(state.word, c, next) : 0;
  if (number > 0) return { depth: state.depth, mode: 0, word: number, count: 0, seen: 0, stack: stack, name: "" };
  if (isDigit(c) && (state.word === 12 || state.word === 13)) return { depth: state.depth, mode: 0, word: 12, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "." && next === ".") return { depth: state.depth, mode: 0, word: 11, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "." && state.word !== 11 && (isNameStart(next) || isHalf(next) || next === "\u00ab")) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: 0, stack: stack, name: state.word === 1 || state.word === 10 ? state.name + c : "" };
  if (c === "." && state.word !== 11) return { depth: state.depth, mode: 0, word: 13, count: 0, seen: 0, stack: stack, name: "" };
  const unit = isHalf(c) && isHalf(next) ? c + next : c;
  const seen = isHalf(c) && isHalf(next) ? 1 : 0;
  if (state.word === 1 && isNameRest(unit)) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: seen, stack: stack, name: state.name + c };
  if (c === "r" && (next === "\"" || next === "#")) return { depth: state.depth, mode: 10, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  if (isNameStart(unit)) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: seen, stack: stack, name: c };
  if (c === "0" && (next === "x" || next === "X" || next === "o" || next === "O" || next === "b" || next === "B")) return { depth: state.depth, mode: 0, word: 7, count: 0, seen: 0, stack: stack, name: "" };
  if (isDigit(c)) return { depth: state.depth, mode: 0, word: 2, count: 0, seen: 0, stack: stack, name: "" };
  if (c === " " || c === "\t" || c === "\n" || c === "\r") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: stack, name: state.name };
  return { depth: state.depth, mode: 0, word: 0, count: 0, seen: seen, stack: stack, name: "" };
}

/**
 * The state after the character `c`, whose next character is `next` ("" at the end), from `state`, as Lean's lexer at
 * the pinned toolchain reads them (`Lean/Parser/Basic.lean`). Mode 0 is code, or the inside of a block comment when
 * `depth` is above 0; 1 is a line comment; 2 a string; 3 the character after a backslash in a string; 4 the second
 * character of a block comment's `/-` or `-/`; 5 a name in `«` `»`; 6 to 9 and 13 a character literal: its character,
 * the character after its backslash, the hex digits of its `\x` or `\u` (`count` of them left), its closing `'`, and
 * the second half of a character outside the BMP; 10 to 12 a raw string: the `#`s after its `r` (`count` of them),
 * its text, and the `#`s after a `"` in it (`seen` of them); and 14 and 15 an interpolated string, as
 * `Lean/Parser/StrInterpolation.lean` reads one: its text, where `{` opens a hole of code that the matching `}` closes,
 * and the character after a backslash, which escapes `{` too.
 */
//@ pure
function lexStep(state: LexState, c: string, next: string): LexState {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === lexStep(state, c, next)
  if (state.mode === 15) return { depth: state.depth, mode: 14, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 14 && c === "{") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack + "h", name: "" };
  if (state.mode === 14) return { depth: state.depth, mode: c === "\\" ? 15 : c === "\"" ? 0 : 14, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 4) return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack, name: state.name };
  if (state.mode === 3) return { depth: state.depth, mode: 2, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 2) return { depth: state.depth, mode: c === "\\" ? 3 : c === "\"" ? 0 : 2, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 1) return { depth: state.depth, mode: c === "\n" ? 0 : 1, word: 0, count: 0, seen: 0, stack: state.stack, name: state.name };
  if (state.mode === 5) return { depth: state.depth, mode: c === "\u00bb" ? 0 : 5, word: c === "\u00bb" ? 10 : 0, count: 0, seen: 0, stack: state.stack, name: c === "\u00bb" ? c : "" };
  if (state.mode === 6) return { depth: state.depth, mode: c === "\\" ? 7 : isHalf(c) && isHalf(next) ? 13 : 9, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 7) return { depth: state.depth, mode: c === "x" || c === "u" ? 8 : 9, word: 0, count: c === "x" ? 2 : c === "u" ? 4 : 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 8) return { depth: state.depth, mode: state.count <= 1 ? 9 : 8, word: 0, count: state.count - 1, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 13) return { depth: state.depth, mode: 9, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 9 && c === "'") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 10 && c === "#") return { depth: state.depth, mode: 10, word: 0, count: state.count + 1, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 10 && c === "\"") return { depth: state.depth, mode: 11, word: 0, count: state.count, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 11) return { depth: state.depth, mode: c === "\"" ? (state.count === 0 ? 0 : 12) : 11, word: 0, count: state.count, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 12 && c === "#") return { depth: state.depth, mode: state.seen + 1 === state.count ? 0 : 12, word: 0, count: state.count, seen: state.seen + 1 === state.count ? 0 : state.seen + 1, stack: state.stack, name: "" };
  if (state.mode === 12) return { depth: state.depth, mode: c === "\"" ? 12 : 11, word: 0, count: state.count, seen: 0, stack: state.stack, name: "" };
  const code: LexState = state.mode === 0 ? state : { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (c === "/" && next === "-") return { depth: code.depth + 1, mode: 4, word: 0, count: 0, seen: 0, stack: state.stack, name: code.name };
  if (code.depth > 0 && c === "-" && next === "/") return { depth: code.depth - 1, mode: 4, word: 0, count: 0, seen: 0, stack: state.stack, name: code.name };
  if (code.depth > 0) return code;
  return codeStep(code, c, next);
}

/** The state before character `k` of `source`. */
//@ pure
export function lexStateAt(source: string, k: number): LexState {
  //@ type k nat
  //@ decreases k
  if (k === 0) return { depth: 0, mode: 0, word: 0, count: 0, seen: 0, stack: "", name: "" };
  return lexStep(lexStateAt(source, k - 1), source.slice(k - 1, k), source.slice(k, k + 1));
}

/**
 * What the scan reads in place of the character `c`, whose next character is `next`, in `state`: a newline for a
 * newline; `c` itself in code and in a raw string's `r#"`, where a string's quotes are code too; a name's `«` and `»`,
 * and a raw string's closing `"` and `#`s; and a space for every other character of a comment, a string, a character
 * literal, its quotes included, or a name in `«` `»`, whose text is the name's, not code.
 */
//@ pure
export function blankCharacter(state: LexState, c: string, next: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === blankCharacter(state, c, next)
  if (c === "\n") return "\n";
  if ((state.mode === 0 && state.depth === 0 && !(c === "/" && next === "-") && !(c === "-" && next === "-") && !(c === "'" && state.word !== 1 && next !== "'" && state.seen !== 1)) || state.mode === 10) return c;
  if (((state.mode === 2 || state.mode === 14) && c === "\"") || (state.mode === 5 && c === "\u00bb") || ((state.mode === 11 || state.mode === 12) && (c === "\"" || c === "#"))) return c;
  return " ";
}

/**
 * `source` with its comments, strings and character literals blanked, and every other character and every newline where
 * it was. The comments, strings and character literals are those {@link lexStep} reads as Lean's lexer does: `--` line
 * comments, nested `/-` `-/` block comments, `"` strings with backslash escapes, raw strings such as `r#"…"#`,
 * interpolated strings such as `s!"{f "x"}"` after a token {@link interpolates} names, whose holes are code, and
 * character literals such as `'"'`, which start only where a name doesn't go on (`x'` is a name), so the quote in one
 * never opens a string, a raw string's backslash never escapes its closing quote, and a string in a hole never closes
 * the string around it.
 */
export function blankLean(source: string): string {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)))
  let state: LexState = { depth: 0, mode: 0, word: 0, count: 0, seen: 0, stack: "", name: "" };
  let out = "";
  let i = 0;
  while (i < source.length) {
    //@ invariant i <= source.length
    //@ invariant out.length === i
    //@ invariant state === lexStateAt(source, i)
    //@ invariant forall(k: nat, k < i ==> out.slice(k, k + 1) === blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)))
    //@ decreases source.length - i
    const c = source.slice(i, i + 1);
    const next = source.slice(i + 1, i + 2);
    out = out + blankCharacter(state, c, next);
    state = lexStep(state, c, next);
    i = i + 1;
  }
  return out;
}

/**
 * What the brace scan reads in place of the character `c` in `state`: a newline for a newline, a `{` for a brace in a
 * plain string, which a syntax around the string may read as an interpolated string whose braces hold code, and a space
 * for every other character.
 */
//@ pure
export function braceCharacter(state: LexState, c: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === braceCharacter(state, c)
  if (c === "\n") return "\n";
  if (state.mode === 2 && c === "{") return "{";
  return " ";
}

/** `source` with a `{` for each brace in a plain string, as {@link lexStep} reads it, a newline for each newline, and a space for every other character. */
export function stringBraces(source: string): string {
  //@ type i nat
  // The Lean marker scan flags each line with a brace in a plain string, which a syntax around the string may read as an interpolated string whose braces hold code
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === braceCharacter(lexStateAt(source, k), source.slice(k, k + 1)))
  let state: LexState = { depth: 0, mode: 0, word: 0, count: 0, seen: 0, stack: "", name: "" };
  let out = "";
  let i = 0;
  while (i < source.length) {
    //@ invariant i <= source.length
    //@ invariant out.length === i
    //@ invariant state === lexStateAt(source, i)
    //@ invariant forall(k: nat, k < i ==> out.slice(k, k + 1) === braceCharacter(lexStateAt(source, k), source.slice(k, k + 1)))
    //@ decreases source.length - i
    const c = source.slice(i, i + 1);
    const next = source.slice(i + 1, i + 2);
    out = out + braceCharacter(state, c);
    state = lexStep(state, c, next);
    i = i + 1;
  }
  return out;
}

/** Where the run of word characters (letters, digits, `_` and `'`) that starts at `p` in `line` ends. */
//@ pure
export function nameEnd(line: string, p: number): number {
  //@ type p nat
  //@ decreases line.length - p
  if (p >= line.length || !isNameCharacter(line.slice(p, p + 1))) return p;
  return nameEnd(line, p + 1);
}

/** Whether a word starts at `p` in `line`: a letter or `_` there, after neither a word character nor `.` nor `«`. */
//@ pure
export function wordStartsAt(line: string, p: number): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === wordStartsAt(line, p)
  const c = line.slice(p, p + 1);
  const before = p === 0 ? "" : line.slice(p - 1, p);
  return c !== "" && isWordCharacter(c) && "0123456789".indexOf(c) < 0 && !isNameCharacter(before) && before !== "." && before !== "«";
}

/** The end of the word that starts at `p` in `line`, as {@link nameEnd} says. */
function wordEnd(line: string, p: number): number {
  //@ type p nat
  //@ type end nat
  //@ ensures \result === nameEnd(line, p)
  let end = p;
  let more = end < line.length && isNameCharacter(line.slice(end, end + 1));
  while (more) {
    //@ invariant end >= p
    //@ invariant nameEnd(line, end) === nameEnd(line, p)
    //@ invariant more <==> end < line.length && isNameCharacter(line.slice(end, end + 1))
    //@ decreases line.length - end
    end = end + 1;
    more = end < line.length && isNameCharacter(line.slice(end, end + 1));
  }
  return end;
}

/**
 * The names in `watched` that `line` uses as words, each once, in the order they first appear. A word is what
 * {@link wordStartsAt} and {@link nameEnd} read: ASCII letters, digits, `_` and `'`, starting with a letter or `_`, after
 * neither one of those nor `.` nor `«`. So `Foo.sorry` and `«sorry»` don't use `sorry`, and neither does `x_sorry`.
 */
export function watchedWords(line: string, watched: string[]): string[] {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures forall(j: nat, j < watched.length ==> (\result.includes(watched[j]) <==> exists(p: nat, p < line.length && wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === watched[j])))
  // Note: only watched words, each once, so markers.ts reports a word once on a line however often the line uses it.
  //@ ensures forall(j: nat, j < \result.length ==> watched.includes(\result[j]))
  //@ ensures forall(j: nat, j < \result.length ==> forall(m: nat, m < j ==> \result[m] !== \result[j]))
  let found: string[] = [];
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant forall(j: nat, j < watched.length ==> (found.includes(watched[j]) <==> exists(p: nat, p < i && wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === watched[j])))
    //@ invariant forall(j: nat, j < found.length ==> watched.includes(found[j]))
    //@ invariant forall(j: nat, j < found.length ==> forall(m: nat, m < j ==> found[m] !== found[j]))
    //@ decreases line.length - i
    if (wordStartsAt(line, i)) {
      const end = wordEnd(line, i);
      const word = line.slice(i, end);
      if (watched.includes(word) && !found.includes(word)) found = [...found, word];
    }
    i = i + 1;
  }
  return found;
}

/** Where the run of characters of `spaces` that starts at `p` in `line` ends. */
//@ pure
export function spaceEnd(line: string, p: number, spaces: string): number {
  //@ type p nat
  //@ decreases line.length - p
  if (p >= line.length || spaces.indexOf(line.slice(p, p + 1)) < 0) return p;
  return spaceEnd(line, p + 1, spaces);
}

/** The end of the run of characters of `spaces` that starts at `p` in `line`, as {@link spaceEnd} says. */
function spacesEnd(line: string, p: number, spaces: string): number {
  //@ type p nat
  //@ type end nat
  //@ ensures \result === spaceEnd(line, p, spaces)
  let end = p;
  while (end < line.length && spaces.indexOf(line.slice(end, end + 1)) >= 0) {
    //@ invariant end >= p
    //@ invariant spaceEnd(line, end, spaces) === spaceEnd(line, p, spaces)
    //@ decreases line.length - end
    end = end + 1;
  }
  return end;
}

/** Whether `keyword` starts at `p` in `line`, after a character that isn't one of `\w`, and spaces follow it. */
//@ pure
function keywordAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  return line.slice(p, p + keyword.length) === keyword && (p === 0 || !isWordCharacter(line.slice(p - 1, p))) && spaceEnd(line, p + keyword.length, spaces) > p + keyword.length;
}

/** Whether `keyword`, then spaces, then the word `instance` start at `p` in `line`. */
//@ pure
export function instanceAfterAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  const after = spaceEnd(line, p + keyword.length, spaces);
  return keywordAt(line, p, keyword, spaces) && line.slice(after, after + 8) === "instance" && !isWordCharacter(line.slice(after + 8, after + 9));
}

/** Whether `keyword`, then spaces, then the word `instance` start at `p` in `line`, as {@link instanceAfterAt} says. */
function instanceFollows(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === instanceAfterAt(line, p, keyword, spaces)
  if (line.slice(p, p + keyword.length) !== keyword || !(p === 0 || !isWordCharacter(line.slice(p - 1, p)))) return false;
  const after = spacesEnd(line, p + keyword.length, spaces);
  return after > p + keyword.length && line.slice(after, after + 8) === "instance" && !isWordCharacter(line.slice(after + 8, after + 9));
}

/**
 * Whether `line` uses a local or scoped instance: `local` or `scoped`, then spaces, then the word `instance`, all on
 * this one line, with `spaces` the characters that `\s` reads as spaces.
 */
export function usesLocalInstance(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && (instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && (instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)))
    //@ decreases line.length - i
    if (instanceFollows(line, i, "local", spaces) || instanceFollows(line, i, "scoped", spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * Whether a watched option starts at `p` in `line`: `debug.skipKernelTC`, `maxRecDepth`, `autoImplicit`, or any option
 * whose name starts with `pp.` or `linter.`. Each changes what Lean checks or how it shows a statement.
 */
//@ pure
function watchedOptionAt(line: string, p: number): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === watchedOptionAt(line, p)
  return line.slice(p, p + 18) === "debug.skipKernelTC" || line.slice(p, p + 11) === "maxRecDepth" || line.slice(p, p + 12) === "autoImplicit" || line.slice(p, p + 3) === "pp." || line.slice(p, p + 7) === "linter.";
}

/** Whether `set_option`, then spaces, then a watched option start at `p` in `line`. */
//@ pure
export function setOptionAt(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  return keywordAt(line, p, "set_option", spaces) && watchedOptionAt(line, spaceEnd(line, p + 10, spaces));
}

/** Whether `set_option`, then spaces, then a watched option start at `p` in `line`, as {@link setOptionAt} says. */
function setOptionFollows(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  //@ ensures \result === setOptionAt(line, p, spaces)
  if (line.slice(p, p + 10) !== "set_option" || !(p === 0 || !isWordCharacter(line.slice(p - 1, p)))) return false;
  const after = spacesEnd(line, p + 10, spaces);
  return after > p + 10 && watchedOptionAt(line, after);
}

/**
 * Whether `line` uses a set_option of a watched option: `set_option`, then spaces, then an option {@link watchedOptionAt}
 * names, all on this one line, with `spaces` the characters that `\s` reads as spaces.
 */
export function usesSetOption(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && setOptionAt(line, p, spaces))
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(p: nat, p < i && setOptionAt(line, p, spaces))
    //@ decreases line.length - i
    if (setOptionFollows(line, i, spaces)) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * What the dot scan reads in place of the character `c`, whose next two characters are `next` and `after`, in `state`:
 * a newline for a newline; a `.` for a dot in code right before `r"` or `r#` that {@link lexStep} reads as starting a
 * name without going on a name before it, where Lean's grammar, not its lexer, decides whether that `r` starts a name
 * or a raw string; and a space for every other character.
 */
//@ pure
export function dotRawCharacter(state: LexState, c: string, next: string, after: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === dotRawCharacter(state, c, next, after)
  if (c === "\n") return "\n";
  if (c !== "." || next !== "r" || (after !== "\"" && after !== "#")) return " ";
  const word = state.mode === 0 ? state.word : 0;
  const read = lexStep(state, c, next);
  if (read.mode === 0 && read.depth === 0 && read.word === 1 && word !== 1 && word !== 10) return ".";
  return " ";
}

/** `source` with a `.` for each dot {@link dotRawCharacter} marks, a newline for each newline, and a space for every other character. */
export function dotRaws(source: string): string {
  //@ type i nat
  // The Lean marker scan flags each line with a dot right before r and a quote that goes on no name, where Lean's grammar decides whether a raw string starts
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === dotRawCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2), source.slice(k + 2, k + 3)))
  let state: LexState = { depth: 0, mode: 0, word: 0, count: 0, seen: 0, stack: "", name: "" };
  let out = "";
  let i = 0;
  while (i < source.length) {
    //@ invariant i <= source.length
    //@ invariant out.length === i
    //@ invariant state === lexStateAt(source, i)
    //@ invariant forall(k: nat, k < i ==> out.slice(k, k + 1) === dotRawCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2), source.slice(k + 2, k + 3)))
    //@ decreases source.length - i
    const c = source.slice(i, i + 1);
    const next = source.slice(i + 1, i + 2);
    out = out + dotRawCharacter(state, c, next, source.slice(i + 2, i + 3));
    state = lexStep(state, c, next);
    i = i + 1;
  }
  return out;
}

/** Whether `line` holds a character of `hidden`, the characters that make a file read differently from how it renders. */
export function hasHiddenCharacter(line: string, hidden: string): boolean {
  //@ type i nat
  // The Lean marker scan reports each line that holds a hidden or non-ASCII whitespace character, in comments and strings too
  //@ ensures \result <==> exists(k: nat, k < line.length && hidden.indexOf(line.slice(k, k + 1)) >= 0)
  let found = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant found <==> exists(k: nat, k < i && hidden.indexOf(line.slice(k, k + 1)) >= 0)
    //@ decreases line.length - i
    if (hidden.indexOf(line.slice(i, i + 1)) >= 0) found = true;
    i = i + 1;
  }
  return found;
}

// The spot functions: exact answers, each proved and each run by marker-rules.test.ts. They sit here, beside the helpers
// the contracts above name: lsc 0.6.6 writes an imported function's contract into another module without those helpers,
// so a spot in the test file couldn't build.

// pdd_spot: a line comment is blanked to the end of its line, and the next line is kept.
//@ ensures \result === "x         \ny"
export function spotLineCommentBlanked(): string {
  return blankLean("x -- sorry\ny");
}

// pdd_spot: a block comment inside a block comment is blanked, up to the end of the outer one.
//@ ensures \result === "                     x"
export function spotNestedBlockBlanked(): string {
  return blankLean("/- a /- b -/ sorry -/x");
}

// pdd_spot: a string is blanked between its quotes.
//@ ensures \result === "s := \"     \""
export function spotStringBlanked(): string {
  return blankLean("s := \"sorry\"");
}

// pdd_spot: a string gap, a backslash and then a newline, keeps the newline, so the sorry after it stays on its own line.
//@ ensures \result === "\"  \n \"\nsorry"
export function spotStringGapKeepsLine(): string {
  return blankLean("\"a\\\nb\"\nsorry");
}

// pdd_spot: in /-/ the - opens the comment and the / after it doesn't close it.
//@ ensures \result === "         "
export function spotOpenThenSlashStaysOpen(): string {
  return blankLean("/-/ sorry");
}

// pdd_spot: a watched word the line uses is reported.
//@ ensures \result === true
export function spotWatchedWordUsed(): boolean {
  return watchedWords("axiom a : sorry = sorry", ["sorry", "admit", "axiom"]).includes("sorry");
}

// pdd_spot: a watched word the line doesn't use isn't reported.
//@ ensures \result === false
export function spotUnusedWordNotReported(): boolean {
  return watchedWords("axiom a : sorry = sorry", ["sorry", "admit", "axiom"]).includes("admit");
}

// pdd_spot: a name after a dot or a «, a longer name, and one with a prime aren't the watched word.
//@ ensures \result === false
export function spotLongerNamesNotReported(): boolean {
  return watchedWords("Foo.sorry «sorry» sorry' x_sorry sorry_x", ["sorry"]).includes("sorry");
}

// pdd_spot: local instance is reported.
//@ ensures \result === true
export function spotLocalInstance(): boolean {
  return usesLocalInstance("local instance : Inhabited Nat", " ");
}

// pdd_spot: scoped instance is reported after any run of spaces.
//@ ensures \result === true
export function spotScopedInstance(): boolean {
  return usesLocalInstance("scoped\t instance foo", " \t");
}

// pdd_spot: a longer word than instance isn't an instance.
//@ ensures \result === false
export function spotLocalInstancesIsNone(): boolean {
  return usesLocalInstance("local instances", " ");
}

// pdd_spot: local inside a longer word isn't local.
//@ ensures \result === false
export function spotNonlocalIsNone(): boolean {
  return usesLocalInstance("nonlocal instance", " ");
}

// pdd_spot: set_option maxRecDepth is reported.
//@ ensures \result === true
export function spotSetOptionMaxRecDepth(): boolean {
  return usesSetOption("set_option maxRecDepth 1000", " ");
}

// pdd_spot: a set_option that changes nothing checked isn't reported.
//@ ensures \result === false
export function spotSetOptionTraceIsNone(): boolean {
  return usesSetOption("set_option trace.Meta true", " ");
}

// pdd_spot: set_option needs a space before its option.
//@ ensures \result === false
export function spotSetOptionNoSpaceIsNone(): boolean {
  return usesSetOption("set_optionmaxRecDepth", " ");
}

// pdd_spot: a line with a hidden character is reported.
//@ ensures \result === true
export function spotHiddenCharacter(): boolean {
  return hasHiddenCharacter("a|b", "|");
}

// pdd_spot: a line with no hidden character isn't.
//@ ensures \result === false
export function spotNoHiddenCharacter(): boolean {
  return hasHiddenCharacter("ab", "|");
}

// pdd_spot: a single minus is code, not the start of a line comment.
//@ ensures \result === "a-b sorry"
export function spotMinusIsCode(): string {
  return blankLean("a-b sorry");
}

// pdd_spot: an empty string ends at its second quote, and the code after it is kept.
//@ ensures \result === "\"\" sorry"
export function spotEmptyStringThenCode(): string {
  return blankLean("\"\" sorry");
}

// pdd_spot: an escaped quote doesn't end a string, so the sorry after it is blanked with the string.
//@ ensures \result === "\"        \" x"
export function spotEscapedQuoteStaysInString(): string {
  return blankLean("\"a\\\"sorry\" x");
}

// pdd_spot: a character literal holding a quote is blanked whole, so no string starts in it and the sorry after it is kept.
//@ ensures \result === "c :=     sorry"
export function spotCharLiteralHoldsQuote(): string {
  return blankLean("c := '\"' sorry");
}

// pdd_spot: a raw string's backslash escapes nothing, so its second quote ends it and the sorry after it is kept.
//@ ensures \result === "r\" \" sorry"
export function spotRawStringBackslash(): string {
  return blankLean("r\"\\\" sorry");
}

// pdd_spot: a raw string with a # ends only at a quote and a #, and its text is blanked.
//@ ensures \result === "r#\" \" \"# sorry"
export function spotRawStringHashes(): string {
  return blankLean("r#\"a\"b\"# sorry");
}

// pdd_spot: a prime after a name goes on the name, so the quote after it opens a string.
//@ ensures \result === "x'\" \" sorry"
export function spotPrimeGoesOnName(): string {
  return blankLean("x'\"a\" sorry");
}

// pdd_spot: a character literal's closing quote is blanked, so the name right after it is a word of its own.
//@ ensures \result === "f     sorry"
export function spotEscapeLiteralThenName(): string {
  return blankLean("f '\\n'sorry");
}

// pdd_spot: a prime right after a number starts a character literal, as one after a name doesn't.
//@ ensures \result === "1    sorry"
export function spotNumberThenCharLiteral(): string {
  return blankLean("1'\"' sorry");
}

// pdd_spot: a quote inside a name in guillemets opens no string, and the name's text is blanked with it.
//@ ensures \result === "«   » sorry"
export function spotGuillemetNameHoldsQuote(): string {
  return blankLean("«a\"b» sorry");
}

// pdd_spot: a character literal's hex escape is blanked with it, up to its closing quote.
//@ ensures \result === "      sorry"
export function spotHexEscapeLiteral(): string {
  return blankLean("'\\x41'sorry");
}

// pdd_spot: an r after a name and a dot goes on the name, so the quote after it opens an ordinary string, escapes and all.
//@ ensures \result === "Foo.r\"  \" sorry"
export function spotQualifiedNameThenString(): string {
  return blankLean("Foo.r\"\\\"\" sorry");
}

// pdd_spot: a dot after a name in guillemets goes on the name too, so the quote after its r opens an ordinary string.
//@ ensures \result === "« ».r\"  \" sorry"
export function spotGuillemetQualifiedThenString(): string {
  return blankLean("«a».r\"\\\"\" sorry");
}

// pdd_spot: a backtick before a letter starts a name literal, so the quote after its r opens an ordinary string.
//@ ensures \result === "`r\"  \" sorry"
export function spotNameLiteralThenString(): string {
  return blankLean("`r\"\\\"\" sorry");
}

// pdd_spot: a dot before a letter after a bracket starts a name too, so the quote after its r opens an ordinary string.
//@ ensures \result === "(x).r\"  \" sorry"
export function spotDotNameThenString(): string {
  return blankLean("(x).r\"\\\"\" sorry");
}

// pdd_spot: a dot before r and a quote after a bracket, a field's index or a token such as ? is marked, since Lean's grammar decides what it starts.
//@ ensures \result === "     .       .     .     "
export function spotDotRawMarked(): string {
  return dotRaws("f (x).r\"\" s.1.r\"\" ?.r#\"\"#");
}

// pdd_spot: a dot before r and a quote right after a name, a name in guillemets or a number isn't marked, since Lean's lexer decides it.
//@ ensures \result === "                         "
export function spotDotRawAfterNameIsNone(): string {
  return dotRaws("Foo.r\"a\" x?.r\"b\" \u00aba\u00bb.r\"c\"");
}

// pdd_spot: a field's index after a dot is digits only, so the dot after it starts a name, and that r opens no raw string.
//@ ensures \result === "s.1.r\"  \" x"
export function spotFieldIndexThenName(): string {
  return blankLean("s.1.r\"\\\"\" x");
}

// pdd_spot: two dots are one token, after which r and a quote start a raw string, whose backslash escapes nothing.
//@ ensures \result === "..r#\" \"# x"
export function spotDotDotThenRawString(): string {
  return blankLean("..r#\"\\\"# x");
}

// pdd_spot: a string inside an interpolated string's hole is code's, so its quotes close nothing outside it and the code after the string is kept.
//@ ensures \result === "s!\" \"  \"}\" x"
export function spotInterpolatedHoleString(): string {
  return blankLean("s!\"{\"\\\"\"}\" x");
}

// pdd_spot: the strings after s! and println! are interpolated, and after dbg_trace, another name ending in ! or throwError they aren't.
//@ ensures \result === true
export function spotInterpolatingNames(): boolean {
  return interpolates("s!") && interpolates("println!") && !interpolates("dbg_trace") && !interpolates("panic!") && !interpolates("throwError");
}

// pdd_spot: an escaped brace in an interpolated string is its text and opens no hole.
//@ ensures \result === "s!\"  \" x"
export function spotEscapedBraceIsText(): string {
  return blankLean("s!\"\\{\" x");
}

// pdd_spot: a brace in a plain string is marked, since a syntax around the string may read braces there as code.
//@ ensures \result === "   {   "
export function spotPlainBraceMarked(): string {
  return stringBraces("f \"{\" x");
}

// pdd_spot: a brace that opens an interpolated string's hole is code's, so it gets no mark.
//@ ensures \result === "       "
export function spotInterpolatedBraceUnmarked(): string {
  return stringBraces("s!\"{x}\"");
}

// pdd_spot: a comment between s! and its string keeps the string interpolated, so a string in its hole hides no code.
//@ ensures \result === "s!  \n\" \"  \"}\"x"
export function spotCommentKeepsInterpolation(): string {
  return blankLean("s!--\n\"{\"\\\"\"}\"x");
}

// pdd_spot: a name literal such as `s! is a name, not the token s!, so the string after it is plain.
//@ ensures \result === "`s! \" \" x"
export function spotNameLiteralIsPlain(): string {
  return blankLean("`s! \"{\" x");
}

// pdd_spot: a name in guillemets with a dot and s! after it is one name, so the string after it is plain.
//@ ensures \result === "« ».s! \" \" x"
export function spotGuillemetQualifierIsPlain(): string {
  return blankLean("«a».s! \"{\" x");
}

// pdd_spot: a raw string's closing hashes end it, so the string right after it opens and closes as Lean reads it.
//@ ensures \result === "r#\" \"#\" \" sorry"
export function spotRawStringThenString(): string {
  return blankLean("r#\"\\\"#\"x\" sorry");
}

// pdd_spot: a raw string in an interpolated string's hole ends at its hashes, so the brace after it closes the hole.
//@ ensures \result === "s!\" r#\" \"#}\" x"
export function spotHoleRawStringClosesHole(): string {
  return blankLean("s!\"{r#\"\\\"#}\" x");
}

// pdd_spot: a watched word at the start of a line is reported.
//@ ensures \result === true
export function spotWordAtLineStart(): boolean {
  return watchedWords("sorry", ["sorry"]).includes("sorry");
}

// pdd_spot: a capital letter or a digit next to a watched word makes it another word.
//@ ensures \result === false
export function spotLetterOrDigitBesideIsNone(): boolean {
  return watchedWords("Xsorry 0sorry sorryX sorry0", ["sorry"]).includes("sorry");
}

// pdd_spot: a word never starts with a digit.
//@ ensures \result === false
export function spotDigitStartsNoWord(): boolean {
  return watchedWords("1sorry", ["1sorry"]).includes("1sorry");
}

// pdd_spot: local instance at the end of a line is reported.
//@ ensures \result === true
export function spotLocalInstanceAtLineEnd(): boolean {
  return usesLocalInstance("local instance", " ");
}

// pdd_spot: set_option debug.skipKernelTC is reported.
//@ ensures \result === true
export function spotSetOptionSkipKernelTC(): boolean {
  return usesSetOption("set_option debug.skipKernelTC true", " ");
}

// pdd_spot: set_option autoImplicit is reported.
//@ ensures \result === true
export function spotSetOptionAutoImplicit(): boolean {
  return usesSetOption("set_option autoImplicit false", " ");
}

// pdd_spot: a set_option of any pp. option is reported.
//@ ensures \result === true
export function spotSetOptionPp(): boolean {
  return usesSetOption("set_option pp.all true", " ");
}

// pdd_spot: a set_option of any linter. option is reported.
//@ ensures \result === true
export function spotSetOptionLinter(): boolean {
  return usesSetOption("set_option linter.unusedVariables false", " ");
}
