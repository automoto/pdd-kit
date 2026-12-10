import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { spliceAt, spliceOffsets } from "../src/workflows/lib/c-lex-rules.ts";
import { codeMask, sourceTokens } from "../src/workflows/lib/mutants.ts";

// The proof of c-lex-rules.ts reads the text as an ASCII string as long as the text in UTF-16 code units, which mutants.ts
// builds with each ASCII unit as itself, each other unit that `\s` reads as white space as a space and each other unit as
// `~`, and two tables of 0s and 1s it reads from Unicode for each offset: whether a name character starts there, and
// whether the character there takes two units. LemmaScript's string model is JavaScript's on ASCII strings, so the proof
// and Node read the same offsets. This test runs lexC in Node against the lexer it replaced, kept below as it was on main,
// on text built from astral characters, lone and out-of-order surrogates, line splices, line terminators, white space,
// escapes, names, comments, quotes and every punctuation the lexer tells apart.

type Token = { text: string; kind: "word" | "literal" | "lifetime" | "punct"; start: number; end: number };

const punctuation = ["<==>", "==>", "===", "!==", "->", "=>", "::", "==", "!=", "<=", ">=", "&&", "||"];
const isNameChar = (char: string | undefined) => char !== undefined && /\p{XID_Continue}/u.test(char);
const nameCharAt = (text: string, at: number) => at >= 0 && at < text.length && isNameChar(String.fromCodePoint(text.codePointAt(at)!));
const nameEnd = (text: string, at: number) => {
  let end = at;
  while (end < text.length && nameCharAt(text, end)) end += text.codePointAt(end)! > 0xffff ? 2 : 1;
  return end;
};

function tokenize(text: string, comment: (at: number) => number | undefined, literal: (at: number) => number | undefined): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  while (at < text.length) {
    if (/\s/.test(text[at]!)) {
      at++;
      continue;
    }
    const skip = comment(at);
    if (skip !== undefined) {
      at = skip;
      continue;
    }
    let end = literal(at);
    let kind: Token["kind"] = "literal";
    if (end === undefined && nameCharAt(text, at)) {
      kind = "word";
      end = nameEnd(text, text.startsWith("r#", at) && nameCharAt(text, at + 2) ? at + 2 : at);
    } else if (end === undefined) {
      kind = "punct";
      end = at + (punctuation.find(token => text.startsWith(token, at))?.length ?? 1);
    }
    tokens.push({ text: text.slice(at, end), kind, start: at, end });
    at = end;
  }
  return tokens;
}

function spliced(text: string): number[] {
  const offsets: number[] = [];
  for (let at = 0; at < text.length; at++) {
    if (text[at] === "\\" && text[at + 1] === "\n") at++;
    else if (text[at] === "\\" && text[at + 1] === "\r" && text[at + 2] === "\n") at += 2;
    else offsets.push(at);
  }
  return offsets;
}

const isSplice = (text: string, at: number) =>
  (text[at] === "\\" && (text[at + 1] === "\n" || (text[at + 1] === "\r" && text[at + 2] === "\n")))
  || (text[at] === "\n" && (text[at - 1] === "\\" || (text[at - 1] === "\r" && text[at - 2] === "\\")))
  || (text[at] === "\r" && text[at - 1] === "\\" && text[at + 1] === "\n");

function quotedEnd(text: string, at: number): number {
  const quote = text[at]!;
  let scan = at + 1;
  while (scan < text.length && text[scan] !== quote && text[scan] !== "\n") scan += text[scan] === "\\" ? 2 : 1;
  return Math.min(scan + 1, text.length);
}

/** lexC as it was on main. */
function oldLexC(text: string): { code: boolean[]; tokens: Token[] } {
  const offsets = spliced(text);
  const logical = offsets.map(at => text[at]).join("");
  const comment = (at: number) => {
    if (logical.startsWith("//", at)) {
      const end = logical.indexOf("\n", at);
      return end === -1 ? logical.length : end;
    }
    if (!logical.startsWith("/*", at)) return undefined;
    const end = logical.indexOf("*/", at + 2);
    return end === -1 ? logical.length : end + 2;
  };
  const literal = (at: number) => (logical[at] === "\"" || logical[at] === "'" ? quotedEnd(logical, at) : undefined);
  const tokens = tokenize(logical, comment, literal).map(token => ({ ...token, start: offsets[token.start]!, end: offsets[token.end - 1]! + 1 }));
  const code = new Array<boolean>(text.length).fill(false);
  for (const token of tokens) if (token.kind !== "literal") for (let at = token.start; at < token.end; at++) code[at] = !isSplice(text, at);
  return { code, tokens };
}

