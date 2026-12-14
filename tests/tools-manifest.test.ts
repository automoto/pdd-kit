import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32 } from "node:zlib";

import { temporary } from "../packages/core/test/support/hermetic.ts";

// scripts/tools/manifest.mjs writes a tool set's SHA256SUMS and tools-manifest.json. Here it runs on folders of small
// archives, each a stored zip holding the pdd-kit-build.json a build job writes, against an inventory.
const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts/tools/manifest.mjs");
const tag = "tools-2026.12.11";
const commit = "0123456789abcdef0123456789abcdef01234567";

/** A zip archive holding `files`, each stored as is. */
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const nameBytes = Buffer.from(name);
    const sum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const input = { name: "upstream", sha256: "a".repeat(64) };

/** A folder with an archive per build file, and `extra` files as named, and the script's run on it with `args`. */
function run(builds: Record<string, unknown>[], extra: Record<string, string>, inventory: unknown, ...args: string[]) {
  const dist = temporary("pdd-kit-tools-manifest-");
  for (const build of builds) {
    const { tool, version, platform, part, parts } = build as { tool: string; version: string; platform?: string; part?: number; parts?: number };
    const file = `${tool}-${version}${platform ? `-${platform}` : ""}${parts === undefined ? "" : `.part${part}`}.zip`;
    const buildName = parts !== undefined && part !== 1 ? `pdd-kit-build.part${part}.json` : "pdd-kit-build.json";
    writeFileSync(join(dist, file), zip({ [buildName]: JSON.stringify({ inputs: [input], ...build }) }));
  }
  for (const [file, text] of Object.entries(extra)) writeFileSync(join(dist, file), text);
  const at = join(temporary("pdd-kit-tools-inventory-"), "inventory.json");
  writeFileSync(at, JSON.stringify(inventory));
  const result = spawnSync(process.execPath, [script, dist, ...args, "--inventory", at], { encoding: "utf8" });
  const read = (name: string) => { try { return readFileSync(join(dist, name), "utf8"); } catch { return undefined; } };
  return { status: result.status, stderr: result.stderr, sums: read("SHA256SUMS"), manifest: read("tools-manifest.json") };
}

test("pin-archives checks the manifest digest before emitting only the release and archive pins", async () => {
  const build = { tool: "demo", version: "1", platform: "win32-x64" };
  const result = run([build], {}, { tools: [{ ...build, platforms: [build.platform], aliases: { "win32-arm64": build.platform } }] }, tag, commit);
  assert.ok(result.manifest, result.stderr);
  const dir = temporary("pdd-kit-verifier-pins-");
  const file = join(dir, "tools-manifest.json");
  writeFileSync(file, result.manifest);
  const generate = (sha: string) => spawnSync(process.execPath, [join(repo, "scripts/tools/pin-archives.mjs"), file, sha], { encoding: "utf8" });
  const wrong = generate("0".repeat(64));
  assert.notEqual(wrong.status, 0);
  assert.match(wrong.stderr, /Manifest SHA-256/);
  assert.equal(wrong.stdout, "");
  const sha256 = createHash("sha256").update(result.manifest).digest("hex");
  const generated = generate(sha256);
  assert.equal(generated.status, 0, generated.stderr);
  const module = join(dir, "verifier-pins.ts");
  writeFileSync(module, generated.stdout);
  const { verifierRelease, verifierPins } = await import(pathToFileURL(module).href);
  assert.deepEqual(verifierRelease, { tag, commit, sha256 });
  const archive = { ...build, file: "demo-1-win32-x64.zip", sha256: result.sums!.slice(0, 64) };
  assert.deepEqual(verifierPins, [{ ...archive, platform: "win32-arm64", alias: build.platform }, archive]);
});

const lean = (platform: string) => ({ tool: "lean", version: "4.1", platform });
const inventory = { tools: [{ tool: "lean", version: "4.1", platforms: ["linux-x64", "win32-x64"], aliases: { "win32-arm64": "win32-x64" } }, { tool: "tla2tools", version: "1.8", platforms: null }], sources: [] };

