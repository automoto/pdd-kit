#!/usr/bin/env node
/**
 * Helpers for the Lean family's build.sh and smoke.sh, with Node alone, so the scripts run the same under bash on
 * Linux and macOS and under Git Bash on Windows.
 *
 *   node family.mjs inputs <platform>            the family's pinned inputs for <platform>, as JSON, read from the code
 *   node family.mjs check <file> <sha256>        exits 1 unless <file>'s SHA-256 is <sha256>
 *   node family.mjs sha256 <file>                prints <file>'s SHA-256
 *   node family.mjs unzstd <file>                writes <file> decompressed (zstd) to standard output
 *   node family.mjs git-deps <lake-manifest>     prints each git package of a Lake manifest: name, url, rev (tab-separated)
 *   node family.mjs record <stage> <inputs-file> <json>
 *                                                writes <json> (tool, version, platform, inputs, uses, and any
 *                                                steps) as <stage>/pdd-kit-build.json, and its inputs, uses and
 *                                                steps as <inputs-file>
 *   node family.mjs npm-licenses <stage>         copies every package's license files under <stage>/node_modules
 *                                                to <stage>/licenses/npm/<name>/ and lists them in LICENSES.md
 *   node family.mjs lake-licenses <stage>        the same for each Lake package under <stage>
 *   node family.mjs copy-links <stage>           replaces each link under <stage>, outside git's folders, with a
 *                                                copy of the file it names, or removes it when it names none
 */
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createZstdDecompress } from "node:zlib";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const platforms = ["linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64", "win32-x64", "win32-arm64"];
/** The target each platform's Lean and elan archives are built for, as the pins key them; ARM64 Windows has none. */
const targets = {
  "linux-x64": "x86_64-unknown-linux-gnu",
  "linux-arm64": "aarch64-unknown-linux-gnu",
  "darwin-x64": "x86_64-apple-darwin",
  "darwin-arm64": "aarch64-apple-darwin",
  "win32-x64": "x86_64-pc-windows-msvc",
};

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const sha256 = async (file) => {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
};

async function inputs(platform) {
  if (!platforms.includes(platform)) fail(`unknown platform ${platform}: one of ${platforms.join(", ")}`);
  const { leanToolchainPin, elanPin, elanToolchainFolder } = await import(pathToFileURL(join(repo, "packages/core/src/backends/lean-kit/pins.ts")).href);
  const { lscPin } = await import(pathToFileURL(join(repo, "packages/core/src/backends/lemmascript/pins.ts")).href);
  if (lscPin.lean !== leanToolchainPin.toolchain) fail(`LemmaScript pins ${lscPin.lean}, but the Lean pin is ${leanToolchainPin.toolchain}`);
  // An archive from its release's own download folder, as the pins and lean-kit/elan.ts name it.
  const archive = (release, pinned) => {
    const entry = pinned[targets[platform]];
    return entry === undefined ? null : { url: `${release}/${entry.file}`, sha256: entry.sha256 };
  };
  return {
    lean: {
      version: leanToolchainPin.version,
      toolchain: leanToolchainPin.toolchain,
      folder: elanToolchainFolder(leanToolchainPin.toolchain),
      commit: leanToolchainPin.commit,
      archive: archive(`https://github.com/leanprover/lean4/releases/download/v${leanToolchainPin.version}`, leanToolchainPin.archives),
    },
    elan: {
      version: elanPin.version,
      commit: elanPin.commit,
      archive: archive(`https://github.com/leanprover/elan/releases/download/v${elanPin.version}`, elanPin.archives),
    },
    lemmascript: { version: lscPin.version, commit: lscPin.commit, velvetCommit: lscPin.velvetCommit, mathlib: lscPin.mathlib },
  };
}

function gitDeps(manifestFile) {
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  return manifest.packages.filter(entry => entry.type === "git").map(entry => [entry.name, entry.url, entry.rev].join("\t")).join("\n");
}

function record(stage, inputsFile, json) {
  const entry = JSON.parse(json);
  for (const field of ["tool", "version", "inputs", "uses"]) if (!(field in entry)) fail(`record needs ${field}`);
  writeFileSync(join(stage, "pdd-kit-build.json"), `${JSON.stringify(entry, null, 2)}\n`);
  writeFileSync(inputsFile, `${JSON.stringify({ inputs: entry.inputs, uses: entry.uses, ...entry.steps === undefined ? {} : { steps: entry.steps } }, null, 2)}\n`);
}

