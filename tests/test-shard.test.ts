import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { byName, part, topLevelNames } from "../.github/scripts/test-shard.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const script = join(import.meta.dirname, "..", ".github", "scripts", "test-shard.ts");

/** This process's environment without the variable that makes a node --test started inside a test report to it. */
const outside = { ...process.env, NODE_TEST_CONTEXT: undefined };

test("runners split a list by position, and together cover it once", () => {
  const items = ["a", "b", "c", "d", "e"];
  assert.deepEqual(part(items, 1, 2), ["a", "c", "e"]);
  assert.deepEqual(part(items, 2, 2), ["b", "d"]);
  assert.deepEqual([1, 2, 3].flatMap(shard => part(items, shard, 3)).sort(), items);
});

test("a file's top-level test and suite names are read from their string literals, quotes and escapes included", () => {
  const text = [
    `test("installs (it \\"works\\") [x]", () => {});`,
    `test('can\\'t "move" aside', async () => {});`,
    `describe("a suite", () => {`,
    `  test("a nested test", () => {});`,
    `});`,
    "test(`a ${name} from a template`, () => {});",
    `test.skip("skipped one", () => {});`,
    `test("a tab\\there, caf\\u00e9 and a \\\\ backslash", () => {});`,
    `test("an octal \\1 escape", () => {});`,
    `test("", () => {});`,
  ].join("\n");
  assert.deepEqual(topLevelNames(text), [`installs (it "works") [x]`, `can't "move" aside`, "a suite", "skipped one", "a tab\there, café and a \\ backslash"]);
});

test("each file runs on its own, its names spread over the runners, and the last runner runs all but the names given to the others", () => {
  const files = new Map([["a.test.ts", ["one", "two", "three"]], ["b.test.ts", ["four"]]]);
  assert.deepEqual(byName(files, 1, 3), [["--test-name-pattern=^(?:one)$", "a.test.ts"], ["--test-name-pattern=^(?:four)$", "b.test.ts"]]);
  assert.deepEqual(byName(files, 2, 3), [["--test-name-pattern=^(?:two)$", "a.test.ts"]]);
  assert.deepEqual(byName(files, 3, 3), [["--test-name-pattern=^(?!(?:one|two)$)(?!<root>$)(?!$)", "a.test.ts"], ["--test-name-pattern=^(?!(?:four)$)(?!<root>$)(?!$)", "b.test.ts"]]);
  assert.deepEqual(byName(files, 1, 1), [["a.test.ts"], ["b.test.ts"]]);
});

test("run by name over three runners, every test of two files runs exactly once, also one named like another file's test or like a top-level test given to another runner", () => {
  const dir = temporary("test-shard-");
  try {
    const marks = join(dir, "marks");
    const first = join(dir, "first.test.mjs");
    const second = join(dir, "second.test.mjs");
    writeFileSync(marks, "");
    const header = [
      `import { appendFileSync } from "node:fs";`,
      `import { describe, test } from "node:test";`,
      `const mark = name => appendFileSync(process.env.MARKS, name + "\\n");`,
    ];
    writeFileSync(first, [
      ...header,
      `const which = "dynamic";`,
      `test('two', async t => { mark("two"); await t.test("two child", () => mark("two child")); });`,
      `test("one (a) [b]", () => mark("one"));`,
      `describe("three", () => { test("three inner", () => mark("three inner")); });`,
      "test(`four ${which}`, () => mark(\"four\"));",
      `test("five", () => mark("five"));`,
      `test("seven", () => mark("seven"));`,
      `test("eight", async t => { mark("eight"); await t.test("two", () => mark("eight's two")); });`,
    ].join("\n"));
    writeFileSync(second, [
      ...header,
      `const computed = ["one (a)", "[b]"].join(" ");`,
      `test(computed, () => mark("second's one"));`,
      `test("six", () => mark("six"));`,
    ].join("\n"));
    for (const shard of [1, 2, 3]) {
      const run = spawnSync(process.execPath, [script, "--by-name", `${shard}/3`, first, second], { encoding: "utf8", env: { ...outside, MARKS: marks } });
      assert.equal(run.status, 0, run.stdout + run.stderr);
    }
    assert.deepEqual(readFileSync(marks, "utf8").split("\n").filter(Boolean).sort(), ["eight", "eight's two", "five", "four", "one", "second's one", "seven", "six", "three inner", "two", "two child"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("run by file, the files TESTED_ELSEWHERE names run on no runner, and the rest still run once over the runners", () => {
  const dir = temporary("test-shard-");
  const marks = join(dir, "marks");
  writeFileSync(marks, "");
  const files = ["a", "b", "c", "d", "e"].map(name => {
    const file = join(dir, `${name}.test.mjs`);
    writeFileSync(file, `import { appendFileSync } from "node:fs";\nimport { test } from "node:test";\ntest("${name}", () => appendFileSync(process.env.MARKS, "${name}\\n"));\n`);
    return file;
  });
  const elsewhere = [files[1], files[3]].join(" ");
  for (const shard of [1, 2]) {
    const run = spawnSync(process.execPath, [script, "--by-file", `${shard}/2`], { encoding: "utf8", env: { ...outside, MARKS: marks, TESTS: JSON.stringify(files), TESTED_ELSEWHERE: elsewhere } });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  }
  assert.deepEqual(readFileSync(marks, "utf8").split("\n").filter(Boolean).sort(), ["a", "c", "e"]);
});

test("run by file, a runner whose part is empty passes without running anything", () => {
  const run = spawnSync(process.execPath, [script, "--by-file", "3/3"], { encoding: "utf8", env: { ...outside, TESTS: JSON.stringify(["only.test.ts"]) } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Runner 3 of 3 has no tests in its part\./);
});
