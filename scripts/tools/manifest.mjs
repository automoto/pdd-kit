#!/usr/bin/env node
// Writes the tool set's SHA256SUMS and tools-manifest.json from the archives the build jobs packed.
//
//   node scripts/tools/manifest.mjs <dist folder> <tag> <commit> [--inventory <file>] [<alias>...]
//
// With --inventory (what scripts/tools/inventory.mjs prints), the set must hold exactly the archives it names: every
// tool at its version on each of its platforms, or once when it serves every platform, and no other. Its aliases are
// added from it.
// Each archive is <tool>-<version>-<platform>.zip, or <tool>-<version>.zip when it serves every platform, and holds
// pdd-kit-build.json at its root. That file names its tool, version, platform, inputs and uses, and the manifest takes
// them from there, so no name is parsed apart. An alias `<tool>:<platform>=<platform it uses>` lists one platform's
// archive for another platform too: the archive is the same file, with the same SHA-256. A .tar.gz or .tar.xz in the
// folder is an upstream source archive the release carries unchanged, listed under sources. SHA256SUMS is written first
// and tools-manifest.json last, so the manifest's presence means the set is complete.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { zipEntry } from "./zip-read.mjs";

const [dist, tag, commit, ...rest] = process.argv.slice(2);
const inventoryAt = rest.indexOf("--inventory");
const inventory = inventoryAt < 0 ? undefined : JSON.parse(readFileSync(rest[inventoryAt + 1], "utf8"));
const aliases = rest.filter((_, at) => inventoryAt < 0 || (at !== inventoryAt && at !== inventoryAt + 1));
for (const entry of inventory?.tools ?? []) for (const [platform, from] of Object.entries(entry.aliases ?? {})) aliases.push(`${entry.tool}@${entry.version}:${platform}=${from}`);
if (!dist || !/^tools-\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(tag ?? "") || !/^[0-9a-f]{40}$/.test(commit ?? "")) {
  process.stderr.write("usage: node manifest.mjs <dist folder> <tools-YYYY.MM.DD[.n] tag> <40-hex commit> [<tool>:<platform>=<platform>...]\n");
  process.exit(2);
}

/** File names the hosts serve: a letter or digit, then letters, digits, `.`, `_`, `+` and `-`, 200 at most. */
const servable = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,199}$/;
const platforms = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64", "win32-arm64"];

const sha256 = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const problems = [];
const tools = [];
for (const file of readdirSync(dist).filter(name => name.endsWith(".zip")).sort()) {
  if (!servable.test(file)) problems.push(`${file}: not a name the hosts serve`);
  const path = join(dist, file);
  // Part 1 of a tool in parts holds pdd-kit-build.json; part N of the others holds pdd-kit-build.part<N>.json instead, so no
  // file is in two parts.
  const partFile = /\.part([0-9]+)\.zip$/.exec(file);
  const buildName = partFile && partFile[1] !== "1" ? `pdd-kit-build.part${partFile[1]}.json` : "pdd-kit-build.json";
  const build = JSON.parse(zipEntry(path, buildName).toString("utf8"));
  // Only these optional fields of an archive's build file reach the manifest, and never over the fields computed here.
  const optional = ["part", "parts", "glibc", "admit", "verified_on", "source_tree", "builtWith", "steps"];
  const { tool, version, platform = null, inputs = [], uses = [] } = build;
  const rest = Object.fromEntries(optional.filter(key => build[key] !== undefined).map(key => [key, build[key]]));
  // A tool too big for one archive comes in parts, each named .part<N> before .zip, with part and parts in its build file.
  const part = rest.parts === undefined ? "" : `.part${rest.part}`;
  const expected = platform === null ? `${tool}-${version}${part}.zip` : `${tool}-${version}-${platform}${part}.zip`;
  if (rest.parts !== undefined && !(Number.isInteger(rest.part) && Number.isInteger(rest.parts) && rest.part >= 1 && rest.part <= rest.parts)) problems.push(`${file}: part ${rest.part} of ${rest.parts} isn't a part number`);
  if (file !== expected) problems.push(`${file}: its pdd-kit-build.json says it is ${expected}`);
  if (platform !== null && !platforms.includes(platform)) problems.push(`${file}: ${platform} is not a platform`);
  if (inputs.length === 0) problems.push(`${file}: its pdd-kit-build.json lists no inputs`);
  for (const input of inputs) {
    if (!(/^[0-9a-f]{64}$/.test(input.sha256 ?? "") || /^[0-9a-f]{40}$/.test(input.commit ?? "") || typeof input.version === "string")) {
      problems.push(`${file}: input ${input.name ?? input.url} has no sha256, commit or version`);
    }
  }
  tools.push({ ...rest, tool, version, platform, file, sha256: sha256(path), size: statSync(path).size, inputs, uses });
}
// An alias is `<tool>[@<version>]:<platform>=<platform it uses>`; without a version it covers every version of the tool.
for (const alias of aliases) {
  const match = /^([A-Za-z0-9._+-]+?)(?:@([A-Za-z0-9._+-]+))?:([a-z0-9-]+)=([a-z0-9-]+)$/.exec(alias);
  const [, tool, version, platform, from] = match ?? [];
  const same = entry => entry.tool === tool && (version === undefined || entry.version === version);
  const sources = match ? tools.filter(entry => same(entry) && entry.platform === from) : [];
  if (!match || !platforms.includes(platform) || sources.length === 0) { problems.push(`alias ${alias}: no ${tool} archive for ${from}`); continue; }
  if (tools.some(entry => same(entry) && entry.platform === platform)) { problems.push(`alias ${alias}: ${tool} already has a ${platform} archive`); continue; }
  for (const entry of sources) tools.push({ ...entry, platform, alias: from });
}

