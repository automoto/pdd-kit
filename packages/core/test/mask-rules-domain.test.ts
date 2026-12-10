import assert from "node:assert/strict";
import { test } from "node:test";

import { maskSpans } from "../src/workflows/lib/mask-rules.ts";
import { codeMask, type MutantLanguage } from "../src/workflows/lib/mutants.ts";

// The proof of mask-rules.ts reads the text as an array of units, one string each, and mutants.ts hands it the text's
// UTF-16 code units (`text.split("")`). So the proof and Node read the same units, astral characters as two and a lone
// surrogate as one; the units are compared only with each other and with ASCII and BMP literals. This test runs the
// scanner in Node against the regex scanner it replaced, kept below as it was on main, on text built from astral
// characters, lone and out-of-order surrogates, line terminators, escapes and every language's openers and closers.
// The one intended difference: in TypeScript a single-quoted string is a string, as `"…"` is.

const specAttribute = /(?:\[|,)\s*(?:Requires|Ensures|Invariant|LoopInvariant|Decreases)\(\s*$/;

function isCharLiteral(text: string, at: number): boolean {
  if (text[at + 1] === "\\") return /^'\\(?:u\{[0-9A-Fa-f]{1,6}\}|x[0-9A-Fa-f]{2}|.)'/.test(text.slice(at, at + 12));
  return text[at + 2] === "'" && text[at + 1] !== "'";
}

/** The scanner as it was in mutants.ts, with TypeScript's and JavaScript's single quotes read as strings. */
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
  let at = 0;
  let specStringEnd = -1;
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
      at = scan + 1;
      continue;
    }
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
  "[Invariant(", ",Decreases(", "(", ")", "😀", "\uD83D", "\uDE00", "\uDE00\uD83D", "\uD800", "é", "e\u0301", "||", "<", "+"];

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
