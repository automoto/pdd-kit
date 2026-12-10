import assert from "node:assert/strict";
import { test } from "node:test";

import { decodedFrom, decodeEntities, inClass, readTag, tagOf, type TagReading } from "../src/plans/outline-rules.ts";
import { openingTag, type OpeningTag } from "../src/plans/plan-outline.ts";

// The proofs of outline-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The
// readers count positions, so an astral character is one position in Lean and two here. Each class the readers test
// holds for an astral character exactly when it holds for each of its halves: no space, letter, digit or name character
// is astral, and a value's characters are anything but a space, `/`, `>` or the quote. So no reader stops inside a
// surrogate pair, both readings cut the line at the same characters, and the proof's result holds in Node. Lean has no
// character for an unpaired surrogate, so lines with lone surrogates are checked here directly: each loop gives what its
// reader gives, as its contract states. The numbers are positions in a line, which no precision limit reaches.
//
// A numeric reference is read by String.fromCodePoint, trusted and opaque in the proofs. For a code point from D800 to
// DFFF it gives a lone surrogate, even from ASCII text such as `&#xD800;`: no Lean string holds that, so the proof says
// nothing about such a result, and the cases below pin it in Node. Above U+10FFFF it throws a RangeError.

/**
 * The pieces the generated lines are made of: each character class the readers test, each kind of reference, spaces
 * JavaScript's `\s` reads and two it doesn't (U+0085 and U+180E), astral characters and lone surrogates.
 */
const pieces = [
  "<", ">", "/>", "/", "=", "\"", "'", " ", "\t", "\u00a0", "\u3000", "\u2028", "\ufeff", "\u0085", "\u180e", "a", "Z", "0", "_", "-", ":", ".", "&", "#", "x",
  "X", ";", "amp", "LT", "quot", "nbsp", "copy", "AmP", "QuOt", "APOS", "Gt", "nBsP", "#x41", "#X1F600", "#66", "details", "summary", "\u{1F600}", "\uD800",
  "\uDC00", "\uDC00\uD800",
];

/** A small seeded generator, so a failing case is found again from its seed. */
function random(seed: number) {
  let state = seed >>> 0;
  return (bound: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) % bound);
  };
}

/** `count` lines of up to `most` pieces, half of them opening with a tag's start so the attribute loop runs. */
function lines(seed: number, count: number, most: number): string[] {
  const next = random(seed);
  const starts = ["", "<details", " <summary", "<a"];
  return Array.from({ length: count }, () => {
    const length = next(most + 1);
    return starts[next(starts.length)]! + Array.from({ length }, () => pieces[next(pieces.length)]!).join("");
  });
}

const generated = lines(1206, 20000, 14);

/** What `read` gives, or the kind of error it throws: a reference past U+10FFFF throws in every reader. */
function outcome<T>(read: () => T): T | string {
  try {
    return read();
  } catch (error) {
    return (error as Error).constructor.name;
  }
}

/** The reading of a tag as plan check gets it, comparable with `deepEqual`. */
const shown = (tag: OpeningTag | undefined) => tag && { ...tag, attributes: [...tag.attributes] };

// The readers this file replaced, as they were: regular expressions over UTF-16 code units. The one change is the
// lookup of a name: the old reader looked a name up in an object literal, so a name Object.prototype holds, such as
// `&constructor;`, read as that member's text. A name HTML doesn't give here is now kept as written, like any other.
const entities: Record<string, string> = { quot: "\"", amp: "&", lt: "<", gt: ">", apos: "'", nbsp: "\u00a0" };
const regexDecode = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (whole, hex: string | undefined, decimal: string | undefined, name: string | undefined) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : decimal ? String.fromCodePoint(Number(decimal)) : Object.hasOwn(entities, name!.toLowerCase()) ? entities[name!.toLowerCase()]! : whole);

function regexOpeningTag(line: string): OpeningTag | undefined {
  const opened = /^\s*<([A-Za-z][\w-]*)/.exec(line);
  if (!opened) return undefined;
  const attributes = new Map<string, string>();
  let at = opened[0].length;
  while (at < line.length) {
    while (/\s/.test(line[at] ?? "")) at++;
    if (line.startsWith("/>", at)) return { name: opened[1]!, attributes, selfClosing: true, rest: line.slice(at + 2) };
    if (line[at] === ">") return { name: opened[1]!, attributes, selfClosing: false, rest: line.slice(at + 1) };
    const name = /^[A-Za-z_:][\w:.-]*/.exec(line.slice(at))?.[0];
    if (!name) return undefined;
    at += name.length;
    while (/\s/.test(line[at] ?? "")) at++;
    if (line[at] !== "=") {
      attributes.set(name, "");
      continue;
    }
    at++;
    while (/\s/.test(line[at] ?? "")) at++;
    const quote = line[at];
    if (quote === "\"" || quote === "'") {
      const end = line.indexOf(quote, at + 1);
      if (end < 0) return undefined;
      attributes.set(name, regexDecode(line.slice(at + 1, end)));
      at = end + 1;
    } else {
      const value = /^[^\s/>]+/.exec(line.slice(at))?.[0] ?? "";
      attributes.set(name, regexDecode(value));
      at += value.length;
    }
  }
  return undefined;
}

