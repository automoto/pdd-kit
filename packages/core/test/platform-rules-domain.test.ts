import { test } from "node:test";
import assert from "node:assert/strict";
import { nullFile } from "../src/null-file.ts";
import { buildFor, platformLabel, platformName, rowFor } from "../src/backends/verus/platform-rules.ts";

// The platform rules are proved on strings Lean can hold, which are well-formed text. These run them in Node, as the
// installs run them, on text that also holds astral characters and unpaired surrogates, against each rule's contract
// written again in JavaScript and against the code they replaced.

const pieces = ["", "linux", "linux-", "-", "x64", "arm64", "musl", "-musl", "win32", "win32-arm64", "win32-x64", "darwin-arm64",
  "😀", "\uD83D", "\uDE00", "\uDE00\uD83D", "é", "e\u0301", " with glibc", "\n"];
const texts = [...new Set(pieces.flatMap(a => pieces.map(b => a + b)))];

const glibcLinux = (platform: string) => platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0;

test("platformLabel holds its contract in Node, and reads each name as the regular expression it replaced did", () => {
  for (const platform of texts) {
    const label = platformLabel(platform);
    assert.equal(label, glibcLinux(platform) ? `${platform} with glibc` : platform, JSON.stringify(platform));
    assert.equal(label, /^linux-[^-]+$/.test(platform) ? `${platform} with glibc` : platform, JSON.stringify(platform));
  }
  // An unpaired surrogate after linux- counts as an arch in Node, as the regular expression read it.
  assert.equal(platformLabel("linux-\uD83D"), "linux-\uD83D with glibc");
});

test("platformName holds its contract in Node on every platform and arch text", () => {
  for (const platform of pieces) for (const arch of pieces) for (const musl of [false, true])
    assert.equal(platformName(platform, arch, musl), `${platform}-${arch}${musl ? "-musl" : ""}`, JSON.stringify([platform, arch, musl]));
});

const lists = [[], ...texts.slice(0, 60).map(text => [text]), ...pieces.flatMap(a => pieces.map(b => [a, b]))];
const machines = [...pieces, "linux-x64-musl", "\uD83D-x64"];

test("buildFor holds its contract in Node and picks what the code it replaced picked, on every list and machine", () => {
  for (const platforms of lists) for (const here of machines) {
    const pick = buildFor(platforms, here);
    const found = platforms.includes(here) || (here === "win32-arm64" && platforms.includes("win32-x64"));
    assert.equal(pick.found, found, JSON.stringify([platforms, here]));
    assert.equal(pick.build, platforms.includes(here) ? here : found ? "win32-x64" : "", JSON.stringify([platforms, here]));
    const before = platforms.includes(here) ? here : here === "win32-arm64" && platforms.includes("win32-x64") ? "win32-x64" : undefined;
    assert.equal(pick.found ? pick.build : undefined, before, JSON.stringify([platforms, here]));
  }
  // An unpaired surrogate never matches the pair it is half of.
  assert.equal(buildFor(["\uD83D\uDE00"], "\uD83D").found, false);
});

test("rowFor holds its contract in Node and gives each row the patterns the code it replaced gave", () => {
  for (const platforms of lists) for (const platform of machines) {
    const row = rowFor(platform, "P", "A", platforms);
    const joins = platform === "win32-x64" && !platforms.includes("win32-arm64");
    assert.equal(row.listed, platforms.includes(platform), JSON.stringify([platform, platforms]));
    assert.equal(row.patterns, !platforms.includes(platform) ? "" : joins ? "A | P" : "P", JSON.stringify([platform, platforms]));
  }
});

test("nullFile names NUL for win32 alone, on every platform text", () => {
  for (const platform of texts) assert.equal(nullFile(platform), platform === "win32" ? "NUL" : "/dev/null", JSON.stringify(platform));
});
