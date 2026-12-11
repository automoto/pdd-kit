import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { temporary } from "../packages/core/test/support/hermetic.ts";

// scripts/tools/check-fstar-lib.mjs checks an F* library's modules in dependency order. Here it runs against a stand-in
// for fstar.exe that writes the .depend a test gives it for `--dep full`, and logs each module it is asked to check.
const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts/tools/check-fstar-lib.mjs");
const skip = process.platform === "win32" ? "the stand-in fstar.exe is a Node script, which Windows doesn't start by itself" : false;

/** A library folder with `files`, a stand-in fstar.exe whose `--dep full` writes `depend`, and the script's run with `jobs`. */
function checked(files: readonly string[], depend: string, jobs: number) {
  const dir = temporary("pdd-kit-fstar-lib-");
  const library = join(dir, "lib");
  mkdirSync(library);
  for (const file of files) writeFileSync(join(library, file), "module X\n");
  const fstar = join(dir, "fstar.exe");
  writeFileSync(fstar, `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const out = args.indexOf("--output_deps_to");
if (args.includes("--dep")) fs.writeFileSync(args[out + 1], ${JSON.stringify(depend)});
else fs.appendFileSync(${JSON.stringify(join(dir, "log"))}, args.at(-1) + "\\n");
`);
  chmodSync(fstar, 0o755);
  const run = spawnSync(process.execPath, [script, "--fstar", fstar, "--library", library, "--already-cached", "Prims", "--jobs", String(jobs)], { encoding: "utf8" });
  const log = (() => { try { return readFileSync(join(dir, "log"), "utf8").trim().split("\n").filter(Boolean); } catch { return []; } })();
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, log };
}

/** A .depend rule as F* writes one: the cached module, its source, and the cached modules it needs. */
const rule = (module: string, ...needs: string[]) => `_cache/${module}.checked: ${module} ${needs.map(need => `_cache/${need}.checked`).join(" ")}\n\n`;

test("a diamond is checked base first, the middles next, and the top last, each module once, one or two at a time", { skip }, () => {
  const files = ["A.fst", "B.fst", "C.fst", "D.fst"];
  const depend = rule("A.fst", "Prims.fst") + rule("B.fst", "A.fst") + rule("C.fst", "A.fst") + rule("D.fst", "B.fst", "C.fst");
  for (const jobs of [1, 2]) {
    const run = checked(files, depend, jobs);
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual([...run.log].sort(), files, "each module once");
    const at = (file: string) => run.log.indexOf(file);
    assert.ok(at("A.fst") < at("B.fst") && at("A.fst") < at("C.fst") && at("B.fst") < at("D.fst") && at("C.fst") < at("D.fst"), run.log.join(" "));
    assert.match(run.stdout, /checked 4 modules of /);
  }
});

test("a cycle of three stops the check once nothing else can run, naming the modules left", { skip }, () => {
  const run = checked(["A.fst", "B.fst", "C.fst", "D.fst"], rule("A.fst", "B.fst") + rule("B.fst", "C.fst") + rule("C.fst", "A.fst") + rule("D.fst"), 1);
  assert.equal(run.status, 1);
  assert.deepEqual(run.log, ["D.fst"]);
  assert.match(run.stderr, /^no module can be checked next; left: _cache\/A\.fst\.checked, _cache\/B\.fst\.checked, _cache\/C\.fst\.checked$/m);
});

test("a file F* gives no rule for is refused by name before anything is checked", { skip }, () => {
  const run = checked(["A.fst", "A.fsti", "B.fst"], rule("A.fst") + rule("B.fst", "A.fst"), 1);
  assert.equal(run.status, 1);
  assert.deepEqual(run.log, []);
  assert.match(run.stderr, /^F\* --dep full gave no rule for A\.fsti$/m);
});

test("a library with no .fst or .fsti file is refused", { skip }, () => {
  const run = checked([], "", 1);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /has no \.fst or \.fsti file/);
});
