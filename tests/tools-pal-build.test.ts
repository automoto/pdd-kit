import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { llvmInstall } from "../packages/core/src/backends/pulse-c/llvm-install.ts";
import { palLlvmMajor } from "../packages/core/src/backends/pulse-c/llvm.ts";
import { palLlvmDarwinX64, palWindowsSources } from "../packages/core/src/backends/pulse-c/pal.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { shell } from "../packages/core/test/support/shell.ts";
import { needsSource } from "../scripts/tools/pal/sources.mjs";

// The tool set's PAL build installs LLVM on Linux as root. It must do that only through the pulse-c backend's own
// install, which trusts apt.llvm.org's key by its pinned SHA-256 and for that archive alone, never through a script
// that adds a key nothing pinned to apt's global trust.
const repo = fileURLToPath(new URL("..", import.meta.url));

test("PAL's tool set build installs LLVM with the backend's llvmInstall, and nothing that trusts an unpinned key", () => {
  const build = readFileSync(join(repo, "scripts/tools/pal/build.sh"), "utf8");
  assert.match(build, /sh -c "\$LLVM_INSTALL"/);
  for (const banned of ["llvm.sh", "trusted.gpg", "apt-key", "add-apt-repository"]) assert.ok(!build.includes(banned), `build.sh names ${banned}`);
  const pins = execFileSync(process.execPath, [join(repo, "scripts/tools/pal/pins.mjs"), repo], { encoding: "utf8" });
  const printed = /^LLVM_INSTALL='((?:[^']|'\\'')*)'$/m.exec(pins)?.[1]?.replaceAll("'\\''", "'");
  assert.equal(printed, llvmInstall.argv.at(-1));
});

// Homebrew builds no LLVM for Intel macOS, so the darwin-x64 build takes conda-forge's packages of it. It must install
// exactly the files the code pins, each checked by its SHA-256, and never let a solver pick a version at build time.
test("PAL's darwin-x64 build installs LLVM only from the pinned conda-forge files, offline, with no channel to resolve from", () => {
  for (const { url, sha256 } of palLlvmDarwinX64.packages) {
    assert.match(url, /^https:\/\/conda\.anaconda\.org\/conda-forge\/(osx-64|noarch)\/[^/]+\.conda$/);
    assert.match(sha256, /^[0-9a-f]{64}$/);
  }
  for (const { url, sha256 } of [...palLlvmDarwinX64.sources, ...palWindowsSources]) {
    assert.match(url, /^https:\/\//);
    assert.match(sha256, /^[0-9a-f]{64}$/);
  }
  for (const name of ["llvmdev", "clangdev", "libclang-cpp"]) {
    const pinned = new RegExp(`/osx-64/${name}-${palLlvmMajor}\\.[0-9.]+-[^/]+\\.conda$`);
    assert.ok(palLlvmDarwinX64.packages.some(({ url }) => pinned.test(url)), `no pinned ${name} of LLVM ${palLlvmMajor}`);
  }
  const build = readFileSync(join(repo, "scripts/tools/pal/build.sh"), "utf8");
  const installs = build.split("\n").filter(line => line.includes("micromamba\" create") || /micromamba" (install|update)/.test(line));
  assert.equal(installs.length, 1);
  assert.match(installs[0]!, /--offline/);
  assert.match(installs[0]!, /--file "\$work\/conda\/explicit\.txt"/);
  assert.doesNotMatch(installs[0]!, / (-c|--channel) /);
  const pins = execFileSync(process.execPath, [join(repo, "scripts/tools/pal/pins.mjs"), repo], { encoding: "utf8" });
  const printed = /^LLVM_CONDA='([^']*)'$/m.exec(pins)?.[1];
  assert.equal(printed, palLlvmDarwinX64.packages.map(({ url, sha256 }) => `${url} ${sha256}`).join("\n"));
});

