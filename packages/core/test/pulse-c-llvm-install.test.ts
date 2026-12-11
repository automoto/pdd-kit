import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { access, chmod, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { llvmInstall } from "../src/backends/pulse-c/llvm-install.ts";
import { palLlvmAptKey } from "../src/backends/pulse-c/llvm.ts";

const skipOnWindows = process.platform === "win32" ? "the fake apt is shell scripts" : false;
const codename = (await readFile("/etc/os-release", "utf8").catch(() => "")).match(/^VERSION_CODENAME=(.+)$/m)?.[1];
const skipWithoutRelease = skipOnWindows || (codename ? false : "apt.llvm.org's archive is named by the release /etc/os-release names, and this system names none");
const packages = "clang-23 llvm-23-dev libclang-23-dev libclang-cpp23-dev";
const pinnedKey = fileURLToPath(new URL("./fixtures/pulse-c/apt.llvm.org.asc", import.meta.url));

/**
 * A fake apt in a folder of its own, first on PATH: sudo runs its command as itself, and the apt-get and curl it runs
 * log what they were asked in `log`, with `sudo` before what ran as root. apt-config names the folder's own apt folder
 * and its sources, which hold an Ubuntu source and an apt.llvm.org source added before. `distro` says when apt-get has a
 * candidate for the packages: always, only after apt-get update, or never. curl downloads LLVM's apt key, or another
 * file under `key: "other"`. apt-get update then reads apt.llvm.org's archive, or fails on it under `archive: "fails"`.
 */
async function fakeApt(t: TestContext, distro: "now" | "after-update" | "never", archive: "works" | "fails", llvm: "missing" | "works" | "broken" = "missing", key: "pinned" | "other" = "pinned", scratch: "works" | "fails" = "works", write: "works" | "fails" = "works", swap: "never" | "after-check" = "never") {
    const root = temporary("pdd-kit-llvm-install-");
    t.after(() => rm(root, { recursive: true, force: true }));
    const bin = join(root, "bin");
    const etc = join(root, "etc");
    const parts = join(etc, "sources.list.d");
    for (const dir of [bin, parts]) await mkdir(dir, { recursive: true });
    await writeFile(join(parts, "ubuntu.sources"), "Types: deb\nURIs: http://archive.ubuntu.com/ubuntu\nSuites: resolute\nComponents: main universe\n");
    await writeFile(join(parts, "llvm-19.list"), "deb https://apt.llvm.org/noble/ llvm-toolchain-noble-19 main\n");
    await writeFile(join(root, "key.asc"), key === "pinned" ? await readFile(pinnedKey) : "not LLVM's key\n");
    const log = join(root, "log");
    const scripts = {
        sudo: `FAKE_SUDO=1 exec "$@"`,
        "apt-get": [
            `echo "\${FAKE_SUDO:+sudo }apt-get $*" >> "${log}"`,
            `if [ "$1" = update ]; then touch "${root}/updated"; [ "${archive}" = works ] || ! grep -qs apt.llvm.org "${parts}/apt.llvm.org-23.sources" || { echo "E: The repository 'https://apt.llvm.org/${codename} llvm-toolchain-${codename}-23 Release' does not have a Release file." >&2; exit 100; }; fi`,
            `[ "$2" != --simulate ] || [ "${distro}" = now ] || { [ "${distro}" = after-update ] && [ -e "${root}/updated" ]; } || { echo "E: Unable to locate package clang-23" >&2; exit 100; }`,
        ].join("\n"),
        // `llvm`: Clang 23 isn't here, or clang++-23 builds a program against Clang's own C++ library that runs and names
        // Clang 23, or one that names Clang 22.
        // A dpkg whose package database isn't there, as in a sandbox: nothing may ask it.
        dpkg: `echo "dpkg $*" >> "${log}"; echo "dpkg-query: package 'clang-23' is not installed" >&2; exit 1`,
        "llvm-config-23": `case "$1" in --libdir) echo /usr/lib/llvm-23/lib ;; --cxxflags) echo -I/usr/lib/llvm-23/include ;; --ldflags) echo -L/usr/lib/llvm-23/lib ;; --libs) echo -lLLVM-23 ;; esac`,
        "clang++-23": llvm === "missing" ? `echo "clang++-23: not found" >&2; exit 127` : [
            `echo "clang++-23 $*" >> "${log}"`,
            `while [ $# -gt 0 ]; do [ "$1" != -o ] || out=$2; shift; done`,
            `printf '#!/bin/sh\necho "Ubuntu clang version ${llvm === "works" ? 23 : 22}.1.2"\n' > "$out" && chmod 755 "$out"`,
        ].join("\n"),
        "apt-config": `printf "%s\\n" "parts='${parts}/'" "etc='${etc}/'"`,
        ...scratch === "fails" ? { mktemp: `echo "mktemp: failed to create directory via template: No space left on device" >&2; exit 1` } : {},
        // A write that stops partway, as on a full disk: the first bytes reach the file, then cat fails.
        // A key changed after the install checked the download and before root copies it: the first sha256sum, the
        // install's own check, sees the downloaded key, and then the file is replaced.
        ...swap === "after-check" ? { sha256sum: `/usr/bin/sha256sum "$@"; [ -e "${root}/swapped" ] || { touch "${root}/swapped"; printf "not the pinned key\\n" > "$1"; }` } : {},
        ...write === "fails" ? { cat: `head -c 5; echo "cat: write error: No space left on device" >&2; exit 1` } : {},
        curl: [
            `while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2;; -*) shift;; *) url="$1"; shift;; esac; done`,
            `echo "curl $url" >> "${log}"`,
            `cp "${join(root, "key.asc")}" "$out"`,
        ].join("\n"),
    };
    for (const [name, script] of Object.entries(scripts)) {
        await writeFile(join(bin, name), `#!/bin/sh\n${script}\n`);
        await chmod(join(bin, name), 0o755);
    }
    const run = () => new Promise<{ code: number; stderr: string }>(resolve => {
        execFile(llvmInstall.argv[0]!, llvmInstall.argv.slice(1), { cwd: root, env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` } }, (error, _stdout, stderr) => {
            resolve({ code: error ? Number(error.code) : 0, stderr });
        });
    });
    const calls = async () => (await readFile(log, "utf8").catch(() => "")).split("\n").filter(Boolean);
    return { run, calls, etc, parts };
}

test("Clang 23 comes from the distribution's own packages when apt has a candidate for them, after an apt-get update only when it has none yet, and apt.llvm.org is never asked", { skip: skipOnWindows }, async t => {
    const listed = await fakeApt(t, "now", "fails");
    assert.equal((await listed.run()).code, 0);
    assert.deepEqual(await listed.calls(), [`apt-get install --simulate ${packages}`, `sudo apt-get install -y ${packages}`]);

    const stale = await fakeApt(t, "after-update", "fails");
    assert.equal((await stale.run()).code, 0);
    assert.deepEqual(await stale.calls(), [`apt-get install --simulate ${packages}`, "sudo apt-get update", `apt-get install --simulate ${packages}`, `sudo apt-get install -y ${packages}`]);
    assert.deepEqual((await readdir(stale.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "no apt.llvm.org source is added");
});

test("when the distribution has no Clang 23 packages, apt.llvm.org's archive for this release is added with LLVM's key, which has the SHA-256 pdd-kit pins and is the archive's alone, and apt installs them from it", { skip: skipWithoutRelease }, async t => {
    const fake = await fakeApt(t, "never", "works");
    const run = await fake.run();
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(await fake.calls(), [
        `apt-get install --simulate ${packages}`,
        "sudo apt-get update",
        `apt-get install --simulate ${packages}`,
        `curl ${palLlvmAptKey.url}`,
        "sudo apt-get update",
        `sudo apt-get install -y ${packages}`,
    ]);
    assert.equal(await readFile(join(fake.parts, "apt.llvm.org-23.sources"), "utf8"), `Types: deb\nURIs: https://apt.llvm.org/${codename}/\nSuites: llvm-toolchain-${codename}-23\nComponents: main\nSigned-By: ${fake.etc}/keyrings/apt.llvm.org.asc\n`, "the archive it installed from stays for its updates, trusted with that key alone");
    assert.equal(createHash("sha256").update(await readFile(join(fake.etc, "keyrings", "apt.llvm.org.asc"))).digest("hex"), palLlvmAptKey.sha256);
});

test("a key without the SHA-256 pdd-kit pins stops the install before anything runs as root, and adds nothing", { skip: skipWithoutRelease }, async t => {
    const fake = await fakeApt(t, "never", "works", "missing", "other");
    const run = await fake.run();
    assert.equal(run.code, 1);
    assert.equal(run.stderr.trim().split("\n").at(-1), `Clang 23 isn't installed: apt has no ${packages} here, and apt.llvm.org's signing key isn't the one pdd-kit pins (sha256 ${palLlvmAptKey.sha256}), so nothing was added. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.`);
    assert.deepEqual((await fake.calls()).slice(-1), [`curl ${palLlvmAptKey.url}`], "nothing ran as root after it");
    assert.deepEqual((await readdir(fake.parts)).sort(), ["llvm-19.list", "ubuntu.sources"]);
    await assert.rejects(access(join(fake.etc, "keyrings")), "and no key was kept");
});

test("a scratch folder mktemp can't make stops the install before it downloads or writes anything", { skip: skipWithoutRelease }, async t => {
    const fake = await fakeApt(t, "never", "works", "missing", "pinned", "fails");
    const run = await fake.run();
    assert.equal(run.code, 1);
    assert.equal(run.stderr.trim().split("\n").at(-1), `Clang 23 isn't installed: apt has no ${packages} here, and mktemp couldn't make a scratch folder for apt.llvm.org's key, so nothing was added. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.`);
    assert.ok(!(await fake.calls()).some(call => call.startsWith("curl")), "nothing was downloaded");
    assert.deepEqual((await readdir(fake.parts)).sort(), ["llvm-19.list", "ubuntu.sources"]);
});

test("a source or key another install already wrote there is neither written over nor removed: this install stops, and removes only the key it made itself", { skip: skipWithoutRelease }, async t => {
    const source = await fakeApt(t, "never", "works");
    await writeFile(join(source.parts, "apt.llvm.org-23.sources"), "another install's source\n");
    const stopped = await source.run();
    assert.equal(stopped.code, 1);
    assert.equal(stopped.stderr.trim().split("\n").at(-1), `Clang 23 isn't installed: apt has no ${packages} here, and ${source.parts}/apt.llvm.org-23.sources is there already, or couldn't be written, so nothing was added. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.`);
    assert.equal(await readFile(join(source.parts, "apt.llvm.org-23.sources"), "utf8"), "another install's source\n", "its source stays as it was");
    await assert.rejects(access(join(source.etc, "keyrings", "apt.llvm.org.asc")), "the key this install made is removed");
    assert.ok(!(await source.calls()).includes(`sudo apt-get install -y ${packages}`));

    const folder = await fakeApt(t, "never", "works");
    await mkdir(join(folder.etc, "keyrings", "apt.llvm.org.asc"), { recursive: true });
    const notFile = await folder.run();
    assert.equal(notFile.code, 1);
    assert.match(notFile.stderr, /keyrings\/apt\.llvm\.org\.asc is there already, or couldn't be written as the key pdd-kit pins, so nothing was added/);
    assert.deepEqual(await readdir(join(folder.etc, "keyrings", "apt.llvm.org.asc")), [], "a folder at the key's name is no place to link the key into");
    assert.deepEqual((await readdir(folder.parts)).sort(), ["llvm-19.list", "ubuntu.sources"]);

    const key = await fakeApt(t, "never", "works");
    await mkdir(join(key.etc, "keyrings"));
    await writeFile(join(key.etc, "keyrings", "apt.llvm.org.asc"), "another install's key\n");
    const refused = await key.run();
    assert.equal(refused.code, 1);
    assert.match(refused.stderr, /keyrings\/apt\.llvm\.org\.asc is there already, or couldn't be written as the key pdd-kit pins, so nothing was added/);
    assert.equal(await readFile(join(key.etc, "keyrings", "apt.llvm.org.asc"), "utf8"), "another install's key\n", "its key stays as it was");
    assert.deepEqual((await readdir(key.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "and no source is added");
});

test("a key or source whose write fails partway is never given its name, and leaves no file behind, so the next install isn't refused", { skip: skipWithoutRelease }, async t => {
    const fake = await fakeApt(t, "never", "works", "missing", "pinned", "works", "fails");
    const run = await fake.run();
    assert.equal(run.code, 1);
    assert.equal(run.stderr.trim().split("\n").at(-1), `Clang 23 isn't installed: apt has no ${packages} here, and ${fake.etc}/keyrings/apt.llvm.org.asc is there already, or couldn't be written as the key pdd-kit pins, so nothing was added. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.`);
    assert.deepEqual(await readdir(join(fake.etc, "keyrings")), [], "no partial key, under its name or another");
    assert.deepEqual((await readdir(fake.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "and no source");
    assert.ok(!(await fake.calls()).includes(`sudo apt-get install -y ${packages}`));
});

test("a key that changes after the install's own check is checked again in the copy root writes, and never given its name", { skip: skipWithoutRelease }, async t => {
    const fake = await fakeApt(t, "never", "works", "missing", "pinned", "works", "works", "after-check");
    const run = await fake.run();
    assert.equal(run.code, 1);
    assert.equal(run.stderr.trim().split("\n").at(-1), `Clang 23 isn't installed: apt has no ${packages} here, and ${fake.etc}/keyrings/apt.llvm.org.asc is there already, or couldn't be written as the key pdd-kit pins, so nothing was added. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.`);
    assert.deepEqual(await readdir(join(fake.etc, "keyrings")), [], "no key, under its name or another");
    assert.deepEqual((await readdir(fake.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "and no source");
    assert.deepEqual((await fake.calls()).slice(-1), [`curl ${palLlvmAptKey.url}`], "and apt never ran after the download");
});

test("an install from apt.llvm.org's archive that fails removes the source and key it added, and stops naming Clang 23, what failed and apt.llvm.org", { skip: skipWithoutRelease }, async t => {
    const fake = await fakeApt(t, "never", "fails");
    const run = await fake.run();
    assert.equal(run.code, 1);
    assert.equal(run.stderr.trim().split("\n").at(-1), `Clang 23 isn't installed: apt has no ${packages} here, and installing them from apt.llvm.org's archive failed (exit 100), so the source and key it added are removed. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.`);
    assert.ok(run.stderr.includes("does not have a Release file"), "what apt said is above it");
    assert.deepEqual((await readdir(fake.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "the source it added is removed, and the apt.llvm.org source that was there before is kept");
    await assert.rejects(access(join(fake.etc, "keyrings", "apt.llvm.org.asc")), "and so is the key it added");
});

test("a Clang 23 that works, as clang++-23 builds a program against Clang's and LLVM's libraries that runs and names Clang 23, is kept, though no package database says it is installed, and apt isn't asked; one that names another Clang is installed again", { skip: skipOnWindows }, async t => {
    const kept = await fakeApt(t, "now", "fails", "works");
    assert.equal((await kept.run()).code, 0);
    const calls = await kept.calls();
    assert.match(calls[0]!, /^clang\+\+-23 -I\/usr\/lib\/llvm-23\/include \S+\/p\.cpp -o \S+\/p -L\/usr\/lib\/llvm-23\/lib -lclang-cpp -lLLVM-23 -Wl,-rpath,\/usr\/lib\/llvm-23\/lib$/);
    assert.deepEqual(calls.slice(1), [], "nothing of apt's, nor of a package database");

    const other = await fakeApt(t, "now", "fails", "broken");
    assert.equal((await other.run()).code, 0);
    assert.deepEqual((await other.calls()).filter(call => call.includes("apt-get")), [`apt-get install --simulate ${packages}`, `sudo apt-get install -y ${packages}`]);
});
