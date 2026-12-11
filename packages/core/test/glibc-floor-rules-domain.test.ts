import assert from "node:assert/strict";
import { test } from "node:test";

import { atLeastFrom, floorIndex, glibcAtLeast, glibcVersions, machineOf, platformOf, readableFrom, versionEnd, versionEndOf, versionsFrom } from "../src/glibc-floor-rules.ts";

// glibc-floor-rules.ts's proofs read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules
// compare a string only with ASCII text, at ASCII characters, so on a well-formed string the two readings give the same
// versions; this test runs each rule in Node, lone surrogates included, against the expressions glibc-floor.mjs used
// before.

/** The versions glibc-floor.mjs read from readelf's text before. */
const regexVersions = (text: string) => [...text.matchAll(/Name: GLIBC_([0-9]+(?:\.[0-9]+)+)\b/g)].map(match => match[1]!);

/** glibc-floor.mjs's comparison before: whether `a` is newer than `b`, a missing field 0. */
const newer = (a: string, b: string) => {
  const [x, y] = [a, b].map(v => v.split(".").map(Number));
  for (let i = 0; i < Math.max(x!.length, y!.length); i++) if ((x![i] ?? 0) !== (y![i] ?? 0)) return (x![i] ?? 0) > (y![i] ?? 0);
  return false;
};

/** glibc-floor.mjs's choice before: the first version no later one is newer than. */
const oldFloor = (versions: string[]) => {
  let best = -1;
  for (let k = 0; k < versions.length; k++) if (best < 0 || newer(versions[k]!, versions[best]!)) best = k;
  return best;
};

/** glibc-floor.mjs's platform before, from the header's bytes. */
const oldPlatform = (head: Buffer) => ({ 62: "linux-x64", 183: "linux-arm64" } as Record<number, string>)[head[5] === 2 ? head.readUInt16BE(18) : head.readUInt16LE(18)] ?? "";

const pieces = ["Name: GLIBC_", "Name: ", "GLIBC_", "2", "17", "0", ".", "x", "A", "Z", "z", "_", "-", " ", "\n", "PRIVATE", "😀", "\ud800", "\udc00", "é"];

/** Every text of up to `n` of `pieces`. */
function* texts(n: number): Generator<string> {
  yield "";
  if (n === 0) return;
  for (const shorter of texts(n - 1)) for (const piece of pieces) if (shorter.split("").length < 40) yield shorter + piece;
}

let seed = 20261211;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;

test("glibcVersions reads readelf's text as the regular expression glibc-floor.mjs used did, and as its definition says", () => {
  const seen = new Set<string>();
  for (const text of texts(4)) {
    if (seen.has(text)) continue;
    seen.add(text);
    const read = glibcVersions(text);
    assert.deepEqual(read, regexVersions(text), JSON.stringify(text));
    assert.deepEqual(read, versionsFrom(text, 0), JSON.stringify(text));
    // Each version read reads as a number at every field, and isn't empty.
    for (const version of read) assert.ok(readableFrom(version, 0) && version !== "", JSON.stringify(text));
  }
  assert.ok(seen.size > 60_000, `only ${seen.size} texts`);
  // Seeded texts of readelf's own lines, some changed, longer than the pieces above reach.
  for (let n = 0; n < 20_000; n++) {
    const lines = Array.from({ length: 1 + Math.floor(random() * 6) }, () => {
      const version = Array.from({ length: 1 + Math.floor(random() * 4) }, () => String(Math.floor(random() * 40))).join(".");
      return `  0x00${n % 10}0:   Name: GLIBC_${version}${pick(["", "", "x", "A", "z", ".", "_", "-", " ", "\ud800", "😀"])}  Flags: none  Version: ${n % 7}`;
    });
    const text = lines.join("\n");
    assert.deepEqual(glibcVersions(text), regexVersions(text), JSON.stringify(text));
  }
});

test("versionEndOf ends a version where its definition does, from every place in every text", () => {
  for (const text of ["", "2", "2.17", "2.17x", "2.17.3x", "2.38.", "2..3", "12.0.1 ", "2._", "x2.1", "😀2.1", "2.1\ud800", "2.17.3_"]) {
    for (let p = 0; p <= text.length + 1; p++) assert.equal(versionEndOf(text, p), versionEnd(text, p), `${JSON.stringify(text)} at ${p}`);
  }
});

test("floorIndex picks the version glibc-floor.mjs picked, and meets its contract", () => {
  for (let n = 0; n < 120_000; n++) {
    const versions = Array.from({ length: Math.floor(random() * 6) }, () =>
      Array.from({ length: 1 + Math.floor(random() * 3) }, () => pick(["0", "00", "1", "2", "4", "5", "6", "9", "17", "017", "34", "38", "59", "96", "100"])).join("."));
    const best = floorIndex(versions);
    assert.equal(best, oldFloor(versions), JSON.stringify(versions));
    assert.equal(best < 0, versions.length === 0);
    if (best < 0) continue;
    for (let j = 0; j < versions.length; j++) {
      assert.ok(atLeastFrom(versions[best]!, versions[j]!, 0), JSON.stringify(versions));
      if (j < best) assert.ok(!atLeastFrom(versions[j]!, versions[best]!, 0), JSON.stringify(versions));
      // The order is the old one: a version is newer exactly when the other isn't at least it.
      assert.equal(newer(versions[j]!, versions[best]!), !glibcAtLeast(versions[best]!, versions[j]!), JSON.stringify(versions));
    }
    // A glibc is at least the floor exactly when it is at least every version.
    const host = pick(["2.4", "2.17", "2.34", "2.38", "2.39", "3", "0", "17.0.1"]);
    assert.equal(atLeastFrom(host, versions[best]!, 0), versions.every(version => atLeastFrom(host, version, 0)), `${host} ${JSON.stringify(versions)}`);
  }
});

test("machineOf reads the machine field as Buffer does, and platformOf names the platform glibc-floor.mjs named, for every byte order and machine", () => {
  const head = Buffer.alloc(20);
  for (const data of [0, 1, 2, 3]) {
    for (let low = 0; low < 256; low++) {
      for (let high = 0; high < 256; high++) {
        head[5] = data;
        head[18] = low;
        head[19] = high;
        assert.equal(machineOf(data, low, high), data === 2 ? head.readUInt16BE(18) : head.readUInt16LE(18));
        assert.equal(platformOf(data, low, high), oldPlatform(head));
      }
    }
  }
});

test("the readers run as loops: texts and versions of 200,000 characters don't run out of stack", () => {
  const text = "Name: GLIBC_2.17 ".repeat(12_000);
  assert.equal(glibcVersions(text).length, 12_000);
  const long = `${"1.".repeat(100_000)}1`;
  assert.equal(versionEndOf(long, 0), long.length);
  assert.equal(floorIndex([long, "2.17"]), 1);
});
