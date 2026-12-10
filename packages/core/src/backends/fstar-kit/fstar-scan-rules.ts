/*
 * Adapted from F* (https://github.com/FStarLang/FStar), src/parser/FStarC.Parser.Lexer.fst at the commits
 * `auditedFStarCommits` names: its rules, matchers and token choice, translated to TypeScript and changed to blank
 * comments and strings and to mark escapes instead of producing tokens.
 *
 * Copyright 2008-2025 Microsoft Research
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * LICENSE-FStar.txt, beside this file in pdd-kit's source, holds a copy of the License, and so does the trust gate
 * pdd-kit writes.
 */

/**
 * The F* source scan's rules: which text of an F* or Pulse file F* reads as code, and the escape hatches, solver
 * overrides, admitting options and hidden characters the scan marks in it. The lexer is a port of F*'s own lexer at
 * the pinned commits (FStarC.Parser.Lexer, which Pulse's grammar lexes fenced blocks and `#lang-` sections with too):
 * at each token it takes the longest match among F*'s rules, a tie going to the earlier rule, so every token ends where
 * F*'s ends. A comment or a string starts only where F* starts one: never inside a longer token (`.(*` is `.(` and `*`,
 * `\//` is `\/` and `/`, `'a''"'` is the name `'a''` and a string), and always after one (`#check'"'` is a pragma and
 * a character literal). The scan blanks every comment and string body and keeps every line feed, so each mark lands on
 * the line F* reports.
 */

import { lowercaseLetters, mathSymbols, modifierLetters, otherLetters, spaceSeparators, titlecaseLetters, uppercaseLetters } from "./fstar-unicode.ts";

/**
 * The F* commits whose lexer (src/parser/FStarC.Parser.Lexer.fst), Unicode tables (src/parser/FStarC.Parser.Unicode.fst)
 * and code point reading (src/basic/FStarC.String-ocaml.fst) this scan follows: the release pulse-c pins and the source
 * build pal-csharp pins. The three files are the same at both. fstar-scan-rules.test.ts fails when either pin moves
 * to a commit not named here: compare those files there, and port what changed.
 */
export const auditedFStarCommits: readonly string[] = ["362e792b3aa882f1766b95c7450e3fe63081163d", "b6b10e72d9cd42a56e5b09c25208de61119bf484"];

/** One mark: the line it is on, counted from 1, what it marks, and where on the line each occurrence starts. */
export interface ScanMark {
  line: number;
  marker: string;
  /** Where on the line, counted in UTF-16 units from 0, each token the mark is for starts: one entry for each occurrence; none for a mark about the line. */
  columns: number[];
}

/** A pragma that sets options, where its text starts in the source, and the value of the string F* reads after it, if any. */
interface Pragma {
  at: number;
  options: string | undefined;
}

/** A token F* reads as code: where it starts and ends, and whether it is a name, a capitalized name, a double-backtick name or something else. */
interface Token {
  start: number;
  end: number;
  rule: Rule;
}

/** The code point at `i` in `text`, a surrogate pair read as one, or -1 past the end. */
function codePointAt(text: string, i: number): number {
  return i >= 0 && i < text.length ? text.codePointAt(i)! : -1;
}

/** Where the code point at `i` in `text` ends. */
function nextAt(text: string, i: number): number {
  return codePointAt(text, i) > 0xffff ? i + 2 : i + 1;
}

/** A table of `fstar-unicode.ts` as a flat list of its ranges' bounds: `[lo0, hi0, lo1, hi1, …]`. */
function decode(ranges: string): number[] {
  return ranges.split(/[,-]/).map(hex => parseInt(hex, 16));
}

const lowercase = decode(lowercaseLetters);
const uppercase = decode(uppercaseLetters);
const titlecase = decode(titlecaseLetters);
const otherLetter = decode(otherLetters);
const modifierLetter = decode(modifierLetters);
const spaceSeparator = decode(spaceSeparators);
const mathSymbol = decode(mathSymbols);

/** Whether the code point `c` is in one of `table`'s ranges, found by binary search as F* finds it. */
function inCategory(c: number, table: number[]): boolean {
  let lo = 0;
  let hi = table.length / 2;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (c < table[2 * mid]!) hi = mid;
    else if (c > table[2 * mid + 1]!) lo = mid + 1;
    else return true;
  }
  return false;
}