// Upstream source archives the release carries unchanged, because a license asks for the source beside the binaries.
const sources = readdirSync(dist).filter(name => /\.tar\.(gz|xz)$/.test(name)).sort().map(file => {
  if (!servable.test(file)) problems.push(`${file}: not a name the hosts serve`);
  const path = join(dist, file);
  return { file, sha256: sha256(path), size: statSync(path).size };
});

// The set is exactly what the inventory names: nothing missing, nothing more.
if (inventory) {
  const key = (tool, version, platform) => `${tool} ${version} ${platform ?? "(every platform)"}`;
  const expected = new Set(inventory.tools.flatMap(entry => [
    ...(entry.platforms ?? [null]).map(platform => key(entry.tool, entry.version, platform)),
    ...Object.keys(entry.aliases ?? {}).map(platform => key(entry.tool, entry.version, platform)),
  ]));
  const found = new Set(tools.map(entry => key(entry.tool, entry.version, entry.platform)));
  for (const want of expected) if (!found.has(want)) problems.push(`the set has no ${want}, which the inventory names`);
  for (const have of found) if (!expected.has(have)) problems.push(`the set has ${have}, which the inventory doesn't name`);
  const wanted = new Map((inventory.sources ?? []).map(source => [source.file, source.sha256]));
  for (const [file, sum] of wanted) {
    const have = sources.find(source => source.file === file);
    if (!have) problems.push(`the set has no ${file}, the source archive the inventory names`);
    else if (have.sha256 !== sum) problems.push(`${file} has SHA-256 ${have.sha256}, not the pinned ${sum}`);
  }
  for (const source of sources) if (!wanted.has(source.file)) problems.push(`the set has ${source.file}, a source archive the inventory doesn't name`);
}
// Every part of a tool in parts is in the set.
for (const entry of tools.filter(entry => entry.parts !== undefined)) {
  const have = tools.filter(other => other.tool === entry.tool && other.version === entry.version && other.platform === entry.platform).map(other => other.part);
  for (let n = 1; n <= entry.parts; n++) if (!have.includes(n)) problems.push(`${entry.tool} ${entry.version} ${entry.platform ?? "(any)"}: part ${n} of ${entry.parts} is missing`);
}

// A tool built with ADMIT=1 on one platform names the platform whose build verified everything (`verified_on`). That
// build must be in this set, say "admit": false, and come from the same source tree (`source_tree`), or the set is
// refused.
for (const entry of tools) {
  if (entry.admit !== true) continue;
  const gate = tools.find(other => other.tool === entry.tool && other.version === entry.version && other.platform === entry.verified_on);
  if (!entry.verified_on || !gate) problems.push(`${entry.file}: built with ADMIT=1, and this set has no ${entry.tool} ${entry.version} build for ${entry.verified_on ?? "(verified_on unset)"} that verified it`);
  else if (gate.admit !== false) problems.push(`${entry.file}: its verifying build ${gate.file} doesn't say "admit": false`);
  else if (!entry.source_tree || entry.source_tree !== gate.source_tree) problems.push(`${entry.file}: its source tree ${entry.source_tree ?? "(unset)"} isn't ${gate.file}'s ${gate.source_tree ?? "(unset)"}`);
}

if (problems.length) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
// Rows in code-point order, the same on every machine and locale, so the manifest is byte-reproducible.
const rowKey = row => `${row.tool}\0${row.version}\0${row.platform ?? ""}\0${String(row.part ?? 0).padStart(4, "0")}`;
tools.sort((a, b) => (rowKey(a) < rowKey(b) ? -1 : rowKey(a) > rowKey(b) ? 1 : 0));
const files = [...new Map([...tools, ...sources].map(entry => [entry.file, entry.sha256])).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
writeFileSync(join(dist, "SHA256SUMS"), files.map(([file, sum]) => `${sum}  ${file}\n`).join(""));
writeFileSync(join(dist, "tools-manifest.json"), `${JSON.stringify({ tag, commit, tools, sources }, null, 2)}\n`);
process.stdout.write(`${files.length} archives, ${tools.length} tool rows\n`);
