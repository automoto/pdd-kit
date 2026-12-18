import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { affectedTests, shardCount, testCommand, testGlobs, type Repository } from "../.github/scripts/test-plan.ts";

function repository(files: Record<string, string>): Repository {
  return { files: Object.keys(files), read: path => files[path] ?? "" };
}

const project = {
  "packages/core/package.json": JSON.stringify({ name: "@githubnext/pdd-kit-core", exports: { ".": { types: "./src/index.ts", default: "./src/index.ts" }, "./bin/pdd-kit.mjs": "./bin/pdd-kit.mjs" } }),
  "packages/core/src/index.ts": `export * from "./shell.ts";\nexport { quote } from "./quote.ts";\n`,
  "packages/core/src/shell.ts": `import { quote } from "./quote.ts";\nexport const shell = quote;\n`,
  "packages/core/src/quote.ts": `export const quote = (word: string) => word;\n`,
  "packages/core/src/paths.ts": `export const paths = 1;\n`,
  "packages/core/src/subset.ts": `export const subset = read(join(import.meta.dirname, "faithful-subset.json"));\n`,
  "packages/core/src/faithful-subset.json": "[]\n",
  "packages/core/src/unused.ts": `export const unused = 1;\n`,
  "packages/core/test/subset.test.ts": `import { subset } from "../src/subset.ts";\n`,
  "packages/core/test/class-guards/no-eval.test.ts": `import { scan } from "./support/guard.ts";\n`,
  "packages/core/test/class-guards/support/guard.ts": `export const scan = () => globSync("packages/*/src/**/*.ts");\n`,
  "packages/core/src/worker-host.ts": `export const worker = new URL("./worker.ts", import.meta.url);\n`,
  "packages/core/src/worker.ts": `export const work = 1;\n`,
  "packages/core/src/runner.ts": `export const runner = ["node", join(here, "spawned.ts")];\n`,
  "packages/core/src/spawned.ts": `export const spawned = 1;\n`,
  "packages/core/test/worker.test.ts": `import { worker } from "../src/worker-host.ts";\nimport { runner } from "../src/runner.ts";\n`,
  "apps/skills/core/pdd-plan/references/plans.md": "plans\n",
  "packages/core/bin/pdd-kit.mjs": `import "../src/index.ts";\n`,
  "packages/core/test/shell.test.ts": `import { shell } from "../src/shell.ts";\n`,
  "packages/core/test/paths.test.ts": `import { paths } from "../src/paths.ts";\n`,
  "packages/core/test/cli.test.ts": `const bin = join(root, "bin", "pdd-kit.mjs");\n`,
  "packages/core/test/support/run.ts": `export const run = 1;\n`,
  "tests/config.test.ts": `import { quote } from "@githubnext/pdd-kit-core";\n`,
  "tests/skills.test.ts": `for (const skill of skills) read(join(skill, "SKILL.md"));\n`,
  "apps/skills/core/pdd-plan/SKILL.md": "# pdd-plan\n",
  "docs/notes.md": "notes\n",
};
const tests = Object.keys(project).filter(path => path.endsWith(".test.ts"));

/** The tests a change runs, in sorted order, or "every test". */
function chosen(changed: readonly string[]): string[] | "every test" {
  const selection = affectedTests(repository(project), tests, changed);
  return selection.full ? "every test" : [...selection.tests].sort();
}

