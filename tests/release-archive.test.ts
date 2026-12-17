import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { temporary } from "../packages/core/test/support/hermetic.ts";
import { archivePathspecs, forbiddenMarkers, mentionedMarkers, shipped } from "../scripts/release-archive.mjs";

// The release workflow packs each archive with these pathspecs and fails on these markers; checking the repository's
// files here catches a mention on every pull request, not only on one that changes what the archive is built from.
const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts", "release-archive.mjs");
const scratch = temporary("pdd-kit-release-archive-");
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
  const kept = ["packages/core/src/backends/lean-kit/PddKitAudit.lean", "packages/core/src/plans/plan-check.ts", "packages/core/src/backends/tla/tlc.ts"];
  assert.deepEqual(kept.filter(file => !shippedFiles.has(file)), [], "the archive must include the runtime checkers");
  // What a proof of PDD Kit's own code adds, wherever it sits, by the names lsc and the proofs give its files.
  const proof = (file: string) =>
    /^packages\/[^/]+\/(?:lakefile\.lean|lean-toolchain|lake-manifest\.json)$/.test(file)
    || /^packages\/[^/]+\/src\/.*\.(?:types|def|spec|proof)\.lean$/.test(file)
    || /^packages\/[^/]+\/src\/.*\.test\.ts$/.test(file)
    || /\.model\//.test(file)
    || /^(?:\.pdd-kit|plans|research|\.github\/pdd-kit)\//.test(file);
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: repo, encoding: "utf8" }).split("\0").filter(proof);
  assert.ok(tracked.includes("packages/core/lakefile.lean"), "the core's Lake package is tracked, so the check has something to check");
  assert.deepEqual(tracked.filter(file => shippedFiles.has(file)), [], "these proof files would ship in a release archive");
  for (const name of ["shell-words.types.lean", "shell-words.def.lean", "shell-words.spec.lean", "shell-words.proof.lean", "shell-words.test.ts"]) {
    assert.ok(proof(`packages/core/src/${name}`), `${name} counts as a proof file`);
  }
  assert.ok(!proof(kept[0]!), "PddKitAudit.lean doesn't count as one");
});

