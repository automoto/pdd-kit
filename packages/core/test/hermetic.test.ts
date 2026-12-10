import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { home, shortSocketFolder, temporary } from "./support/hermetic.ts";

const hermetic = new URL("./support/hermetic.ts", import.meta.url).href;
const windows = process.platform === "win32";

test("a test file's process gets a temporary folder of its own behind a link, beside its runner's, and removes it and its short socket folders when it exits", () => {
  const script = [
    'import { execFileSync } from "node:child_process";',
    'import { realpathSync } from "node:fs";',
    'import { tmpdir } from "node:os";',
    `import { shortSocketFolder, temporary } from ${JSON.stringify(hermetic)};`,
    `const child = execFileSync(process.execPath, ["--import", ${JSON.stringify(hermetic)}, "-p", "require('node:os').tmpdir()"], { encoding: "utf8" }).trim();`,
    "console.log(JSON.stringify({ folder: tmpdir(), real: realpathSync(tmpdir()), child, made: [temporary(), shortSocketFolder()] }));",
  ].join("\n");
  const { folder, real, child, made } = JSON.parse(execFileSync(process.execPath, ["--import", hermetic, "--input-type=module", "-e", script], { encoding: "utf8" })) as { folder: string; real: string; child: string; made: string[] };
  assert.notEqual(real, folder, "the folder's real path differs from the path it's reached by");
  assert.ok(!child.startsWith(folder), `${child} is beside ${folder}, not inside it`);
  assert.equal(child.length, folder.length, "a path doesn't grow at each level");
  assert.deepEqual([folder, child, ...made].filter(path => existsSync(path)), [], "each process removed its folders when it exited");
});

test("temporary() makes a new, empty folder for each call in the same place, whatever its prefix, and refuses a prefix that is a path", () => {
  const made = [temporary(), temporary("named-"), temporary(".."), temporary("."), temporary("")];
  for (const folder of made) assert.deepEqual(readdirSync(folder), []);
  assert.equal(new Set(made).size, made.length);
  assert.deepEqual(made.map(folder => dirname(folder)), made.map(() => dirname(made[0]!)), "each folder is in this process's temporary folder");
  for (const path of ["../outside-", "nested/inside-", "..\\outside-"]) assert.throws(() => temporary(path), /takes the start of a folder's name, not a path/);
});

test("a folder from temporary() or shortSocketFolder() is there for the test's after hooks, in a test that was cancelled too", () => {
  const fixture = join(temporary(), "cancelled.test.mjs");
  writeFileSync(fixture, [
    'import { existsSync } from "node:fs";',
    'import { test } from "node:test";',
    `import { shortSocketFolder, temporary } from ${JSON.stringify(hermetic)};`,
    "const stop = new AbortController();",
    'test("a test cancelled while it runs", { signal: stop.signal }, t => {',
    "  const folders = [temporary(), shortSocketFolder()];",
    "  t.after(() => console.log(`after hook sees its folders: ${folders.every(folder => existsSync(folder))}`));",
    "  stop.abort();",
    "  return new Promise(() => {});",
    "});",
  ].join("\n"));
  // A test runner of its own, not one inside this file's: Node skips a run whose environment says it's inside a test file.
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=spec", fixture], { env, encoding: "utf8" });
  assert.match(run.stdout, /after hook sees its folders: true/, run.stdout + run.stderr);
});

test("home() is a home a git commit takes its author from, and bash started there runs no start-up file", () => {
  const folder = home();
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))), HOME: folder, USERPROFILE: folder, XDG_CONFIG_HOME: join(folder, ".config") };
  const repository = temporary();
  const git = (...args: string[]) => execFileSync("git", ["-C", repository, ...args], { env, encoding: "utf8" }).trim();
  git("init", "-q");
  git("commit", "-q", "--allow-empty", "-m", "first");
  assert.equal(git("log", "-1", "--format=%an <%ae>"), "pdd-kit tests <tests@example.com>");
  if (windows) return;
  // Node's default stdio gives bash a socket for stdin, which makes Debian's and Ubuntu's bash read ~/.bashrc.
  const shell = spawnSync("bash", ["-c", 'printf %s "$PATH"'], { env: { HOME: folder, PATH: "/usr/bin:/bin" }, encoding: "utf8" });
  assert.equal(shell.stdout, "/usr/bin:/bin");
});

test("shortSocketFolder() holds a Unix socket with an 80-byte name, however long the runner's temporary folder", { skip: windows && "Windows names its pipes, not folders" }, async () => {
  const folder = shortSocketFolder();
  assert.ok(statSync(folder).isDirectory());
  const server = createServer();
  await new Promise<void>((listening, failed) => server.once("error", failed).listen(join(folder, "s".repeat(80)), listening));
  await new Promise(closed => server.close(closed));
});
