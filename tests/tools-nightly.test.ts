import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { palcsNightly, palcsPulseCommit } from "../packages/core/src/backends/pulse-csharp/nightly.ts";
import { palcsPin } from "../packages/core/src/backends/pulse-csharp/setup.ts";
import { execProgramSync, spawnProgramSync, thisNode } from "../packages/core/src/program-launch.ts";

const repo = join(import.meta.dirname, "..");
const tools = join(repo, "scripts/tools");
const pins = join(tools, "fstar", "pins.mjs");

test("every C# platform uses the same pinned F* nightly for packaging and library checks", () => {
  const run = (...args: string[]) => execProgramSync(thisNode, args, { encoding: "utf8" });
  const inventory = JSON.parse(run(join(tools, "inventory.mjs"), repo)).tools as { tool: string; version: string; platforms: string[] }[];
  const translator = inventory.find(row => row.tool === palcsPin.tool && row.version === palcsPin.version)!;
  const fstar = inventory.find(row => row.tool === "fstar" && row.version === palcsNightly.commit)!;
  assert.deepEqual(new Set(fstar.platforms), new Set(translator.platforms));
  assert.deepEqual(new Set(fstar.platforms), new Set(Object.keys(palcsNightly.artifacts)));
  const palcs = JSON.parse(run(join(tools, "palcs", "pins.mjs")));
  assert.equal(palcs.palcsNightly.commit, fstar.version);
  assert.equal(palcs.palcsPulseCommit, palcsPulseCommit);
  for (const [platform, archive] of Object.entries(palcsNightly.artifacts)) {
    const values = run(pins, "source", platform).split("\n");
    assert.ok(values.includes(`commit='${fstar.version}'`), platform);
    assert.ok(values.includes(`nightly_url='https://github.com/FStarLang/FStar-nightly/releases/download/${palcsNightly.tag}/${archive.file}'`), platform);
    assert.ok(values.includes(`nightly_archive_sha256='${archive.sha256}'`), platform);
    assert.match(archive.sha256, /^[0-9a-f]{64}$/);
  }
  const unsupported = spawnProgramSync(thisNode, [pins, "source", "win32-x64"], { encoding: "utf8" });
  assert.notEqual(unsupported.status, 0);
  assert.match(unsupported.stderr, /no pinned archive/);
});