function isDigit(c: number): boolean {
  return c >= 48 && c <= 57;
}

function isHex(c: number): boolean {
  return isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
}

function isLower(c: number): boolean {
  return c < 128 ? c >= 97 && c <= 122 : inCategory(c, lowercase);
}

function isIdentStart(c: number): boolean {
  return c === 95 || c === 39 || isLower(c);
}

function isConstructorStart(c: number): boolean {
  if (c < 0) return false;
  return c < 128 ? c >= 65 && c <= 90 : inCategory(c, uppercase) || inCategory(c, titlecase);
}

function isIdentChar(c: number): boolean {
  if (c < 0) return false;
  if (c < 128) return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || isDigit(c) || c === 39 || c === 95;
  return inCategory(c, lowercase) || inCategory(c, uppercase) || inCategory(c, otherLetter) || inCategory(c, modifierLetter);
}

function isAnyWhite(c: number): boolean {
  return c === 32 || c === 9 || c === 11 || c === 12 || c === 0xa0 || c === 0xfeff || (c >= 128 && inCategory(c, spaceSeparator));
}

function isNewlineChar(c: number): boolean {
  return c === 10 || c === 13 || c === 0x2028 || c === 0x2029;
}

function isOpChar(c: number): boolean {
  return c >= 0 && c < 128 && "!$%&*+-.<>=?^|~:@#\\/".includes(String.fromCharCode(c));
}

function isSymbolChar(c: number): boolean {
  return c >= 0 && c < 128 && "!~?|&=<>$@^+-*/%.:".includes(String.fromCharCode(c));
}

/** The fixed tokens F* tries first: splices, quotations, `seq![` and the pragmas. */
const earlyLiterals = ["%splice", "%splice_t", "`%", "`#", "`@", "seq![", "#show-options", "#set-options", "#reset-options", "#push-options", "#pop-options", "#restart-solver", "#print-effects-graph", "#check", "#eval"];
/** The pragmas whose string sets options. */
const optionPragmas = ["#set-options", "#reset-options", "#push-options"];
/** The keywords F* reads together with the operator characters after them, as in `let!`. */
const keywordOperators = ["match", "if", "let", "exists", "∃", "forall", "∀", "and", ";"];
/** F*'s ASCII operator tokens. */
const operatorTokens = ["~", "-", "/\\", "\\/", "<:", "$:", "<@", "(|", "|)", "#", "u#", "&", "()", "(", ")", ",", "~>", "->", "<--", "<-", "<==>", "==>", ".", "?.", "?", ".[|", ".[", ".(|", ".(", "$", "{:pattern", "{:well-founded", ":", "::", ":=", ";", "=", "%[", "returns$", "!{", "[@@@", "[@@", "[@", "[|", "{|", "[", "|>", "]", "|]", "|}", "{", "|", "}"];
/** F*'s mixfix operator tokens. */
const mixfixTokens = [".[]<-", ".()<-", ".(||)<-", ".[||]<-", ".[]", ".()", ".(||)", ".[||]"];

function matchLit(text: string, i: number, literal: string): number {
  return text.startsWith(literal, i) ? i + literal.length : -1;
}

function star(text: string, i: number, f: (c: number) => boolean): number {
  let j = i;
  while (f(codePointAt(text, j))) j = nextAt(text, j);
  return j;
}

function plus(text: string, i: number, f: (c: number) => boolean): number {
  return f(codePointAt(text, i)) ? star(text, nextAt(text, i), f) : -1;
}

function matchNewline(text: string, i: number): number {
  const c = codePointAt(text, i);
  if (c === 13 && text.charCodeAt(i + 1) === 10) return i + 2;
  return isNewlineChar(c) ? nextAt(text, i) : -1;
}

function matchIdent(text: string, i: number): number {
  return isIdentStart(codePointAt(text, i)) ? star(text, nextAt(text, i), isIdentChar) : -1;
}

function matchConstructor(text: string, i: number): number {
  return isConstructorStart(codePointAt(text, i)) ? star(text, nextAt(text, i), isIdentChar) : -1;
}

