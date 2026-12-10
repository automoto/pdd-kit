import assert from "node:assert/strict";
import { test } from "node:test";

import { maskSpans } from "../src/workflows/lib/mask-rules.ts";
import { codeMask, type MutantLanguage } from "../src/workflows/lib/mutants.ts";

// The proof of mask-rules.ts reads the text as an array of units, one string each, and mutants.ts hands it the text's
// UTF-16 code units (`text.split("")`). So the proof and Node read the same units, astral characters as two and a lone
// surrogate as one; the units are compared only with each other and with ASCII and BMP literals. This test runs the
// scanner in Node against the regex scanner it replaced, kept below as it was on main, on text built from astral
// characters, lone and out-of-order surrogates, line terminators, escapes and every language's openers and closers.
// The intended differences: in TypeScript and JavaScript a single-quoted string is a string, as `"…"` is, a regular
// expression is hidden like one, and a template literal's `${…}` is code. The regular expressions and template literals
// are read here by an independent implementation of the same rule, so the two must decide every `/`, backtick and `}` alike.

const specAttribute = /(?:\[|,)\s*(?:Requires|Ensures|Invariant|LoopInvariant|Decreases)\(\s*$/;

function isCharLiteral(text: string, at: number): boolean {
  if (text[at + 1] === "\\") return /^'\\(?:u\{[0-9A-Fa-f]{1,6}\}|x[0-9A-Fa-f]{2}|.)'/.test(text.slice(at, at + 12));
  return text[at + 2] === "'" && text[at + 1] !== "'";
}

/** The keywords after which a `/` opens a regular expression, though a word ends there. */
const regexAfterWords = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await"]);

/**
 * Whether `char` is part of a name, a keyword or a number: anything but white space and ASCII punctuation, so a letter,
 * a digit, `_`, `$` or a letter of another script.
 */
function wordUnit(char: string): boolean {
  return !/\s/.test(char) && !"!\"#%&'()*+,-./:;<=>?@[\\]^`{|}~".includes(char);
}

/**
 * What decides whether a `/` in TypeScript or JavaScript opens a regular expression, read from the tokens before it as
 * JavaScript's tokenizers read them: a `/` after an operand divides, and any other opens a regex. The scan feeds it the
 * code left to right: each code unit ({@link readSlashCode}), each string or regex ({@link slashLiteral}), and the white
 * space and comments between them ({@link slashGap}), so a comment between two tokens changes nothing.
 */
interface Slashes {
  /** Where the code last ended: a unit, or a string's or a regex's last unit; -1 for none. */
  last: number;
  /**
   * Whether the code so far ends an operand: a name or a number, a keyword such as `this` (but not one such as `return`
   * or `typeof`, which an expression follows, unless a `.` makes it a property's name), a `]`, a string or a regex, a
   * postfix `++` or `--`, a `)` other than the one that ends an if, while, for or with statement's head, which a
   * statement follows, or a `}` that ends an object literal. Any other `}` ends a block, which a statement follows too.
   */
  operand: boolean;
  /** `operand` as it was before the code at `last`, and whether a line break came between that code and the code before it. */
  operandBefore: boolean;
  breakBefore: boolean;
  /** Whether a line break came after the code at `last`, in white space or in a comment. */
  breakSince: boolean;
  /** When the code at `last` ends a word: where the word starts, whether a `.` before it makes it a property's name, and the word right before it, if a word comes right before it. */
  wordStart: number;
  property: boolean;
  wordBefore: string;
  /** For each `(` still open, whether it opens an if, while, for (or for await) or with statement's head. */
  heads: boolean[];
  /**
   * For each `{` still open, whether it opens an object literal: one where an expression goes, after an operator, an
   * opening bracket, a `,`, a `?`, a keyword such as `return` on its line, a conditional's `:` or a `:` inside an
   * object literal. A `{` at a statement's start, after a `;`, a `{`, a `}`, a `)`, a `=>`, `do` or `else`, after a
   * `return` and a line break (which ends the return), after a label's or a case's `:`, or after an operand, opens a
   * block or a body.
   */
  objects: boolean[];
  /** For each bracket still open, and the code outside them all, how many conditionals' `?` still wait for their `:`. */
  conditionals: number[];
  /** Whether the `:` at `last` is a conditional's. */
  conditionalColon: boolean;
  /** Whether the code at `last` is the `{` of a template literal's `${`, which an expression follows, so a `{` right after it opens an object literal. */
  templateHead: boolean;
}

function newSlashes(): Slashes {
  return { last: -1, operand: false, operandBefore: false, breakBefore: false, breakSince: false, wordStart: -1, property: false, wordBefore: "", heads: [], objects: [], conditionals: [0], conditionalColon: false, templateHead: false };
}

/** The code ends a token at `last` whose kind decides `operand`. */
function slashToken(slashes: Slashes, last: number, operand: boolean): void {
  slashes.operandBefore = slashes.operand;
  slashes.breakBefore = slashes.breakSince;
  slashes.operand = operand;
  slashes.breakSince = false;
  slashes.last = last;
  slashes.templateHead = false;
}

/** A string or a regex ends at `last`: an operand. */
function slashLiteral(slashes: Slashes, last: number): void {
  slashToken(slashes, last, true);
}

/** White space or a comment runs from `from` to `to`; a line break in it parts the tokens around it. */
function slashGap(slashes: Slashes, text: string, from: number, to: number): void {
  if (/[\n\r\u2028\u2029]/.test(text.slice(from, to))) slashes.breakSince = true;
}

/** The code unit at `at`, which isn't white space. */
function readSlashCode(slashes: Slashes, text: string, at: number): void {
  const char = text[at]!;
  const lastWord = slashes.last >= 0 && wordUnit(text[slashes.last]!);
  if (wordUnit(char) && !(lastWord && slashes.last === at - 1)) {
    slashes.wordBefore = lastWord ? text.slice(slashes.wordStart, slashes.last + 1) : "";
    slashes.property = text[slashes.last] === ".";
    slashes.wordStart = at;
  }
  let operand = false;
  if (wordUnit(char)) operand = slashes.property || !regexAfterWords.has(text.slice(slashes.wordStart, at + 1));
  else if (char === ")") operand = !(slashes.heads.pop() ?? false);
  else if (char === "]") operand = true;
  else if (char === "}") operand = slashes.objects.pop() ?? false;
  // A `.` right after a number's digits, as in `1.`, is its decimal point.
  else if (char === "." && lastWord && slashes.last === at - 1 && /[0-9]/.test(text[slashes.wordStart]!)) operand = true;
  // A `++` or `--` is postfix, and ends an operand, when an operand comes before it on its line.
  else if ((char === "+" || char === "-") && slashes.last === at - 1 && text[slashes.last] === char) operand = slashes.operandBefore && !slashes.breakBefore;
  if (char === "(") {
    const word = lastWord && !slashes.property ? text.slice(slashes.wordStart, slashes.last + 1) : "";
    slashes.heads.push(word === "if" || word === "while" || word === "for" || word === "with" || (word === "await" && slashes.wordBefore === "for"));
  }
  if (char === "{") {
    const before = slashes.last >= 0 ? text[slashes.last]! : "";
    const word = lastWord ? text.slice(slashes.wordStart, slashes.last + 1) : "";
    const arrow = before === ">" && slashes.last >= 1 && text[slashes.last - 1] === "=";
    const label = before === ":" && !slashes.conditionalColon && !(slashes.objects[slashes.objects.length - 1] ?? false);
    // A line break after return or yield ends the statement, so a `{` on the next line opens a block.
    const ended = (word === "return" || word === "yield") && !slashes.property && slashes.breakSince;
    slashes.objects.push(slashes.templateHead || (!slashes.operand && before !== "" && !";{})".includes(before) && !arrow && !label && !ended && word !== "do" && word !== "else"));
  }
  // A conditional's `?` is neither `?.` (unless a digit follows, as in `a?.5:b`) nor part of `??`.
  const open = slashes.conditionals.length - 1;
  if (char === "?" && text[at + 1] !== "?" && text[at - 1] !== "?" && !(text[at + 1] === "." && !/[0-9]/.test(text[at + 2] ?? ""))) slashes.conditionals[open]!++;
  if (char === ":") {
    slashes.conditionalColon = slashes.conditionals[open]! > 0;
    if (slashes.conditionalColon) slashes.conditionals[open]!--;
  }
  if (char === "(" || char === "[" || char === "{") slashes.conditionals.push(0);
  if ((char === ")" || char === "]" || char === "}") && open > 0) slashes.conditionals.pop();
  slashToken(slashes, at, operand);
}

/**
 * Just past the regular expression whose `/` is at `at`, and its flags, the word units right after it: it runs to its own
 * unescaped `/` outside a character class, on its line; undefined when the line ends first, so the `/` was no regular
 * expression's.
 */
function regexEnd(text: string, at: number): number | undefined {
  let inClass = false;
  for (let scan = at + 1; scan < text.length && text[scan] !== "\n"; scan++) {
    const char = text[scan]!;
    if (char === "\\") {
      if (text[scan + 1] === "\n") return undefined;
      scan++;
    } else if (inClass) inClass = char !== "]";
    else if (char === "[") inClass = true;
    else if (char === "/") {
      let end = scan + 1;
      while (end < text.length && wordUnit(text[end]!)) end++;
      return end;
    }
  }
  return undefined;
}

/** The scanner as it was in mutants.ts, with TypeScript's and JavaScript's single quotes read as strings and their regular expressions hidden. */
function regexMasks(text: string, language: MutantLanguage): { code: boolean[]; spec: boolean[] } {
  const spec = new Array<boolean>(text.length).fill(false);
  const mark = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) spec[at] = true; };
  const mask = new Array<boolean>(text.length).fill(true);
  const hide = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) mask[at] = false; };
  const lineComment = language === "lean" ? "--" : language === "tla" ? "\\*" : language === "python" ? "#" : "//";
  const cLike = language === "c-like" || language === "typescript" || language === "javascript" || language === "csharp";
  const blockOpen = language === "lean" ? "/-" : language === "tla" || language === "fstar" ? "(*" : cLike ? "/*" : undefined;
  const blockClose = language === "lean" ? "-/" : language === "tla" || language === "fstar" ? "*)" : "*/";
  const nests = language === "lean" || language === "tla" || language === "fstar";
  const regexes = language === "typescript" || language === "javascript";
  const slashes = newSlashes();
  let at = 0;
  let specStringEnd = -1;
  /** For each template literal whose `${…}` the scan is inside, innermost last: how many `{` its code has open. */
  const braces: number[] = [];
  while (at < text.length) {
    if (at === specStringEnd) {
      hide(at, at + 1);
      at++;
      continue;
    }
    if (language === "typescript" && text.startsWith("//@", at)) {
      const end = text.indexOf("\n", at);
      mark(at, end === -1 ? text.length : end);
      hide(at, at + 3);
      at += 3;
      continue;
    }
    if (text.startsWith(lineComment, at)) {
      const end = text.indexOf("\n", at);
      const stop = end === -1 ? text.length : end;
      hide(at, stop);
      at = stop;
      continue;
    }
    if (blockOpen !== undefined && text.startsWith(blockOpen, at)) {
      let depth = 1;
      let scan = at + blockOpen.length;
      while (scan < text.length && depth > 0) {
        if (nests && text.startsWith(blockOpen, scan)) { depth++; scan += blockOpen.length; continue; }
        if (text.startsWith(blockClose, scan)) { depth--; scan += blockClose.length; continue; }
        scan++;
      }
      hide(at, scan);
      if (regexes && !spec[at]) slashGap(slashes, text, at, scan);
      at = scan;
      continue;
    }
    if (language === "python" && (text.startsWith('"""', at) || text.startsWith("'''", at))) {
      const quote = text.slice(at, at + 3);
      const end = text.indexOf(quote, at + 3);
      const stop = end === -1 ? text.length : end + 3;
      hide(at, stop);
      at = stop;
      continue;
    }
    const char = text[at]!;
    const readsSlashes = regexes && !spec[at];
    if (regexes && (char === "`" || (char === "}" && braces.at(-1) === 0))) {
      if (char === "}") {
        braces.pop();
        if (readsSlashes) readSlashCode(slashes, text, at);
      }
      let scan = at + 1;
      while (scan < text.length && text[scan] !== "`" && !(text[scan] === "$" && text[scan + 1] === "{")) scan += text[scan] === "\\" ? 2 : 1;
      const opens = scan < text.length && text[scan] === "$";
      const end = Math.min(opens ? scan + 2 : scan + 1, text.length);
      hide(at, end);
      if (opens) braces.push(0);
      if (regexes && !spec[end - 1]) {
        if (opens) {
          readSlashCode(slashes, text, end - 1);
          slashes.templateHead = true;
        } else slashLiteral(slashes, end - 1);
      }
      at = end;
      continue;
    }
    if (readsSlashes && char === "/" && !slashes.operand) {
      const end = regexEnd(text, at);
      if (end !== undefined) {
        hide(at, end);
        slashLiteral(slashes, end - 1);
        at = end;
        continue;
      }
    }
    const quoted = char === "\"" || (char === "`" && cLike) || (char === "'" && (language === "python" || language === "typescript" || language === "javascript" || isCharLiteral(text, at)));
    if (quoted) {
      let scan = at + 1;
      while (scan < text.length && text[scan] !== char && !(char !== "`" && text[scan] === "\n")) scan += text[scan] === "\\" ? 2 : 1;
      if (char === "\"" && language === "csharp" && specAttribute.test(text.slice(Math.max(0, at - 60), at))) {
        mark(at, scan + 1);
        hide(at, at + 1);
        specStringEnd = scan;
        at++;
        continue;
      }
      hide(at, scan + 1);
      if (readsSlashes) slashLiteral(slashes, Math.min(scan, text.length - 1));
      at = scan + 1;
      continue;
    }
    if (braces.length && char === "{") braces[braces.length - 1]!++;
    if (braces.length && char === "}") braces[braces.length - 1]!--;
    if (readsSlashes && /\s/.test(char)) slashGap(slashes, text, at, at + 1);
    else if (readsSlashes) readSlashCode(slashes, text, at);
    at++;
  }
  return { code: mask, spec };
}

