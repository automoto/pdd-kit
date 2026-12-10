import assert from "node:assert/strict";
import { test } from "node:test";

import { closingBracket } from "../src/backends/verus/rust-text-rules.ts";
import { deriveEntries, readSpan, recordFreeTokens, rustTokens, unmarkedOffset } from "../src/backends/verus/derives.ts";
import { derivedContext, entryAt, keptToken, localExpansionOf, readSpanText } from "../src/backends/verus/derive-rules.ts";

// The proofs of derive-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules
// compare characters only with ASCII or with the one-character texts JavaScript's \s matches, all below U+FFFF, and cut
// a text only next to such a character. So on a well-formed string, an astral character included, the two readings find
// the same characters at the same character boundaries, each giving offsets in its own units: in 😀 derive (X) the ( is
// at 10 in UTF-16 code units and at 9 in characters. Lean has no character for a lone surrogate, so texts with lone or
// out-of-order surrogates are checked here, in Node, against the code the rules replaced. Every number is a whole index
// or a count of digits below 2^53.

// The code before the rules moved into derive-rules.ts, as derives.ts had it.
function oldReadSpan(text: string) {
  const found = /^(.+):(\d+):(\d+): (\d+):(\d+) \(#(\d+)\)$/.exec(text.trim());
  if (!found) return undefined;
  return { file: found[1]!, from: [Number(found[2]), Number(found[3])], to: [Number(found[4]), Number(found[5])], root: found[6] === "0" };
}
const oldLocalExpansion = (text: string) => {
  const found = /^crate0::\{\{expn(\d+)\}\}$/.exec(text.trim());
  return found ? Number(found[1]) : undefined;
};
const oldContext = (attributes: string) => /\bautomatically_derived\s*\/\*\s*\d+#(\d+)\s*\*\/\s*\]/.exec(attributes)?.[1];
function oldDeriveEntries(code: string, from: number, to: number) {
  const entries: { path: string; name: string; start: number; end: number }[] = [];
  const attributes = code.slice(from, to);
  for (let found = attributes.indexOf("derive"); found >= 0; found = attributes.indexOf("derive", found + 6)) {
    if (/[A-Za-z0-9_]/.test(attributes[found - 1] ?? "") || /[A-Za-z0-9_]/.test(attributes[found + 6] ?? "")) continue;
    let open = found + 6;
    while (/\s/.test(attributes[open] ?? "")) open++;
    if (attributes[open] !== "(") continue;
    const close = closingBracket(attributes, open);
    let at = open + 1;
    for (const entry of attributes.slice(open + 1, close - 1).split(",")) {
      const lead = entry.length - entry.trimStart().length;
      const path = entry.replace(/\s+/g, "");
      if (path) entries.push({ path, name: path.split("::").at(-1)!, start: from + at + lead, end: from + at + entry.trimEnd().length });
      at += entry.length + 1;
    }
  }
  return entries;
}
function oldUnmarkedOffset(marks: readonly { at: number; length: number }[]) {
  const starts: number[] = [];
  const before: number[] = [];
  let shift = 0;
  for (const mark of marks) {
    starts.push(mark.at + shift);
    before.push(shift);
    shift += mark.length;
  }
  return (offset: number) => {
    let low = 0;
    let high = starts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (starts[middle]! <= offset) low = middle + 1;
      else high = middle;
    }
    if (low === 0) return offset;
    const last = low - 1;
    const end = starts[last]! + marks[last]!.length;
    return offset < end ? undefined : offset - before[last]! - marks[last]!.length;
  };
}