/** Where the escape at `i` ends: `\` and one of `\"'bfntrv0`, `\x` and two hex digits, or `\u` and four; -1 for none. */
function matchEscape(text: string, i: number): number {
  if (text.charAt(i) !== "\\") return -1;
  const c = text.charAt(i + 1);
  const hex = (k: number) => isHex(text.charCodeAt(i + k));
  if (c !== "" && "\\\"'bfntrv0".includes(c)) return i + 2;
  if (c === "x" && hex(2) && hex(3)) return i + 4;
  if (c === "u" && hex(2) && hex(3) && hex(4) && hex(5)) return i + 6;
  return -1;
}

/** The code point the escape or character at `i` stands for. */
function unescape(text: string, i: number): number {
  if (text.charAt(i) !== "\\") return codePointAt(text, i);
  const c = text.charAt(i + 1);
  const simple: Record<string, number> = { "0": 0, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13 };
  if (c in simple) return simple[c]!;
  if (c === "u") return parseInt(text.slice(i + 2, i + 6), 16);
  if (c === "x") return parseInt(text.slice(i + 2, i + 4), 16);
  return codePointAt(text, i + 1);
}

function matchChar(text: string, i: number): number {
  const c = codePointAt(text, i);
  if (c < 0) return -1;
  return c !== 92 ? nextAt(text, i) : matchEscape(text, i);
}

function matchCharLit(text: string, i: number, withB: boolean): number {
  if (text.charAt(i) !== "'") return -1;
  const j = matchChar(text, i + 1);
  if (j < 0 || text.charAt(j) !== "'") return -1;
  if (withB) return text.charAt(j + 1) === "B" ? j + 2 : -1;
  return j + 1;
}

function matchInteger(text: string, i: number): number {
  return plus(text, i, isDigit);
}

function matchXInteger(text: string, i: number): number {
  if (text.charAt(i) !== "0") return -1;
  const c = text.charAt(i + 1);
  if (c === "x" || c === "X") return plus(text, i + 2, isHex);
  if (c === "o" || c === "O") return plus(text, i + 2, d => d >= 48 && d <= 55);
  if (c === "b" || c === "B") return plus(text, i + 2, d => d === 48 || d === 49);
  return -1;
}

function anyIntegerEnds(text: string, i: number): number[] {
  return [matchInteger(text, i), matchXInteger(text, i)].filter(e => e >= 0);
}

function matchIntSuffix(text: string, i: number, suffix: string): number {
  return Math.max(-1, ...anyIntegerEnds(text, i).map(e => matchLit(text, e, suffix)));
}

function matchIntUSuffix(text: string, i: number, suffix: string): number {
  return Math.max(-1, ...anyIntegerEnds(text, i).map(e => (text.charAt(e) === "u" || text.charAt(e) === "U" ? matchLit(text, e + 1, suffix) : -1)));
}

function matchFloatp(text: string, i: number): number {
  const j = matchInteger(text, i);
  return j < 0 || text.charAt(j) !== "." ? -1 : star(text, j + 1, isDigit);
}

function skipSign(text: string, k: number): number {
  return text.charAt(k) === "+" || text.charAt(k) === "-" ? k + 1 : k;
}

function isE(c: string): boolean {
  return c === "e" || c === "E";
}

function matchFloate(text: string, i: number): number {
  const j = matchInteger(text, i);
  if (j < 0) return -1;
  const exponent = (k: number) => (isE(text.charAt(k)) ? matchInteger(text, skipSign(text, k + 1)) : -1);
  const withDot = text.charAt(j) === "." ? exponent(star(text, j + 1, isDigit)) : -1;
  return Math.max(exponent(j), withDot);
}

function matchReal(text: string, i: number): number {
  const j = matchFloatp(text, i);
  return j >= 0 && text.charAt(j) === "R" ? j + 1 : -1;
}

