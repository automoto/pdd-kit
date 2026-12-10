import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { temporary } from "../packages/core/test/support/hermetic.ts";
import { collect } from "../scripts/tools/pack-zip.mjs";

// pack-zip packs each tool folder of a tool set release. A link it packs must land inside the folder, both as its
// target reads and on disk, since an installed tool follows it.
const scratch = temporary("pdd-kit-pack-zip-");

/** A tool folder with b/file, b/c/, and a folder beside it; `links` are [name, target] pairs made inside the tool folder. */
const toolFolder = (name: string, links: [string, string][]) => {
  const root = join(scratch, name, "root");
  mkdirSync(join(root, "b", "c"), { recursive: true });
  mkdirSync(join(scratch, name, "outside"), { recursive: true });
  writeFileSync(join(root, "b", "file"), "inside\n");
  writeFileSync(join(scratch, name, "outside", "file"), "outside\n");
  for (const [link, target] of links) symlinkSync(target, join(root, link));
  return root;
};

const skip = process.platform === "win32" ? "a tool set packs links only on Linux and macOS" : false;

test("pack-zip packs a link that lands inside the folder, and a name that merely starts with ..", { skip }, () => {
  const root = toolFolder("inside", [["a", "b/file"], ["b/up", "../b/file"]]);
  writeFileSync(join(root, "..cache"), "a file\n");
  const links = collect(root, "linux-x64").filter(entry => entry.kind === "link").map(entry => `${entry.name} -> ${entry.target}`);
  assert.deepEqual(links, ["a -> b/file", "b/up -> ../b/file"]);
});

test("pack-zip refuses a link that leaves the folder as its target reads", { skip }, () => {
  for (const [link, target] of [["up", ".."], ["out", "../outside/file"], ["through", "b/../../outside/file"], ["b/deeper", "../../outside/file"]] as [string, string][]) {
    const root = toolFolder(`reads-${link.replace("/", "-")}`, [[link, target]]);
    assert.throws(() => collect(root, "linux-x64"), /outside the folder/, `${link} -> ${target}`);
  }
});

test("pack-zip refuses a link that reads inside but lands outside through another link, and a dangling link", { skip }, () => {
  // b/c/hop lands on b, inside. `a` reads as b/c/hop/../../outside, which is b/outside, inside; on disk, hop/.. is the
  // tool folder, and its ../outside is the folder beside it.
  const through = toolFolder("through-link", [["b/c/hop", ".."], ["a", "b/c/hop/../../outside"]]);
  assert.throws(() => collect(through, "linux-x64"), /a links to b\/c\/hop\/\.\.\/\.\.\/outside, which lands outside the folder through another link/);
  const dangling = toolFolder("dangling", [["a", "b/missing"]]);
  assert.throws(() => collect(dangling, "linux-x64"), /isn't there/);
});