test("a change to a module runs the tests that import it, directly or through other modules, and no others", () => {
  assert.deepEqual(chosen(["packages/core/src/paths.ts"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/paths.test.ts"]);
  assert.deepEqual(chosen(["packages/core/src/quote.ts"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/cli.test.ts", "packages/core/test/shell.test.ts", "tests/config.test.ts"]);
});

test("a test that names a script it runs, such as bin/pdd-kit.mjs, depends on everything that script imports", () => {
  const selection = affectedTests(repository(project), tests, ["packages/core/src/shell.ts"]);
  assert.ok(!selection.full && selection.tests.includes("packages/core/test/cli.test.ts"));
});

test("an import of a workspace package resolves through the package's exports", () => {
  assert.deepEqual(chosen(["packages/core/src/index.ts"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/cli.test.ts", "tests/config.test.ts"]);
});

test("a change to a file that isn't code runs the tests that name it, or that import code naming it", () => {
  assert.deepEqual(chosen(["apps/skills/core/pdd-plan/SKILL.md"]), ["packages/core/test/class-guards/no-eval.test.ts", "tests/skills.test.ts"]);
  assert.deepEqual(chosen(["packages/core/src/faithful-subset.json"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/subset.test.ts"]);
});

test("a test that lists a folder's files, such as a class guard, runs for any change, one to the docs included", () => {
  assert.deepEqual(chosen(["docs/notes.md"]), ["packages/core/test/class-guards/no-eval.test.ts"]);
});

test("a shared helper that lists a folder is read once, even through a cycle", () => {
  const tree = repository({
    "tests/first.test.ts": 'import "./helper.ts";',
    "tests/second.test.ts": 'import "./cycle.ts";',
    "tests/other.test.ts": 'import "../src/other.ts";',
    "tests/helper.ts": 'import "./cycle.ts"; readdir("docs");',
    "tests/cycle.ts": 'import "./helper.ts";',
    "src/other.ts": 'export const folders = readdir(".");',
  });
  const order = ["tests/second.test.ts", "tests/other.test.ts", "tests/first.test.ts"];
  const read = new Set<string>();
  const result = affectedTests({ ...tree, read(path) {
    assert.ok(!read.has(path), `read ${path} again`);
    read.add(path);
    return tree.read(path);
  } }, order, ["docs/notes.md"]);
  assert.deepEqual(result, { full: false, tests: ["tests/second.test.ts", "tests/first.test.ts"] });
});

test("the test glob can find a folder reader that git does not list", () => {
  const file = "tests/generated.test.ts";
  const tree = { files: [], read: (path: string) => path === file ? 'readdir(".");' : "" };
  assert.deepEqual(affectedTests(tree, [file], ["docs/notes.md"]), { full: false, tests: [file] });
});

test("code loads a module by new URL or names it in a string, and a test of that code depends on the module", () => {
  assert.deepEqual(chosen(["packages/core/src/worker.ts"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/worker.test.ts"]);
  assert.deepEqual(chosen(["packages/core/src/spawned.ts"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/worker.test.ts"]);
});

test("a change to a file no test reaches through imports or names runs every test, since the plan can't tell who reads it", () => {
  assert.equal(affectedTests(repository(project), tests, ["apps/skills/core/pdd-plan/references/plans.md"]).full, true);
  assert.equal(affectedTests(repository(project), tests, ["packages/core/src/unused.ts"]).full, true);
  assert.equal(affectedTests(repository(project), tests, ["packages/core/src/deleted.ts"]).full, true);
});

test("a changed test file runs itself", () => {
  assert.deepEqual(chosen(["packages/core/test/paths.test.ts"]), ["packages/core/test/class-guards/no-eval.test.ts", "packages/core/test/paths.test.ts"]);
});

test("a change to shared ground runs every test: dependencies, TypeScript's settings, CI, the native module and test support", () => {
  for (const path of ["package.json", "packages/core/package.json", "package-lock.json", "tsconfig.json", ".github/workflows/test.yml", ".github/scripts/test-plan.ts", "packages/natives/src/lib.rs", "packages/core/test/support/run.ts", "tests/fixtures/one.json"]) {
    const selection = affectedTests(repository(project), tests, ["packages/core/src/paths.ts", path]);
    assert.equal(selection.full, true, path);
  }
  assert.equal(affectedTests(repository(project), tests, []).full, true);
});

test("test files are spread over one runner per batch, at least one and at most the limit", () => {
  assert.equal(shardCount(0, 15, 8), 1);
  assert.equal(shardCount(15, 15, 8), 1);
  assert.equal(shardCount(16, 15, 8), 2);
  assert.equal(shardCount(500, 15, 8), 8);
});

test("a runner runs node with the test script's own options, such as an --import, apart from its globs", () => {
  const packageJson = JSON.stringify({ scripts: { test: `node --test --test-force-exit --import ./tests/support/hermetic.ts --test-timeout=120000 "tests/**/*.test.ts" "packages/*/test/**/*.test.ts"` } });
  assert.deepEqual(testCommand(packageJson), {
    flags: ["--test", "--test-force-exit", "--import", "./tests/support/hermetic.ts", "--test-timeout=120000"],
    globs: ["tests/**/*.test.ts", "packages/*/test/**/*.test.ts"],
  });
});

test("a test script with no quoted test glob, or a test file without quotes, is refused rather than planned as no tests", () => {
  for (const script of ["node --test tests/**/*.test.ts", `node --test "tests/**/*.test.ts" packages/a.test.ts`]) {
    assert.throws(() => testCommand(JSON.stringify({ scripts: { test: script } })), /without quotes/, script);
  }
  for (const script of ["node --test", `node --test "tests/**/*.spec.ts"`]) {
    assert.throws(() => testCommand(JSON.stringify({ scripts: { test: script } })), /names no quoted \*\.test\.ts glob/, script);
  }
});

test("the plan reads every glob of package.json's test script", () => {
  assert.deepEqual(testGlobs(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8")), [
    "tests/**/*.test.ts",
    "packages/*/test/**/*.test.ts",
    "apps/*/test/**/*.test.ts",
    "packages/*/src/**/*.test.ts",
  ]);
});