/** A number with identifier characters after it, which F* rejects. */
function matchBadNumber(text: string, i: number): number {
  const xi = matchXInteger(text, i);
  const xieee = xi >= 0 ? matchLit(text, xi, "LF") : -1;
  const j = matchInteger(text, i);
  const floatpMin = j >= 0 && text.charAt(j) === "." ? j + 1 : -1;
  const exponentMin = (k: number) => {
    if (!isE(text.charAt(k))) return -1;
    const d = skipSign(text, k + 1);
    return isDigit(text.charCodeAt(d)) ? d + 1 : -1;
  };
  const floateMin = j < 0 ? -1 : floatpMin < 0 ? exponentMin(j) : Math.max(exponentMin(j), exponentMin(star(text, floatpMin, isDigit)));
  const ends = [j, xi, matchFloatp(text, i), matchFloate(text, i), xieee, floatpMin, floateMin];
  return Math.max(-1, ...ends.map(e => (e < 0 ? -1 : plus(text, e, isIdentChar))));
}

/** Where the double-backtick identifier at `i` ends: two backticks, one or more characters other than a line end, a backtick only before such a character, and two backticks. */
function matchBacktickIdent(text: string, i: number): number {
  if (text.charAt(i) !== "`" || text.charAt(i + 1) !== "`") return -1;
  const ok = (c: number) => c >= 0 && c !== 96 && !isNewlineChar(c);
  let j = i + 2;
  let n = 0;
  for (;;) {
    const c = codePointAt(text, j);
    if (ok(c)) j = nextAt(text, j);
    else if (c === 96 && ok(codePointAt(text, j + 1))) j = nextAt(text, j + 1);
    else return n > 0 && c === 96 && text.charAt(j + 1) === "`" ? j + 2 : -1;
    n++;
  }
}

/** Where `[i, e)` stops: at its first `//`, which starts a line comment even inside an operator. */
function noComment(text: string, i: number, e: number): number {
  for (let j = i; j + 1 < e; j++) if (text.charAt(j) === "/" && text.charAt(j + 1) === "/") return j;
  return e;
}

type Rule = "any" | "code" | "ident" | "name" | "backtick" | "white" | "early" | "block" | "lang" | "keywordOperator" | "comment" | "inFStar" | "lineComment" | "string" | "greater" | "operator";

/** F*'s choice of token at `i`: the longest match among its rules, a tie going to the earlier rule, and where it ends. */
function select(text: string, i: number): { rule: Rule; end: number } {
  const c = codePointAt(text, i);
  if (c === 32 || c === 9 || c === 11 || c === 12) return { rule: "white", end: plus(text, i, isAnyWhite) };
  if (c === 10 || c === 13) return { rule: "white", end: matchNewline(text, i) };
  let rule: Rule = "any";
  let end = -1;
  const attempt = (r: Rule, e: number) => {
    if (e > i && e > end) {
      rule = r;
      end = e;
    }
  };
  for (const literal of earlyLiterals) attempt("early", matchLit(text, i, literal));
  if (c === 96) {
    const e = matchLit(text, i, "```");
    if (e >= 0) attempt("block", matchIdent(text, e));
  }
  if (c === 35) {
    const e = matchLit(text, i, "#lang-");
    if (e >= 0) attempt("lang", matchIdent(text, e));
  }
  if (c === 95) for (const literal of ["__SOURCE_FILE__", "__LINE__", "__FILELINE__"]) attempt("code", matchLit(text, i, literal));
  if (c >= 128) {
    attempt("white", plus(text, i, isAnyWhite));
    attempt("white", matchNewline(text, i));
  }
  if (c === 39) {
    attempt("code", matchCharLit(text, i, false));
    attempt("code", matchCharLit(text, i, true));
  }
  attempt("code", c === 96 ? i + 1 : -1);
  for (const literal of keywordOperators) {
    const e = matchLit(text, i, literal);
    if (e >= 0) attempt("keywordOperator", plus(text, e, isOpChar));
  }
  if (c === 59) attempt("code", matchLit(text, i, ";;"));
  attempt("ident", matchIdent(text, i));
  attempt("name", matchConstructor(text, i));
  if (isDigit(c)) {
    attempt("code", Math.max(-1, ...anyIntegerEnds(text, i)));
    attempt("code", Math.max(matchIntUSuffix(text, i, "y"), matchIntSuffix(text, i, "z")));
    attempt("code", matchIntSuffix(text, i, "y"));
    for (const suffix of ["s", "l", "L"]) {
      attempt("code", matchIntUSuffix(text, i, suffix));
      attempt("code", matchIntSuffix(text, i, suffix));
    }
    attempt("code", matchIntSuffix(text, i, "sz"));
    attempt("code", matchReal(text, i));
    attempt("code", matchBadNumber(text, i));
  }
  if (c === 40) attempt("comment", matchLit(text, i, "(*"));
  if (c === 47) {
    attempt("inFStar", matchLit(text, i, "// IN F*:"));
    attempt("lineComment", matchLit(text, i, "//"));
  }
  attempt("string", c === 34 ? i + 1 : -1);
  if (c === 96) attempt("backtick", matchBacktickIdent(text, i));
  if (c === 60) attempt("code", matchLit(text, i, "<|"));
  if (c === 124) attempt("code", matchLit(text, i, "|>"));
  if (c === 46) attempt("code", matchLit(text, i, ".."));
  for (const literal of operatorTokens) attempt("code", matchLit(text, i, literal));
  if (isOpChar(c)) {
    const after = (e: number) => (e < 0 ? -1 : star(text, e, isSymbolChar));
    const oneOf = (chars: string) => (chars.includes(String.fromCharCode(c)) ? i + 1 : -1);
    attempt("code", c === 60 ? i + 1 : -1);
    attempt("greater", c === 62 ? star(text, i + 1, isSymbolChar) : -1);
    attempt("operator", after(matchLit(text, i, "**")));
    attempt("operator", after(matchLit(text, i, "|->")));
    for (const chars of ["!~?", "|", "&", "=<", "$", "@^", "+-", "*/%"]) attempt("operator", after(oneOf(chars)));
  }
  if (c >= 128) attempt("code", inCategory(c, mathSymbol) ? nextAt(text, i) : -1);
  for (const literal of mixfixTokens) attempt("code", matchLit(text, i, literal));
  return { rule, end };
}

