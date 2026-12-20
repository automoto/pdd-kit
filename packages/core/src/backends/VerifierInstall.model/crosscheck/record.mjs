import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pinnedToolHome, platformOf, ToolInstallStop } from "../../install.ts";
import { tlaToolsTool } from "../../tla/pins.ts";
import { verifierPins, verifierRelease } from "../../verifier-pins.ts";
import { zip } from "../../../../test/support/zip.ts";

const jar = readFileSync(process.argv[2]);
const checker = tlaToolsTool();
const { tool, version } = checker;
const scratch = process.cwd();
assert.equal(process.env.HOME, scratch);
assert.equal(process.env.PATH, scratch);
const fixture = new URL("../../../../test/fixtures/verifier-curl.mjs", import.meta.url);
const repository = "github.com/githubnext/pdd-kit";
verifierRelease.tag = "tools-2000.01.01";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const parts = dir => readdirSync(dir).filter(name => name.startsWith("part-")).sort()
  .map(name => Number(readFileSync(join(dir, name), "utf8")));

async function record(world) {
  const { row, count, cache, mode, fault, at } = world;
  const log = { world, preflight: false, before: [], requests: [], replies: [], inspected: false, parts: [], accepted: false, published: [] };
  const home = process.env.PDD_KIT_TOOLS_HOME = mkdtempSync(join(scratch, "home-"));
  const target = join(home, tool, version);
  process.env.ATOMIC_OFFLINE = mode === "offline" ? "1" : "0";
  const platform = row === "portable" ? null : platformOf();
  const archives = Array.from({ length: count }, (_, index) => {
    const part = index + 1;
    const pin = { tool, version, platform, part, parts: count, file: `${tool}.${row}.${part}.zip` };
    if (row === "alias") pin.alias = "win32-x64";
    if (row === "badFile" && part === count) pin.file = `${tool}%2Ezip`;
    if (row === "floor" && part === count) pin.glibc = { [platform]: "999.0" };
    const build = { ...pin, platform: pin.alias ?? platform };
    if (fault === "metadata" && part === count) build.version = "wrong";
    const files = [{ name: `part-${part}`, content: String(part) }];
    if (fault !== "metadata" || count > 1) files.push({ name: part === 1 ? "pdd-kit-build.json" : `pdd-kit-build.part${part}.json`, content: JSON.stringify(build) });
    if (part === count) files.push({ name: "tla2tools.jar", content: fault === "readiness" ? "wrong" : jar });
    const bytes = fault === "unpack" && part === at ? Buffer.from("not a zip") : zip(files);
    pin.sha256 = sha(bytes);
    const url = `https://${repository}/releases/download/${verifierRelease.tag}/${pin.file}`;
    const reply = part === at && ["noCurl", "denied", "noFile", "failed"].includes(fault) ? fault : "downloaded";
    return { pin, files, url, reply, bytes: fault === "digest" && part === at ? zip([...files, { name: "extra" }]) : bytes };
  });
  const pins = archives.map(a => a.pin);
  const decoys = [{ ...pins[0], tool: "other" }, { ...pins[0], version: "other" }, { ...pins[0], platform: "other" }];
  if (row === "missing") pins.length = 0;
  if (row === "short") pins.pop();
  if (row === "repeated") pins[1] = pins[0];
  if (row === "reversed") pins.reverse();
  verifierPins.splice(0, verifierPins.length, ...decoys, ...pins);
  log.catalog = verifierPins.map(p => [p.tool === tool, p.version === version,
    p.platform === null ? "any" : p.platform === platformOf() ? "here" : "other", p.part, p.parts]);

  if (cache !== "empty") {
    mkdirSync(target, { recursive: true });
    if (cache === "stale") writeFileSync(join(target, "pdd-kit-build.json"), JSON.stringify({ ...pins[0], version: "other" }));
    if (cache === "local" || cache === "stale") writeFileSync(join(target, "tla2tools.jar"), jar);
    if (cache === "cached") for (const { files } of archives) for (const { name, content } of files) writeFileSync(join(target, name), content);
  }
  const snapshot = () => existsSync(target) ? readdirSync(target).map(name => [name, sha(readFileSync(join(target, name)))]) : null;
  const initial = snapshot();
  const stillPrivate = () => assert.deepEqual(snapshot(), initial);
  for (const { pin, bytes } of archives) writeFileSync(join(home, pin.file), bytes);
  const requests = join(home, "requests");
  const observed = {
    ...checker,
    artifacts() {
      log.preflight = true;
      const table = checker.artifacts();
      if (row === "noSelector") return { ...table, source: undefined };
      if (row === "wrongRelease") return { ...table, base: `https://${repository}/releases/download/other/` };
      return table;
    },
    env(dir) {
      stillPrivate();
      assert.ok(dir.startsWith(`${target}.installing-`));
      const { pin, reply } = archives[log.before.length];
      log.before.push(parts(dir));
      return {
        ...checker.env?.(dir),
        NODE_OPTIONS: `--import=${fixture.href}`,
        ...mode === "tokens" ? { GH_TOKEN: "unused", GITHUB_TOKEN: "unused" } : {},
        PDD_TEST_CURL_LOG: requests,
        PDD_TEST_CURL_MISSING: reply === "noCurl" ? "1" : "0",
        PDD_TEST_CURL_FILE: reply === "downloaded" || reply === "denied" ? join(home, pin.file) : "",
        PDD_TEST_CURL_STATUS: reply === "denied" ? "22" : reply === "failed" ? "7" : "0",
      };
    },
    async installed(dir, signal) {
      if (dir === target) return checker.installed(dir, signal);
      stillPrivate();
      assert.ok(dir.startsWith(`${target}.installing-`));
      log.inspected = true;
      log.parts = parts(dir);
      log.accepted = await checker.installed(dir, signal);
      return log.accepted;
    },
  };
  try {
    assert.equal(await pinnedToolHome(observed, AbortSignal.timeout(30_000)), target);
    log.result = "returned";
  } catch (error) {
    if (!(error instanceof ToolInstallStop)) throw error;
    log.result = "stopped";
  }
  if (existsSync(join(target, ".pdd-kit-tool.json"))) {
    log.visible = "fresh";
    log.published = parts(target);
    assert.ok(await checker.installed(target, AbortSignal.timeout(5_000)));
  } else {
    stillPrivate();
    log.visible = cache;
  }
  if (existsSync(requests)) {
    for (const url of readFileSync(requests, "utf8").trimEnd().split("\n")) {
      const archive = archives.find(a => a.url === url);
      assert.ok(archive, `unexpected verifier URL: ${url}`);
      log.requests.push([repository, "release", "verifier", "pin", row, archive.pin.part]);
      log.replies.push(archive.reply);
    }
  }
  rmSync(home, { recursive: true, force: true });
  return log;
}

