#!/usr/bin/env node
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { copyAllowed, hasKey } from "../../../packages/core/src/backends/pulse-csharp/nuget-rules.ts";
import { palcsPackages } from "../../../packages/core/src/backends/pulse-csharp/setup.ts";

const [packages, licenses] = process.argv.slice(2);
if (!packages || !licenses) {
  process.stderr.write("usage: node nuget.mjs <NUGET_PACKAGES folder> <licenses folder>\n");
  process.exit(2);
}
const key = ({ id, version }) => `${id}/${version}`;
const pinKeys = palcsPackages.map(key);
const pinShas = palcsPackages.map(pin => pin.sha256);
// What each restored package holds, read before anything is copied: whether its .nupkg is there and its SHA-256, its
// license and notice files, and the license its .nuspec names.
const restored = readdirSync(packages).flatMap(id => readdirSync(join(packages, id)).map(version => {
  const folder = join(packages, id, version);
  const nupkg = join(folder, `${id}.${version}.nupkg`);
  const read = existsSync(nupkg);
  const sha256 = read ? createHash("sha256").update(readFileSync(nupkg)).digest("hex") : "";
  const files = readdirSync(folder).filter(name => /^(license|licence|thirdpartynotices|notice)/i.test(name));
  const nuspec = readdirSync(folder).find(name => name.endsWith(".nuspec"));
  const spec = nuspec ? readFileSync(join(folder, nuspec), "utf8") : "";
  const expression = spec.match(/<license\s+type="expression"\s*>([^<]+)<\/license>/)?.[1] ?? spec.match(/<licenseUrl>([^<]+)<\/licenseUrl>/)?.[1];
  return { id, version, folder, read, sha256, files, expression };
}));
const restoredKeys = restored.map(key);
const licensed = pkg => pkg.files.length > 0 || pkg.expression !== undefined;
const problems = [
  ...restoredKeys.filter(name => !hasKey(pinKeys, name)).map(name => `${name} was restored but isn't pinned`),
  ...pinKeys.filter(name => !hasKey(restoredKeys, name)).map(name => `${name} is pinned but wasn't restored`),
];
for (const pkg of restored) {
  const pin = palcsPackages.find(entry => key(entry) === key(pkg));
  if (!pkg.read) problems.push(`${key(pkg)} has no ${pkg.id}.${pkg.version}.nupkg`);
  else if (pin && pin.sha256 !== pkg.sha256) problems.push(`${pkg.id}.${pkg.version}.nupkg has SHA-256 ${pkg.sha256}, not the pinned ${pin.sha256}`);
  if (pkg.read && !licensed(pkg)) problems.push(`${key(pkg)} has no license or notice file, and its .nuspec names no license`);
}
// The rule decides: nothing is copied unless every restored package is pinned, with its pinned SHA-256 and a license,
// and every pinned package was restored. The messages above say why it refuses.
if (!copyAllowed(pinKeys, pinShas, restoredKeys, restored.map(pkg => pkg.read), restored.map(pkg => pkg.sha256), restored.map(licensed)) || problems.length) {
  process.stderr.write(`${problems.length ? problems.join("\n") : "the restored packages aren't the pinned ones"}\n`);
  process.exit(1);
}
const inputs = [];
for (const { id, version, folder, sha256, files, expression } of restored) {
  inputs.push({ name: `nuget:${id}/${version}`, url: `https://api.nuget.org/v3-flatcontainer/${id}/${version}/${id}.${version}.nupkg`, sha256 });
  const into = join(licenses, "nuget", `${id}.${version}`);
  mkdirSync(into, { recursive: true });
  for (const file of files) copyFileSync(join(folder, file), join(into, file));
  writeFileSync(join(into, "license.txt"), `${id} ${version}\nlicense: ${expression ?? files.join(", ")}\nsource: https://www.nuget.org/packages/${id}/${version}\n`);
}
inputs.sort((a, b) => a.name < b.name ? -1 : 1);
process.stdout.write(`${JSON.stringify(inputs)}\n`);