/** Every character JavaScript's \s matches, and some that look alike and don't. */
const spaces = [" ", "\t", "\n", "\v", "\f", "\r", "\u00a0", "\u1680", "\u2000", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff"];
const notSpaces = ["\u200b", "\u180e", "\u0085", "x"];
const odd = ["\u{1F600}", "\uD800", "\uDC00", "\uDC00\uD800", "é", "e\u0301"];
/** A generator of numbers below `below` from a fixed seed, so every run checks the same cases. */
function seeded(seed: number) {
  return (below: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % below;
  };
}
const pick = <T>(next: (below: number) => number, from: readonly T[]) => from[next(from.length)]!;

test("isSpace's set is exactly JavaScript's \\s, so derive-rules reads spaces as the code it replaced did", () => {
  for (let code = 0; code <= 0xffff; code++) {
    const c = String.fromCharCode(code);
    assert.equal(entryAt(`a${c}b`, 0, 3).path === "ab", /\s/.test(c), code.toString(16));
  }
});

test("derive entries read as the code they replaced read them, on texts with spaces of every kind, astral characters and lone surrogates", () => {
  const pieces = ["derive", "my_derive", "derive_x", "(", ")", ",", "::", ":", "core", "Clone", "#[", "]", ...spaces.slice(0, 8), ...notSpaces, ...odd];
  const next = seeded(11);
  for (let round = 0; round < 20_000; round++) {
    const code = Array.from({ length: 1 + next(9) }, () => pick(next, pieces)).join("");
    const from = next(3);
    const to = Math.max(from, code.length - next(3));
    assert.deepEqual(deriveEntries(code, from, to), oldDeriveEntries(code, from, to), JSON.stringify({ code, from, to }));
  }
});

test("an entry's contract holds in Node on lone surrogates: its path is its characters that aren't spaces, and its name the piece after its last :: as split finds it", () => {
  const pieces = ["::", ":", "a", " ", "\u00a0", "\u2028", ...odd];
  const next = seeded(13);
  for (let round = 0; round < 5_000; round++) {
    const text = Array.from({ length: next(7) }, () => pick(next, pieces)).join("");
    const read = entryAt(text, 0, text.length);
    assert.equal(read.path, text.replace(/\s+/g, ""), JSON.stringify(text));
    assert.equal(read.name, read.path.split("::").at(-1), JSON.stringify(text));
    assert.equal(read.start, text.length - text.trimStart().length, JSON.stringify(text));
    assert.equal(read.end, text.trimEnd().length, JSON.stringify(text));
  }
});

test("the syntax context after automatically_derived reads as the expression it replaced reads it", () => {
  const pieces = ["#[", "automatically_derived", "x_automatically_derived", "/*", "*/", "442", "#", "4", "]", ...spaces.slice(0, 6), ...notSpaces, ...odd];
  const next = seeded(17);
  for (let round = 0; round < 20_000; round++) {
    const attributes = Array.from({ length: 1 + next(10) }, () => pick(next, pieces)).join("");
    const old = oldContext(attributes);
    assert.equal(derivedContext(attributes), old ?? "", JSON.stringify(attributes));
  }
  assert.equal(derivedContext("#[automatically_derived\u00a0/*\u2028 442#4 \ufeff*/ ]"), "4", "every \\s space is a space");
  assert.equal(derivedContext("#[automatically_derived /* 442#4\u200b */]"), "", "a zero-width space is none");
});

test("rustc's spans and local expansions read as the expressions they replaced read them", () => {
  const pieces = ["src/lib.rs", "a", ":", "1", "22", ": ", " ", " (#", "(#", ")", "0", "\n", "\u2028", "\u2029", "\r", "\t", ...odd];
  const next = seeded(19);
  for (let round = 0; round < 40_000; round++) {
    const text = Array.from({ length: 1 + next(12) }, () => pick(next, pieces)).join("");
    assert.deepEqual(readSpan(text), oldReadSpan(text), JSON.stringify(text));
    const read = readSpanText(text);
    if (read.ok) assert.equal(`${read.file}:${read.fromLine}:${read.fromColumn}: ${read.toLine}:${read.toColumn} (#${read.context})`, text, JSON.stringify(text));
  }
  for (const text of ["src/lib.rs:3:14: 3:19 (#0)", "C:\\w\\a:b.rs:3:14: 3:19 (#12)", "\u{1F600}:1:2: 3:4 (#5)", "\uD800:1:2: 3:4 (#5)", "a\nb:1:2: 3:4 (#5)", ":1:2: 3:4 (#5)", "  x:1:2: 3:4 (#0)  "]) {
    assert.deepEqual(readSpan(text), oldReadSpan(text), JSON.stringify(text));
  }
  const ids = ["crate0::{{expn12}}", " crate0::{{expn0}} ", "crate0::{{expn}}", "crate1::{{expn12}}", "crate0::{{expn1a}}", "crate0::{{expn12}}}", "crate0::{{expn\u{1F600}}}", "crate0::{{expn007}}", "crate0::{{expn9007199254740991}}", "crate0::{{expn9007199254740992513}}"];
  for (const id of ids) {
    const found = localExpansionOf(id.trim());
    assert.equal(found === "" ? undefined : Number(found), oldLocalExpansion(id), JSON.stringify(id));
  }
});

test("an expansion's tokens drop exactly the commas the code they replaced dropped", () => {
  const next = seeded(23);
  const pieces = [",", "}", "{", ")", "x", "\",}\""];
  for (let round = 0; round < 5_000; round++) {
    const tokens = Array.from({ length: next(8) }, () => pick(next, pieces));
    const kept = tokens.filter((_, index) => keptToken(tokens, index));
    assert.deepEqual(kept, tokens.filter((token, index) => !(token === "," && tokens[index + 1] === "}")), JSON.stringify(tokens));
  }
  assert.equal(recordFreeTokens("S { a: 1, }"), rustTokens("S { a: 1 }").join("\u0000"));
});

test("an offset in a marked text reads back as the code it replaced read it, at every offset of random marks", () => {
  const next = seeded(29);
  for (let round = 0; round < 2_000; round++) {
    let at = 0;
    const marks = Array.from({ length: next(6) }, () => ({ at: at += next(4), length: next(4) }));
    const back = unmarkedOffset(marks);
    const old = oldUnmarkedOffset(marks);
    for (let offset = 0; offset < 40; offset++) assert.equal(back(offset), old(offset), JSON.stringify({ marks, offset }));
  }
});
