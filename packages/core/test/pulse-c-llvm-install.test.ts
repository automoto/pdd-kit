import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

import { llvmInstall } from "../src/backends/pulse-c/index.ts";

const skipOnWindows = process.platform === "win32" ? "the fake apt is shell scripts" : false;
const packages = "clang-20 llvm-20-dev libclang-20-dev libclang-cpp20-dev";
const llvmSource = "deb https://apt.llvm.org/resolute/ llvm-toolchain-resolute-20 main\n";
const ubuntuList = "# Ubuntu sources have moved to /etc/apt/sources.list.d/ubuntu.sources\n";

/**
 * A fake apt in a folder of its own, first on PATH: sudo runs its command as itself, and the apt-get, curl and llvm.sh
 * it runs log what they were asked in `log`, with `sudo` before what ran as root. apt-config names the folder's own
 * sources and keys, which hold an Ubuntu source and an apt.llvm.org source added before. `distro` says when apt-get has
 * a candidate for the packages: always, only after apt-get update, or never. curl downloads an llvm.sh that adds an
 * apt.llvm.org source for resolute and its key, as the real one does, and then works or fails at apt-get update.
 */
async function fakeApt(t: TestContext, distro: "now" | "after-update" | "never", llvmSh: "works" | "fails", llvm: "missing" | "works" | "broken" = "missing") {
    const root = await mkdtemp(join(tmpdir(), "pdd-kit-llvm-install-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const bin = join(root, "bin");
    const etc = join(root, "etc");
    const parts = join(etc, "sources.list.d");
    for (const dir of [bin, parts, join(etc, "trusted.gpg.d")]) await mkdir(dir, { recursive: true });
    await writeFile(join(parts, "ubuntu.sources"), "Types: deb\nURIs: http://archive.ubuntu.com/ubuntu\nSuites: resolute\nComponents: main universe\n");
    await writeFile(join(parts, "llvm-19.list"), "deb https://apt.llvm.org/noble/ llvm-toolchain-noble-19 main\n");
    await writeFile(join(etc, "sources.list"), ubuntuList);
    const log = join(root, "log");
    const scripts = {
        sudo: `FAKE_SUDO=1 exec "$@"`,
        "apt-get": [
            `echo "\${FAKE_SUDO:+sudo }apt-get $*" >> "${log}"`,
            `case "$1" in update) touch "${root}/updated";; esac`,
            `[ "$2" != --simulate ] || [ "${distro}" = now ] || { [ "${distro}" = after-update ] && [ -e "${root}/updated" ]; } || { echo "E: Unable to locate package clang-20" >&2; exit 100; }`,
        ].join("\n"),
        // `llvm`: Clang 20 isn't here, or clang++-20 builds a program against Clang's own C++ library that runs and names
        // Clang 20, or one that names Clang 19.
        // A dpkg whose package database isn't there, as in a sandbox: nothing may ask it.
        dpkg: `echo "dpkg $*" >> "${log}"; echo "dpkg-query: package 'clang-20' is not installed" >&2; exit 1`,
        "llvm-config-20": `case "$1" in --libdir) echo /usr/lib/llvm-20/lib ;; --cxxflags) echo -I/usr/lib/llvm-20/include ;; --ldflags) echo -L/usr/lib/llvm-20/lib ;; --libs) echo -lLLVM-20 ;; esac`,
        "clang++-20": llvm === "missing" ? `echo "clang++-20: not found" >&2; exit 127` : [
            `echo "clang++-20 $*" >> "${log}"`,
            `while [ $# -gt 0 ]; do [ "$1" != -o ] || out=$2; shift; done`,
            `printf '#!/bin/sh\necho "Ubuntu clang version ${llvm === "works" ? 20 : 19}.1.2"\n' > "$out" && chmod 755 "$out"`,
        ].join("\n"),
        "apt-config": `printf "%s\\n" "parts='${parts}/'" "list='${join(etc, "sources.list")}'" "keys='${join(etc, "trusted.gpg.d")}/'"`,
        curl: [
            `while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2;; -*) shift;; *) url="$1"; shift;; esac; done`,
            `echo "curl $url" >> "${log}"`,
            `cp "${root}/llvm.sh" "$out"`,
        ].join("\n"),
    };
    for (const [name, script] of Object.entries(scripts)) {
        await writeFile(join(bin, name), `#!/bin/sh\n${script}\n`);
        await chmod(join(bin, name), 0o755);
    }
    await writeFile(join(root, "llvm.sh"), [
        `echo "\${FAKE_SUDO:+sudo }llvm.sh $*" >> "${log}"`,
        `echo key > "${join(etc, "trusted.gpg.d", "apt.llvm.org.asc")}"`,
        `printf '${llvmSource.trim()}\\n' > "${join(parts, "archive_uri-https_apt_llvm_org_resolute_-resolute.list")}"`,
        `printf '${llvmSource.trim()}\\n' >> "${join(etc, "sources.list")}"`,
        llvmSh === "works" ? "exit 0" : `echo "E: The repository 'https://apt.llvm.org/resolute llvm-toolchain-resolute-20 Release' does not have a Release file." >&2; exit 100`,
    ].join("\n"));
    const run = () => new Promise<{ code: number; stderr: string }>(resolve => {
        execFile(llvmInstall.argv[0]!, llvmInstall.argv.slice(1), { cwd: root, env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` } }, (error, _stdout, stderr) => {
            resolve({ code: error ? Number(error.code) : 0, stderr });
        });
    });
    const calls = async () => (await readFile(log, "utf8").catch(() => "")).split("\n").filter(Boolean);
    return { run, calls, etc, parts };
}

test("Clang 20 comes from the distribution's own packages when apt has a candidate for them, after an apt-get update only when it has none yet, and apt.llvm.org is never asked", { skip: skipOnWindows }, async t => {
    const listed = await fakeApt(t, "now", "fails");
    assert.equal((await listed.run()).code, 0);
    assert.deepEqual(await listed.calls(), [`apt-get install --simulate ${packages}`, `sudo apt-get install -y ${packages}`]);

    const stale = await fakeApt(t, "after-update", "fails");
    assert.equal((await stale.run()).code, 0);
    assert.deepEqual(await stale.calls(), [`apt-get install --simulate ${packages}`, "sudo apt-get update", `apt-get install --simulate ${packages}`, `sudo apt-get install -y ${packages}`]);
    assert.deepEqual((await readdir(stale.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "no apt.llvm.org source is added");
});

test("when the distribution has no Clang 20 packages, apt.llvm.org's llvm.sh 20 adds its archive and they are installed from it", { skip: skipOnWindows }, async t => {
    const fake = await fakeApt(t, "never", "works");
    const run = await fake.run();
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(await fake.calls(), [
        `apt-get install --simulate ${packages}`,
        "sudo apt-get update",
        `apt-get install --simulate ${packages}`,
        "curl https://apt.llvm.org/llvm.sh",
        "sudo llvm.sh 20",
        `sudo apt-get install -y ${packages}`,
    ]);
    assert.deepEqual((await readdir(fake.parts)).sort(), ["archive_uri-https_apt_llvm_org_resolute_-resolute.list", "llvm-19.list", "ubuntu.sources"], "the archive it installed from stays for its updates");
});

test("an llvm.sh that fails leaves apt's sources and keys as they were, and the install stops naming Clang 20, what failed and apt.llvm.org", { skip: skipOnWindows }, async t => {
    const fake = await fakeApt(t, "never", "fails");
    const run = await fake.run();
    assert.equal(run.code, 1);
    assert.equal(run.stderr.trim().split("\n").at(-1), "Clang 20 isn't installed: apt has no clang-20 llvm-20-dev libclang-20-dev libclang-cpp20-dev here, and installing them with apt.llvm.org's llvm.sh 20 failed (exit 100), so the apt sources and key it added are removed. That install downloads from apt.llvm.org: allow it, or install those packages, then run this again.");
    assert.ok(run.stderr.includes("does not have a Release file"), "what llvm.sh said is above it");
    assert.deepEqual((await fake.calls()).slice(-2), ["curl https://apt.llvm.org/llvm.sh", "sudo llvm.sh 20"]);
    assert.deepEqual((await readdir(fake.parts)).sort(), ["llvm-19.list", "ubuntu.sources"], "the source it added is removed, and the apt.llvm.org source that was there before is kept");
    assert.equal(await readFile(join(fake.etc, "sources.list"), "utf8"), ubuntuList, "the line it added to sources.list is gone");
    await assert.rejects(access(join(fake.etc, "trusted.gpg.d", "apt.llvm.org.asc")), "and so is the key it added");
});

test("a Clang 20 that works, as clang++-20 builds a program against Clang's and LLVM's libraries that runs and names Clang 20, is kept, though no package database says it is installed, and apt isn't asked; one that names another Clang is installed again", { skip: skipOnWindows }, async t => {
    const kept = await fakeApt(t, "now", "fails", "works");
    assert.equal((await kept.run()).code, 0);
    const calls = await kept.calls();
    assert.match(calls[0]!, /^clang\+\+-20 -I\/usr\/lib\/llvm-20\/include \S+\/p\.cpp -o \S+\/p -L\/usr\/lib\/llvm-20\/lib -lclang-cpp -lLLVM-20 -Wl,-rpath,\/usr\/lib\/llvm-20\/lib$/);
    assert.deepEqual(calls.slice(1), [], "nothing of apt's, nor of a package database");

    const other = await fakeApt(t, "now", "fails", "broken");
    assert.equal((await other.run()).code, 0);
    assert.deepEqual((await other.calls()).filter(call => call.includes("apt-get")), [`apt-get install --simulate ${packages}`, `sudo apt-get install -y ${packages}`]);
});
