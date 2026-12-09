import "./support/setup.ts";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";

import { nullFile } from "../src/null-file.ts";

const root = join(import.meta.dirname, "..");

/** pdd-kit's own TypeScript and scripts, which run on Windows too. */
function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sources(path);
    return /\.(ts|mjs)$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

/**
 * Where `text` hands git, or a tool's option, a null file other than through `nullFile`: Node's `os.devNull`, which on
 * Windows is `\\.\nul`, a path Git for Windows refuses ("unable to access '\\.\nul': Invalid argument"); that path
 * written out; or `/dev/null` as a git setting (`-c key=/dev/null`, a `[key, "/dev/null"]` pair), a `GIT_*`
 * variable's value or a command's `--option=`; or NUL written out, which is nullFile's alone. A shell command's own `/dev/null` is the shell's,
 * and stays.
 */
function rawNullFiles(text: string): string[] {
  const found: string[] = [];
  if (/import\s*\{[^}]*\bdevNull\b[^}]*\}\s*from\s*["'](node:)?os["']/.test(text) || /\bos\.devNull\b/.test(text)) found.push("os.devNull");
  if (/\\\\\\\\\.\\\\\\\\nul|\\\\\.\\\\nul/i.test(text)) found.push("\\\\.\\nul");
  if (/["'][a-z]+\.[A-Za-z.]+=\/dev\/null["']/.test(text)) found.push("-c key=/dev/null");
  if (/\[\s*["'][a-z]+\.[A-Za-z.]+["']\s*,\s*["']\/dev\/null["']\s*\]/.test(text)) found.push("[key, /dev/null]");
  if (/\bGIT_[A-Z_]+["']?\s*:\s*["']\/dev\/null["']/.test(text)) found.push("GIT_*: /dev/null");
  if (/(?:^|[\s"'`])--[a-z-]+=\/dev\/null\b/m.test(text)) found.push("--option=/dev/null");
  // NUL by name belongs to nullFile alone, so every place picks its null file one way.
  if (/["']NUL["']/.test(text)) found.push("NUL written out");
  return found;
}

test("the null file is NUL on Windows, which Git for Windows and other tools open, and /dev/null elsewhere", () => {
  assert.equal(nullFile("win32"), "NUL");
  assert.equal(nullFile("linux"), "/dev/null");
  assert.equal(nullFile("darwin"), "/dev/null");
});

test("the scan finds a raw null file however it reaches git or a tool, and leaves a shell's own /dev/null", () => {
  const cases: Array<[string, string[]]> = [
    ['import { devNull, homedir } from "node:os";', ["os.devNull"]],
    ['import { devNull } from "os";', ["os.devNull"]],
    ["const file = os.devNull;", ["os.devNull"]],
    ['const file = "\\\\\\\\.\\\\\\\\nul";', ["\\\\.\\nul"]],
    ['runGit(["-c", "core.hooksPath=/dev/null", ...args]);', ["-c key=/dev/null"]],
    ['const settings = [["core.attributesFile", "/dev/null"]];', ["[key, /dev/null]"]],
    ['const env = { GIT_CONFIG_GLOBAL: "/dev/null" };', ["GIT_*: /dev/null"]],
    ['const env = { "GIT_CONFIG_GLOBAL": "/dev/null" };', ["GIT_*: /dev/null"]],
    ['spawn("bun", ["--config=/dev/null", "script.ts"]);', ["--option=/dev/null"]],
    ['const line = "bun --no-env-file --config=/dev/null script.ts";', ["--option=/dev/null"]],
    ["const line = 'GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 make -C \"$d\" tools';", []],
    ["const awk = `awk ${program} ${files} </dev/null`;", []],
    ['const env = { GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null" };', ["NUL written out"]],
    ['const env = { GIT_CONFIG_GLOBAL: nullFile(platform) };', []],
  ];
  for (const [line, expected] of cases) assert.deepEqual(rawNullFiles(line), expected, line);
});

test("pdd-kit hands git and other tools the null file only through nullFile, never Node's os.devNull or a raw /dev/null setting", () => {
  const found = [...sources(join(root, "src")), ...sources(join(root, "bin")), ...sources(join(root, "scripts"))]
    .filter(path => !path.endsWith(join("src", "null-file.ts")))
    .flatMap(path => rawNullFiles(readFileSync(path, "utf8")).map(what => `${relative(root, path)}: ${what}`));
  assert.deepEqual(found, []);
});
