import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { rustCommentEnd, rustLifetimeEnd, rustLiteralEnd, rustNumberEnd } from "../src/workflows/lib/rust-lex-rules.ts";
import { codeMask, sourceTokens } from "../src/workflows/lib/mutants.ts";

// The proof of rust-lex-rules.ts reads the text as an ASCII string as long as the text in UTF-16 code units, which
// mutants.ts builds with each unit that isn't ASCII as `~`, and three tables of 0s and 1s it reads from Unicode for each
// offset: whether a name's character starts there, whether a name can start there, and whether the character there takes
// two units. LemmaScript's string model is JavaScript's on ASCII strings, so the proof and Node read the same offsets, an
// astral character as two and a lone surrogate as one, and the readers compare units only with ASCII literals. This test runs the readers in Node against the Rust lexer they replaced, kept below as it was on main, at
// every offset of text built from astral and combining characters, lone and out-of-order surrogates, line breaks,
// escapes, raw string prefixes and hashes, and number parts; and it lexes whole texts both ways.

type Token = { text: string; kind: "word" | "literal" | "lifetime" | "punct"; start: number; end: number };

const punctuation = ["<==>", "==>", "===", "!==", "->", "=>", "::", "==", "!=", "<=", ">=", "&&", "||"];
const isNameChar = (char: string | undefined) => char !== undefined && /\p{XID_Continue}/u.test(char);
const nameCharAt = (text: string, at: number, before = false) => {
  const start = before ? at - (/[\udc00-\udfff]/.test(text[at - 1] ?? "") && /[\ud800-\udbff]/.test(text[at - 2] ?? "") ? 2 : 1) : at;
  return start >= 0 && start < text.length && isNameChar(String.fromCodePoint(text.codePointAt(start)!));
};
const nameEnd = (text: string, at: number) => {
  let end = at;
  while (end < text.length && nameCharAt(text, end)) end += text.codePointAt(end)! > 0xffff ? 2 : 1;
  return end;
};