const pieces = ["\\\n", "\\\r\n", "\\", "\r", "\n", "\r\n", "//", "/*", "*/", "/", "*", "\"", "'", "\\\"", "\\'", " ", "\t", "\u00a0", "\u2028",
  "\u3000", "\ufeff", "x", "y1", "_", "9", "é", "e\u0301", "𝐱", "😀", "\uD835", "\uDC31", "\uDC31\uD835", "\uD800", "r#", "r#x", "#", "(", ")",
  "<==>", "==>", "===", "!==", "->", "=>", "::", "==", "!=", "<=", ">=", "&&", "||", "<", ">", "=", "!", "-", ":", "&", "|", ".", ";"];

/** A seeded run of small whole numbers, so every case is the same on each run. */
function numbers(seed: number): (below: number) => number {
  let state = seed;
  return below => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % below;
  };
}

const ours = (text: string) => ({ code: codeMask(text, "c"), tokens: sourceTokens(text, "c")! });
const theirs = (text: string) => {
  const { code, tokens } = oldLexC(text);
  return { code, tokens: tokens.map(({ kind, start, end }) => ({ kind, start, end })) };
};

test("lexC reads C as the lexer it replaced did, on splices, surrogates, names, comments, quotes and punctuation", () => {
  const next = numbers(57);
  for (let run = 0; run < 20000; run++) {
    let text = "";
    for (let count = 1 + next(16); count > 0; count--) text += pieces[next(pieces.length)];
    assert.deepEqual(ours(text), theirs(text), JSON.stringify(text));
  }
});

test("a splice inside a name, a comment's opener or close, or a literal reads as nothing, and is no code", () => {
  const cases = [
    "ab\\\ncd", "/\\\n/ x\ny", "/\\\n* x *\\\n/ y", "\"a\\\nb\" c", "'\\\\\n' d", "x\\\r\ny", "\\\n", "\\\r\n", "\\\\\n", "a\\\r\r\nb",
    "// a \\\n b\nc", "\"a\\\\\n\nb\" c", "/* a", "\"a", "'a\nb", "r#if x", "r#1", "𝐱𝐲 z", "a<==>b==>c===d!==e->f=>g::h", "\uD835 x", "x \uDC31",
  ];
  for (const text of cases) assert.deepEqual(ours(text), theirs(text), JSON.stringify(text));
});

test("each splice offset is left out of the offsets C reads, and every other offset is in them, in order", () => {
  const next = numbers(58);
  const bits = ["\\", "\n", "\r", "a"];
  for (let run = 0; run < 5000; run++) {
    let text = "";
    for (let count = next(9); count > 0; count--) text += bits[next(bits.length)];
    assert.deepEqual(spliceOffsets(text), spliced(text), JSON.stringify(text));
    for (let at = 0; at < text.length; at++) assert.equal(spliceAt(text, at), isSplice(text, at), `${JSON.stringify(text)} at ${at}`);
  }
});

test("a C file with a 4 MiB comment masks in a 128 MB heap, since the rules' text and tables take a byte per code unit", () => {
  const mutants = new URL("../src/workflows/lib/mutants.ts", import.meta.url).href;
  // The comment's 4,194,308 code units, then a function whose 22 code units of tokens are code.
  const script = `import { codeMask } from ${JSON.stringify(mutants)};\nconst text = "/*" + "x".repeat(4 * 1024 * 1024) + "*/\\nint f(void) { return 1 + 2; }\\n";\nif (codeMask(text, "c").filter(Boolean).length !== 22) process.exit(1);`;
  const run = spawnSync(process.execPath, ["--max-old-space-size=128", "--input-type=module", "--eval", script], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr.slice(-2000));
});