test("the tool set's build scripts stay out of a release archive: only CI runs them", () => {
  const shippedFiles = execFileSync("git", ["ls-files", "-z", "--", ...archivePathspecs], { cwd: repo, encoding: "utf8" }).split("\0");
  const tools = execFileSync("git", ["ls-files", "-z", "--", "scripts/tools"], { cwd: repo, encoding: "utf8" }).split("\0").filter(file => file !== "");
  assert.ok(tools.includes("scripts/tools/pack-zip.mjs"), "the tool set's scripts are tracked, so the check has something to check");
  assert.deepEqual(shippedFiles.filter(file => file.startsWith("scripts/tools/")), [], "these tool set scripts would ship in a release archive");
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

test("compare passes two unpacked archives that differ only in their native module, and names every other difference", () => {
  const unpacked = (name: string, module: string, files: Record<string, string>) => {
    const folder = join(scratch, "compare", name, "pdd-kit");
    mkdirSync(join(folder, "packages", "natives"), { recursive: true });
    writeFileSync(join(folder, "packages", "natives", module), `${module} bytes`);
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(folder, path, ".."), { recursive: true });
      writeFileSync(join(folder, path), text);
    }
    return folder;
  };
  const compare = (a: string, b: string) => spawnSync(process.execPath, [script, "compare", a, b], { encoding: "utf8" });
  const files = { "README.md": "PDD Kit\n", "bin/pdd-kit.mjs": "run\n" };
  const glibc = unpacked("glibc", "pdd-kit-natives.linux-x64-gnu.node", files);
  const musl = unpacked("musl", "pdd-kit-natives.linux-x64-musl.node", files);
  const same = compare(glibc, musl);
  assert.equal(same.status, 0, same.stderr);

  const changed = unpacked("changed", "pdd-kit-natives.linux-x64-musl.node", { "README.md": "PDD Kit!\n", "bin/pdd-kit.mjs": "run\n", "extra.md": "more\n" });
  const differs = compare(glibc, changed);
  assert.equal(differs.status, 1);
  assert.match(differs.stderr, /README\.md differs/);
  assert.match(differs.stderr, /extra\.md is only in .*changed/);

  const missing = unpacked("missing", "pdd-kit-natives.linux-x64-musl.node", { "README.md": "PDD Kit\n" });
  assert.match(compare(glibc, missing).stderr, /bin\/pdd-kit\.mjs is only in .*glibc/);

  const sameModule = unpacked("same-module", "pdd-kit-natives.linux-x64-gnu.node", files);
  const copied = compare(glibc, sameModule);
  assert.equal(copied.status, 1);
  assert.match(copied.stderr, /both hold the native module pdd-kit-natives\.linux-x64-gnu\.node/);

  // A module copied from the sibling under the new platform's name is the sibling's build, not its own.
  const renamed = unpacked("renamed", "pdd-kit-natives.linux-x64-musl.node", files);
  writeFileSync(join(renamed, "packages", "natives", "pdd-kit-natives.linux-x64-musl.node"), "pdd-kit-natives.linux-x64-gnu.node bytes");
  const copy = compare(glibc, renamed);
  assert.equal(copy.status, 1);
  assert.match(copy.stderr, /the native modules pdd-kit-natives\.linux-x64-gnu\.node and pdd-kit-natives\.linux-x64-musl\.node have the same bytes/);

  const twoModules = unpacked("two-modules", "pdd-kit-natives.linux-x64-musl.node", files);
  writeFileSync(join(twoModules, "packages", "natives", "pdd-kit-natives.linux-x64-gnu.node"), "gnu bytes");
  assert.match(compare(glibc, twoModules).stderr, /holds 2 native modules, not one/);
});

test("compare names a file whose permission bits differ, such as a lost executable bit", { skip: process.platform === "win32" ? "a Windows file has no executable bit" : false }, () => {
  const unpacked = (name: string, module: string, mode: number) => {
    const folder = join(scratch, "compare-modes", name, "pdd-kit");
    mkdirSync(join(folder, "packages", "natives"), { recursive: true });
    mkdirSync(join(folder, "bin"), { recursive: true });
    writeFileSync(join(folder, "packages", "natives", module), `${module} bytes`);
    writeFileSync(join(folder, "bin", "pdd-kit"), "#!/bin/sh\n");
    chmodSync(join(folder, "bin", "pdd-kit"), mode);
    return folder;
  };
  const compare = (a: string, b: string) => spawnSync(process.execPath, [script, "compare", a, b], { encoding: "utf8" });
  const glibc = unpacked("glibc", "pdd-kit-natives.linux-x64-gnu.node", 0o755);
  const same = compare(glibc, unpacked("musl", "pdd-kit-natives.linux-x64-musl.node", 0o755));
  assert.equal(same.status, 0, same.stderr);
  const lost = compare(glibc, unpacked("lost", "pdd-kit-natives.linux-x64-musl.node", 0o644));
  assert.equal(lost.status, 1);
  assert.match(lost.stderr, /bin\/pdd-kit differs/);
});

