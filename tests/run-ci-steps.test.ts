import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { acceptedFolder, acceptedName, added, environmentLines, runSteps } from "../.github/scripts/run-ci-steps.ts";

const skip = process.platform === "win32" ? "the steps run in /bin/sh, as on the Linux runners mutate.yml uses" : false;

test("GITHUB_ENV's lines set variables, a NAME<<END block spanning lines, blank ones included", { skip }, () => {
  assert.deepEqual(environmentLines(["ONE=1", "", "TWO=a=b", "TEXT<<END", "first", "", "second", "END", "THREE="]), new Map([
    ["ONE", "1"],
    ["TWO", "a=b"],
    ["TEXT", "first\n\nsecond"],
    ["THREE", ""],
  ]));
  assert.throws(() => environmentLines(["TEXT<<END", "never ends"]), /never ends with END/);
  for (const line of ["malformed", "=value", "NAME<<"]) assert.throws(() => environmentLines(["ONE=1", line, "TWO=2"]), /neither NAME=value nor NAME<<DELIMITER/, line);
});

test("a step's added lines are read from the file's size in bytes before it, after text with characters of several bytes", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "run-ci-steps-"));
  try {
    const file = join(dir, "env");
    writeFileSync(file, "NAME=café ☕\n");
    const before = Buffer.byteLength("NAME=café ☕\n");
    writeFileSync(file, "NAME=café ☕\nTEXT<<END\nα\n\nβ\nEND\n");
    assert.deepEqual(added(file, before), ["TEXT<<END", "α", "", "β", "END"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("each step sees the PATH entries and variables the steps before it wrote, as separate steps of a job do", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "run-ci-steps-"));
  try {
    const seen = join(dir, "seen");
    const status = runSteps([
      { name: "writes", line: `printf '%s\\n' /opt/one >> "$GITHUB_PATH"; printf 'GREETING=hello\\n' >> "$GITHUB_ENV"` },
      { name: "reads", line: `printf '%s %s\\n' "\${PATH%%:*}" "$GREETING" > '${seen}'` },
    ], { PATH: process.env.PATH });
    assert.equal(status, 0);
    assert.equal(readFileSync(seen, "utf8"), "/opt/one hello\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a folder added to an empty or unset PATH becomes PATH alone, with no empty entry after it", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "run-ci-steps-"));
  try {
    const seen = join(dir, "seen");
    for (const environment of [{ PATH: "" }, {}]) {
      const status = runSteps([
        { name: "writes", line: `printf '%s\\n' /opt/one >> "$GITHUB_PATH"` },
        { name: "reads", line: `printf '%s' "$PATH" > '${seen}'` },
      ], environment);
      assert.equal(status, 0);
      assert.equal(readFileSync(seen, "utf8"), "/opt/one");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the first step that fails stops the run with its exit status, and no later step runs", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "run-ci-steps-"));
  try {
    const later = join(dir, "later");
    writeFileSync(later, "");
    const status = runSteps([
      { name: "fails", line: "exit 3" },
      { name: "never", line: `printf ran > '${later}'` },
    ], { PATH: process.env.PATH });
    assert.equal(status, 3);
    assert.equal(readFileSync(later, "utf8"), "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("only what GitHub Actions takes is taken: plain names but NODE_OPTIONS and the runner's own, and one absolute folder on this system", { skip }, () => {
  for (const name of ["ELAN_HOME", "_private", "lean2"]) assert.equal(acceptedName(name), true, name);
  for (const name of ["NODE_OPTIONS", "node_options", "GITHUB_PATH", "RUNNER_TEMP", "ACTIONS_RUNTIME_TOKEN", "1ST", "A-B", ""]) assert.equal(acceptedName(name), false, name);
  assert.equal(acceptedFolder("/home/runner/.elan/bin"), true);
  for (const folder of ["bin", "./bin", "~/bin", "", "C:\\Users\\runner\\.cargo\\bin", "D:/tools", "\\\\server\\share", "/opt/one:bin", "/opt/one:/opt/two"]) assert.equal(acceptedFolder(folder), false, folder);
});

test("a step that sets a variable GitHub Actions refuses, or adds a PATH line that isn't one absolute folder, stops the run", { skip }, () => {
  assert.equal(runSteps([{ name: "node options", line: `printf 'NODE_OPTIONS=--require ./x.js\\n' >> "$GITHUB_ENV"` }], { PATH: process.env.PATH }), 1);
  for (const line of ["bin", "C:\\\\tools", "/opt/one:bin"]) assert.equal(runSteps([{ name: "path", line: `printf '%s\\n' '${line}' >> "$GITHUB_PATH"` }], { PATH: process.env.PATH }), 1, line);
});

test("a step that writes a GITHUB_ENV line that is neither NAME=value nor a block stops the run, and nothing it wrote is applied or forwarded", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "run-ci-steps-"));
  try {
    const later = join(dir, "later");
    const forward = { path: join(dir, "github-path"), env: join(dir, "github-env") };
    for (const file of [later, forward.path, forward.env]) writeFileSync(file, "");
    const status = runSteps([
      { name: "malformed", line: `printf 'ONE=1\\nmalformed\\nTWO=2\\n' >> "$GITHUB_ENV"; printf '%s\\n' /opt/one >> "$GITHUB_PATH"` },
      { name: "never", line: `printf ran > '${later}'` },
    ], { PATH: process.env.PATH, GITHUB_PATH: forward.path, GITHUB_ENV: forward.env }, forward);
    assert.equal(status, 1);
    for (const file of [later, forward.path, forward.env]) assert.equal(readFileSync(file, "utf8"), "", file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("what the steps wrote and GitHub Actions takes reaches the job's own files once, values as blocks, and nothing else does", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "run-ci-steps-"));
  try {
    const forward = { path: join(dir, "github-path"), env: join(dir, "github-env") };
    writeFileSync(forward.path, "");
    writeFileSync(forward.env, "");
    const status = runSteps([
      { name: "one", line: `printf '%s\\n' /opt/one >> "$GITHUB_PATH"; printf 'GREETING=hello\\n' >> "$GITHUB_ENV"` },
      { name: "two", line: `printf '%s\\n' /opt/two >> "$GITHUB_PATH"` },
    ], { PATH: process.env.PATH, GITHUB_PATH: forward.path, GITHUB_ENV: forward.env }, forward);
    assert.equal(status, 0);
    assert.equal(readFileSync(forward.path, "utf8"), "/opt/one\n/opt/two\n");
    assert.deepEqual(environmentLines(readFileSync(forward.env, "utf8").split("\n").filter((line, index, lines) => index < lines.length - 1)), new Map([["GREETING", "hello"]]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