/** The masks mutants.ts fills from maskSpans' spans. */
function spanMasks(text: string, language: MutantLanguage): { code: boolean[]; spec: boolean[] } {
  const code = new Array<boolean>(text.length).fill(true);
  const spec = new Array<boolean>(text.length).fill(false);
  const spans = maskSpans(text.split(""), language);
  spans.hiddenStarts.forEach((start, k) => { for (let at = start; at < spans.hiddenEnds[k]!; at++) code[at] = false; });
  spans.specStarts.forEach((start, k) => { for (let at = start; at < spans.specEnds[k]! && at < text.length; at++) spec[at] = true; });
  return { code, spec };
}

const languages: MutantLanguage[] = ["c-like", "typescript", "javascript", "csharp", "lean", "tla", "python", "fstar"];

const pieces = ["//", "//@", "/*", "*/", "/-", "-/", "--", "(*", "*)", "\\*", "#", "\"", "'", "`", "\\", "\\\\", "\n", "\r", "\u2028", "\u2029",
  " ", "\t", "\u00a0", "\u3000", "x", "1", "u", "{", "}", "x41", "1F600", "'''", "\"\"\"", "[Requires(", "[Ensures(", ", LoopInvariant(  ",
  "[Invariant(", ",Decreases(", "(", ")", "😀", "\uD83D", "\uDE00", "\uDE00\uD83D", "\uD800", "é", "e\u0301", "||", "<", "+",
  "/", "/", "[", "]", "if", "while ", "for", "await ", "return ", "typeof", ".", "++", "--", ";", "=", "g", "/* c */", "//@ x\n", ":", "{", "}", "=>", "do ", "?", "?.", "??", "case ", "yield", "${", "${", "`", "$"];

