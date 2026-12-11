import assert from "node:assert/strict";
import { test } from "node:test";

import { driftedNames, type GeneratedFile, isTrimmed, markedTexts, reasonOf, trimmed, trimText } from "../src/backends/lemmascript/drift-rules.ts";
import { lscWarnings } from "../src/backends/lemmascript/lsc.ts";

// The proofs of drift-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rule
// compares strings for equality, joins them, slices them at a marker's length, and trims them. Every character trim
// removes is one code unit of the Basic Multilingual Plane, and no surrogate is one, so on well-formed strings trimming by
// code units and by characters keeps the same text, and a marker matched at the start is matched in both readings.
// Lean has no character for an unpaired surrogate, so strings with lone surrogates or surrogates out of order are checked
// here against the rule as Node's own trim and startsWith state it, not against the proof. The rule takes no number from
// its callers: its only numbers are indices below a string's or an array's length.

const pieces = ["", "a", "WARNING:", "ERROR:", " ", "\t", "\r", "\u00a0", "\u2028", "\u3000", "\ufeff", "\u0085", "\u200b",
  "\u{1D518}", "\uD835", "\uDD18", "\uD800\uDC00", "\uDC00\uD800"];
const texts = pieces.flatMap(first => pieces.flatMap(second => [first + second, first + "x" + second]));

/** `text` trimmed character by character, as the proof reads it: whole code points, by the same 25 characters. */
const characterTrim = (text: string) => {
  const characters = [...text];
  let start = 0;
  while (start < characters.length && isTrimmed(characters[start]!)) start++;
  let end = characters.length;
  while (end > start && isTrimmed(characters[end - 1]!)) end--;
  return characters.slice(start, end).join("");
};

test("isTrimmed takes exactly the code units String.prototype.trim removes", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isTrimmed(c), c.trim() === "", unit.toString(16));
  }
  assert.equal(isTrimmed(""), false);
  assert.equal(isTrimmed("  "), false);
  assert.equal(isTrimmed("\u{1D518}"), false);
});

test("trimText and trimmed are String.prototype.trim on every string, and on well-formed strings the character trim the proof reads", () => {
  let checked = 0;
  for (const text of texts) {
    assert.equal(trimText(text), text.trim(), JSON.stringify(text));
    assert.equal(trimmed(text), text.trim(), JSON.stringify(text));
    if (text.isWellFormed()) assert.equal(trimmed(text), characterTrim(text), JSON.stringify(text));
    checked++;
  }
  assert.equal(checked, 648);
});

/** What lsc.ts read from lsc's output before the rule moved here: each line trimmed, those that start with the marker, and the trimmed text after it. */
const before = (lines: string[], marker: string) =>
  lines.map(line => line.trim()).filter(line => line.startsWith(marker)).map(line => line.slice(marker.length).trim());

test("markedTexts reads lsc's output lines as Node's trim and startsWith do, with astral characters and lone surrogates", () => {
  let checked = 0;
  for (const marker of ["WARNING:", "ERROR:"]) {
    for (let at = 0; at < texts.length; at++) {
      const lines = [texts[at]!, texts[(at * 7 + 3) % texts.length]!, `${texts[(at * 5 + 1) % texts.length]!}${marker}${texts[at]!}`];
      assert.deepEqual(markedTexts(lines, marker), before(lines, marker), JSON.stringify(lines));
      assert.equal(reasonOf(markedTexts(lines, marker), "fallback"), before(lines, marker).length ? before(lines, marker).join("; ") : "fallback");
      checked++;
    }
  }
  assert.equal(checked, 1296);
  assert.deepEqual(markedTexts(["\uD800WARNING: x"], "WARNING:"), []);
  assert.deepEqual(markedTexts(["\u2028WARNING:\uDC00 "], "WARNING:"), ["\uDC00"]);
});

test("driftedNames reports a file the project lacks or holds with other text, compared by UTF-16 units, lone surrogates included", () => {
  const variants = ["", "x", "x ", "\uD800", "\uDC00", "\uD800\uDC00", "\u{1D518}", "\ufeffx"];
  let checked = 0;
  for (const text of variants) {
    for (const committedText of variants) {
      for (const committed of [false, true]) {
        const file: GeneratedFile = { name: `${text}.def.lean`, text, committed, committedText };
        assert.deepEqual(driftedNames([file]), !committed || committedText !== text ? [file.name] : [], JSON.stringify(file));
        checked++;
      }
    }
  }
  assert.equal(checked, 128);
});

test("padding of any length is trimmed: lsc's readers loop rather than recurse", () => {
  const pad = " ".repeat(1_000_000);
  assert.equal(trimText(`${pad}\t x \u3000${pad}`), "x");
  assert.equal(trimText(pad), "");
  assert.deepEqual(lscWarnings(`${" ".repeat(20_000)}WARNING: x${" ".repeat(20_000)}\n${pad}`, `WARNING:${pad}`), ["x", ""]);
  assert.deepEqual(markedTexts([`${pad}ERROR:${pad}y${pad}`, pad], "ERROR:"), ["y"]);
});

test("a long output and a long file list are read in one pass, each entry appended in place", () => {
  const lines = Array.from({ length: 200_000 }, (_, at) => `WARNING: ${at % 3}`);
  const texts = markedTexts(lines, "WARNING:");
  assert.equal(texts.length, 200_000);
  assert.deepEqual(texts.slice(0, 4), ["0", "1", "2", "0"]);
  const files: GeneratedFile[] = Array.from({ length: 200_000 }, (_, at) => ({ name: `${at}.def.lean`, text: "x", committed: at % 2 === 0, committedText: "x" }));
  const names = driftedNames(files);
  assert.equal(names.length, 100_000);
  assert.deepEqual(names.slice(0, 2), ["1.def.lean", "3.def.lean"]);
});

// lsc's warnings and errors are printed: each control a terminal acts on reads as \u{…}, after a line's own ending, a
// carriage return included, is trimmed off it as the warning is read.
test("lsc's WARNING lines are read first and printed after: a CRLF line keeps no carriage return, and ESC and U+009B in one read as \\u{…}", () => {
  assert.deepEqual(lscWarnings("WARNING: non-primitive ===\r\n", ""), ["non-primitive ==="]);
  assert.deepEqual(lscWarnings("WARNING: a\u001b[2Jb\u009b31m\n", "WARNING: c\r\n"), ["a\\u{1b}[2Jb\\u{9b}31m", "c"]);
});