test("PAL checks the conda-forge archive and the extracted micromamba before making it executable", { skip: process.platform === "win32" }, async () => {
  const pin = palLlvmDarwinX64.micromamba;
  assert.equal(pin.url, `https://conda.anaconda.org/conda-forge/osx-64/micromamba-${pin.version}.tar.bz2`);
  const pins = execFileSync(process.execPath, [join(repo, "scripts/tools/pal/pins.mjs"), repo], { encoding: "utf8" });
  assert.ok(pins.includes(`MICROMAMBA_SHA256='${pin.sha256}'`));
  assert.ok(pins.includes(`MICROMAMBA_EXECUTABLE_SHA256='${pin.executableSha256}'`));
  const build = readFileSync(join(repo, "scripts/tools/pal/build.sh"), "utf8");
  const fetch = /\nfetch_pinned\(\)[\s\S]*?\nfetch_micromamba\(\)[\s\S]*?\n\}/.exec(build)?.[0];
  assert.ok(fetch);
  const root = temporary("pal-micromamba-");
  mkdirSync(join(root, "bin"));
  const binary = "test executable\n";
  writeFileSync(join(root, "bin/micromamba"), binary);
  const packed = await shell("tar -cjf package.tar.bz2 bin/micromamba", { cwd: root });
  assert.equal(packed.code, 0, packed.stderr);
  const archiveHash = createHash("sha256").update(readFileSync(join(root, "package.tar.bz2"))).digest("hex");
  const binaryHash = createHash("sha256").update(binary).digest("hex");
  const run = (archive: string, executable: string) => shell(`
    set -euo pipefail
    fail() { echo "$*" >&2; exit 1; }
    curl() { while [ "$1" != -o ]; do shift; done; cp package.tar.bz2 "$2"; }
    eval "$FETCH"
    fetch_micromamba .
    test -x micromamba
  `, { cwd: root, vars: { FETCH: fetch, MICROMAMBA_URL: pin.url, MICROMAMBA_SHA256: archive, MICROMAMBA_EXECUTABLE_SHA256: executable } });
  for (const refused of [await run(binaryHash, binaryHash), await run(archiveHash, archiveHash)]) {
    assert.notEqual(refused.code, 0);
    assert.match(refused.stderr, /not the pinned/);
    assert.ok(!existsSync(join(root, "micromamba")));
  }
  const accepted = await run(archiveHash, binaryHash);
  assert.equal(accepted.code, 0, accepted.stderr);
  assert.equal(readFileSync(join(root, "micromamba"), "utf8"), binary);
});