test("compare reads a link as a link, never following it: one in only one archive, or to another target, is a difference", { skip: process.platform === "win32" ? "an archive's link is a POSIX symbolic link" : false }, () => {
  const unpacked = (name: string, module: string, link?: string) => {
    const folder = join(scratch, "compare-links", name, "pdd-kit");
    mkdirSync(join(folder, "packages", "natives"), { recursive: true });
    writeFileSync(join(folder, "packages", "natives", module), `${module} bytes`);
    writeFileSync(join(folder, "AGENTS.md"), "guidance\n");
    if (link) symlinkSync(link, join(folder, "CLAUDE.md"));
    return folder;
  };
  const compare = (a: string, b: string) => spawnSync(process.execPath, [script, "compare", a, b], { encoding: "utf8" });
  const glibc = unpacked("glibc", "pdd-kit-natives.linux-x64-gnu.node", "AGENTS.md");
  const same = compare(glibc, unpacked("musl", "pdd-kit-natives.linux-x64-musl.node", "AGENTS.md"));
  assert.equal(same.status, 0, same.stderr);
  const unlinked = compare(glibc, unpacked("unlinked", "pdd-kit-natives.linux-x64-musl.node"));
  assert.equal(unlinked.status, 1);
  assert.match(unlinked.stderr, /CLAUDE\.md is only in .*glibc/);
  const elsewhere = compare(glibc, unpacked("elsewhere", "pdd-kit-natives.linux-x64-musl.node", "README.md"));
  assert.equal(elsewhere.status, 1);
  assert.match(elsewhere.stderr, /CLAUDE\.md differs/);
  // A link where its sibling has the file it names is a difference too, though both read the same.
  const asFile = unpacked("as-file", "pdd-kit-natives.linux-x64-musl.node");
  writeFileSync(join(asFile, "CLAUDE.md"), "guidance\n");
  assert.match(compare(glibc, asFile).stderr, /CLAUDE\.md differs/);
  // A link under a native module's name is no native module, whatever it points to.
  const linkedModule = unpacked("linked-module", "pdd-kit-natives.linux-x64-musl.node", "AGENTS.md");
  rmSync(join(linkedModule, "packages", "natives", "pdd-kit-natives.linux-x64-musl.node"));
  symlinkSync("../../AGENTS.md", join(linkedModule, "packages", "natives", "pdd-kit-natives.linux-x64-musl.node"));
  const linkedRun = compare(glibc, linkedModule);
  assert.equal(linkedRun.status, 1);
  assert.match(linkedRun.stderr, /packages\/natives\/pdd-kit-natives\.linux-x64-musl\.node in .*linked-module.* is named as a native module but isn't a file/);
  assert.match(linkedRun.stderr, /linked-module.* holds 0 native modules, not one/);
  // Names and link targets are bytes on Linux: two that read alike as UTF-8 but differ in their bytes are a difference.
  if (process.platform === "linux") {
    const bytes = (libc: string, last: number) => {
      const folder = unpacked(`bytes-${libc}`, `pdd-kit-natives.linux-x64-${libc}.node`);
      symlinkSync(Buffer.from([0x61, last]), join(folder, "CLAUDE.md"));
      writeFileSync(Buffer.from(`${folder}/n\xff`, "latin1"), "same\n");
      return folder;
    };
    const gnu = bytes("gnu", 0xff);
    const raw = compare(gnu, bytes("musl", 0xfe));
    assert.equal(raw.status, 1);
    assert.match(raw.stderr, /CLAUDE\.md differs/);
    const named = unpacked("bytes-named", "pdd-kit-natives.linux-x64-musl.node");
    symlinkSync(Buffer.from([0x61, 0xff]), join(named, "CLAUDE.md"));
    writeFileSync(Buffer.from(`${named}/n\xfe`, "latin1"), "same\n");
    const names = compare(gnu, named);
    assert.equal(names.status, 1);
    assert.equal(names.stderr.match(/n\uFFFD is only in/g)?.length, 2, names.stderr);
  }
  // Anything that is neither a file, a folder nor a link fails, even in both.
  const piped = [unpacked("piped-glibc", "pdd-kit-natives.linux-x64-gnu.node", "AGENTS.md"), unpacked("piped-musl", "pdd-kit-natives.linux-x64-musl.node", "AGENTS.md")];
  for (const folder of piped) assert.equal(spawnSync("mkfifo", [join(folder, "pipe")]).status, 0);
  const pipes = compare(piped[0]!, piped[1]!);
  assert.equal(pipes.status, 1);
  assert.match(pipes.stderr, /pipe in .*piped-musl.* is neither a file, a folder nor a link/);
});
