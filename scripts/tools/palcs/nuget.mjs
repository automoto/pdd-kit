#!/usr/bin/env node
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { palcsPackages } from "../../../packages/core/src/backends/pulse-csharp/setup.ts";

const [packages, licenses] = process.argv.slice(2);
if (!packages || !licenses) {
  process.stderr.write("usage: node nuget.mjs <NUGET_PACKAGES folder> <licenses folder>\n");
  process.exit(2);
}
const restored = readdirSync(packages).flatMap(id => readdirSync(join(packages, id)).map(version => ({ id, version })));
const key = ({ id, version }) => `${id}/${version}`;
const pinned = new Map(palcsPackages.map(pin => [key(pin), pin]));
const unpinned = restored.filter(pkg => !pinned.has(key(pkg))).map(key);
const missing = [...pinned.keys()].filter(name => !restored.some(pkg => key(pkg) === name));
const problems = [...unpinned.map(name => `${name} was restored but isn't pinned`), ...missing.map(name => `${name} is pinned but wasn't restored`)];
const inputs = [];
for (const { id, version } of restored) {
  const folder = join(packages, id, version);
  const nupkg = join(folder, `${id}.${version}.nupkg`);
  if (!existsSync(nupkg)) { problems.push(`${id}/${version} has no ${id}.${version}.nupkg`); continue; }
  const sha256 = createHash("sha256").update(readFileSync(nupkg)).digest("hex");
  const pin = pinned.get(key({ id, version }));
  if (pin && pin.sha256 !== sha256) problems.push(`${id}.${version}.nupkg has SHA-256 ${sha256}, not the pinned ${pin.sha256}`);
  inputs.push({ name: `nuget:${id}/${version}`, url: `https://api.nuget.org/v3-flatcontainer/${id}/${version}/${id}.${version}.nupkg`, sha256 });
  const into = join(licenses, "nuget", `${id}.${version}`);
  const files = readdirSync(folder).filter(name => /^(license|licence|thirdpartynotices|notice)/i.test(name));
  const nuspec = readdirSync(folder).find(name => name.endsWith(".nuspec"));
  const spec = nuspec ? readFileSync(join(folder, nuspec), "utf8") : "";
  const expression = spec.match(/<license\s+type="expression"\s*>([^<]+)<\/license>/)?.[1] ?? spec.match(/<licenseUrl>([^<]+)<\/licenseUrl>/)?.[1];
  mkdirSync(into, { recursive: true });
  for (const file of files) copyFileSync(join(folder, file), join(into, file));
  writeFileSync(join(into, "license.txt"), `${id} ${version}\nlicense: ${expression ?? (files.length ? files.join(", ") : "see the package's nuspec")}\nsource: https://www.nuget.org/packages/${id}/${version}\n`);
}
if (problems.length) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
inputs.sort((a, b) => a.name < b.name ? -1 : 1);
process.stdout.write(`${JSON.stringify(inputs)}\n`);
