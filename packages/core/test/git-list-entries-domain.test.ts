import assert from "node:assert/strict";
import { test } from "node:test";

import { readNulList } from "../src/readers/git-list.ts";
import { readEntries } from "../src/readers/git-list-entries.ts";
import { printedText } from "../src/workflows/lib/printed-path.ts";

// The proofs of git-list-entries.ts read a listing as Unicode characters, and Node reads it as UTF-16 code units. The
// reader compares a character only with the NUL, one code unit in both, and cuts the listing only next to a NUL, so on any
// listing the two readings give the same entries; an astral character and a lone surrogate, which Lean has no character
// for, are checked here, in Node, against the split the reader replaced.

/** The reading the proved reader replaced, by split, kept here to compare the two. */
function splitReading(text: string): { records: string[]; empties: number[]; rest: string } {
  if (text === "") return { records: [], empties: [], rest: "" };
  const parts = text.split("\0");
  const rest = parts.pop()!;
  const records: string[] = [];
  const empties: number[] = [];
  for (const [at, part] of parts.entries()) {
    if (part === "") empties.push(at + 1);
    else records.push(part);
  }
  return { records, empties, rest };
}

/** The listing reader as it was before the proved reader, kept here to compare the two. */
function readNulListBefore(text: string): { records: string[]; unread: string[] } {
  if (text === "") return { records: [], unread: [] };
  const parts = text.split("\0");
  const last = parts.pop()!;
  const unread: string[] = [];
  if (last !== "") unread.push(`"${printedText(last)}" ends the listing without a NUL, so it may be cut short`);
  const records: string[] = [];
  for (const [at, part] of parts.entries()) {
    if (part === "") unread.push(`entry ${at + 1} is empty, which git never lists`);
    else records.push(part);
  }
  return { records, unread };
}

/** `count` texts of up to `longest` characters drawn from `alphabet`, the same every run. */
function texts(alphabet: readonly string[], count: number, longest: number): string[] {
  let seed = 0x9e3779b9;
  const next = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed;
  };
  const out: string[] = [];
  for (let n = 0; n < count; n++) {
    let text = "";
    const length = next() % (longest + 1);
    for (let k = 0; k < length; k++) text += alphabet[next() % alphabet.length];
    out.push(text);
  }
  return out;
}

// NULs, names with spaces and line ends, an astral character and a lone surrogate: Node counts the last two in UTF-16 units
// and the proof in Unicode scalars, and a NUL is one unit in both, so the entries are the same.
function alphabet(): string[] {
  return ["\0", "\0", "a", "b", " ", "\n", "\r", "é", "😀", "\ud800"];
}

test("the proved reader, with the NUL as its separator, reads every listing as the split it replaced did, 50,000 generated listings", () => {
  for (const text of texts(alphabet(), 50_000, 12)) assert.deepEqual(readEntries(text, "\0"), splitReading(text), JSON.stringify(text));
});

test("readNulList prints what it printed before the proved reader, words and order, for every generated listing", () => {
  for (const text of texts(alphabet(), 20_000, 12)) assert.deepEqual(readNulList(text), readNulListBefore(text), JSON.stringify(text));
  assert.deepEqual(readNulList(new TextEncoder().encode("a.c\0b\0")), { records: ["a.c", "b"], unread: [] });
  assert.deepEqual(readNulList(new Uint8Array([0x61, 0xff, 0x00])), { records: [], unread: ["the listing isn't UTF-8, so a name in it can't be read as git wrote it"] });
});

test("at the domain's edges: a lone NUL, NULs only, and a long listing", () => {
  assert.deepEqual(readEntries("\0", "\0"), { records: [], empties: [1], rest: "" });
  assert.deepEqual(readEntries("\0\0\0", "\0"), { records: [], empties: [1, 2, 3], rest: "" });
  assert.deepEqual(readEntries("x", "\0"), { records: [], empties: [], rest: "x" });
  const many = Array.from({ length: 10_000 }, (_, k) => `src/f${k}.c\0`).join("");
  assert.equal(readEntries(many, "\0").records.length, 10_000);
});
