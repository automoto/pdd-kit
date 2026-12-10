import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The TLA+ tool set's smoke script starts TLC and Apalache with the core's own pins and starts. It runs only in the tools
// workflow, so a name the core stops exporting went unseen until that job failed with a TypeError. Each name it takes
// from the core is a named import, which Node links before the script runs.
const smoke = fileURLToPath(new URL("../scripts/tools/tla/smoke.mjs", import.meta.url));

test("the TLA+ smoke script takes only names the core exports: with no arguments, it stops at its usage line", () => {
  const run = spawnSync(process.execPath, [smoke], { encoding: "utf8", timeout: 60_000 });
  assert.equal(run.error, undefined, run.error?.message);
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /Error: usage: node smoke\.mjs <folder holding the zips>/);
});
