import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { archivePathspecs, forbiddenMarkers, mentionedMarkers, shipped } from "../scripts/release-archive.mjs";

// The release workflow packs each archive with these pathspecs and fails on these markers; checking the repository's
// files here catches a mention on every pull request, not only on one that changes what the archive is built from.
const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts", "release-archive.mjs");
const scratch = mkdtempSync(join(tmpdir(), "pdd-kit-release-archive-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

test("no file a release archive ships mentions the release test's stand-in for gh", () => {
  const files = execFileSync("git", ["ls-files", "-z", "--", ...archivePathspecs], { cwd: repo, encoding: "utf8" })
    .split("\0").filter(file => file !== "" && shipped(file));
  assert.ok(files.includes("README.md") && files.includes("scripts/release-archive.mjs"), "the archive's files are listed");
  assert.ok(!files.some(file => file.startsWith("tests/") || file.startsWith(".github/workflows/")), "tests and CI stay out");
  const found = files.flatMap(file => {
    const markers = mentionedMarkers(readFileSync(join(repo, file)));
    return markers.length ? [`${file} (${markers.join(", ")})`] : [];
  });
  assert.deepEqual(found, [], "these shipped files name the release test's stand-in for gh");
});

test("PDD Kit's proofs of itself stay out of a release archive, and the Lean file the code runs ships", () => {
  const shippedFiles = new Set(execFileSync("git", ["ls-files", "-z", "--", ...archivePathspecs], { cwd: repo, encoding: "utf8" }).split("\0"));
  const kept = ["packages/core/src/backends/lean-kit/PddKitAudit.lean"];
  assert.deepEqual(kept.filter(file => !shippedFiles.has(file)), [], "a Lean file the code runs is left out of the archive");
  // What a proof of PDD Kit's own code adds, wherever it sits, by the names lsc and the proofs give its files.
  const proof = (file: string) =>
    /^packages\/[^/]+\/(?:lakefile\.lean|lean-toolchain|lake-manifest\.json)$/.test(file)
    || /^packages\/[^/]+\/src\/.*\.(?:types|def|spec|proof)\.lean$/.test(file)
    || /^packages\/[^/]+\/src\/.*\.test\.ts$/.test(file)
    || /^(?:\.pdd-kit|models|\.github\/pdd-kit)\//.test(file);
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: repo, encoding: "utf8" }).split("\0").filter(proof);
  assert.ok(tracked.includes("packages/core/lakefile.lean"), "the core's Lake package is tracked, so the check has something to check");
  assert.deepEqual(tracked.filter(file => shippedFiles.has(file)), [], "these proof files would ship in a release archive");
  for (const name of ["shell-words.types.lean", "shell-words.def.lean", "shell-words.spec.lean", "shell-words.proof.lean", "shell-words.test.ts"]) {
    assert.ok(proof(`packages/core/src/${name}`), `${name} counts as a proof file`);
  }
  assert.ok(!proof(kept[0]!), "PddKitAudit.lean doesn't count as one");
});

test("the workflow's check fails on an unpacked archive that mentions a marker, naming the file, and passes a clean one", () => {
  const folder = join(scratch, "pdd-kit");
  mkdirSync(join(folder, "docs"), { recursive: true });
  writeFileSync(join(folder, "README.md"), "PDD Kit\n");
  assert.equal(spawnSync(process.execPath, [script, "check", folder], { encoding: "utf8" }).status, 0);
  writeFileSync(join(folder, "docs", "guide.md"), `Run ${forbiddenMarkers[1]}=1.\n`);
  const checked = spawnSync(process.execPath, [script, "check", folder], { encoding: "utf8" });
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /docs\/guide\.md \(PDD_KIT_RELEASE_TEST\)/);
});

