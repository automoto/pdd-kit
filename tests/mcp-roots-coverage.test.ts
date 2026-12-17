import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, describe, test } from "node:test";

import { makeRunFolder, readReports, removeRunFolder } from "../packages/core/src/mcp/McpRoots.model/crosscheck/coverage.mjs";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { needsLinks } from "../packages/core/test/support/links.ts";

const outside = temporary("mcp-roots-coverage-outside-");
after(() => rmSync(outside, { recursive: true, force: true }));
const outsideFile = join(outside, "coverage-secret.json");
const outsideFolder = join(outside, "folder");
writeFileSync(outsideFile, JSON.stringify({ result: [{ url: "file:///secret", functions: [] }] }));
mkdirSync(outsideFolder);
writeFileSync(join(outsideFolder, "keep.txt"), "keep");

const links = needsLinks;

describe("the McpRoots replay's coverage run folder", () => {
  test("reads only its own regular report files and removes only its folder, leaving what planted links point to", { skip: links }, () => {
    const run = makeRunFolder();
    writeFileSync(join(run.folder, "coverage-1-1-0.json"), JSON.stringify({ result: [] }));
    symlinkSync(outsideFile, join(run.folder, "coverage-2-2-0.json"));
    symlinkSync(outsideFolder, join(run.folder, "coverage-3-3-0.json"));
    symlinkSync(outsideFolder, join(run.folder, "linked"));
    assert.deepEqual(readReports(run), [{ result: [] }], "a link named like a report is not read");
    removeRunFolder(run);
    assert.equal(existsSync(run.folder), false);
    assert.equal(readFileSync(outsideFile, "utf8").includes("secret"), true, "the file a link pointed to is untouched");
    assert.equal(readFileSync(join(outsideFolder, "keep.txt"), "utf8"), "keep", "the folder a link pointed to is untouched");
  });

  test("without O_NOFOLLOW, still reads no link named like a report", { skip: links }, () => {
    const run = makeRunFolder();
    try {
      writeFileSync(join(run.folder, "coverage-1-1-0.json"), JSON.stringify({ result: [] }));
      symlinkSync(outsideFile, join(run.folder, "coverage-2-2-0.json"));
      assert.deepEqual(readReports(run, 0), [{ result: [] }], "the lstat check refuses the link when the open flag can't");
    } finally {
      removeRunFolder(run);
    }
    assert.equal(readFileSync(outsideFile, "utf8").includes("secret"), true);
  });

  test("neither reads nor waits on a FIFO named like a report", { skip: process.platform === "win32" ? "Windows has no FIFOs in a folder" : false }, () => {
    const run = makeRunFolder();
    try {
      writeFileSync(join(run.folder, "coverage-1-1-0.json"), JSON.stringify({ result: [] }));
      const made = spawnSync("mkfifo", [join(run.folder, "coverage-2-2-0.json")]);
      assert.equal(made.status, 0, "mkfifo made the FIFO");
      const coverage = pathToFileURL(join(import.meta.dirname, "..", "packages/core/src/mcp/McpRoots.model", "crosscheck", "coverage.mjs")).href;
      const read = spawnSync(process.execPath, [
        "--input-type=module",
        "-e",
        `import { readReports } from ${JSON.stringify(coverage)}; console.log(JSON.stringify(readReports(JSON.parse(process.argv[1]))));`,
        JSON.stringify(run),
      ], { encoding: "utf8", timeout: 20_000 });
      assert.equal(read.signal, null, "reading the reports didn't wait on the FIFO until the timeout");
      assert.equal(read.status, 0, read.stderr);
      assert.deepEqual(JSON.parse(read.stdout), [{ result: [] }], "the FIFO is skipped");
    } finally {
      removeRunFolder(run);
    }
  });

  test("refuses to read or remove its folder once that path is a link to somewhere else, and removes nothing", { skip: links }, () => {
    const run = makeRunFolder();
    const moved = `${run.folder}-moved`;
    renameSync(run.folder, moved);
    symlinkSync(outsideFolder, run.folder);
    try {
      assert.throws(() => readReports(run), /is no longer the run folder this script made; nothing was read or removed/);
      assert.throws(() => removeRunFolder(run), /is no longer the run folder this script made; nothing was read or removed/);
      assert.equal(readFileSync(join(outsideFolder, "keep.txt"), "utf8"), "keep");
    } finally {
      rmSync(run.folder, { force: true });
      rmSync(moved, { recursive: true, force: true });
    }
  });

  test("refuses to read or remove a different folder made at its path, and removes nothing", () => {
    const run = makeRunFolder();
    const moved = `${run.folder}-moved`;
    renameSync(run.folder, moved);
    mkdirSync(run.folder);
    writeFileSync(join(run.folder, "coverage-1-1-0.json"), JSON.stringify({ result: [] }));
    try {
      assert.throws(() => readReports(run), /is no longer the run folder this script made/);
      assert.throws(() => removeRunFolder(run), /is no longer the run folder this script made/);
      assert.equal(existsSync(join(run.folder, "coverage-1-1-0.json")), true);
    } finally {
      rmSync(run.folder, { recursive: true, force: true });
      rmSync(moved, { recursive: true, force: true });
    }
  });
});

test("a failed coverage recording names the trace that failed and reports no percentage", () => {
  const folder = temporary("mcp-roots-recording-");
  const coverage = join(folder, "coverage.mjs");
  copyFileSync(join(import.meta.dirname, "../packages/core/src/mcp/McpRoots.model/crosscheck/coverage.mjs"), coverage);
  writeFileSync(join(folder, "replay.mjs"), 'console.log("listed: error: the server exited 17, not 0"); process.exitCode = 1;\n');
  const run = spawnSync(process.execPath, [coverage], { cwd: folder, encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /listed: error: the server exited 17/);
  assert.equal(run.stdout, "");
});

describe("the McpRoots replay's scratch folder", () => {
  test("is removed when making the recorded runs' links fails", () => {
    const temporary = mkdtempSync(join(outside, "tmp-"));
    const failing = join(outside, "no-links.mjs");
    writeFileSync(failing, [
      'import fs from "node:fs";',
      'import { syncBuiltinESMExports } from "node:module";',
      'fs.symlinkSync = () => { throw Object.assign(new Error("EPERM: operation not permitted, symlink"), { code: "EPERM" }); };',
      "syncBuiltinESMExports();",
    ].join("\n"));
    const replay = join(import.meta.dirname, "..", "packages/core/src/mcp/McpRoots.model", "crosscheck", "replay.mjs");
    const run = spawnSync(process.execPath, ["--import", pathToFileURL(failing).href, replay], {
      env: { ...process.env, TMPDIR: temporary, TMP: temporary, TEMP: temporary, PDD_CASES: "0", PDD_RECORDED: "", PDD_KEEP: "", PDD_SAVE: "" },
      encoding: "utf8",
    });
    assert.notEqual(run.status, 0, "the replay fails when it can't make its links");
    assert.match(run.stderr, /EPERM/);
    assert.deepEqual(readdirSync(temporary), [], "no scratch folder is left behind");
  });
});
