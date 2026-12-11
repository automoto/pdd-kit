import assert from "node:assert/strict";
import { test } from "node:test";

import { commandAction, continuationRefused, insertionVerdict, isPlainWord, optionsEndAfter, parameterLength, pathOperand, readArgument } from "../src/shell-line-rules.ts";
import { shellQuote } from "../src/shell-lines.ts";

/**
 * shell-lines.ts decided these inline before the shell line rules decided them. These tests run each inline decision as
 * it was beside its rule, on Node's strings, and expect the same answer every time.
 */

/** ASCII, the shell's syntax, letters outside ASCII, an astral character's two halves, and each lone surrogate. */
const characters = [...Array.from({ length: 128 }, (_, code) => String.fromCharCode(code)), "é", "İ", "ı", "☃", "\u00a0", "\u2028", "\ud83d", "\ude00", "\ud800", "\udc00"];

/** What readCommand did with `c` before, `next` the character after it (undefined at the end), as the rule's codes. */
function earlierAction(c: string, next: string | undefined, started: boolean): string {
  if (c === "'" || c === "\"") return c === "'" ? "single-quote" : "double-quote";
  if (c === "\\") return "escape";
  if (c === "`") return "backtick";
  if (c === "$") return "expansion";
  if (c === "#" && !started) return "comment";
  if (c === " " || c === "\t") return "word-end";
  if (c === "\n" || c === ";" || c === "&" || c === "|") return "command-end";
  if (c === "(") return "subshell";
  if (c === ")") return "subshell-end";
  if (c === "<" && next === "<") return "here-document";
  if (c === "<" || c === ">") return next === "&" || next === ">" || next === "|" ? "redirection-pair" : "redirection";
  return "*?[~".includes(c) ? "glob" : "literal";
}

test("each character of a command, with each character after it or none, gets the action readCommand gave it", () => {
  for (const c of characters) for (const next of [...characters, undefined]) for (const started of [false, true]) {
    assert.equal(commandAction(c, next ?? "", started), earlierAction(c, next, started), JSON.stringify([c, next, started]));
  }
});

test("a line continuation is refused exactly where read() refused it", () => {
  const frames = ["command", "single", "double", "backtick", "comment", "parameter", "escape", "arithmetic"];
  for (const c of characters) for (const next of [...characters, undefined]) for (const frame of frames) {
    const earlier = c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape";
    assert.equal(continuationRefused(c, next ?? "", frame), earlier, JSON.stringify([c, next, frame]));
  }
});

test("an insertion and the end of a word decide as check() and endWord() did", () => {
  for (const inWord of [false, true]) for (const afterLoneDollar of [false, true]) for (const dash of [false, true]) for (const literal of [0, 1, 2, 7]) for (const optionsEnded of [false, true]) for (const redirect of [false, true]) {
    const earlier = !inWord || afterLoneDollar ? "not-a-word" : dash && literal === 0 && !(optionsEnded && !redirect) ? "option" : "word";
    assert.equal(insertionVerdict(inWord, afterLoneDollar, dash, literal, optionsEnded, redirect), earlier);
  }
  for (const word of ["", "-", "--", "---", "a--b", "--x", "x", "\\--"]) for (const quoted of [false, true]) for (const redirect of [false, true]) for (const optionsEnded of [false, true]) {
    const earlier = redirect ? optionsEnded : optionsEnded || (word === "--" && !quoted);
    assert.equal(optionsEndAfter(word, quoted, redirect, optionsEnded), earlier, JSON.stringify([word, quoted, redirect, optionsEnded]));
  }
});

/** A small seeded generator, so a failure names the case that fails. */
function generator(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (pieces: readonly string[], most: number) => {
    let out = "";
    const length = Math.floor(next() * (most + 1));
    for (let k = 0; k < length; k++) out += pieces[Math.floor(next() * pieces.length)]!;
    return out;
  };
}

test("a parameter expansion's length, and sh.path's operand, are as the regular expression and startsWith gave them, on 120,000 generated texts", () => {
  const text = generator(78);
  const pieces = ["$", "a", "Z", "_", "0", "9", "@", "*", "#", "?", "!", "-", "{", "}", "(", " ", "'", "é", "😀", "\ud800", "\udc00"];
  for (let run = 0; run < 120_000; run++) {
    const line = text(pieces, 8);
    for (let i = 0; i < line.length; i++) {
      const name = /^[A-Za-z_][A-Za-z0-9_]*|^[0-9@*#?$!-]/.exec(line.slice(i + 1));
      assert.equal(parameterLength(line, i), 1 + (name?.[0].length ?? 0), JSON.stringify([line, i]));
    }
    assert.equal(pathOperand(line), line.startsWith("-") ? `./${line}` : line, JSON.stringify(line));
  }
});

test("shellQuote leaves a word as the regular expression did, and every word it writes reads back as itself, on 120,000 generated words", () => {
  const word = generator(7800);
  const pieces = ["a", "Z", "0", "_", "@", "%", "+", "=", ":", ",", ".", "/", "-", "'", "\\", "\"", "$", " ", "\n", "\t", "~", "*", "?", "[", "`", "!", "#", "é", "İ", "😀", "\ud800", "\udc00"];
  for (let run = 0; run < 120_000; run++) {
    const w = word(pieces, 6);
    assert.equal(isPlainWord(w), /^[\w@%+=:,./-]+$/.test(w), JSON.stringify(w));
    const read = readArgument(shellQuote(w));
    assert.deepEqual([read.ok, read.text], [true, w], JSON.stringify(w));
  }
});
