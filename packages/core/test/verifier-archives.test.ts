import assert from "node:assert/strict";
import { mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { repoRoot as root } from "./support/repo.ts";
import { spawnProgramSync, thisNode } from "../src/program-launch.ts";
import { pinnedToolHome, platformOf, ToolInstallStop, type Platform } from "../src/backends/install.ts";
import { verifierArtifacts, verifierBuild, verifierTool } from "../src/backends/verifier-archives.ts";
import { verifierPins, verifierRelease } from "../src/backends/verifier-pins.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { registry } from "../src/backends/registry.ts";
import { temporary } from "./support/hermetic.ts";

const release = `https://github.com/githubnext/pdd-kit/releases/download/${verifierRelease.tag}/`;

test("the installer covers its exact tool versions and every published platform, alias and archive part", () => {
  const result = spawnProgramSync(thisNode, [join(root, "scripts/tools/inventory.mjs"), root, "--installer"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const inventory: { tool: string; version: string; platforms: Platform[] | null; aliases?: Record<string, string> }[] = JSON.parse(result.stdout).tools;
  const expected: { tool: string; version: string; platform: string | null; alias?: string }[] = inventory.flatMap(({ tool, version, platforms, aliases }) => [
    ...(platforms ?? [null]).map(platform => ({ tool, version, platform })),
    ...Object.entries(aliases ?? {}).map(([platform, alias]) => ({ tool, version, platform, alias })),
  ]);
  assert.equal(verifierPins.filter(pin => (pin.part ?? 1) === 1).length, expected.length);
  const supported = new Set(expected.flatMap(row => row.platform ? [row.platform] : []));
  for (const { tool, version, platforms, aliases } of inventory) {
    const listed = platforms ? new Set([...platforms, ...Object.keys(aliases ?? {})]) : supported;
    assert.deepEqual(new Set(Object.keys(verifierArtifacts(tool, version).files)), listed, `published targets for ${tool} ${version}`);
  }
  for (const { tool, version, platform, alias } of expected) {
    const pins = verifierPins.filter(pin => pin.tool === tool && pin.version === version && pin.platform === platform);
    assert.ok(pins.length, `${tool} ${version} ${platform}`);
    const table = verifierArtifacts(tool, version);
    assert.equal(table.base, release);
    assert.equal(table.signIn, "github");
    const targets = platform === null ? [...supported] : [platform];
    assert.ok(targets.length);
    for (const target of targets) {
      const rows = [table.files[target as Platform]].flat();
      assert.equal(rows.length, pins.length);
      for (const [index, pin] of pins.entries()) {
        const row = rows[index]!;
        assert.equal(pin.alias, alias);
        assert.equal(row.file, pin.file);
        assert.match(row.sha256, /^[0-9a-f]{64}$/);
        assert.equal(row.sha256, pin.sha256);
        assert.equal(row.glibc, pin.glibc?.[target as Platform]);
        if (alias) assert.deepEqual(row, [table.files[alias as Platform]].flat()[index]);
      }
    }
    assert.throws(() => verifierArtifacts(tool, `${version}-missing`), ToolInstallStop);
  }
});

test("a cached archive has to match the target, the pin and the backend's own readiness test", async t => {
  const platform = platformOf();
  const pin = verifierPins.find(row => row.platform === platform);
  if (!pin) return t.skip(`no verifier archives on ${platform}`);
  const dir = temporary("verifier-record-");
  const record = join(dir, "pdd-kit-build.json");
  const valid = { tool: pin.tool, version: pin.version, platform: pin.alias ?? platform };
  const tool = verifierTool(pin.tool, pin.version, async folder => (await readFile(join(folder, "version"), "utf8")) === pin.version);
  await writeFile(join(dir, "version"), pin.version);
  await writeFile(record, "not JSON");
  assert.equal(await tool.installed(dir, t.signal), false);
  for (const data of [
    { ...valid, tool: "another" }, { ...valid, platform: null }, { ...valid, version: "stale" },
    { ...valid, part: 0, parts: 0 }, { ...valid, part: null }, { ...valid, parts: 1 },
  ]) {
    await writeFile(record, JSON.stringify(data));
    assert.equal(await tool.installed(dir, t.signal), false);
  }
  await writeFile(record, JSON.stringify(valid));
  await writeFile(join(dir, "version"), "wrong");
  assert.equal(await tool.installed(dir, t.signal), false);
  await writeFile(join(dir, "version"), pin.version);
  assert.equal(await tool.installed(dir, t.signal), true);
  const layered = join(temporary("verifier-layer-"), pin.version);
  await symlink(dir, layered, "junction");
  assert.equal(await tool.installed(layered, t.signal), true);
  await writeFile(record, JSON.stringify({ ...valid, version: "stale" }));
  assert.equal(await tool.installed(layered, t.signal), false);
});

test("a cache cannot supply an incomplete release, even if each available build record agrees", async t => {
  const pin = verifierPins.find(row => row.platform === null && row.part === 1 && row.parts === 1);
  if (!pin || platformOf().endsWith("-musl")) return t.skip("no single numbered archive on this platform");
  const dir = temporary("verifier-parts-");
  const record = join(dir, "pdd-kit-build.json");
  await writeFile(record, JSON.stringify(pin));
  assert.equal(await verifierBuild(dir, pin.tool, pin.version), true);
  t.after(() => { pin.parts = 1; });
  pin.parts = 2;
  await writeFile(record, JSON.stringify(pin));
  assert.equal(await verifierBuild(dir, pin.tool, pin.version), false);
  assert.throws(() => verifierArtifacts(pin.tool, pin.version), ToolInstallStop);
});

test("offline reuse does not need a sign-in and a miss never starts a different installer", async t => {
  const pin = verifierPins.find(row => row.platform === null && row.parts === undefined)!;
  const tool = verifierTool(pin.tool, pin.version, async () => true, async folder => (await readFile(join(folder, "old-tool"), "utf8").catch(() => "")) === "legacy");
  const previous = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const home = temporary("verifier-home-");
  process.env.PDD_KIT_TOOLS_HOME = home;
  process.env.ATOMIC_OFFLINE = "1";
  const dir = join(home, pin.tool, pin.version);
  await mkdir(dir, { recursive: true });
  await assert.rejects(pinnedToolHome(tool, t.signal), ToolInstallStop);
  const record = join(dir, "pdd-kit-build.json");
  await writeFile(join(dir, "old-tool"), "legacy");
  assert.ok(await tool.installed(dir, t.signal));
  await mkdir(`${dir}.installing-test`);
  await writeFile(join(`${dir}.installing-test`, "old-tool"), "legacy");
  assert.equal(await tool.installed(`${dir}.installing-test`, t.signal), false);
  await writeFile(join(dir, "pdd-kit-build.part2.json"), JSON.stringify({ ...pin, part: 2, parts: 2 }));
  assert.equal(await tool.installed(dir, t.signal), false);
  await writeFile(record, JSON.stringify(pin));
  await assert.rejects(pinnedToolHome(tool, t.signal), ToolInstallStop);
  await rm(join(dir, "pdd-kit-build.part2.json"));
  await writeFile(record, JSON.stringify({ ...pin, platform: "" }));
  assert.equal(await verifierBuild(dir, pin.tool, pin.version), false);
  await writeFile(record, JSON.stringify(pin));
  if (platformOf().endsWith("-musl")) return;
  assert.ok(await verifierBuild(dir, pin.tool, pin.version));
  assert.equal(await pinnedToolHome(tool, t.signal), dir);
});

test("each install command reports usage errors before touching tools", async () => {
  for (const backend of registry) {
    let error = "";
    const status = await runTool(backend.id, "install", ["extra"], { out: () => assert.fail("unexpected installation"), err: message => { error += message; } });
    assert.equal(status, 2);
    assert.match(error, /takes no arguments/);
  }
});