/** A seeded run of small whole numbers, so every case is the same on each run. */
function numbers(seed: number): (below: number) => number {
  let state = seed;
  return below => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % below;
  };
}

test("the scanner masks as the regex scanner did, on astral characters, lone surrogates and every language's openers", () => {
  const next = numbers(40);
  for (let run = 0; run < 6000; run++) {
    let text = "";
    for (let count = 1 + next(20); count > 0; count--) text += pieces[next(pieces.length)];
    for (const language of languages) {
      const expected = regexMasks(text, language);
      const actual = spanMasks(text, language);
      assert.deepEqual(actual.code, expected.code, `${language} code ${JSON.stringify(text)}`);
      assert.deepEqual(actual.spec, expected.spec, `${language} spec ${JSON.stringify(text)}`);
      assert.deepEqual(codeMask(text, language), expected.code, `${language} codeMask ${JSON.stringify(text)}`);
    }
  }
});

test("char literals, escapes and spec attributes at their edges mask as the regex scanner did", () => {
  const cases = [
    "'a' x", "'😀' x", "'\uD83D' x", "'\\u{1F600}' x", "'\\u{1234567}' x", "'\\u{}' x", "'\\x41' x", "'\\x4' x", "'\\n' x", "'\\\n' x",
    "'\\\u2028' x", "'\\'' x", "'' x", "''' x", "\"a\\\"b\" x", "\"a\\\\\" x", "\"a\n\" x", "`a\nb` x", "`a\\`b` x",
    `[Requires(${" ".repeat(50)}"x") y`, `[Requires("x")] y`, `[Requires(${" ".repeat(55)}"x") y`, `${" ".repeat(10)}, Ensures (  "x") y`,
    `[LoopInvariant("a // b") z]\nw`, `[Requires("a \\" b") c] d`, `xRequires("x") y`, "//@ a // b\nc", "//@ \"x\" y\nz //@",
    "/- a /- b -/ c -/ d", "(* a (* b *) c *) d", "/* a /* b */ c */ d", "/- unterminated", "\"unterminated", "\"\"\" a \"\" b", "''' a",
  ];
  for (const text of cases) {
    for (const language of languages) {
      assert.deepEqual(spanMasks(text, language), regexMasks(text, language), `${language} ${JSON.stringify(text)}`);
    }
  }
});