const licenseFile = /^(licen[cs]e|copying|notice|authors)([.-].*)?$/i;

/** Copies `from`'s license files into `to` and returns their names. */
function copyLicenses(from, to) {
  const names = readdirSync(from).filter(name => licenseFile.test(name) && statSync(join(from, name)).isFile()).sort();
  if (names.length > 0) mkdirSync(to, { recursive: true });
  for (const name of names) copyFileSync(join(from, name), join(to, name));
  return names;
}

function npmLicenses(stage) {
  const modules = join(stage, "node_modules");
  const lines = ["# npm packages in this archive", "", "| Package | Version | License | Files |", "| --- | --- | --- | --- |"];
  const missing = [];
  const packages = [];
  for (const name of readdirSync(modules).sort()) {
    if (name.startsWith(".")) continue;
    if (name.startsWith("@")) for (const inner of readdirSync(join(modules, name)).sort()) packages.push(`${name}/${inner}`);
    else packages.push(name);
  }
  for (const name of packages) {
    const dir = join(modules, name);
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const files = copyLicenses(dir, join(stage, "licenses", "npm", name));
    if (files.length === 0) missing.push(name);
    lines.push(`| ${name} | ${manifest.version} | ${manifest.license ?? "(not declared; see its files)"} | ${files.join(", ") || "none"} |`);
  }
  writeFileSync(join(stage, "licenses", "npm", "LICENSES.md"), `${lines.join("\n")}\n`);
  if (missing.length > 0) process.stderr.write(`no license file in: ${missing.join(", ")}\n`);
}

function lakeLicenses(stage) {
  const lines = ["# Lake packages in this archive", "", "| Package | Files |", "| --- | --- |"];
  const dirs = [["LemmaScript", join(stage, "LemmaScript")], ["velvet", join(stage, "velvet")]];
  const packages = join(stage, "LemmaScript", ".lake", "packages");
  for (const name of readdirSync(packages).sort()) dirs.push([name, join(packages, name)]);
  const missing = [];
  for (const [name, dir] of dirs) {
    const files = copyLicenses(dir, join(stage, "licenses", name));
    if (files.length === 0) missing.push(name);
    lines.push(`| ${name} | ${files.join(", ") || "none"} |`);
  }
  writeFileSync(join(stage, "licenses", "LICENSES.md"), `${lines.join("\n")}\n`);
  if (missing.length > 0) fail(`no license file in: ${missing.join(", ")}`);
}

function copyLinks(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      const target = existsSync(path) ? realpathSync(path) : undefined;
      rmSync(path);
      if (target !== undefined && statSync(target).isFile()) copyFileSync(target, path);
      process.stderr.write(`${path}: ${target === undefined ? "removed, it named nothing" : "a copy of the file it named"}\n`);
    } else if (entry.isDirectory() && entry.name !== ".git") copyLinks(path);
  }
}

const [command, ...args] = process.argv.slice(2);
switch (command) {
  case "inputs":
    process.stdout.write(`${JSON.stringify(await inputs(args[0]))}\n`);
    break;
  case "check": {
    const found = await sha256(args[0]);
    if (found !== args[1]) fail(`${args[0]} has SHA-256 ${found}, not the pinned ${args[1]}`);
    break;
  }
  case "sha256":
    process.stdout.write(`${await sha256(args[0])}\n`);
    break;
  case "unzstd":
    await pipeline(createReadStream(args[0]), createZstdDecompress(), process.stdout);
    break;
  case "git-deps":
    process.stdout.write(`${gitDeps(args[0])}\n`);
    break;
  case "record":
    record(args[0], args[1], args[2]);
    break;
  case "npm-licenses":
    npmLicenses(args[0]);
    break;
  case "lake-licenses":
    lakeLicenses(args[0]);
    break;
  case "copy-links":
    copyLinks(args[0]);
    break;
  default:
    fail("usage: node family.mjs inputs|check|sha256|unzstd|git-deps|record|npm-licenses|lake-licenses|copy-links …");
}
