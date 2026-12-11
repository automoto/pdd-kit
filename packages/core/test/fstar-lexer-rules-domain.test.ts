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

/** `count` texts of up to `most` pieces each, from a fixed seed, so every run reads the same ones. */
function texts(count: number, most: number, seed: number): string[] {
  let state = seed;
  const next = (n: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  return Array.from({ length: count }, () => {
    let text = "";
    for (let k = 1 + next(most); k > 0; k--) text += pieces[next(pieces.length)];
    return text;
  });
}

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
