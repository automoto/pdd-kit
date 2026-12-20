import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The Gobra tool set's smoke script links directly against the core's pins. With no arguments it stops at its usage
// line, catching any broken export before the tools workflow runs.
const smoke = fileURLToPath(new URL("../scripts/tools/gobra/smoke.mjs", import.meta.url));

test("the Gobra smoke script takes only names the core exports: with no arguments, it stops at its usage line", () => {
  const run = spawnSync(process.execPath, [smoke], { encoding: "utf8", timeout: 60_000 });
  assert.equal(run.error, undefined, run.error?.message);
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /Error: usage: node smoke\.mjs <folder holding the zips>/);
});
