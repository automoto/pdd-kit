#!/usr/bin/env node
// What a release archive holds. The release workflow packs and checks each archive with it, and
// tests/release-archive.test.ts checks the repository's files with it on every pull request, so the two can't drift.
//
//   node scripts/release-archive.mjs pathspecs       prints the pathspecs `git archive` packs the release with, one a line
//   node scripts/release-archive.mjs prune <folder>  removes the vendored grammars' sources from an unpacked pdd-kit
//                                                    folder, keeping their licenses
//   node scripts/release-archive.mjs check <folder>  exits 1, naming each file, when a text file in the folder mentions
//                                                    the release test's stand-in for gh
//   node scripts/release-archive.mjs compare <sibling> <folder>
//                                                    exits 1, naming each difference, unless two unpacked pdd-kit
//                                                    folders hold the same files with the same bytes, but each its own
//                                                    native module
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, readlinkSync, rmdirSync, rmSync } from "node:fs";
import { basename, join, sep } from "node:path";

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

/** A native module the release adds to an archive: one, built for the archive's platform. */
const nativeModule = /^packages\/natives\/pdd-kit-natives\.[^/]+\.node$/;

/**
 * Every entry under `folder` but its folders, as what it is: a file by the SHA-256 of its bytes, a link by its target's
 * bytes, never followed, and anything else by its kind alone. Each is keyed by its path's own bytes relative to the
 * folder, joined with `/` and held one byte per character (latin1), since a POSIX name or link target is bytes: two
 * that read alike as UTF-8 stay two. Each entry's kind is the folder listing's, and a file is read through the handle
 * it is opened with, never through a link, and only when that handle is a file; an entry that changed between the
 * listing and its read is "changed".
 */
function entriesUnder(folder, at = Buffer.alloc(0)) {
  const top = Buffer.from(`${folder}${sep}`);
  const listed = readdirSync(at.length ? Buffer.concat([top, at]) : Buffer.from(folder), { encoding: "buffer", withFileTypes: true });
  return listed.flatMap(entry => {
    const path = at.length ? Buffer.concat([at, Buffer.from("/"), entry.name]) : entry.name;
    const full = Buffer.concat([top, path]);
    const key = path.toString("latin1");
    if (entry.isDirectory()) return entriesUnder(folder, path);
    if (entry.isSymbolicLink()) {
      try {
        return [[key, `link ${readlinkSync(full, { encoding: "buffer" }).toString("hex")}`]];
      } catch {
        return [[key, "changed"]];
      }
    }
    if (!entry.isFile()) return [[key, "other"]];
    // Opened without following a link where the system can, and read through that handle only if it is a file.
    let handle;
    try {
      handle = openSync(full, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    } catch {
      return [[key, "changed"]];
    }
    try {
      if (!fstatSync(handle).isFile()) return [[key, "changed"]];
      return [[key, `file ${createHash("sha256").update(readFileSync(handle)).digest("hex")}`]];
    } finally {
      closeSync(handle);
    }
  });
}

/** An entry's key from entriesUnder as a person reads it: its bytes as UTF-8. */
const shown = key => Buffer.from(key, "latin1").toString("utf8");

/**
 * Why the unpacked archive `folder` doesn't hold what its sibling, the unpacked archive `sibling`, holds: each entry
 * that is only in one of them, or that differs in its bytes, its link's target or its kind; an entry that is neither a
 * file, a folder nor a link; and a native module that isn't one per archive, or is the same in both, by its name or by
 * its bytes. None when they hold the same entries, but each its own native module.
 */
export function archiveDifferences(sibling, folder) {
  const read = at => {
    const files = new Map(entriesUnder(at));
    return { files, modules: [...files].filter(([file, kind]) => nativeModule.test(file) && kind.startsWith("file ")).map(([file]) => file) };
  };
  const a = read(sibling);
  const b = read(folder);
  const problems = [];
  for (const [at, held] of [[sibling, a], [folder, b]]) {
    if (held.modules.length !== 1) problems.push(`${at} holds ${held.modules.length} native modules, not one`);
    for (const [file, kind] of held.files) {
      if (kind === "other") problems.push(`${shown(file)} in ${at} is neither a file, a folder nor a link`);
      else if (kind === "changed") problems.push(`${shown(file)} in ${at} changed while it was read`);
      else if (nativeModule.test(file) && !kind.startsWith("file ")) problems.push(`${shown(file)} in ${at} is named as a native module but isn't a file`);
    }
  }
  for (const module of a.modules.filter(module => b.modules.includes(module))) problems.push(`${sibling} and ${folder} both hold the native module ${basename(shown(module))}`);
  for (const ours of a.modules) {
    for (const theirs of b.modules) {
      if (ours !== theirs && a.files.get(ours) === b.files.get(theirs)) problems.push(`the native modules ${basename(shown(ours))} and ${basename(shown(theirs))} have the same bytes`);
    }
  }
  for (const [file, digest] of a.files) {
    if (nativeModule.test(file)) continue;
    if (!b.files.has(file)) problems.push(`${shown(file)} is only in ${sibling}`);
    else if (b.files.get(file) !== digest) problems.push(`${shown(file)} differs`);
  }
  for (const file of b.files.keys()) if (!nativeModule.test(file) && !a.files.has(file)) problems.push(`${shown(file)} is only in ${folder}`);
  return problems;
}

if (import.meta.main) {
  const [command, folder, other] = process.argv.slice(2);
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
  } else if (command === "compare" && folder && other) {
    const problems = archiveDifferences(folder, other);
    if (problems.length) {
      console.error(`${other} doesn't hold what ${folder} holds:\n${problems.map(problem => `  ${problem}`).join("\n")}`);
      process.exit(1);
    }
    console.log(`${other} holds what ${folder} holds, but its own native module.`);
  } else {
    console.error("Usage: node scripts/release-archive.mjs pathspecs | prune <folder> | check <folder> | compare <sibling> <folder>");
    process.exit(2);
  }
}
