import assert from "node:assert/strict";
import { test } from "node:test";

import { leanSteps, provedFiles, refreshedTimes, unitKey } from "../.github/scripts/unit-times-refresh.ts";
import { readUnitTimes } from "../.github/scripts/unit-shards.ts";

test("a runner's log gives the generated files its last 'Runner k of n proves' list names, through timestamps and colour codes", () => {
  const log = [
    "2026-12-11T10:22:33.5357278Z The runners prove every unit.",
    "2026-12-11T10:22:33.5386621Z Runner 3 of 24 proves 2 of the 4 units' generated files, measured at 791 s; the longest runner's part was measured at 832 s:",
    "2026-12-11T10:22:33.5396554Z   packages/core/src/old.def.lean",
    "2026-12-11T10:22:34.3688008Z ##[group]Run npm ci",
    "2026-12-11T10:24:29.6546618Z \u001b[36;1mRunner 3 of 24 proves 2 of the 4 units' generated files, measured at 791 s; the longest runner's part was measured at 832 s:\u001b[0m",
    "2026-12-11T10:24:29.6549197Z   packages/core/src/a-rules.def.lean\r",
    "2026-12-11T10:24:29.6549940Z   packages/core/src/a-rules.test.def.lean",
    "2026-12-11T10:24:29.8511040Z ##[group]Run actions/cache/restore",
  ].join("\n");
  assert.deepEqual(provedFiles(log), ["packages/core/src/a-rules.def.lean", "packages/core/src/a-rules.test.def.lean"]);
  assert.equal(provedFiles("no runner line\n"), undefined);
});

test("a generated file is keyed by the TypeScript file beside it, or by itself when there is none, as unit-shards.ts keys a unit", () => {
  const tracked = new Set(["packages/core/src/a-rules.ts", "packages/core/src/a-rules.test.ts"]);
  assert.equal(unitKey(tracked, "packages/core/src/a-rules.def.lean"), "packages/core/src/a-rules.ts");
  assert.equal(unitKey(tracked, "packages/core/src/a-rules.test.def.lean"), "packages/core/src/a-rules.test.ts");
  assert.equal(unitKey(tracked, "packages/core/src/Module.def.lean"), "packages/core/src/Module.def.lean");
});

test("a runner's Lean seconds are shared among its units by their old seconds, a new unit weighing the mean, each at least a second, and a gone unit is dropped", () => {
  const old = new Map([["a.ts", 100], ["b.ts", 300], ["gone.ts", 50], ["c.ts", 10]]);
  const times = refreshedTimes(old, [{ units: ["b.ts", "a.ts"], seconds: 600 }, { units: ["new.ts", "c.ts"], seconds: 0.4 }]);
  assert.deepEqual(Object.keys(times), ["a.ts", "b.ts", "c.ts", "new.ts"], "sorted by path, gone.ts dropped");
  assert.equal(times["a.ts"], 150);
  assert.equal(times["b.ts"], 450);
  assert.equal(times["c.ts"], 1, "never below a second");
  assert.equal(times["new.ts"], 1);
  assert.doesNotThrow(() => readUnitTimes(JSON.stringify(times)), "the timings file unit-shards.ts reads");
});

test("the Lean steps the refresh counts are the regeneration, the build and the trust gate, as test.yml names them", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { load } = await import("js-yaml");
  const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as { jobs: Record<string, { steps: { name?: string }[] }> };
  const names = workflow.jobs["proofs-lemmascript"]!.steps.map(step => step.name ?? "");
  for (const pattern of leanSteps) assert.equal(names.filter(name => pattern.test(name)).length, 1, String(pattern));
});
