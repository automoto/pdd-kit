#!/usr/bin/env node
// Every file that carries PDD Kit's version: the npm packages, the native module's crate, platform packages and loader,
// and the agent plugins' manifests.
//
//   node scripts/release-version.mjs [<tag>]      checks that every file carries 0.0.0. With a bare release tag, also
//                                                 prints its `version=` and `prerelease=` lines for GITHUB_OUTPUT.
//   node scripts/release-version.mjs --set <ver>  writes <ver> into every file, including both lockfiles
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { isPrerelease, isReleaseTag, isReleaseVersion } from "../packages/core/src/release-rules.ts";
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

const manifests = jsonManifests();

/** A manifest's own version line, as the repository formats JSON: changing it leaves the rest of the file as it is. */
const topLevelVersion = /^(  "version": ")([^"]+)(")/m;

/** A dependency on another PDD Kit package, which names that package's exact version. */
const ownDependency = /("@githubnext\/pdd-kit(?:-[a-z0-9]+)*"\s*:\s*")([^"]*)(")/g;
const isOwnPackage = name => /^@githubnext\/pdd-kit(?:-|$)/.test(name);
const dependencyGroups = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const npmLock = "package-lock.json";

function packageVersions(file, pkg) {
  const dependencies = dependencyGroups.flatMap(group => Object.entries(pkg[group] ?? {}));
  return [
    { file, version: pkg.version },
    ...dependencies.filter(([name]) => isOwnPackage(name)).map(([name, version]) => ({ file: `${file}'s ${name}`, version })),
  ];
}

/** The lockfile's root package and workspaces only, never a registry package or a link. */
function lockedWorkspaces(lock) {
  const workspaces = [];
  for (const manifest of manifests) {
    const folder = manifest === "package.json" ? "" : /^((?:apps|packages)\/[^/]+)\/package\.json$/.exec(manifest)?.[1];
    if (folder === undefined) continue;
    const pkg = lock.packages[folder];
    if (!pkg) throw new Error(`${npmLock}'s ${printedPath(folder || "root")} package is missing.`);
    const declared = JSON.parse(read(manifest));
    for (const group of dependencyGroups) {
      for (const key of Object.keys({ ...declared[group], ...pkg[group] })) {
        if (!isOwnPackage(key)) continue;
        if (!Object.hasOwn(declared[group] ?? {}, key) || !Object.hasOwn(pkg[group] ?? {}, key)) {
          throw new Error(`${npmLock} and ${printedPath(manifest)} disagree on ${group} for ${printedPath(key)}.`);
        }
      }
    }
    workspaces.push([folder, pkg]);
  }
  return workspaces;
}

function stampedWorkspace(pkg, version) {
  const groups = dependencyGroups.filter(group => pkg[group] != null).map(group => {
    const entries = Object.entries(pkg[group]).map(([name, current]) => [name, isOwnPackage(name) ? version : current]);
    return [group, Object.fromEntries(entries)];
  });
  return { ...pkg, version, ...Object.fromEntries(groups) };
}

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
  const lock = JSON.parse(read(npmLock));
  return [
    ...manifests.flatMap(file => packageVersions(file, JSON.parse(read(file)))),
    { file: npmLock, version: lock.version },
    ...lockedWorkspaces(lock).flatMap(([folder, pkg]) => packageVersions(`${npmLock}'s ${folder || "root"}`, pkg)),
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
  const lock = JSON.parse(read(npmLock));
  const workspaces = lockedWorkspaces(lock).map(([folder, pkg]) => [folder, stampedWorkspace(pkg, version)]);
  const stamped = { ...lock, version, packages: { ...lock.packages, ...Object.fromEntries(workspaces) } };
  writeFileSync(join(root, npmLock), JSON.stringify(stamped, null, 2) + "\n");
  for (const file of manifests) {
    const updated = read(file).replace(topLevelVersion, `$1${version}$3`).replace(ownDependency, `$1${version}$3`);
    if (JSON.parse(updated).version !== version) {
      console.error(`${printedPath(file)} has no top-level "version" line, indented two spaces, to change.`);
      process.exit(1);
    }
    writeFileSync(join(root, file), updated);
  }
  for (const [file, pattern] of [[crate, crateVersion], [crateLock, lockedCrateVersion]]) {
    writeFileSync(join(root, file), read(file).replace(pattern, `$1${version}$3`));
  }
  writeFileSync(join(root, loader), loaderVersions.reduce((text, pattern) => text.replace(pattern, `$1${version}$3`), read(loader)));
  checkVersions(version);
  console.log(`Set ${manifests.length + 4} files to ${version}.`);
}

function checkVersions(version) {
  const behind = versions().filter(entry => entry.version !== version);
  if (behind.length > 0) {
    const list = behind.map(entry => `${printedPath(entry.file)} (${entry.version ?? "no version"})`).join(", ");
    console.error(`These files aren't at ${version}: ${list}. Run: node scripts/release-version.mjs --set ${version}`);
    process.exit(1);
  }
}

const [first, second] = process.argv.slice(2);
if (first === "--set") {
  setVersion(second ?? "");
  process.exit(0);
}

checkVersions("0.0.0");
if (first !== undefined) {
  if (!isReleaseTag(first)) {
    console.error(`Expected a bare release tag such as 0.0.1 or 0.2.0-rc.1, not ${JSON.stringify(first)}.`);
    process.exit(1);
  }
  console.log(`version=${first}`);
  console.log(`prerelease=${isPrerelease(first)}`);
}
