import assert from "node:assert/strict";
import { test } from "node:test";

import { blankFStar, lex } from "../src/backends/fstar-kit/fstar-lexer.ts";
import { lex as lexBefore } from "./support/fstar-lexer-before.ts";

/**
 * Pieces of F* and Pulse text that reach every rule the lexer chooses among: comments, strings and their escapes,
 * character literals, double-backtick names, fenced blocks, pragmas, keywords with operators after them, operators and
 * symbol runs, numbers with their suffixes, and characters beyond ASCII: white space, line breaks, `∃` and `∀`, letters
 * of each case, characters of two units and lone surrogates.
 */
const pieces = ["(*", "*)", "//", "// IN F*:", "\"", "\\", "\\\"", "\\x4", "\\x41", "\\u0041", "\\n", "'", "'a'", "'a'B", "''", "`", "``", "```", "```pulse",
  "#lang-pulse", "#set-options", "#push-options", "#reset-options", "#check", "#eval", "%splice", "%splice_t", "`%", "seq![", "match", "if", "let",
  "exists", "forall", "and", "∃", "∀", ";", ";;", "!", "$", "%", "&", "*", "**", "+", "-", ".", "..", "<", ">", "=", "?", "^", "|", "|->", "~", ":",
  "::", ":=", "@", "#", "/", "\\/", "/\\", "(", ")", "[", "]", "{", "}", ",", "(|", "|)", "[@@", "{:pattern", ".[]<-", ".(||)", "returns$", "u#",
  "__LINE__", "__SOURCE_FILE__", "0", "1", "12", "0x1F", "0o7", "0b10", "1.5", "1e5", "1.5e-3", "2.R", "3uy", "4z", "5sz", "6UL", "0xFFLF", "1ab",
  "1.e", "x", "y", "Admit", "admit", "magic", "é", "Ǆ", "𝔸", "\u2028", "\u2029", "\u00a0", "\ufeff", "\u2003", " ", "  ", "\t", "\n", "\r", "\r\n",
  "\u000b", "\f", "\ud800", "\udc00", "\u007f", "\u0000", "≤", "→"];

/**
 * The pieces of `count` texts of up to `most` pieces each, by their place in `pieces`, from a fixed seed, so every run
 * reads the same ones. The generator works modulo 2^31 with Math.imul, so each step is exact: a product of two numbers
 * that large is past 2^53, where a JavaScript number drops low bits and the sequence collapses onto a few values.
 */
function draws(count: number, most: number, seed: number): number[][] {
  let state = seed;
  const next = (n: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state % n;
  };
  return Array.from({ length: count }, () => Array.from({ length: 1 + next(most) }, () => next(pieces.length)));
}

/** The texts `draws` picks the pieces of. */
const texts = (count: number, most: number, seed: number) => draws(count, most, seed).map(picked => picked.map(at => pieces[at]).join(""));

test("the generated texts hold every piece, so every rule the pieces reach is read", () => {
  const drawn = new Set([...draws(6000, 14, 12345), ...draws(1500, 40, 777), ...draws(1000, 30, 4242)].flat());
  assert.deepEqual(pieces.filter((_, at) => !drawn.has(at)), []);
});

test("each piece alone reads as the lexer before fstar-lexer-rules.ts read it", () => {
  for (const piece of pieces) assert.deepEqual(lex(piece), lexBefore(piece), JSON.stringify(piece));
});

test("the lexer reads every text as the lexer before fstar-lexer-rules.ts did: the same blanked text, tokens and pragmas", () => {
  for (const text of [...texts(6000, 14, 12345), ...texts(1500, 40, 777)]) assert.deepEqual(lex(text), lexBefore(text), JSON.stringify(text));
});

test("blanking keeps every unit's place: the same length, each line feed where it was, and every other unit kept or a space", () => {
  for (const text of texts(1000, 30, 4242)) {
    const blanked = blankFStar(text);
    assert.equal(blanked.length, text.length);
    for (let k = 0; k < text.length; k++) assert.ok(blanked[k] === text[k] || (blanked[k] === " " && text[k] !== "\n"), JSON.stringify(text));
  }
});
