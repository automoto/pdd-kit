import assert from "node:assert/strict";
import { test } from "node:test";

import { readDotnetSdks } from "../src/readers/dotnet-sdks.ts";
import { isLineEnd, isTrimSpace, readSdkLines, sdkVersion, trimmed } from "../src/readers/dotnet-sdk-lines.ts";
import { printedText } from "../src/workflows/lib/printed-path.ts";

// The proofs of dotnet-sdk-lines.ts read a listing as Unicode characters, and Node reads it as UTF-16 code units. The
// readers compare a character only with a line feed, a space, [ and ], and the white space and line ends JavaScript's
// trim, \s and . know, each one code unit, so on any listing the two readings give the same lines and versions; an astral
// character and a lone surrogate, which Lean has no character for, are checked here, in Node, against the split, trim and
// regular expression the readers replaced.

test("isTrimSpace is what JavaScript's trim takes off and \\s matches, and isLineEnd what `.` doesn't match, on every code unit", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isTrimSpace(c), c.trim() === "", `U+${unit.toString(16)} trim`);
    assert.equal(isTrimSpace(c), /\s/.test(c), `U+${unit.toString(16)} \\s`);
    assert.equal(isLineEnd(c), !/./.test(c), `U+${unit.toString(16)} .`);
  }
});

/** The reading the proved reader replaced, by split, trim and a regular expression, kept here to compare the two. */
function regexReading(listing: string): { records: string[]; unread: string[] } {
  const records: string[] = [];
  const unread: string[] = [];
  for (const line of listing.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
    const listed = /^(\S+) \[.+\]$/.exec(line);
    if (listed) records.push(listed[1]!);
    else unread.push(line);
  }
  return { records, unread };
}

/** `count` texts of up to `longest` characters drawn from `alphabet`, the same every run. */
function texts(alphabet: readonly string[], count: number, longest: number): string[] {
  let seed = 0x2545f491;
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

// What a listing's lines are made of: the version's characters, the space and brackets, white space and line ends of every
// kind the rules tell apart (a tab, a no-break space, a carriage return, a line separator), an astral character and a lone
// surrogate, which Node counts in UTF-16 units and the proof in Unicode scalars.
function alphabet(): string[] {
  return ["8", ".", "0", " ", " ", "[", "]", "/", "\t", "\u00a0", "\r", "\n", "\n", "\u2028", "😀", "\ud800"];
}

test("the proved reader reads every listing as the split, trim and regular expression it replaced did, 60,000 generated listings", () => {
  for (const listing of texts(alphabet(), 60_000, 16)) assert.deepEqual(readSdkLines(listing), regexReading(listing), JSON.stringify(listing));
});

test("sdkVersion is /^(\\S+) \\[.+\\]$/'s version, and trimmed is trim, on 60,000 generated lines", () => {
  for (const line of texts(alphabet().filter(c => c !== "\n"), 60_000, 14)) {
    assert.equal(sdkVersion(line), /^(\S+) \[.+\]$/.exec(line)?.[1] ?? "", JSON.stringify(line));
    assert.equal(trimmed(line), line.trim(), JSON.stringify(line));
  }
});

test("readDotnetSdks prints what it printed before the proved reader, for every generated listing", () => {
  for (const listing of texts(alphabet(), 20_000, 16)) {
    const before = regexReading(listing);
    assert.deepEqual(readDotnetSdks(listing), { records: before.records, unread: before.unread.map(line => `"${printedText(line)}" isn't an SDK's version and folder`) }, JSON.stringify(listing));
  }
});

test("at the domain's edges: no listing, a listing of line ends only, and a dotnet --list-sdks of several SDKs", () => {
  assert.deepEqual(readSdkLines(""), { records: [], unread: [] });
  assert.deepEqual(readSdkLines("\r\n\r\n"), { records: [], unread: [] });
  assert.deepEqual(readSdkLines("8.0.404 [/usr/share/dotnet/sdk]\n9.0.101 [/usr/share/dotnet/sdk]\n10.0.100 [/home/a b/.dotnet/sdk]"),
    { records: ["8.0.404", "9.0.101", "10.0.100"], unread: [] });
  assert.equal(sdkVersion("8.0.100 [x\r]"), "");
  assert.equal(sdkVersion("8.0.100  [x]"), "");
});