test("every hex digit, every width of \\u{…} with a bad digit in each place, and every white-space unit in a spec attribute mask as the regex scanner did", () => {
  const hex = "0123456789abcdefABCDEF";
  const cases: string[] = [];
  for (const digit of hex) cases.push(`'\\x${digit}1' x`, `'\\x1${digit}' x`, `'\\u{${digit}}' x`);
  for (let width = 1; width <= 7; width++) {
    const digits = "123456789".slice(0, width);
    cases.push(`'\\u{${digits}}' x`, `y '\\u{${digits}}' x`);
    for (let place = 0; place < width; place++) cases.push(`'\\u{${digits.slice(0, place)}z${digits.slice(place + 1)}}' x`);
  }
  for (const end of ["\n", "\r", "\u2028", "\u2029"]) cases.push(`'\\${end}' x`, `'${end}' x`);
  const spaces = ["\t", "\n", "\u000b", "\f", "\r", " ", "\u00a0", "\u1680", "\u2000", "\u2001", "\u2002", "\u2003", "\u2004", "\u2005",
    "\u2006", "\u2007", "\u2008", "\u2009", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff", "\u200b", "x"];
  for (const space of spaces) cases.push(`[Requires(${space}"x") y`, `[${space}Ensures("x") y`, `a,${space}Invariant(${space}"x") y`);
  for (const text of cases) {
    for (const language of languages) {
      assert.deepEqual(spanMasks(text, language), regexMasks(text, language), `${language} ${JSON.stringify(text)}`);
    }
  }
});

test("in TypeScript a quote or a comment opener inside single quotes stays in the string", () => {
  const text = "const x = 'case \"$v\" in /*) ;; *) v= ;; esac';\nconst y = p || q;\n";
  const code = codeMask(text, "typescript");
  const line2 = text.indexOf("p || q");
  assert.equal(code.slice(line2, line2 + 6).every(Boolean), true, "line 2 is code");
  assert.equal(code.slice(text.indexOf("'"), text.lastIndexOf("'") + 1).some(Boolean), false, "the whole string is masked");
});

test("a template literal's text, ${ and } are hidden and its ${…} code isn't, as the reference scanner reads them", () => {
  const cases = [
    "const s = `x ${a || b}`;", "const s = `a || b ${c}`; p && q", "`${f({ k: a }) || b} ${c && d} e || f`",
    "`a ${b ? `c ${d || e} f && g` : h && i} j || k`", "`${'}' || a} ${x /* } */ && y}`", "`${/}/.test(a) || b}`",
    "`${ /* c */ /}/.test(a) || b}`", "tag`${/}/.test(a) || b}`", "`x` / 2 * c / 3", "`x` /* c */ / 2 * c / 3",
    "`${x}` / 2 * c / 3", "`${ {a: 1} / 2 * c / 3 }`", "`\\${a || b}`", "`${a\n|| b}`\n/x/", "`${", "`${a", "`a\\", "}`",
    "//@ ensures `${a}` || b\n`${ {} / x / y }`", "`${`${`${ {} }`}`}` / 2 * c / 3", "return `a\n${ {} / x / y }`",
  ];
  for (const text of cases) {
    for (const language of languages) {
      const expected = regexMasks(text, language);
      assert.deepEqual(spanMasks(text, language).code, expected.code, `${language} code ${JSON.stringify(text)}`);
      assert.deepEqual(codeMask(text, language), expected.code, `${language} codeMask ${JSON.stringify(text)}`);
    }
  }
});