test("the script runs as a command also when it is reached through a link, as in a checkout behind one", () => {
  const linked = join(scratch, "scripts-link");
  symlinkSync(join(repo, "scripts"), linked, process.platform === "win32" ? "junction" : "dir");
  const listed = spawnSync(process.execPath, [join(linked, "release-archive.mjs"), "pathspecs"], { encoding: "utf8" });
  assert.equal(listed.status, 0, listed.stderr);
  assert.deepEqual(listed.stdout.trim().split("\n"), [...archivePathspecs]);
});

test("the check reads a file whose name holds a backslash, which POSIX allows, and names it as it is", { skip: process.platform === "win32" ? "a Windows file name can't hold a backslash" : false }, () => {
  const folder = join(scratch, "odd");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "a\\b.md"), `${forbiddenMarkers[0]}\n`);
  const checked = spawnSync(process.execPath, [script, "check", folder], { encoding: "utf8" });
  assert.equal(checked.status, 1, checked.stderr);
  assert.match(checked.stderr, /a\\b\.md \(gh-release-shim\)/);
});

test("prune removes nothing through a link: a vendor folder, or a folder above it, that leads out of the unpacked archive", () => {
  const vendor = ["packages", "natives", "vendor"];
  for (let depth = 1; depth <= vendor.length; depth++) {
    // Outside the archive: the rest of the vendor path, with a grammar's source in it.
    const outside = join(scratch, `outside-${depth}`);
    const source = join(outside, ...vendor.slice(depth), "grammar", "parser.c");
    mkdirSync(join(source, ".."), { recursive: true });
    writeFileSync(source, "int parse;\n");
    const unpacked = join(scratch, `linked-${depth}`, "pdd-kit");
    const link = join(unpacked, ...vendor.slice(0, depth));
    mkdirSync(join(link, ".."), { recursive: true });
    symlinkSync(outside, link, process.platform === "win32" ? "junction" : "dir");
    const pruned = spawnSync(process.execPath, [script, "prune", unpacked], { encoding: "utf8" });
    assert.equal(pruned.status, 1, `${vendor.slice(0, depth).join("/")}: ${pruned.stderr}`);
    assert.match(pruned.stderr, /isn't a folder of the unpacked archive \(it is missing or a link\), so nothing is pruned/);
    assert.equal(readFileSync(source, "utf8"), "int parse;\n", "the link's target is untouched");
  }
});

test("prune and check don't enter a link inside vendor or the archive, such as a junction on Windows", () => {
  const outside = join(scratch, "outside-nested");
  mkdirSync(outside, { recursive: true });
  writeFileSync(join(outside, "parser.c"), `int parse; // ${forbiddenMarkers[0]}\n`);
  const unpacked = join(scratch, "nested", "pdd-kit");
  mkdirSync(join(unpacked, "packages", "natives", "vendor", "grammar"), { recursive: true });
  writeFileSync(join(unpacked, "packages", "natives", "vendor", "grammar", "LICENSE"), "MIT\n");
  writeFileSync(join(unpacked, "packages", "natives", "vendor", "grammar", "scanner.c"), "int scan;\n");
  symlinkSync(outside, join(unpacked, "packages", "natives", "vendor", "grammar", "linked"), process.platform === "win32" ? "junction" : "dir");
  assert.equal(spawnSync(process.execPath, [script, "prune", unpacked], { encoding: "utf8" }).status, 0);
  assert.equal(readFileSync(join(outside, "parser.c"), "utf8"), `int parse; // ${forbiddenMarkers[0]}\n`, "the link's target is untouched");
  assert.equal(readFileSync(join(unpacked, "packages", "natives", "vendor", "grammar", "LICENSE"), "utf8"), "MIT\n");
  assert.throws(() => readFileSync(join(unpacked, "packages", "natives", "vendor", "grammar", "scanner.c")), "the grammar's own source goes");
  assert.equal(spawnSync(process.execPath, [script, "check", unpacked], { encoding: "utf8" }).status, 0, "a mention behind a link isn't the archive's");
});
