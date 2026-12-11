import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { temporary } from "../packages/core/test/support/hermetic.ts";
import { palcsPackages } from "../packages/core/src/backends/pulse-csharp/setup.ts";

// nuget.mjs runs after the palcs build's locked restore: it copies each NuGet package's license into the release and
// names the packages as the build's inputs only when every package restored is pinned, with the pinned SHA-256 and a
// license, and every pin was restored. A real restore's .nupkg files hold the pinned SHA-256s; these stand-ins never
// do, so each run here is refused, and the refusal must name every problem and copy nothing.
const script = fileURLToPath(new URL("../scripts/tools/palcs/nuget.mjs", import.meta.url));
const scratch = temporary("pdd-kit-palcs-nuget-");

/** A packages folder holding `packages`, each an id and a version with a stand-in .nupkg (unless `nupkg` is false), a LICENSE.TXT (unless `license` is false) and a .nuspec. */
const restore = (name: string, packages: { id: string; version: string; nupkg?: boolean; license?: boolean }[]) => {
  const root = join(scratch, name, "packages");
  for (const { id, version, nupkg = true, license = true } of packages) {
    const folder = join(root, id, version);
    mkdirSync(folder, { recursive: true });
    if (nupkg) writeFileSync(join(folder, `${id}.${version}.nupkg`), "not the pinned package\n");
    if (license) writeFileSync(join(folder, "LICENSE.TXT"), "MIT\n");
    writeFileSync(join(folder, `${id}.nuspec`), "<package><metadata></metadata></package>\n");
  }
  return root;
};

const run = (packages: string, licenses: string) => spawnSync(process.execPath, [script, packages, licenses], { encoding: "utf8" });

test("nuget.mjs refuses a restore that isn't the pinned one, names each problem, and copies no license", () => {
  const [first, second] = palcsPackages;
  const packages = restore("faulty", [
    { id: first!.id, version: first!.version },
    { id: second!.id, version: second!.version, nupkg: false },
    { id: "left.pad", version: "1.0.0", license: false },
  ]);
  const licenses = join(scratch, "faulty", "licenses");
  const result = run(packages, licenses);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, "");
  const lines = result.stderr.trimEnd().split("\n");
  assert.ok(lines.includes("left.pad/1.0.0 was restored but isn't pinned"), result.stderr);
  for (const pin of palcsPackages.slice(2)) assert.ok(lines.includes(`${pin.id}/${pin.version} is pinned but wasn't restored`), `${pin.id}: ${result.stderr}`);
  assert.ok(lines.includes(`${second!.id}/${second!.version} has no ${second!.id}.${second!.version}.nupkg`), result.stderr);
  assert.ok(lines.some(line => line.startsWith(`${first!.id}.${first!.version}.nupkg has SHA-256 `) && line.endsWith(`, not the pinned ${first!.sha256}`)), result.stderr);
  assert.ok(lines.includes("left.pad/1.0.0 has no license or notice file, and its .nuspec names no license"), result.stderr);
  assert.equal(existsSync(licenses), false, `nothing is copied: ${existsSync(licenses) ? readdirSync(licenses).join(", ") : ""}`);
});

test("nuget.mjs refuses a restore of every pinned package when their .nupkg files aren't the pinned ones, and copies nothing", () => {
  const packages = restore("unpinned-bytes", palcsPackages.map(pin => ({ id: pin.id, version: pin.version })));
  const licenses = join(scratch, "unpinned-bytes", "licenses");
  const result = run(packages, licenses);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trimEnd().split("\n").length, palcsPackages.length, result.stderr);
  assert.equal(existsSync(licenses), false);
});

test("palcsPackages names each package once, with a 64-digit SHA-256, so a pin's key finds one SHA-256 as the rule and the earlier Map both read it", () => {
  const keys = palcsPackages.map(pin => `${pin.id}/${pin.version}`);
  assert.equal(new Set(keys).size, keys.length);
  for (const pin of palcsPackages) assert.match(pin.sha256, /^[0-9a-f]{64}$/);
});

test("nuget.mjs needs both folders, and says how to run it", () => {
  const result = spawnSync(process.execPath, [script, scratch], { encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^usage: node nuget\.mjs <NUGET_PACKAGES folder> <licenses folder>\n$/);
});