/** Where the comment whose body starts at `i` ends: comments nest, and one F* never closes ends with the text. */
function commentEnd(text: string, i: number): number {
  let depth = 1;
  let j = i;
  while (j < text.length) {
    if (text.startsWith("(*", j)) {
      depth++;
      j += 2;
    } else if (matchNewline(text, j) >= 0) j = matchNewline(text, j);
    else if (text.startsWith("*)", j)) {
      depth--;
      j += 2;
      if (depth === 0) return j;
    } else j = nextAt(text, j);
  }
  return j;
}

/** The string whose body starts at `i`: where its body ends, whether a quote closes it, and its value with the escapes read. */
function stringLiteral(text: string, i: number): { body: number; closed: boolean; value: string } {
  let value = "";
  let j = i;
  for (;;) {
    const c = codePointAt(text, j);
    if (c < 0) return { body: j, closed: false, value };
    if (c === 34) return { body: j, closed: true, value };
    if (c === 92 && matchNewline(text, j + 1) >= 0) {
      j = star(text, matchNewline(text, j + 1), isAnyWhite);
    } else if (c === 92 && matchEscape(text, j) >= 0) {
      value += String.fromCodePoint(unescape(text, j));
      j = matchEscape(text, j);
    } else if (isNewlineChar(c)) {
      value += text.slice(j, matchNewline(text, j));
      j = matchNewline(text, j);
    } else {
      value += String.fromCodePoint(c);
      j = nextAt(text, j);
    }
  }
}