test("the darwin-x64 build copies the license files of each conda package it bundles a file of, and stops on a file no package installed", () => {
  const root = temporary("conda-licenses-");
  const environment = join(root, "env");
  const stage = join(root, "stage");
  mkdirSync(join(environment, "conda-meta"), { recursive: true });
  mkdirSync(join(root, "pkgs/libzstd/info/licenses"), { recursive: true });
  mkdirSync(join(root, "pkgs/clang/info/licenses/clang"), { recursive: true });
  writeFileSync(join(root, "pkgs/libzstd/info/licenses/LICENSE"), "zstd's license\n");
  writeFileSync(join(root, "pkgs/clang/info/licenses/clang/LICENSE.TXT"), "Clang's license\n");
  writeFileSync(join(environment, "conda-meta/zstd-1.6.0-h0.json"), JSON.stringify({ name: "zstd", version: "1.6.0", build: "h0", license: "BSD-3-Clause", files: ["lib/libzstd.1.dylib", "lib/libzstd.dylib"], extracted_package_dir: join(root, "pkgs/libzstd") }));
  writeFileSync(join(environment, "conda-meta/clang-23-23.1.7-h1.json"), JSON.stringify({ name: "clang-23", version: "23.1.7", build: "h1", license: "Apache-2.0 WITH LLVM-exception", files: ["bin/clang-23", "lib/clang/23/include/stddef.h"], extracted_package_dir: join(root, "pkgs/clang") }));
  mkdirSync(join(stage, "lib/clang/23/include"), { recursive: true });
  mkdirSync(join(stage, "licenses"));
  writeFileSync(join(stage, "lib/libzstd.1.dylib"), "");
  writeFileSync(join(stage, "lib/clang/23/include/stddef.h"), "");
  const script = join(repo, "scripts/tools/pal/conda-licenses.mjs");

  const ok = spawnSync(process.execPath, [script, environment, stage, "[]"], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(readFileSync(join(stage, "licenses/zstd/LICENSE"), "utf8"), "zstd's license\n");
  assert.equal(readFileSync(join(stage, "licenses/clang-23/clang/LICENSE.TXT"), "utf8"), "Clang's license\n");
  assert.equal(readFileSync(join(stage, "licenses/conda.txt"), "utf8"), "clang-23 23.1.7 h1: Apache-2.0 WITH LLVM-exception\nzstd 1.6.0 h0: BSD-3-Clause\n");

  writeFileSync(join(stage, "lib/libiconv.2.dylib"), "");
  const stray = spawnSync(process.execPath, [script, environment, stage, "[]"], { encoding: "utf8" });
  assert.equal(stray.status, 1);
  assert.match(stray.stderr, /lib\/libiconv\.2\.dylib has no license: no conda package installed it/);
});

// An LGPL library the package bundles must come with its exact source, which the release carries, and a note in
// licenses/ that names that source and says the person may put their own build of the library in its place.
test("the darwin-x64 build names the pinned source of each LGPL library it bundles, and stops on one with no pinned source", () => {
  const root = temporary("conda-sources-");
  const environment = join(root, "env");
  const stage = join(root, "stage");
  mkdirSync(join(environment, "conda-meta"), { recursive: true });
  mkdirSync(join(root, "pkgs/libiconv/info/licenses"), { recursive: true });
  writeFileSync(join(root, "pkgs/libiconv/info/licenses/COPYING.LIB"), "the LGPL\n");
  writeFileSync(join(environment, "conda-meta/libiconv-1.18-h4.json"), JSON.stringify({ name: "libiconv", version: "1.18", build: "h4", license: "LGPL-2.1-only", files: ["lib/libiconv.2.dylib", "lib/libiconv.dylib"], extracted_package_dir: join(root, "pkgs/libiconv") }));
  mkdirSync(join(stage, "lib"), { recursive: true });
  mkdirSync(join(stage, "licenses"));
  writeFileSync(join(stage, "lib/libiconv.2.dylib"), "");
  const script = join(repo, "scripts/tools/pal/conda-licenses.mjs");

  const unsourced = spawnSync(process.execPath, [script, environment, stage, "[]"], { encoding: "utf8" });
  assert.equal(unsourced.status, 1);
  assert.match(unsourced.stderr, /libiconv \(LGPL-2\.1-only\) needs its source in the release, and no pin names it/);

  const sources = [
    { package: "libiconv", file: "libiconv-1.18.tar.gz", url: "https://ftp.gnu.org/pub/gnu/libiconv/libiconv-1.18.tar.gz", sha256: "3b08f5f4f9b4eb82f151a7040bfd6fe6c6fb922efe4b1659c66ea933276965e8" },
    { package: "libiconv", file: "libiconv-feedstock-c7fdcb1b.tar.gz", url: "https://github.com/conda-forge/libiconv-feedstock/archive/c7fdcb1b.tar.gz", sha256: "2b622d73b331f3129445323170d2d0c9b8a4779ad0325916b19fde143f65cd22" },
  ];
  const sourced = spawnSync(process.execPath, [script, environment, stage, JSON.stringify(sources)], { encoding: "utf8" });
  assert.equal(sourced.status, 0, sourced.stderr);
  const note = readFileSync(join(stage, "licenses/libiconv/SOURCE.txt"), "utf8");
  assert.match(note, /^libiconv 1\.18 \(LGPL-2\.1-only\), conda-forge's build h4, is in this package as lib\/libiconv\.2\.dylib\./);
  assert.match(note, /- libiconv-1\.18\.tar\.gz, from https:\/\/ftp\.gnu\.org\/pub\/gnu\/libiconv\/libiconv-1\.18\.tar\.gz, SHA-256 3b08f5f4f9b4eb82f151a7040bfd6fe6c6fb922efe4b1659c66ea933276965e8/);
  assert.match(note, /- libiconv-feedstock-c7fdcb1b\.tar\.gz, from https:\/\/github\.com\/conda-forge\/libiconv-feedstock\/archive\/c7fdcb1b\.tar\.gz, SHA-256 2b622d73b331f3129445323170d2d0c9b8a4779ad0325916b19fde143f65cd22/);
  assert.match(note, /You may modify libiconv and relink/);
  assert.equal(readFileSync(join(stage, "licenses/libiconv/COPYING.LIB"), "utf8"), "the LGPL\n");
});

// The licenses here are the ones conda-forge's and MSYS2's packages record for what PAL's packages bundle.
test("a bundled library needs its source in the release when its license is the LGPL or GPL with no other choice and no runtime exception", () => {
  assert.equal(needsSource(["LGPL-2.1-only"]), true);
  assert.equal(needsSource(["spdx:LGPL-2.1-or-later", "documentation:spdx:GPL-3.0-or-later"]), true);
  assert.equal(needsSource(["LGPL-3.0-or-later OR GPL-2.0-or-later"]), true);
  assert.equal(needsSource(["spdx:GPL-3.0-or-later WITH GCC-exception-3.1 AND GFDL-1.3-or-later"]), false);
  assert.equal(needsSource(["spdx:BSD-3-Clause OR GPL-2.0-or-later"]), false);
  assert.equal(needsSource(["Apache-2.0 WITH LLVM-exception"]), false);
  assert.equal(needsSource(["spdx:MIT AND BSD-3-Clause"]), false);
  assert.equal(needsSource(["documentation:spdx:GPL-3.0-or-later"]), false);
  // Loose names and full SPDX expressions: AND binds tighter than OR, and parentheses group.
  for (const license of ["LGPL", "LGPLv2.1", "LGPL 2.1", "GPLv3", "AGPL-3.0-only", "(MIT OR BSD-3-Clause) AND LGPL-2.1-or-later"]) {
    assert.equal(needsSource([license]), true, license);
  }
  assert.equal(needsSource(["(MIT OR LGPL-2.1-only)"]), false);
  assert.equal(needsSource(["MIT OR (LGPL-2.1-only AND Zlib)"]), false);
  // What can't be read asks for the source.
  assert.equal(needsSource(["(MIT OR LGPL-2.1-only"]), true);
  assert.equal(needsSource(["spdx:"]), true);
  assert.equal(needsSource(["LGPL-2.1-only OR "]), true);
  assert.equal(needsSource(["MIT AND ()"]), true);
  // A malformed choice fails wherever it stands, even beside a permissive one.
  assert.equal(needsSource(["MIT OR ()"]), true);
  assert.equal(needsSource(["() OR MIT"]), true);
  assert.equal(needsSource(["MIT OR LGPL-2.1-only OR "]), true);
  assert.equal(needsSource([""]), true);
  assert.equal(needsSource([undefined as unknown as string]), true);
});

// PAL's Windows package bundles DLLs from MSYS2, which keeps no pinned install: the source the release carries must be
// for exactly the version the build installed.
test("the Windows build names the pinned MSYS2 source of each LGPL DLL it bundles, and stops on another version or none", () => {
  const stage = temporary("msys2-sources-");
  mkdirSync(join(stage, "licenses/mingw-w64-ucrt-x86_64-libiconv"), { recursive: true });
  const script = join(repo, "scripts/tools/pal/msys2-sources.mjs");
  const packages = [
    "bin/libiconv-2.dll\tmingw-w64-ucrt-x86_64-libiconv\t1.19.1-1\tspdx:LGPL-2.1-or-later|documentation:spdx:GPL-3.0-or-later",
    "bin/libstdc++-6.dll\tmingw-w64-ucrt-x86_64-gcc-libs\t16.2.0-7\tspdx:GPL-3.0-or-later WITH GCC-exception-3.1 AND GFDL-1.3-or-later",
    "bin/libzstd.dll\tmingw-w64-ucrt-x86_64-zstd\t1.6.0-1\tspdx:BSD-3-Clause OR GPL-2.0-or-later",
    "",
  ].join("\n");
  const source = { package: "mingw-w64-ucrt-x86_64-libiconv", version: "1.19.1-1", file: "mingw-w64-libiconv-1.19.1-1.src.tar.zst", url: "https://repo.msys2.org/mingw/sources/mingw-w64-libiconv-1.19.1-1.src.tar.zst", sha256: "ed46bb1b524ad9bd9d843091bf7b18ab23e5cd21fef6de743c8c943bdc11dabe" };
  const run = (sources: object[]) => spawnSync(process.execPath, [script, stage, JSON.stringify(sources)], { input: packages, encoding: "utf8" });

  const ok = run([source]);
  assert.equal(ok.status, 0, ok.stderr);
  const note = readFileSync(join(stage, "licenses/mingw-w64-ucrt-x86_64-libiconv/SOURCE.txt"), "utf8");
  assert.match(note, /^mingw-w64-ucrt-x86_64-libiconv 1\.19\.1-1 \(LGPL-2\.1-or-later\), MSYS2's UCRT64 package, is in this package as bin\/libiconv-2\.dll\./);
  assert.match(note, /- mingw-w64-libiconv-1\.19\.1-1\.src\.tar\.zst, from https:\/\/repo\.msys2\.org\/mingw\/sources\/mingw-w64-libiconv-1\.19\.1-1\.src\.tar\.zst, SHA-256 ed46bb1b524ad9bd9d843091bf7b18ab23e5cd21fef6de743c8c943bdc11dabe/);
  assert.match(note, /You may modify mingw-w64-ucrt-x86_64-libiconv and relink/);

  const older = run([{ ...source, version: "1.19-1" }]);
  assert.equal(older.status, 1);
  assert.match(older.stderr, /MSYS2 installed mingw-w64-ucrt-x86_64-libiconv 1\.19\.1-1, and the source the release carries is for 1\.19-1/);

  const truncated = spawnSync(process.execPath, [script, stage, JSON.stringify([source])], { input: "bin/libiconv-2.dll\tmingw-w64-ucrt-x86_64-libiconv\n", encoding: "utf8" });
  assert.equal(truncated.status, 1);
  assert.match(truncated.stderr, /expected <DLL>\\t<package>\\t<version>\\t<licenses>, read: bin\/libiconv-2\.dll/);

  const none = run([]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /mingw-w64-ucrt-x86_64-libiconv \(LGPL-2\.1-or-later\) needs its source in the release, and no pin names it/);
});

// Every DLL the Windows package bundles has its source checked, so a DLL whose MSYS2 package can't be named stops the
// listing rather than leaving the DLL out of the check.
test("the Windows build's MSYS2 listing stops on a bundled DLL whose package pacman can't name", async () => {
  const root = temporary("msys2-packages-");
  mkdirSync(join(root, "stage/bin"), { recursive: true });
  writeFileSync(join(root, "stage/bin/libiconv-2.dll"), "");
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "bin/pacman"), "#!/bin/sh\necho \"error: No package owns $2\" >&2\nexit 1\n");
  chmodSync(join(root, "bin/pacman"), 0o755);
  const listing = await shell('bash "$SCRIPT" "$STAGE"', {
    vars: { SCRIPT: join(repo, "scripts/tools/pal/msys2-packages.sh"), STAGE: join(root, "stage") },
    env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` },
  });
  assert.equal(listing.code, 1);
  assert.equal(listing.stdout, "");
  assert.match(listing.stderr, /no MSYS2 package owns \/ucrt64\/bin\/libiconv-2\.dll/);
});
