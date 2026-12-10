import { test } from "node:test";
import assert from "node:assert/strict";

import { isAsciiLetter, isDigitCharacter, isNameCharacter, isOptionWord, isSpaceCharacter, optionNames, optionTakesValue } from "../src/backends/option-rules.ts";
import { readOptions, type ToolHelp } from "../src/backends/tool-help.ts";

// option-rules.ts replaced regular expressions with loops LemmaScript proves. Its proofs read strings as Unicode
// characters; node reads UTF-16 code units, lone surrogates included, which a proof's string can't hold. These tests run
// the rule against the code it replaced, as tool-help.ts had it, on every code unit and on generated command lines.

const regexOptionWord = (arg: string) => /^--?[^\d\s-]/u.test(arg);

function regexOptionNames(term: string): { names: string[]; takesValue: boolean } {
  const valueAt = term.search(/[<{]/);
  const head = valueAt < 0 ? term : term.slice(0, valueAt);
  return { names: head.match(/-{1,2}[A-Za-z][\w-]*/g) ?? [], takesValue: valueAt >= 0 };
}

function regexReadOptions(command: string, args: readonly string[], help: ToolHelp, forwards = false): { args: string[] } | { problem: string } {
  const options = new Map<string, boolean>([["-h", false], ["--help", false]]);
  for (const entry of help.options) {
    const { names, takesValue } = regexOptionNames(entry.term);
    for (const name of names) options.set(name, takesValue);
  }
  const listed = help.options.filter(entry => !entry.term.includes("--help")).map(entry => entry.term);
  const unknown = (name: string) => ({ problem: `${command} has no option ${name}. ${listed.length ? `Its options are ${listed.join(", ")}.` : "It takes no options."} Run ${command} --help for what each does.` });
  const read: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    if (arg === "--" && !forwards) return unknown(arg);
    if (!regexOptionWord(arg)) {
      read.push(arg);
      continue;
    }
    const equals = arg.indexOf("=");
    const name = equals < 0 ? arg : arg.slice(0, equals);
    const takesValue = options.get(name);
    if (takesValue === undefined) {
      if (!forwards) return unknown(name);
      read.push(arg);
      continue;
    }
    if (!takesValue) {
      if (equals >= 0) return { problem: `${command} ${name} takes no value: pass ${name} alone. Run ${command} --help for its options.` };
      read.push(arg);
      continue;
    }
    const value = equals >= 0 ? arg.slice(equals + 1) : args[index + 1];
    if (value === undefined || value === "" || value === "--" || regexOptionWord(value)) return { problem: `${command} ${name} needs a value. Run ${command} --help for its options.` };
    read.push(name, value);
    if (equals < 0) index++;
  }
  return { args: read };
}

/** A small seeded generator, so every run checks the same cases. */
function generator(seed: number): (n: number) => number {
  let state = seed >>> 0;
  return n => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % n;
  };
}

test("each character class is the one its regular expression matched, on every UTF-16 code unit", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isSpaceCharacter(c), /\s/.test(c), `\\s on U+${unit.toString(16)}`);
    assert.equal(isDigitCharacter(c), /\d/.test(c), `\\d on U+${unit.toString(16)}`);
    assert.equal(isAsciiLetter(c), /[A-Za-z]/.test(c), `[A-Za-z] on U+${unit.toString(16)}`);
    assert.equal(isNameCharacter(c), /[\w-]/.test(c), `[\\w-] on U+${unit.toString(16)}`);
  }
});

test("a word reads as an option exactly when /^--?[^\\d\\s-]/u matched it, on a dash or two and each code unit, astral characters and lone surrogates", () => {
  const words = ["", "-", "--", "---", "-1", "--1", "- x", "--\tx", "-\u3000", "--\ufeff", "-x", "--x", "---x", "-=1", "--=v", "--çheck", "-😀", "--😀", "-\uD83D", "--\uDE00", "-\uDE00\uD83D", "😀-", "x--y"];
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    words.push(`-${c}`, `--${c}`, `-${c}x`, `--${c}=v`);
  }
  for (const word of words) assert.equal(isOptionWord(word), regexOptionWord(word), JSON.stringify(word));
});

test("an option term's names and whether it takes a value are the ones the regular expressions read, on pdd-kit's own terms and generated ones", () => {
  const terms = ["-h, --help", "--crate <dir>", "--kind {spec|code}", "--input <file>…", "--max <n>", "--check <command>", "-deadlock", "--config <file>", "---x", "-a--b", "--x_y-z <v> --late", "{a|-b}"];
  const pieces = ["-", "--", "<", "{", ">", "}", "a", "Z", "_", "0", " ", ",", "|", "é", "😀", "\uD800", "x-y", "-h", "--help"];
  const pick = generator(0x5eed);
  for (let n = 0; n < 3000; n++) {
    let term = "";
    const length = 1 + pick(8);
    for (let k = 0; k < length; k++) term += pieces[pick(pieces.length)];
    terms.push(term);
  }
  for (const term of terms) {
    const expected = regexOptionNames(term);
    assert.deepEqual(optionNames(term), expected.names, JSON.stringify(term));
    assert.equal(optionTakesValue(term), expected.takesValue, JSON.stringify(term));
  }
});

test("a command line reads to the same words or the same message as before, on generated command lines, forwarded or not", () => {
  const screens: ToolHelp[] = [
    ["--crate <dir>", "--quiet", "--kind {spec|code}"],
    ["--config <file>"],
    [],
    ["-h, --help", "--count <n>", "-v, --verbose"],
    ["--x", "--x <v>"],
  ].map(options => ({ summary: "", usage: "", options: options.map(term => ({ term, description: "" })), exitCodes: [], example: "", expectedOutput: "" }));
  const words = ["--", "-", "-h", "--help", "--crate", "--crate=d", "--crate=", "--crate=--quiet", "--quiet", "--quiet=1", "--kind=spec", "--kind", "spec", "--count", "-3", "-v", "--verbose", "--config=a.cfg", "--config", "a.cfg", "--x", "--x=1", "--workers", "--workers=4", "x", "", "--çheck", "-😀", "\uD800", "--\uDE00", "--=v", "-=1", "a=b", "-1"];
  const pick = generator(0xc0ffee);
  for (let n = 0; n < 4000; n++) {
    const args: string[] = [];
    const length = pick(6);
    for (let k = 0; k < length; k++) args.push(words[pick(words.length)]!);
    const help = screens[pick(screens.length)]!;
    for (const forwards of [false, true]) {
      assert.deepEqual(readOptions("x", args, help, forwards), regexReadOptions("x", args, help, forwards), JSON.stringify({ args, options: help.options.map(entry => entry.term), forwards }));
    }
  }
});