function blank(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

/** `text` lexed as F* lexes it from its start: the text with comments and string bodies blanked, the tokens F* reads as code, and its option pragmas. */
function lex(text: string): { blanked: string; tokens: Token[]; pragmas: Pragma[] } {
  let blanked = "";
  const tokens: Token[] = [];
  const pragmas: Pragma[] = [];
  let pending: Pragma | undefined;
  let i = 0;
  while (i < text.length) {
    const { rule, end: matched } = select(text, i);
    const end = matched > i ? matched : nextAt(text, i);
    if (rule === "white" || rule === "inFStar") {
      blanked += text.slice(i, end);
      i = end;
      continue;
    }
    if (rule === "comment") {
      const e = commentEnd(text, end);
      blanked += blank(text.slice(i, e));
      i = e;
      continue;
    }
    const truncated = rule === "operator" || rule === "keywordOperator" ? noComment(text, i, end) : rule === "greater" ? noComment(text, i + 1, end) : end;
    if (rule === "lineComment" || truncated === i) {
      const e = star(text, i, c => c >= 0 && !isNewlineChar(c));
      blanked += blank(text.slice(i, e));
      i = e;
      continue;
    }
    if (pending !== undefined && rule === "string") pending.options = stringLiteral(text, end).value;
    pending = undefined;
    if (rule === "early" && optionPragmas.includes(text.slice(i, end))) {
      pending = { at: i, options: undefined };
      pragmas.push(pending);
    }
    if (rule === "string") {
      const literal = stringLiteral(text, end);
      const e = literal.closed ? literal.body + 1 : literal.body;
      blanked += `"${blank(text.slice(end, literal.body))}${literal.closed ? "\"" : ""}`;
      tokens.push({ start: i, end: e, rule });
      i = e;
    } else if (rule === "block") {
      const close = text.indexOf("```", end);
      const stop = close < 0 ? text.length : close;
      const inner = lex(text.slice(end, stop));
      blanked += text.slice(i, end) + inner.blanked + (close < 0 ? "" : "```");
      tokens.push({ start: i, end, rule });
      for (const token of inner.tokens) tokens.push({ start: token.start + end, end: token.end + end, rule: token.rule });
      for (const pragma of inner.pragmas) pragmas.push({ at: pragma.at + end, options: pragma.options });
      if (close >= 0) tokens.push({ start: close, end: close + 3, rule });
      i = close < 0 ? stop : close + 3;
    } else {
      blanked += text.slice(i, truncated);
      tokens.push({ start: i, end: truncated, rule });
      i = truncated;
    }
  }
  return { blanked, tokens, pragmas };
}

/**
 * `source` with what F* doesn't read as code blanked: each character of a comment and of a string's body becomes a
 * space, except a line feed, which stays. Everything else, the quotes around strings included, is kept as it is, so
 * the result has the source's length and its line feeds in the same places.
 */
export function blankFStar(source: string): string {
  return lex(source).blanked;
}

/** Whether `name` is an escape hatch's name: Prims' admits and coercions, the admitting attributes, the tactics' admits and Pulse's. */
export function isEscapeName(name: string): boolean {
  return name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic";
}

/** Whether `name` hands the solver options of its own from inside a module. */
export function isSolverOverride(name: string): boolean {
  return name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options";
}

/** Whether `option`, an option's name without its dashes, only tunes the solver or unfolding and admits nothing. */
export function isHarmlessOption(option: string): boolean {
  return option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries";
}

/** Whether `c` is one ASCII letter, digit or underscore: what `\w` matches. */
function isWordChar(c: string): boolean {
  return c.length === 1 && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_");
}

/** Whether `c` is a character JavaScript's `\s` matches: its white space and line ends. */
export function isSpace(c: string): boolean {
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` makes a line read differently from how it renders: a bidirectional control, or white space other than a space or tab. */
export function isHiddenChar(c: string): boolean {
  return c === "\u061c" || c === "\u200e" || c === "\u200f" || (c.length === 1 && c >= "\u202a" && c <= "\u202e") || (c.length === 1 && c >= "\u2066" && c <= "\u2069") || c === "\u0085" || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/**
 * The name each of `tokens` that names something holds, where `source` is the text they were read from: a name's text,
 * a double-backtick name's text and the part after its last dot, or none. A name right after a dot that comes right
 * after a name in lowercase, a literal or a bracket is a record's field (`x.admit`) and isn't one; a name after a
 * capitalized name and a dot is in that module (`Prims.admit`), and one after a dot with white space or a comment
 * before it is one too, since F* reads `Prims .admit` as `Prims.admit`.
 */
function namesOf(source: string, tokens: Token[]): (string[] | undefined)[] {
  return tokens.map((token, index) => {
    const text = source.slice(token.start, token.end);
    if (token.rule === "backtick") {
      const inner = text.slice(2, -2);
      return [inner, inner.slice(inner.lastIndexOf(".") + 1)];
    }
    if (token.rule !== "ident") return undefined;
    const dot = tokens[index - 1];
    const before = tokens[index - 2];
    const field = dot !== undefined && dot.end === token.start && source.slice(dot.start, dot.end) === "." && before !== undefined && before.end === dot.start && before.rule !== "name";
    return field ? undefined : [text];
  });
}

/** The options `text`, a pragma's option string, sets, in order: each `--` and the word characters after it. */
export function optionNames(text: string): string[] {
  const names: string[] = [];
  let k = 0;
  while (k < text.length) {
    if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3))) {
      let e = k + 3;
      while (e < text.length && isWordChar(text.slice(e, e + 1))) e = e + 1;
      names.push(text.slice(k + 2, e));
      k = e;
    } else k = k + 1;
  }
  return names;
}

/** Whether a blanked line starts with white space and then `#lang-`. */
function isIndentedLang(line: string): boolean {
  let k = 0;
  while (k < line.length && isSpace(line.slice(k, k + 1))) k = k + 1;
  return k > 0 && line.slice(k, k + 6) === "#lang-";
}

/** Whether a blanked line starts, after any white space, with three backticks. */
function isFenceLine(line: string): boolean {
  let k = 0;
  while (k < line.length && isSpace(line.slice(k, k + 1))) k = k + 1;
  return line.slice(k, k + 3) === "```";
}

/** Whether `line` holds a hidden character. */
function hasHiddenChar(line: string): boolean {
  for (const c of line) if (isHiddenChar(c)) return true;
  return false;
}

/** The start of each line of `text` as F* counts lines, which a line feed, a carriage return, both, or Unicode's line or paragraph separator ends. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    const end = matchNewline(text, i);
    if (end >= 0) {
      starts.push(end);
      i = end - 1;
    }
  }
  return starts;
}

/**
 * The marks for each line of `source`, in line order, a line being what a line feed ends: on each line, its escape
 * names and solver overrides, each once with the column of every token that holds it, in the order F*'s tokens hold
 * them; then the admitting options its pragmas
 * set; then a `#lang-` line with spaces before it and a fenced block, each at the start of a line as F* counts lines;
 * then a hidden character, and U+FFFD, which a byte that isn't UTF-8 reads as here and F* reads otherwise, so the scan
 * can't follow F* past it.
 */
export function scanMarks(source: string): ScanMark[] {
  const { blanked, tokens, pragmas } = lex(source);
  const feeds: number[] = [];
  for (let i = 0; i < source.length; i++) if (source.charAt(i) === "\n") feeds.push(i);
  const lineOf = (at: number) => {
    let lo = 0;
    let hi = feeds.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (feeds[mid]! < at) lo = mid + 1;
      else hi = mid;
    }
    return lo + 1;
  };
  const byLine = new Map<number, ScanMark[]>();
  const add = (line: number, marker: string, at?: number) => {
    const marks = byLine.get(line) ?? [];
    const mark = marks.find(found => found.marker === marker) ?? { line, marker, columns: [] };
    if (!marks.includes(mark)) marks.push(mark);
    if (at !== undefined) mark.columns.push(at - (line === 1 ? 0 : feeds[line - 2]! + 1));
    byLine.set(line, marks);
  };
  const names = namesOf(source, tokens);
  tokens.forEach((token, index) => {
    for (const name of names[index] ?? []) {
      if (isEscapeName(name)) add(lineOf(token.start), name, token.start);
      else if (isSolverOverride(name)) add(lineOf(token.start), name + ": solver options set from inside the module", token.start);
    }
  });
  for (const pragma of pragmas) {
    for (const option of optionNames(pragma.options ?? "")) if (!isHarmlessOption(option)) add(lineOf(pragma.at), "option --" + option, pragma.at);
  }
  const starts = lineStarts(blanked);
  starts.forEach((start, index) => {
    const text = blanked.slice(start, starts[index + 1] ?? blanked.length);
    if (isIndentedLang(text)) add(lineOf(start), "#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque");
    if (isFenceLine(text)) add(lineOf(start), "fenced block F* checks as Pulse");
  });
  for (const [index, text] of source.split("\n").entries()) {
    if (hasHiddenChar(text)) add(index + 1, "hidden or non-ASCII whitespace character");
    if (text.includes("\ufffd")) add(index + 1, "U+FFFD, what a byte that isn't UTF-8 reads as: F* reads such bytes differently, so the scan can't follow it past them");
  }
  return [...byLine.keys()].sort((a, b) => a - b).flatMap(line => byLine.get(line)!);
}