function tokenize(text: string, comment: (at: number) => number | undefined, literal: (at: number) => number | undefined, lifetime: (at: number) => number | undefined, number: (at: number) => number | undefined): Token[] {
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
    if (end === undefined && (end = lifetime(at)) !== undefined) kind = "lifetime";
    else if (end === undefined && (end = number(at)) !== undefined) kind = "word";
    else if (end === undefined && nameCharAt(text, at)) {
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

function quotedEnd(text: string, at: number, lines: boolean): number {
  const quote = text[at]!;
  let scan = at + 1;
  while (scan < text.length && text[scan] !== quote && (lines || text[scan] !== "\n")) scan += text[scan] === "\\" ? 2 : 1;
  return Math.min(scan + 1, text.length);
}

/** The Rust lexer's readers as they were in mutants.ts. */
function readers(text: string) {
  const comment = (at: number) => {
    if (text.startsWith("//", at)) {
      const end = text.indexOf("\n", at);
      return end === -1 ? text.length : end;
    }
    if (!text.startsWith("/*", at)) return undefined;
    let depth = 0;
    for (let scan = at; scan < text.length; scan++) {
      if (text.startsWith("/*", scan)) depth++, scan++;
      else if (text.startsWith("*/", scan) && --depth === 0) return scan + 2;
      else if (text.startsWith("*/", scan)) scan++;
    }
    return text.length;
  };
  const literal = (at: number) => {
    if (nameCharAt(text, at, true)) return undefined;
    const raw = /^[bc]?r(#*)"/.exec(text.slice(at, at + 260));
    if (raw) {
      const end = text.indexOf(`"${raw[1]}`, at + raw[0].length);
      return end === -1 ? text.length : end + 1 + raw[1]!.length;
    }
    const quote = /^[bc]?"/.exec(text.slice(at, at + 2))?.[0].length ?? (text.startsWith("b'", at) ? 2 : text[at] === "'" ? 1 : 0);
    if (quote === 0) return undefined;
    const open = at + quote - 1;
    if (text[open] === "\"") return quotedEnd(text, open, true);
    if (text[open + 1] === "\\") return quotedEnd(text, open, false);
    const width = (text.codePointAt(open + 1) ?? 0) > 0xffff ? 2 : 1;
    return text[open + 1 + width] === "'" && text[open + 1] !== "\n" ? open + 2 + width : undefined;
  };
  const lifetime = (at: number) => {
    const name = text.startsWith("r#", at + 1) && nameCharAt(text, at + 3) ? at + 3 : at + 1;
    const end = text[at] === "'" ? nameEnd(text, name) : name;
    return end > name ? end : undefined;
  };
  const number = (at: number) => {
    if (!/[0-9]/.test(text[at] ?? "")) return undefined;
    let end = at + 1;
    const digits = (pattern: RegExp) => { while (end < text.length && pattern.test(text[end]!)) end++; };
    const exponent = () => {
      end++;
      if (text[end] === "+" || text[end] === "-") end++;
      digits(/[0-9_]/);
    };
    const startsName = (offset: number) => text[offset] === "_" || (offset < text.length && /\p{XID_Start}/u.test(String.fromCodePoint(text.codePointAt(offset)!)));
    if (text[at] === "0" && (text[end] === "b" || text[end] === "o")) end++, digits(/[0-9_]/);
    else if (text[at] === "0" && text[end] === "x") end++, digits(/[0-9a-fA-F_]/);
    else digits(/[0-9_]/);
    if (text[end] === "." && text[end + 1] !== "." && !startsName(end + 1)) {
      end++;
      if (/[0-9]/.test(text[end] ?? "")) {
        digits(/[0-9_]/);
        if (text[end] === "e" || text[end] === "E") exponent();
      }
    } else if (text[end] === "e" || text[end] === "E") exponent();
    return startsName(end) ? nameEnd(text, end) : end;
  };
  return { comment, literal, lifetime, number };
}

/** The lexer as it was in mutants.ts: its tokens, and the offsets that are code. */
function oldLex(text: string): { code: boolean[]; tokens: Token[] } {
  const { comment, literal, lifetime, number } = readers(text);
  const tokens = tokenize(text, comment, literal, lifetime, number);
  const code = new Array<boolean>(text.length).fill(false);
  for (const token of tokens) if (token.kind !== "literal") for (let at = token.start; at < token.end; at++) code[at] = true;
  return { code, tokens };
}

/** The proved readers at every offset of `text`, with the units and tables built as mutants.ts builds them. */
function newReaders(text: string) {
  const offsets = [...Array(text.length).keys()];
  const table = (holds: (at: number) => boolean) => offsets.map(at => (holds(at) ? "1" : "0")).join("");
  const units = offsets.map(at => (text.charCodeAt(at) < 0x80 ? text[at]! : "~")).join("");
  const nameAt = table(at => nameCharAt(text, at));
  const startAt = table(at => text[at] === "_" || /\p{XID_Start}/u.test(String.fromCodePoint(text.codePointAt(at)!)));
  const wide = table(at => text.codePointAt(at)! > 0xffff);
  const found = (end: number, at: number) => (end > at ? end : undefined);
  return {
    comment: (at: number) => found(rustCommentEnd(units, at), at),
    literal: (at: number) => found(rustLiteralEnd(units, nameAt, wide, at), at),
    lifetime: (at: number) => found(rustLifetimeEnd(units, nameAt, wide, at), at),
    number: (at: number) => found(rustNumberEnd(units, nameAt, startAt, wide, at), at),
  };
}

/** Asserts that every reader gives the same end at every offset of `text` both ways, and that both lex it alike. */
function sameEverywhere(text: string) {
  const old = readers(text);
  const proved = newReaders(text);
  for (let at = 0; at < text.length; at++) {
    for (const reader of ["comment", "literal", "lifetime", "number"] as const) {
      assert.equal(proved[reader](at), old[reader](at), `${reader} at ${at} of ${JSON.stringify(text)}`);
    }
  }
  const expected = oldLex(text);
  assert.deepEqual(codeMask(text, "rust"), expected.code, `code of ${JSON.stringify(text)}`);
  assert.deepEqual(sourceTokens(text, "rust"), expected.tokens.map(({ kind, start, end }) => ({ kind, start, end })), `tokens of ${JSON.stringify(text)}`);
}

const pieces = ["//", "///", "//!", "/*", "*/", "/", "*", "\"", "'", "\\", "\\\\", "\n", "\r", " ", "\t", "r", "b", "c", "br", "cr", "r#",
  "#", "##", "\"#", "x", "_", "a", "e", "E", "f", "F", "g", "0", "1", "9", "0x", "0b", "0o", "u32", ".", "..", "+", "-", "é", "e\u0301",
  "\u0301", "\u0663", "ℕ", "😀", "𝑥", "\uD835", "\uDC65", "\uDC65\uD835", "\uD800", "{", "}", ";", "<", ">", "&", "'a", "'r#a", "b'",
  "c'", "c\"", "b\"", "\u2028", "\u00a0"];

/** A seeded run of small whole numbers, so every case is the same on each run. */
function numbers(seed: number): (below: number) => number {
  let state = seed;
  return below => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % below;
  };
}

test("the proved readers end each comment, literal, lifetime and number where the old Rust lexer did, at every offset", () => {
  const next = numbers(58);
  for (let run = 0; run < 4000; run++) {
    let text = "";
    for (let count = 1 + next(16); count > 0; count--) text += pieces[next(pieces.length)];
    sameEverywhere(text);
  }
});

test("raw strings, chars, lifetimes and numbers at their edges read as the old Rust lexer read them", () => {
  const cases = [
    "r\"a\"", "r#\"a\"b\"#x", "r##\"a\"#b\"##", "br\"a\"", "cr#\"\"#", "xr\"a\"", "r#a", "r#\"open", "r\"", "br'", "rb\"a\"",
    `r${"#".repeat(257)}"a"${"#".repeat(257)}`, `r${"#".repeat(258)}"a"${"#".repeat(258)}`, `br${"#".repeat(257)}"a"`,
    "'a'", "'a", "'ab'", "'\\n'", "'\\''", "'\\\nx'", "'\n'", "''", "'''", "'😀'", "'\uD83D'", "b'a'", "b'\\x41'", "c'a'",
    "x'a'", "é'a'", "𝑥'a'", "😀'a'", "&'a T", "&'r#a T", "'r#", "'r#'", "'outer: loop", "'1", "'é", "'𝑥",
    "1..3", "1.max(2)", "x.0.1", "1.5e-3", "2.", "2._x", "2.é", "0x1F_u8", "0b102", "0o17", "1e+5", "1E5f32", "1.5f64", "1_000",
    "0.5real", "1e", "1.e3", "0xg", "1ℕ", "1\u0301", "1𝑥", "9\u0663", "/* a /* b */ c */ d", "/* open", "/*/", "// a\nb", "//",
  ];
  for (const text of cases) sameEverywhere(text);
});

test("a long run of #s after an r, a raw string's long body and a long lifetime each read in one pass", { timeout: 10_000 }, () => {
  assert.equal(sourceTokens(`r${"#".repeat(200_000)}`, "rust")!.length, 200_001);
  const raw = `r${"#".repeat(250)}"${"\"#".repeat(500_000)}"${"#".repeat(250)}`;
  assert.deepEqual(sourceTokens(raw, "rust"), [{ kind: "literal", start: 0, end: raw.length }]);
  assert.deepEqual(sourceTokens(`'${"a".repeat(500_000)}`, "rust"), [{ kind: "lifetime", start: 0, end: 500_001 }]);
});

test("a Rust file with a 4 MiB comment masks in a 128 MB heap, since the readers' text and tables take a byte per code unit", () => {
  const mutants = new URL("../src/workflows/lib/mutants.ts", import.meta.url).href;
  // The comment's 4,194,308 code units, then a function whose 15 code units of tokens are code.
  const script = `import { codeMask } from ${JSON.stringify(mutants)};\nconst text = "/*" + "x".repeat(4 * 1024 * 1024) + "*/\\nfn f() -> u32 { 1 + 2 }\\n";\nif (codeMask(text, "rust").filter(Boolean).length !== 15) process.exit(1);`;
  const run = spawnSync(process.execPath, ["--max-old-space-size=128", "--input-type=module", "--eval", script], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr.slice(-2000));
});
