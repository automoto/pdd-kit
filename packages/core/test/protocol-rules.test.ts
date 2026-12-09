import "./support/setup.ts";
import assert from "node:assert/strict";
import { posix, win32 } from "node:path";
import { test } from "node:test";

import { insideFolder, negotiateVersion } from "../src/mcp/protocol-rules.ts";

/**
 * The proofs read a string as Unicode characters, while JavaScript reads UTF-16 units: an astral character is one
 * character in Lean and two units here. The version rule only compares whole strings, and the roots rule only compares a
 * path's start with `..`, `/` and `\`, so the proof holds in Node for every string both readings can hold, astral
 * characters included. A string with a lone surrogate isn't a Lean string; for it, these tests pin each contract as Node
 * runs it.
 */
const pieces = ["", ".", "..", "/", "\\", "a", "..cache", "\u{1F600}", "\uD83D", "\uDE00", ".\uD83D", "\u{1F600}."];

/** Every text of up to `n` pieces, in a fixed order. */
function texts(n: number): string[] {
  const all = new Set<string>([""]);
  let layer = [""];
  for (let length = 1; length <= n; length++) {
    layer = layer.flatMap(prefix => pieces.map(piece => prefix + piece));
    for (const text of layer) all.add(text);
  }
  return [...all];
}

test("the roots rule answers as its contract says for paths with astral characters and lone surrogates", () => {
  const paths = texts(4);
  assert.ok(paths.length > 10_000);
  for (const path of paths) {
    for (const absolute of [false, true]) {
      const contract = path === "" || (!absolute && path !== ".." && path.indexOf("../") !== 0 && path.indexOf("..\\") !== 0);
      assert.equal(insideFolder(path, absolute), contract, `${JSON.stringify(path)} ${absolute}`);
    }
  }
});

test("the roots rule reads what path.relative writes for folders named with astral characters and lone surrogates", () => {
  const names = ["a", "..cache", "\u{1F600}", "\uD83D", "\uDE00", "\u{1F600}\uD83D", ".\u{1F600}", "..\u{1F600}"];
  const folders = [[], ...names.map(name => [name]), ...names.flatMap(first => names.map(second => [first, second]))];
  for (const [path, root] of [[posix, "/r"], [win32, "C:\\r"]] as const) {
    for (const parts of folders) {
      const folder = path.join(root, ...parts);
      const relativePath = path.relative(root, folder);
      assert.equal(insideFolder(relativePath, path.isAbsolute(relativePath)), true, `${JSON.stringify(folder)} is inside ${root}`);
      const outside = path.join(root, "..", ...parts);
      const back = path.relative(root, outside);
      assert.equal(insideFolder(back, path.isAbsolute(back)), false, `${JSON.stringify(outside)} is outside ${root}`);
    }
  }
});

test("the version rule answers as its contract says for versions with astral characters and lone surrogates", () => {
  const versions = ["2025-11-25", "2025-06-18\u{1F600}", "\uD83D", "2024-11-05\uDE00"];
  const requests = [...versions, "", "2025-06-18", "2025-06-18\uD83D", "\uDE00", "\u{1F600}", "2024-11-05\uD83D\uDE00"];
  for (let count = 1; count <= versions.length; count++) {
    const offered = versions.slice(0, count);
    for (const requested of requests) {
      const answer = negotiateVersion(offered, requested);
      const spoken = offered.some(version => version === requested);
      assert.equal(answer, spoken ? requested : offered[0], `${JSON.stringify(requested)} of ${JSON.stringify(offered)}`);
      assert.ok(offered.some(version => version === answer));
    }
  }
});