const world = (fault = "ok", at = 0, row = "native", count = 2, cache = "empty", mode = "online") => ({ row, count, cache, mode, fault, at });
const failures = ["noCurl", "denied", "noFile", "failed", "digest", "unpack"];
const edges = [world(), world("metadata"), world("readiness"), world("ok", 0, "alias", 3, "stale", "tokens"),
  ...failures.flatMap(f => [world(f, 1), world(f, 2)]),
  ...["short", "missing", "repeated", "reversed", "floor", "badFile", "noSelector", "wrongRelease"].map(r => world("ok", 0, r)),
  ...["cached", "local", "stale", "empty"].map(c => world("ok", 0, "portable", 1, c, "offline")),
  world("ok", 0, "native", 1), world("denied", 1, "native", 1), world("metadata", 0, "native", 1)];
const generated = Array.from({ length: Number(process.env.PDD_CASES) }, (_, i) => {
  const draw = createHash("sha256").update(`${process.env.PDD_SEED}:${i}`).digest();
  const count = 1 + draw[0] % 3;
  const row = ["native", "portable", "alias"][draw[1] % 3];
  const cache = ["empty", "stale"][draw[2] % 2];
  const outcomes = ["ok", "metadata", "readiness", ...failures];
  const fault = outcomes[draw[3] % outcomes.length];
  return world(fault, failures.includes(fault) ? 1 + draw[4] % count : 0, row, count, cache);
});
const logs = [];
for (const w of [...edges, ...generated]) logs.push(await record(w));
console.log(JSON.stringify({ logs, edges: edges.length }));
