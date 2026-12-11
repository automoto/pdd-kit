import assert from "node:assert/strict";
import { test } from "node:test";

import {
  blankCharacter,
  blankLean,
  braceCharacter,
  dotRawCharacter,
  dotRaws,
  hasHiddenCharacter,
  instanceAfterAt,
  lexStateAt,
  nameEnd,
  setOptionAt,
  stringBraces,
  usesLocalInstance,
  usesSetOption,
  watchedWords,
  wordStartsAt,
} from "../src/backends/lean-kit/marker-rules.ts";

// The proof reads a string as Unicode characters, and Node reads it as UTF-16 code units. A lone surrogate has no
// reading in the proof, and a character outside the BMP is one character there and two in Node. So this test reads
// each contract in Node, as JavaScript, on generated Lean source with both, and checks every rule's answer against it.
test("each rule answers as its contract reads in Node, on source with characters outside the BMP and lone surrogates", () => {
  const pieces = [
    "sorry", "axiom", "x", " ", "\t", "\n", "\r", "-", "/", "--", "/-", "-/", "\"", "\\", "'", ".", "«", "_", "0", "x'",
    "local", "scoped", "instance", "set_option", "maxRecDepth", "pp.", "linter.x", "\u00a0", "\u2028", "\u200e",
    "\u{1F600}", "\uD800", "\uDC00", "r", "#", "r\"", "r#\"", "\"#", "\u00bb", "'a'", "'\\n'", "\\x41", "1", "0x", "e", "\u03bb",
    "\u03b1", "\u{1D538}", "\u1d62", "\u2081", "!", ".r\"", ".r#", "?", "\u2081.r\"", "(x).r\"", "s!\"", "{", "}", "throwError \"", "\\{", "panic! \"", "--", "println! \"", "dbg_trace \"", "\u00bb.r\"",
  ];
  let seed = 20261209;
  const next = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const spaces = " \t\u00a0\u2028";
  const hidden = "\u200e\u00a0\u2028";
  const watched = ["sorry", "axiom", "admit"];
  for (let n = 0; n < 3000; n++) {
    const source = Array.from({ length: 1 + next(12) }, () => pieces[next(pieces.length)]).join("");
    const blank = blankLean(source);
    const dots = dotRaws(source);
    assert.equal(dots.length, source.length, JSON.stringify(source));
    const braces = stringBraces(source);
    assert.equal(braces.length, source.length, JSON.stringify(source));
    assert.equal(blank.length, source.length, JSON.stringify(source));
    for (let k = 0; k < source.length; k++) {
      assert.equal(blank.slice(k, k + 1) === "\n", source.slice(k, k + 1) === "\n");
      assert.equal(blank.slice(k, k + 1), blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)), JSON.stringify(source));
      assert.equal(dots.slice(k, k + 1), dotRawCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2), source.slice(k + 2, k + 3)), JSON.stringify(source));
      assert.equal(braces.slice(k, k + 1), braceCharacter(lexStateAt(source, k), source.slice(k, k + 1)), JSON.stringify(source));
    }
    for (const line of [...blank.split("\n"), ...source.split("\n")]) {
      const positions = Array.from({ length: line.length }, (_, p) => p);
      const words = watchedWords(line, watched);
      for (const name of watched) assert.equal(words.includes(name), positions.some(p => wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === name), JSON.stringify(line));
      assert.ok(words.every(word => watched.includes(word)));
      assert.equal(new Set(words).size, words.length);
      assert.equal(usesLocalInstance(line, spaces), positions.some(p => instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)), JSON.stringify(line));
      assert.equal(usesSetOption(line, spaces), positions.some(p => setOptionAt(line, p, spaces)), JSON.stringify(line));
      assert.equal(hasHiddenCharacter(line, hidden), positions.some(k => hidden.indexOf(line.slice(k, k + 1)) >= 0), JSON.stringify(line));
    }
  }
});
