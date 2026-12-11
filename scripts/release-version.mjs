#!/usr/bin/env node
// Every file that carries PDD Kit's version: the npm packages, the native module's crate, platform packages and loader,
// and the agent plugins' manifests.
//
//   node scripts/release-version.mjs [<tag>]      prints `version=` and `prerelease=` lines for GITHUB_OUTPUT, after
//                                                 checking that every file carries the root package.json's version and
//                                                 that the tag, when given, is v<version>
//   node scripts/release-version.mjs --set <ver>  writes <ver> into every file; then run npm install --package-lock-only
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { isPrerelease, isReleaseVersion, releaseTagOf } from "../packages/core/src/release-rules.ts";
import { printedPath } from "../packages/core/src/workflows/lib/printed-path.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = file => readFileSync(join(root, file), "utf8");

/**
 * The JSON manifests with a top-level `version`, as paths from the repository's root: every tracked package.json, and
 * every agent plugin manifest under apps/, hidden folders included, but not the tests' fixtures.
 */
function jsonManifests() {
  const tracked = execFileSync("git", ["ls-files", "-z", "--", "package.json", "packages/**/package.json", "apps/**/package.json", "apps/**/plugin.json", "apps/**/gemini-extension.json"], { cwd: root, encoding: "utf8" });
  return tracked.split("\0").filter(file => file !== "" && !/(^|\/)(test|tests|fixtures)\//.test(file));
}

/** A manifest's own version line, as the repository formats JSON: changing it leaves the rest of the file as it is. */
const topLevelVersion = /^(  "version": ")([^"]+)(")/m;

/** A dependency on another PDD Kit package, which names that package's exact version. */
const ownDependency = /("@githubnext\/pdd-kit(?:-[a-z]+)*": ")([^"]+)(")/g;

/**
 * napi-rs's loader, which checks that a platform package carries this version: `napi build` writes it at build time,
 * comparing the package's version without its build metadata, and names it in the message. Each pattern must match: a
 * loader whose comparison takes another form fails the check, so --set never changes the message alone.
 * The paths here are relative to the repository root and written with `/`, as `git ls-files` writes the manifests', so
 * every message names a file one way on every system; Node reads them on Windows too.
 */
const loader = "packages/natives/index.js";
const loaderVersions = [/(__napiStripBuildMetadata\(bindingPackageVersion\) !== ')([^']+)(')/g, /(expected )(\S+)( but got )/g];

const crate = "packages/natives/Cargo.toml";
const crateLock = "packages/natives/Cargo.lock";
const crateVersion = /^(version = ")([^"]+)(")$/m;
const lockedCrateVersion = /(\nname = "pdd-kit-natives"\nversion = ")([^"]+)(")/;

/** What each file says the version is, its own and that of each PDD Kit package it depends on. */
function versions() {
  return [
    ...jsonManifests().map(file => ({ file, version: JSON.parse(read(file)).version })),
    ...jsonManifests().flatMap(file => [...read(file).matchAll(ownDependency)].map(match => ({ file: `${file}'s ${match[1].slice(1, -4)}`, version: match[2] }))),
    ...loaderCheckVersions().map(version => ({ file: `${loader}'s version check`, version })),
    { file: crate, version: crateVersion.exec(read(crate))?.[2] },
    { file: crateLock, version: lockedCrateVersion.exec(read(crateLock))?.[2] },
  ];
}

/** Each version the native loader's checks name, once; a pattern that matches nothing is reported as no version. */
function loaderCheckVersions() {
  const text = read(loader);
  const found = new Set(loaderVersions.flatMap(pattern => {
    const named = [...text.matchAll(pattern)].map(match => match[2]);
    return named.length > 0 ? named : [undefined];
  }));
  return [...found];
}

function setVersion(version) {
  if (!isReleaseVersion(version)) {
    console.error(`${version} isn't a release version such as 0.2.0 or 0.2.0-rc.1.`);
    process.exit(2);
  }
  for (const file of jsonManifests()) {
    const updated = read(file).replace(topLevelVersion, `$1${version}$3`).replace(ownDependency, `$1${version}$3`);
    if (JSON.parse(updated).version !== version) {
      console.error(`${printedPath(file)} has no top-level "version" line, indented two spaces, to change.`);
      process.exit(1);
    }
    writeFileSync(join(root, file), updated);
  }
  writeFileSync(join(root, crate), read(crate).replace(crateVersion, `$1${version}$3`));
  writeFileSync(join(root, crateLock), read(crateLock).replace(lockedCrateVersion, `$1${version}$3`));
  writeFileSync(join(root, loader), loaderVersions.reduce((text, pattern) => text.replace(pattern, `$1${version}$3`), read(loader)));
  console.log(`Set ${jsonManifests().length + 3} files to ${version}. Now run: npm install --package-lock-only`);
}

const [first, second] = process.argv.slice(2);
if (first === "--set") {
  setVersion(second ?? "");
  process.exit(0);
}

const version = JSON.parse(read("package.json")).version;
if (!isReleaseVersion(version)) {
  console.error(`The root package.json's version ${version} isn't a release version such as 0.2.0 or 0.2.0-rc.1.`);
  process.exit(1);
}
const behind = versions().filter(entry => entry.version !== version);
if (behind.length > 0) {
  const list = behind.map(entry => `${printedPath(entry.file)} (${entry.version ?? "no version"})`).join(", ");
  console.error(`These files aren't at the root package.json's version ${version}: ${list}. Run: node scripts/release-version.mjs --set ${version}`);
  process.exit(1);
}
if (first !== undefined && first !== releaseTagOf(version)) {
  console.error(`The tag ${first} doesn't match the root package.json's version ${version}: tag ${releaseTagOf(version)} instead.`);
  process.exit(1);
}
console.log(`version=${version}`);
console.log(`prerelease=${isPrerelease(version)}`);