test("each character class is the regular expression it replaced, on every UTF-16 code unit", () => {
  // The kinds, in inClass's order: hex digit, digit, letter, space, tag name, attribute name's first and later
  // characters, unquoted value, and anything but each quote. Without the u flag, each reads one code unit.
  const classes = [/[0-9a-f]/i, /\d/, /[A-Za-z]/, /\s/, /[\w-]/, /[A-Za-z_:]/, /[\w:.-]/, /[^\s/>]/, /[^"]/, /[^']/];
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    classes.forEach((pattern, kind) => assert.equal(inClass(c, kind), pattern.test(c), `kind ${kind}, U+${unit.toString(16)}`));
  }
  for (const kind of classes.keys()) for (const text of ["", "ab", "\u{1F600}"]) assert.equal(inClass(text, kind), false);
});

test("each loop gives what its reader gives, on lines with astral characters and lone surrogates", () => {
  let surrogates = 0;
  let tags = 0;
  for (const line of generated) {
    if (!line.isWellFormed()) surrogates++;
    assert.equal(outcome(() => decodeEntities(line)), outcome(() => decodedFrom(line, 0)), JSON.stringify(line));
    const reading: TagReading | string = outcome(() => readTag(line));
    assert.deepEqual(reading, outcome(() => tagOf(line)), JSON.stringify(line));
    if (typeof reading !== "string" && reading.ok) tags++;
  }
  assert.ok(surrogates > 1000 && tags > 1000, `${surrogates} lines with a lone surrogate, ${tags} tags read`);
});

test("decoding and the tag reading agree with the regular expressions they replaced", () => {
  for (const line of generated) {
    assert.equal(outcome(() => decodeEntities(line)), outcome(() => regexDecode(line)), JSON.stringify(line));
    assert.deepEqual(outcome(() => shown(openingTag(line))), outcome(() => shown(regexOpeningTag(line))), JSON.stringify(line));
  }
});

test("each name one letter off one of the six, short or long, reads as the old reader read it", () => {
  const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let checked = 0;
  for (const word of ["quot", "amp", "lt", "gt", "apos", "nbsp"]) {
    const near = new Set<string>();
    for (let at = 0; at <= word.length; at++) {
      if (at < word.length) near.add(word.slice(0, at) + word.slice(at + 1));
      for (const letter of letters) {
        near.add(word.slice(0, at) + letter + word.slice(at));
        if (at < word.length) near.add(word.slice(0, at) + letter + word.slice(at + 1));
      }
    }
    for (const name of near) {
      const text = `&${name};`;
      assert.equal(decodeEntities(text), regexDecode(text), text);
      checked++;
    }
  }
  assert.ok(checked > 1500, `${checked} names`);
});

test("a line that opens no tag reads as the one empty reading", () => {
  for (const line of ["", "see <details>", "<details class=\"x>", "<1>", "<a b=\"c\"", "<a !>"]) {
    assert.deepEqual(readTag(line), { ok: false, name: "", names: [], values: [], selfClosing: false, rest: "" }, line);
  }
});

test("a name Object.prototype holds is kept as written, where the old lookup read the member", () => {
  for (const name of ["constructor", "toString", "valueOf", "hasOwnProperty", "isPrototypeOf"]) {
    assert.equal(decodeEntities(`&${name};`), `&${name};`);
    assert.equal(openingTag(`<a title="&${name};">`)?.attributes.get("title"), `&${name};`);
  }
});

test("a numeric reference to a surrogate gives that lone surrogate, as decoding always has", () => {
  const cases: [string, string][] = [["&#xD800;", "\uD800"], ["&#55296;", "\uD800"], ["&#xdfff;", "\uDFFF"], ["a&#57343;b", "a\uDFFFb"]];
  for (const [text, decoded] of cases) {
    assert.equal(decodeEntities(text), decoded, text);
    assert.equal(regexDecode(text), decoded, text);
    assert.equal(openingTag(`<a title="${text}">`)?.attributes.get("title"), decoded, text);
  }
});

test("a numeric reference past U+10FFFF throws a RangeError, as decoding always has", () => {
  for (const text of ["&#x110000;", "&#1114112;", "&#99999999999999999999999;"]) {
    assert.throws(() => decodeEntities(text), RangeError);
    assert.throws(() => regexDecode(text), RangeError);
  }
  assert.equal(decodeEntities("&#x10FFFF;&#1114111;"), "\u{10FFFF}\u{10FFFF}");
});

test("plan check's readers are loops, so a line of a million characters reads without a deep stack", () => {
  const long = "&amp;".repeat(200000);
  assert.equal(decodeEntities(long), "&".repeat(200000));
  const tag = readTag(`<details ${"a ".repeat(500000)}>`);
  assert.equal(tag.ok && tag.names.length, 500000);
});
