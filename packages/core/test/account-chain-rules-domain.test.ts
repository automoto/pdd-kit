import assert from "node:assert/strict";
import { dirname, resolve, sep } from "node:path";
import { test } from "node:test";

import { chainOf, isMine } from "../src/backends/verus/account-folder-rules.ts";
import { seeded } from "./support/seeded.ts";

// verus/account-folder-rules.ts's chainOf and isMine decide what account.ts's privateChain decided inline: the folders
// it looks at, in order, and which of them are the account's own. This test holds them to the code they replaced, kept
// below, on leaves and own folders drawn from a fixed seed, with resolve and dirname as account.ts reads paths.

/** privateChain's chain before account-folder-rules.ts. */
function oldChain(leaves: readonly string[]): string[] {
  const chain: string[] = [];
  for (const leaf of leaves) {
    const path: string[] = [];
    for (let at = resolve(leaf); ; at = dirname(at)) {
      path.unshift(at);
      if (dirname(at) === at) break;
    }
    for (const folder of path) if (!chain.includes(folder)) chain.push(folder);
  }
  return chain;
}

/** privateChain's chain now: each leaf's folders, where each leaf's start, and chainOf. */
function newChain(leaves: readonly string[]): string[] {
  const folders: string[] = [];
  const starts: boolean[] = [];
  for (const leaf of leaves) {
    const path: string[] = [];
    for (let at = resolve(leaf); ; at = dirname(at)) {
      path.unshift(at);
      if (dirname(at) === at) break;
    }
    path.forEach((folder, at) => {
      folders.push(folder);
      starts.push(at === 0);
    });
  }
  return chainOf(folders, starts);
}

const oldMine = (folder: string, own: string, separator: string) => folder === own || folder.startsWith(`${own}${separator}`);

test("chainOf gives the folders privateChain looked at before, in the same order, on leaves from a fixed seed", () => {
  const draw = seeded(106);
  const parts = ["a", "b", "ab", "a-b", "..", ".", "é", "😀", "targets", "abc"];
  for (let k = 0; k < 20_000; k++) {
    const leaves = Array.from({ length: 1 + draw(4) }, () => `/${Array.from({ length: draw(5) }, () => parts[draw(parts.length)]!).join("/")}`);
    assert.deepEqual(newChain(leaves), oldChain(leaves), JSON.stringify(leaves));
  }
});

test("isMine says what the folder test said before, on folders and own folders from a fixed seed, siblings, prefixes and either separator included", () => {
  const draw = seeded(1106);
  const parts = ["s", "targets", "abc", "abc-plain", "abcd", "", "é", "😀"];
  let mine = 0;
  for (let k = 0; k < 100_000; k++) {
    const separator = draw(2) === 0 ? "/" : "\\";
    const own = Array.from({ length: 1 + draw(3) }, () => parts[draw(parts.length)]!).join(separator);
    const folder = draw(3) === 0 ? own : Array.from({ length: draw(5) }, () => parts[draw(parts.length)]!).join(separator);
    const near = draw(2) === 0 ? folder : `${own}${[separator, "", "-plain", `${separator}x`][draw(4)]!}`;
    const old = oldMine(near, own, separator);
    assert.equal(isMine(near, own, separator), old, JSON.stringify({ near, own, separator }));
    if (old) mine++;
  }
  assert.ok(mine > 20_000, `only ${mine} folders were the account's own`);
  assert.equal(isMine(`${process.cwd()}${sep}x`, process.cwd(), sep), true);
});
