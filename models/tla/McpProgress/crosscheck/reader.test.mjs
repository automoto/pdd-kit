import "../../../../packages/core/test/support/setup.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { progressReader } from "../../../../packages/core/src/mcp/status-line.ts";
import { temporary } from "../../../../packages/core/test/support/hermetic.ts";

test("a warm progress reader checks each request's folder and file and reads the new record", async () => {
  const folder = temporary("mcp-reader-");
  const file = join(folder, ".pdd-kit", "state", "progress.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, "{");
  const logged = [];
  const read = progressReader(line => logged.push(line));
  const calls = [];
  const allow = async path => { calls.push(path); return true; };
  assert.match((await read(folder, allow)).line, /record can't be read/);
  assert.equal(await read(folder, async path => { calls.push(path); return false; }), undefined);
  assert.equal(await read(folder, async path => { calls.push(path); return path !== file; }), undefined);
  writeFileSync(file, JSON.stringify({ version: 1, plans: [], setup: [] }));
  assert.equal(await read(folder, allow), undefined);
  assert.deepEqual(calls, [folder, file, folder, folder, file, folder, file]);
  assert.deepEqual(logged, []);
  assert.equal(await read(folder, async () => { throw new Error("admission failed"); }), undefined);
  assert.deepEqual(logged, [`the progress of ${folder} can't be read: admission failed`]);
});