test("a set that holds exactly the inventory's archives gets SHA256SUMS with each archive once, and a manifest with its tag and commit", () => {
  const { status, stderr, sums, manifest } = run([lean("linux-x64"), lean("win32-x64"), { tool: "tla2tools", version: "1.8" }], {}, inventory, tag, commit);
  assert.equal(status, 0, stderr);
  const lines = sums!.trim().split("\n");
  assert.deepEqual(lines.map(line => line.split("  ")[1]), ["lean-4.1-linux-x64.zip", "lean-4.1-win32-x64.zip", "tla2tools-1.8.zip"]);
  for (const line of lines) assert.match(line, /^[0-9a-f]{64} {2}\S+$/);
  const read = JSON.parse(manifest!);
  assert.equal(read.tag, tag);
  assert.equal(read.commit, commit);
  // The alias is a row of its own, for the same file as its platform's row, with the same SHA-256.
  const arm = read.tools.find((row: { platform: string }) => row.platform === "win32-arm64");
  const x64 = read.tools.find((row: { platform: string }) => row.platform === "win32-x64");
  assert.equal(arm.file, "lean-4.1-win32-x64.zip");
  assert.equal(arm.sha256, x64.sha256);
});

test("a set that lacks an archive the inventory names, or has one it doesn't, is refused, and nothing is written", () => {
  const short = run([lean("linux-x64"), { tool: "tla2tools", version: "1.8" }], {}, inventory, tag, commit);
  assert.equal(short.status, 1);
  assert.match(short.stderr, /the set has no lean 4\.1 win32-x64, which the inventory names/);
  assert.equal(short.sums, undefined);
  assert.equal(short.manifest, undefined);
  const more = run([lean("linux-x64"), lean("win32-x64"), lean("darwin-arm64"), { tool: "tla2tools", version: "1.8" }], {}, inventory, tag, commit);
  assert.equal(more.status, 1);
  assert.match(more.stderr, /the set has lean 4\.1 darwin-arm64, which the inventory doesn't name/);
  assert.equal(more.manifest, undefined);
});

test("a source archive the inventory pins is refused under another SHA-256, missing, or unnamed", () => {
  const text = "source bytes";
  const sum = "6b0fc1e0f2bd6a2d5bc4f1a4d2e4a1bf26b0a7a1b5f3bfa24d4bd0f7a1a9c3d5";
  const tools = [lean("linux-x64"), lean("win32-x64"), { tool: "tla2tools", version: "1.8" }];
  const pinned = (file: string, sha256: string) => ({ ...inventory, sources: [{ file, sha256 }] });
  const wrong = run(tools, { "gmp-6.3.0.tar.xz": text }, pinned("gmp-6.3.0.tar.xz", sum), tag, commit);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /gmp-6\.3\.0\.tar\.xz has SHA-256 [0-9a-f]{64}, not the pinned 6b0fc1e0/);
  const missing = run(tools, {}, pinned("gmp-6.3.0.tar.xz", sum), tag, commit);
  assert.match(missing.stderr, /the set has no gmp-6\.3\.0\.tar\.xz, the source archive the inventory names/);
  const unnamed = run(tools, { "zlib-1.3.tar.gz": text }, inventory, tag, commit);
  assert.match(unnamed.stderr, /the set has zlib-1\.3\.tar\.gz, a source archive the inventory doesn't name/);
});

test("a tool in parts is refused without each of its parts", () => {
  const parts = { tools: [{ tool: "rust", version: "1.9", platforms: ["linux-x64"] }], sources: [] };
  const part = (n: number) => ({ tool: "rust", version: "1.9", platform: "linux-x64", part: n, parts: 3 });
  const whole = run([part(1), part(2), part(3)], {}, parts, tag, commit);
  assert.equal(whole.status, 0, whole.stderr);
  const gap = run([part(1), part(3)], {}, parts, tag, commit);
  assert.equal(gap.status, 1);
  assert.match(gap.stderr, /rust 1\.9 linux-x64: part 2 of 3 is missing/);
});

test("a tag or commit of another shape stops the script before it reads the folder", () => {
  for (const [badTag, badCommit] of [["tools-2026.12.11.", commit], ["v2026.12.11", commit], [tag, commit.toUpperCase()], [tag, commit.slice(1)]]) {
    const { status, stderr } = run([lean("linux-x64")], {}, inventory, badTag!, badCommit!);
    assert.equal(status, 2, `${badTag} ${badCommit}`);
    assert.match(stderr, /^usage: /);
  }
});
