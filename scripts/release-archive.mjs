#!/usr/bin/env node
// What a release archive holds. The release workflow packs and checks each archive with it, and
// tests/release-archive.test.ts checks the repository's files with it on every pull request, so the two can't drift.
//
//   node scripts/release-archive.mjs pathspecs       prints the pathspecs `git archive` packs the release with, one a line
//   node scripts/release-archive.mjs prune <folder>  removes the vendored grammars' sources from an unpacked pdd-kit
//                                                    folder, keeping their licenses
//   node scripts/release-archive.mjs check <folder>  exits 1, naming each file, when a text file in the folder mentions
//                                                    the release test's stand-in for gh
import { lstatSync, readdirSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";

/**
 * The repository's files a release ships: everything but CI, tests, the native module's Rust sources and packages, and
 * PDD Kit's proofs of itself (the Lake packages, the Lean modules lsc generates and the proofs beside the proved code,
 * its proof tests, the plans and the TLA+ models), which only CI checks. A Lean file the code runs, such as lean-kit's
 * PddKitAudit.lean, ships.
 */
export const archivePathspecs = [
  ".",
  ":(exclude).github/workflows", ":(exclude).github/dependabot.yml", ":(exclude).github/CODEOWNERS", ":(exclude).github/pdd-kit",
  ":(exclude)adr", ":(exclude)tests", ":(exclude)CLAUDE.md",
  ":(exclude,glob)packages/*/test/**", ":(exclude,glob)apps/*/test/**",
  ":(exclude)packages/natives/src", ":(exclude)packages/natives/npm",
  ":(exclude)packages/natives/build.rs", ":(exclude)packages/natives/Cargo.toml", ":(exclude)packages/natives/Cargo.lock",
  ":(exclude,glob)packages/*/lakefile.lean", ":(exclude,glob)packages/*/lean-toolchain", ":(exclude,glob)packages/*/lake-manifest.json",
  ":(exclude,glob)packages/*/src/**/*.types.lean", ":(exclude,glob)packages/*/src/**/*.def.lean",
  ":(exclude,glob)packages/*/src/**/*.spec.lean", ":(exclude,glob)packages/*/src/**/*.proof.lean",
  ":(exclude,glob)packages/*/src/**/*.test.ts",
  ":(exclude).pdd-kit", ":(exclude)models",
  ":(exclude)packages/natives/kernel",
];

/** The vendored grammars are compiled into the native module: their sources stay out, their licenses ship with it. */
const vendor = "packages/natives/vendor";
const license = /^(?:LICENSE|NOTICE)/;

/** Whether a file the pathspecs pack, as a path from the repository's root with `/`, stays in the archive. */
export const shipped = path => !path.startsWith(`${vendor}/`) || license.test(basename(path));

/**
 * What no shipped file may mention: the release test's stand-in for gh, and the variables that switch it on. Each is
 * written in two parts, since this file ships too.
 */
export const forbiddenMarkers = ["gh-release-" + "shim", "PDD_KIT_RELEASE_" + "TEST"];

/** The markers `bytes` mentions, or none when it is binary, as `grep -I` decides: a NUL byte in its start. */
export function mentionedMarkers(bytes) {
  if (bytes.subarray(0, 8000).includes(0)) return [];
  const text = bytes.toString("latin1");
  return forbiddenMarkers.filter(marker => text.includes(marker));
}

/**
 * Every file under `folder`, as paths relative to it with `/`, found with lstat one folder at a time, so a link is
 * neither read nor entered: a directory listing on Windows can report a junction as a folder.
 */
function filesUnder(folder, at = "") {
  return readdirSync(join(folder, at)).flatMap(name => {
    const path = at ? `${at}/${name}` : name;
    const stat = lstatSync(join(folder, path));
    return stat.isDirectory() ? filesUnder(folder, path) : stat.isFile() ? [path] : [];
  });
}

if (import.meta.main) {
  const [command, folder] = process.argv.slice(2);
  if (command === "pathspecs") {
    process.stdout.write(`${archivePathspecs.join("\n")}\n`);
  } else if (command === "prune" && folder) {
    // Only within the unpacked folder: it and each folder down to vendor must be a real folder, never a link out of it.
    const steps = vendor.split("/").map((_, at, parts) => join(folder, ...parts.slice(0, at + 1)));
    for (const at of [folder, ...steps]) {
      if (!lstatSync(at, { throwIfNoEntry: false })?.isDirectory()) {
        console.error(`${at} isn't a folder of the unpacked archive (it is missing or a link), so nothing is pruned.`);
        process.exit(1);
      }
    }
    for (const file of filesUnder(join(folder, vendor))) {
      if (!shipped(`${vendor}/${file}`)) rmSync(join(folder, vendor, file));
    }
    // Then every folder left empty, deepest first.
    const removeEmpty = dir => {
      for (const name of readdirSync(dir)) if (lstatSync(join(dir, name)).isDirectory()) removeEmpty(join(dir, name));
      if (readdirSync(dir).length === 0) rmdirSync(dir);
    };
    removeEmpty(join(folder, vendor));
  } else if (command === "check" && folder) {
    const found = filesUnder(folder).flatMap(file => {
      const markers = mentionedMarkers(readFileSync(join(folder, file)));
      return markers.length ? [`${file} (${markers.join(", ")})`] : [];
    });
    if (found.length) {
      console.error(`The archive mentions the release test's stand-in for gh: ${found.join("; ")}`);
      process.exit(1);
    }
  } else {
    console.error("Usage: node scripts/release-archive.mjs pathspecs | prune <folder> | check <folder>");
    process.exit(2);
  }
}
