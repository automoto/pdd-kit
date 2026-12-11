import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { temporary } from "../packages/core/test/support/hermetic.ts";

// scripts/tools/lean/split.mjs splits a staged folder into the staged folders of an archive in parts. Here it runs on a
// small folder with a budget of 6 bytes.
const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts/tools/lean/split.mjs");

/** A staged folder holding `files`, each with its text, and the split of it at `budget` bytes into `<dir>/out.part<N>`. */
function split(files: Record<string, string>, budget: string, folders: readonly string[] = []) {
  const dir = temporary("pdd-kit-lean-split-");
  const staged = join(dir, "staged");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(staged, path)), { recursive: true });
    writeFileSync(join(staged, path), text);
  }
  for (const folder of folders) mkdirSync(join(staged, folder), { recursive: true });
  const run = spawnSync(process.execPath, [script, staged, budget, join(dir, "out")], { encoding: "utf8" });
  return { dir, status: run.status, stderr: run.stderr };
}

/** Every file of a part, by its path there, and every empty folder, with a / after it. */
function contents(part: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    const entries = readdirSync(dir);
    if (entries.length === 0 && dir !== part) found.push(`${relative(part, dir).split("\\").join("/")}/`);
    for (const entry of entries) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(part, path).split("\\").join("/"));
    }
  };
  walk(part);
  return found.sort();
}

const manifest = `${JSON.stringify({ tool: "lemmascript-lake" })}\n`;

test("the files that split by size fill parts of at most the budget in path order, and part 1 holds the licenses, the empty folders and the manifest outside it", () => {
  const { dir, status, stderr } = split({ "a": "aaa", "b/c": "ccc", "d": "ddddd", "licenses/LICENSE": "x".repeat(100), "pdd-kit-build.json": manifest }, "6", ["refs/heads"]);
  assert.equal(status, 0, stderr);
  assert.deepEqual(contents(join(dir, "out.part1")), ["a", "b/c", "licenses/LICENSE", "pdd-kit-build.json", "refs/heads/"]);
  assert.deepEqual(contents(join(dir, "out.part2")), ["d", "pdd-kit-build.part2.json"]);
  assert.equal(existsSync(join(dir, "out.part3")), false);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "out.part1", "pdd-kit-build.json"), "utf8")), { tool: "lemmascript-lake", part: 1, parts: 2 });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "out.part2", "pdd-kit-build.part2.json"), "utf8")), { tool: "lemmascript-lake", part: 2, parts: 2 });
  assert.equal(readFileSync(join(dir, "out.part2", "d"), "utf8"), "ddddd");
});

test("a folder whose only files ride first is one part", () => {
  const { dir, status, stderr } = split({ "licenses/LICENSE": "x".repeat(100), "pdd-kit-build.json": manifest }, "6");
  assert.equal(status, 0, stderr);
  assert.deepEqual(contents(join(dir, "out.part1")), ["licenses/LICENSE", "pdd-kit-build.json"]);
  assert.equal(existsSync(join(dir, "out.part2")), false);
});

test("a file that splits by size and passes the budget stops the split before any part is written; a license that does is placed", () => {
  const refused = split({ "a": "aaa", "b": "bbbbbbb", "pdd-kit-build.json": manifest }, "6");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /b is 7 bytes, more than a part's 6/);
  assert.equal(existsSync(join(refused.dir, "out.part1")), false);
  const license = split({ "a": "aaa", "licenses/LICENSE": "x".repeat(7), "pdd-kit-build.json": manifest }, "6");
  assert.equal(license.status, 0, license.stderr);
  assert.deepEqual(contents(join(license.dir, "out.part1")), ["a", "licenses/LICENSE", "pdd-kit-build.json"]);
});

test("a budget that isn't a whole number of bytes from 1 to 2^52 is refused", () => {
  for (const budget of ["0", "-1", "1.5", "x", String(2 ** 52 + 1), String(2 ** 53)]) {
    const { status, stderr } = split({ "a": "aaa", "pdd-kit-build.json": manifest }, budget);
    assert.equal(status, 2, budget);
    assert.match(stderr, /^usage: node split\.mjs <folder> <bytes> <prefix>\n$/, budget);
  }
  assert.equal(split({ "a": "aaa", "pdd-kit-build.json": manifest }, String(2 ** 52)).status, 0);
});
