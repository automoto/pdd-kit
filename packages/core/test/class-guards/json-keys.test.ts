import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { repositoryRoot } from "./support/guard.ts";

/**
 * JK-1: no committed JSON file names a key twice in one object. JSON.parse keeps the last copy and drops the first without
 * a word, so a merge that keeps both sides of a changed line, two "domain" keys in faithful-subset.json say, loses one
 * side's text and passes every test that reads the file. This parser reads JSON and JSONC (comments and trailing commas,
 * as tsconfig.json may have) and gives each key that repeats in its object, with its path and line.
 */
export function duplicateKeys(text: string): string[] {
  const found: string[] = [];
  let at = 0;
  const lineOf = (index: number) => text.slice(0, index).split("\n").length;
  const fail = (what: string): never => {
    throw new Error(`${what} at line ${lineOf(at)}`);
  };
  const skip = () => {
    for (;;) {
      if (/\s/.test(text[at] ?? "")) at++;
      else if (text.startsWith("//", at)) at = text.includes("\n", at) ? text.indexOf("\n", at) : text.length;
      else if (text.startsWith("/*", at)) at = text.includes("*/", at + 2) ? text.indexOf("*/", at + 2) + 2 : fail("an unclosed comment");
      else return;
    }
  };
  const string = (): string => {
    const start = at++;
    while (at < text.length && text[at] !== "\"") at += text[at] === "\\" ? 2 : 1;
    if (at >= text.length) fail("an unclosed string");
    at++;
    return JSON.parse(text.slice(start, at)) as string;
  };
  const value = (path: string): void => {
    skip();
    const char = text[at];
    if (char === "{") {
      at++;
      const keys = new Set<string>();
      for (skip(); text[at] !== "}"; skip()) {
        if (text[at] !== "\"") fail("a key that isn't a string");
        const keyAt = at;
        const key = string();
        const keyPath = path === "" ? key : `${path}.${key}`;
        if (keys.has(key)) found.push(`${keyPath} (line ${lineOf(keyAt)}) repeats a key of its object, and JSON.parse keeps only its last copy`);
        keys.add(key);
        skip();
        if (text[at++] !== ":") fail("a key with no colon");
        value(keyPath);
        skip();
        if (text[at] === ",") at++;
        else if (text[at] !== "}") fail("an object entry with no comma or end");
      }
      at++;
    } else if (char === "[") {
      at++;
      for (let index = 0; (skip(), text[at] !== "]"); index++) {
        value(`${path}[${index}]`);
        skip();
        if (text[at] === ",") at++;
        else if (text[at] !== "]") fail("an array element with no comma or end");
      }
      at++;
    } else if (char === "\"") string();
    else {
      const literal = /^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(at));
      if (!literal) fail("a value that isn't JSON");
      at += literal![0].length;
    }
  };
  value("");
  skip();
  if (at < text.length) fail("text after the value");
  return found;
}

test("JK-1 finds a key repeated in its object, at any depth and however its text spells it, and nothing else", () => {
  assert.deepEqual(duplicateKeys('{"a": 1, "b": {"c": 2, "c": 3}, "a": 4}'), [
    "b.c (line 1) repeats a key of its object, and JSON.parse keeps only its last copy",
    "a (line 1) repeats a key of its object, and JSON.parse keeps only its last copy",
  ]);
  assert.deepEqual(duplicateKeys('{\n  "domain": "one",\n  "domain": "two"\n}\n'), ["domain (line 3) repeats a key of its object, and JSON.parse keeps only its last copy"]);
  assert.deepEqual(duplicateKeys('{"entries": [{"id": "a"}, {"id": "b", "kinds": [], "id": "c"}]}'), ["entries[1].id (line 1) repeats a key of its object, and JSON.parse keeps only its last copy"]);
  assert.deepEqual(duplicateKeys('{"a\\u0062": 1, "ab": 2}'), ["ab (line 1) repeats a key of its object, and JSON.parse keeps only its last copy"]);
  // The same key in two objects, and JSONC's comments and trailing commas, are fine.
  assert.deepEqual(duplicateKeys('[{"id": 1}, {"id": 2}]'), []);
  assert.deepEqual(duplicateKeys('{\n  // a comment\n  "x": [1, 2,], /* another */ "y": {"z": "\\"//\\""},\n}\n'), []);
  assert.throws(() => duplicateKeys('{"a": 1'), /an object entry with no comma or end|a key that isn't a string/);
});

test("class guard JK-1 (committed JSON): no committed .json or .jsonc file names a key twice in one object", () => {
  const listed = spawnSync("git", ["ls-files", "-z", "--", "*.json", "*.jsonc"], { cwd: repositoryRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(listed.status, 0, `git couldn't list the committed JSON files: ${listed.stderr}`);
  const files = listed.stdout.split("\0").filter(Boolean);
  assert.ok(files.includes("packages/core/src/backends/lemmascript/faithful-subset.json"), "the list holds faithful-subset.json");
  const problems = files.flatMap(file => duplicateKeys(readFileSync(join(repositoryRoot, file), "utf8")).map(problem => `${file}: ${problem}`));
  assert.deepEqual(problems, [], "remove the copy that a merge left: keep one key with both sides' text");
});
