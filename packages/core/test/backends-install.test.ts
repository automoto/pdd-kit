import "./support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { access, lstat, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { installRemedy, onPath, pinnedToolHome, platformOf, ToolInstallStop, toolsHome, type PinnedTool } from "../src/backends/install.ts";
import { lscPin, lscTool } from "../src/backends/lemmascript/lsc.ts";
import { zip } from "./support/zip.ts";

const signal = () => AbortSignal.timeout(60_000);

/** An online session with a fresh tools folder, both restored after the test. */
async function online(t: TestContext): Promise<string> {
    const tools = await mkdtemp(join(tmpdir(), "pdd-kit-install-"));
    const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
    process.env.PDD_KIT_TOOLS_HOME = tools;
    delete process.env.ATOMIC_OFFLINE;
    t.after(async () => {
        for (const [name, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        await rm(tools, { recursive: true, force: true });
    });
    return tools;
}

/** A tool whose install writes `tool` holding its version and counts each install in `counter`; `fail` makes the install exit 3. */
const tool = (counter: string, options: { relocatable?: boolean; fail?: boolean } = {}): PinnedTool => ({
    tool: "widget",
    version: "1.2.3",
    installed: async dir => (await readFile(join(dir, "tool"), "utf8").catch(() => "")).trim() === "1.2.3",
    install: () => [{ argv: ["sh", "-c", options.fail ? `echo x >> "$1"; echo 'no route to host' >&2; exit 3` : 'echo x >> "$1"; echo 1.2.3 > tool', "sh", counter] }],
    hosts: ["widgets.example.org"],
    relocatable: options.relocatable ?? true,
});

test("a tool that isn't in pdd-kit's tools folder is installed into <tools>/<tool>/<version> with a mark naming it, and a later run reuses that copy without installing again", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    for (const relocatable of [true, false]) {
        await rm(join(tools, "widget"), { recursive: true, force: true });
        await rm(counter, { force: true });
        const first = await pinnedToolHome(tool(counter, { relocatable }), signal());
        assert.equal(first, join(toolsHome(), "widget", "1.2.3"));
        const mark = JSON.parse(await readFile(join(first, ".pdd-kit-tool.json"), "utf8")) as { tool: string; version: string; id: string };
        assert.deepEqual([mark.tool, mark.version], ["widget", "1.2.3"]);
        assert.match(mark.id, /^[0-9a-f-]{36}$/);
        assert.equal(await pinnedToolHome(tool(counter, { relocatable }), signal()), first);
        assert.equal((await readFile(counter, "utf8")).trim().split("\n").length, 1, `installed once (relocatable: ${relocatable})`);
    }
});

test("an install into a tool's folder that was there already leaves it unmarked, and keeps what was in it", async t => {
    const tools = await online(t);
    const dir = join(tools, "widget", "1.2.3");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "notes.md"), "mine\n");
    assert.equal(await pinnedToolHome(tool(join(tools, "installs"), { relocatable: false }), signal()), dir);
    assert.equal(await readFile(join(dir, "notes.md"), "utf8"), "mine\n");
    await assert.rejects(access(join(dir, ".pdd-kit-tool.json")), { code: "ENOENT" });
});

test("an install that fails stops with the tool, its version, the command and its error, and the hosts to allow; it leaves no half-made copy to be taken for the tool", async t => {
    const tools = await online(t);
    await assert.rejects(pinnedToolHome(tool(join(tools, "installs"), { fail: true }), signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.deepEqual([error.tool, error.version], ["widget", "1.2.3"]);
        assert.match(error.message, /^widget 1\.2\.3 isn't installed, and installing it into .*widget[\\/]1\.2\.3 failed: `sh -c .*` exited 3: no route to host\. (?:This is Windows, .*? )?Its install downloads from widgets\.example\.org: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup\. Then run this again\.$/);
        return true;
    });
    await assert.rejects(access(join(tools, "widget", "1.2.3")), { code: "ENOENT" });
});

test("a failed install of a tool it moves into place removes the tool's folder it made, and keeps it when another install put a version of its own there meanwhile", async t => {
    const tools = await online(t);
    await assert.rejects(pinnedToolHome(tool(join(tools, "installs"), { fail: true }), signal()), ToolInstallStop);
    assert.deepEqual(await readdir(tools), ["installs"], "nothing of the install is left, the tool's folder included");
    // Another install puts its own version in the tool's folder while this one runs: the folder isn't this install's to
    // remove, and the other version stays as it put it.
    const other: PinnedTool = {
        ...tool(join(tools, "installs"), { fail: true }),
        install: () => [{ argv: ["sh", "-c", 'mkdir -p "$1/2.0.0" && echo 2.0.0 > "$1/2.0.0/tool"; exit 3', "sh", join(tools, "widget")] }],
    };
    await assert.rejects(pinnedToolHome(other, signal()), ToolInstallStop);
    assert.deepEqual(await readdir(join(tools, "widget")), ["2.0.0"]);
    assert.equal(await readFile(join(tools, "widget", "2.0.0", "tool"), "utf8"), "2.0.0\n");
});

test("a tool with no archive for this platform stops before any install command runs, naming the tool, its pin, this platform and the platforms it has; a copy already there is used", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs.log");
    const elsewhere = platformOf() === "linux-x64" ? "darwin-arm64" : "linux-x64";
    const only: PinnedTool = { ...tool(counter), relocatable: true, artifacts: () => ({ base: "https://widgets.example.org/", files: { [elsewhere]: { file: "widget.zip", sha256: "0".repeat(64), into: "." } } }) };
    await assert.rejects(pinnedToolHome(only, signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.deepEqual([error.tool, error.version], ["widget", "1.2.3"]);
        // A Linux build named without -musl is a glibc one, and the message says so.
        assert.equal(error.message, `widget 1.2.3 isn't installed, and pdd-kit has no build of it for this platform, ${platformOf()}: it installs it on ${elsewhere === "linux-x64" ? "linux-x64 with glibc" : elsewhere}. Check this unit on that platform.`);
        return true;
    });
    assert.equal(await access(counter).then(() => true, () => false), false, "no install command ran");
    await mkdir(join(tools, "widget", "1.2.3"), { recursive: true });
    await writeFile(join(tools, "widget", "1.2.3", "tool"), "1.2.3\n");
    assert.equal(await pinnedToolHome(only, signal()), join(tools, "widget", "1.2.3"), "a copy someone built is used as it is");
});

test("a tool's archive for this platform is checked against its SHA-256 and unpacked into the tool's folder before its install commands run; another SHA-256 unpacks nothing", async t => {
    const tools = await online(t);
    const served = await mkdtemp(join(tmpdir(), "pdd-kit-artifacts-"));
    t.after(() => rm(served, { recursive: true, force: true }));
    const archive = zip([{ name: "widget-1.2.3/bin/widget", content: "#!/bin/sh\necho 1.2.3\n", mode: 0o100755, deflate: true }, { name: "widget-1.2.3/VERSION", content: "1.2.3\n", mode: 0o100644 }]);
    await writeFile(join(served, "widget-1.2.3-here.zip"), archive);
    const sha256 = createHash("sha256").update(archive).digest("hex");
    const counter = join(tools, "installs.log");
    const unpacked: PinnedTool = {
        ...tool(counter),
        relocatable: true,
        installed: async dir => (await readFile(join(dir, "opt", "widget-1.2.3", "VERSION"), "utf8").catch(() => "")).trim() === "1.2.3",
        install: () => [{ argv: ["sh", "-c", 'test -x opt/widget-1.2.3/bin/widget && echo x >> "$1"', "sh", counter] }],
        artifacts: () => ({ base: `${pathToFileURL(served).href}/`, files: { [platformOf()]: { file: "widget-1.2.3-here.zip", sha256, into: "opt" } } }),
    };
    const wrong: PinnedTool = { ...unpacked, relocatable: true, artifacts: () => ({ ...unpacked.artifacts!(), files: { [platformOf()]: { file: "widget-1.2.3-here.zip", sha256: "f".repeat(64), into: "opt" } } }) };
    await assert.rejects(pinnedToolHome(wrong, signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.match(error.message, new RegExp(`widget-1\\.2\\.3-here\\.zip has SHA-256 ${sha256}, not the ${"f".repeat(64)} pdd-kit pins, so nothing was installed`));
        return true;
    });
    await assert.rejects(access(join(tools, "widget")), { code: "ENOENT" }, "nothing of it is left in the tools folder, not even the tool's empty folder");
    assert.equal(await readFile(counter, "utf8").catch(() => undefined), undefined, "no install command ran after the archive was refused");

    const dir = await pinnedToolHome(unpacked, signal());
    assert.equal(dir, join(tools, "widget", "1.2.3"));
    assert.equal(await readFile(join(dir, "opt", "widget-1.2.3", "VERSION"), "utf8"), "1.2.3\n");
    if (process.platform !== "win32") assert.equal((await stat(join(dir, "opt", "widget-1.2.3", "bin", "widget"))).mode & 0o777, 0o755, "an executable keeps its mode");
    assert.equal((await readFile(counter, "utf8")).trim(), "x", "the install command ran once, after the archive was unpacked");
});

// A tool's folder could hold a link where its archive unpacks, and the archive's files would have landed where the link
// leads.
test("a tool's archive never lands through a link: it is unpacked in a folder of its own beside the tool's place, and the installer refuses a link where it unpacks", async t => {
    const tools = await online(t);
    const served = await mkdtemp(join(tmpdir(), "pdd-kit-artifacts-"));
    const outside = await mkdtemp(join(tmpdir(), "pdd-kit-outside-"));
    t.after(() => Promise.all([rm(served, { recursive: true, force: true }), rm(outside, { recursive: true, force: true })]));
    const archive = zip([{ name: "widget-1.2.3/VERSION", content: "1.2.3\n" }]);
    await writeFile(join(served, "widget.zip"), archive);
    const sha256 = createHash("sha256").update(archive).digest("hex");
    const linked: PinnedTool = {
        ...tool(join(tools, "installs.log")),
        relocatable: true,
        installed: async dir => (await readFile(join(dir, "opt", "widget-1.2.3", "VERSION"), "utf8").catch(() => "")).trim() === "1.2.3",
        install: () => [],
        artifacts: () => ({ base: `${pathToFileURL(served).href}/`, files: { [platformOf()]: { file: "widget.zip", sha256, into: "opt" } } }),
    };
    const dir = join(tools, "widget", "1.2.3");
    await mkdir(dir, { recursive: true });
    // A junction on Windows, which needs no privilege to make and which Windows follows as a link.
    const linkTo = (target: string, path: string) => symlink(target, path, process.platform === "win32" ? "junction" : "dir");
    await linkTo(outside, join(dir, "opt"));
    assert.equal(await pinnedToolHome(linked, signal()), dir);
    assert.deepEqual(await readdir(outside), [], "nothing landed where the link led");
    assert.ok((await lstat(join(dir, "opt"))).isDirectory(), "the tool's folder holds what the archive does");

    const installer = fileURLToPath(new URL("../scripts/artifact-install.mjs", import.meta.url));
    const folder = await mkdtemp(join(tmpdir(), "pdd-kit-linked-"));
    t.after(() => rm(folder, { recursive: true, force: true }));
    await linkTo(outside, join(folder, "opt"));
    for (const into of ["opt", "opt/deeper"]) {
        await assert.rejects(promisify(execFile)("node", [installer, `${pathToFileURL(served).href}/widget.zip`, sha256, into, folder]), (error: { code?: number; stderr?: string }) => {
            assert.equal(error.code, 1);
            assert.equal(error.stderr, `${join(folder, "opt")} is a link, so nothing was unpacked through it and nothing was installed\n`);
            return true;
        }, into);
    }
    // The folder it unpacks into, itself a link: refused too, even where it unpacks into that folder as it is.
    const linkedFolder = join(folder, "linked");
    await linkTo(outside, linkedFolder);
    await assert.rejects(promisify(execFile)("node", [installer, `${pathToFileURL(served).href}/widget.zip`, sha256, ".", linkedFolder]), (error: { code?: number; stderr?: string }) => {
        assert.equal(error.code, 1);
        assert.equal(error.stderr, `${linkedFolder} is a link, so nothing was unpacked through it and nothing was installed\n`);
        return true;
    });
    assert.deepEqual(await readdir(outside), [], "and nothing landed where it leads");
});

// pdd-kit's own release is private, and a private release's download URL answers 404 even to a signed-in request: only
// GitHub's API, as gh uses it, gives its files.
test("a tool whose archives a GitHub release holds for the signed-in person is downloaded with the signed-in gh, its SHA-256 checked as any other's; a gh that isn't signed in says how to sign in", { skip: process.platform === "win32" ? "the stand-in gh is a shell script" : false }, async t => {
    const tools = await online(t);
    const root = await mkdtemp(join(tmpdir(), "pdd-kit-gh-release-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const assets = join(root, "assets");
    await mkdir(assets);
    const archive = zip([{ name: "VERSION", content: "1.2.3\n" }]);
    await writeFile(join(assets, "widget-1.2.3-here.zip"), archive);
    // A gh that is signed in when SIGNED_IN is set, and serves the release's files, logging what it is asked.
    const bin = join(root, "bin");
    await mkdir(bin);
    await writeFile(join(bin, "gh"), [
        "#!/bin/sh",
        `echo "$*" >> ${JSON.stringify(join(root, "gh.log"))}`,
        'if [ "$*" = "auth status --hostname github.com --active" ]; then [ -n "${SIGNED_IN:-}" ]; exit $?; fi',
        'if [ "$1 $2" = "release download" ]; then shift 2; while [ $# -gt 0 ]; do case "$1" in -R) [ "$2" = github.com/owner/tools ] || exit 1; shift 2 ;; -p) p="$2"; shift 2 ;; -O) o="$2"; shift 2 ;; --) [ "$2" = tools-1 ] || exit 1; shift 2 ;; *) exit 2 ;; esac; done; cp "$ASSETS/$p" "$o"; exit $?; fi',
        "exit 1",
    ].join("\n"), { mode: 0o755 });
    const saved = { PATH: process.env.PATH, ASSETS: process.env.ASSETS, SIGNED_IN: process.env.SIGNED_IN };
    // Before it on PATH, a gh this process can't run, and a relative folder: neither is the gh the install uses.
    const unrunnable = join(root, "unrunnable");
    await mkdir(unrunnable);
    await writeFile(join(unrunnable, "gh"), "#!/bin/sh\nexit 9\n", { mode: 0o644 });
    process.env.PATH = ["relative-bin", unrunnable, bin, process.env.PATH].join(delimiter);
    process.env.ASSETS = assets;
    t.after(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
    const released: PinnedTool = {
        ...tool(join(tools, "installs.log")),
        relocatable: true,
        installed: async dir => (await readFile(join(dir, "VERSION"), "utf8").catch(() => "")).trim() === "1.2.3",
        install: () => [],
        artifacts: () => ({ base: "https://github.com/owner/tools/releases/download/tools-1/", signIn: "github", files: { [platformOf()]: { file: "widget-1.2.3-here.zip", sha256: createHash("sha256").update(archive).digest("hex"), into: "." } } }),
    };
    delete process.env.SIGNED_IN;
    await assert.rejects(pinnedToolHome(released, signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.match(error.message, /exited 1: widget-1\.2\.3-here\.zip is in release tools-1 of owner\/tools, which needs your GitHub sign-in, and gh isn't signed in to github\.com here: sign in with gh auth login, then run this again\. /);
        return true;
    });
    process.env.SIGNED_IN = "1";
    assert.equal(await readFile(join(await pinnedToolHome(released, signal()), "VERSION"), "utf8"), "1.2.3\n");
    assert.match(await readFile(join(root, "gh.log"), "utf8"), /^auth status --hostname github\.com --active\nauth status --hostname github\.com --active\nrelease download -R github\.com\/owner\/tools -p widget-1\.2\.3-here\.zip -O \S+ -- tools-1\n$/);

    // A URL whose parts could read as an option, a pattern, a path or another host is refused before gh runs.
    const installer = fileURLToPath(new URL("../scripts/artifact-install.mjs", import.meta.url));
    const sum = createHash("sha256").update(archive).digest("hex");
    for (const bad of ["owner/tools/releases/download/-R/widget.zip", "owner/tools/releases/download/tools-1/*.zip", "owner/tools/releases/download/tools-1/..", "../x/releases/download/tools-1/widget.zip", "owner/tools/releases/download/tools-1/w%2F.zip", "owner/tools/releases/download/tools-1/w?x.zip"]) {
        await assert.rejects(promisify(execFile)("node", [installer, `https://github.com/${bad}`, sum, ".", join(root, "out"), "github"]), (error: { code?: number }) => error.code === 2, bad);
    }
    assert.doesNotMatch(await readFile(join(root, "gh.log"), "utf8"), /-R\n|\*|\.\.|%|\?/, "gh never ran for them");
});

// A Linux build of a tool needs at least the glibc its binaries were linked against: on an older Linux it would fail to
// start, after a download of up to gigabytes.
test("on Linux, a tool's archive that needs a newer glibc than this machine's stops before anything is downloaded, naming the tool, its pin, the glibc it needs and this machine's", { skip: process.platform === "linux" ? false : "glibc is Linux's" }, async t => {
    const tools = await online(t);
    const served = await mkdtemp(join(tmpdir(), "pdd-kit-artifacts-"));
    t.after(() => rm(served, { recursive: true, force: true }));
    const archive = zip([{ name: "VERSION", content: "1.2.3\n" }]);
    await writeFile(join(served, "widget.zip"), archive);
    const counter = join(tools, "installs.log");
    const floored: PinnedTool = {
        ...tool(counter),
        relocatable: true,
        installed: async dir => (await readFile(join(dir, "VERSION"), "utf8").catch(() => "")).trim() === "1.2.3",
        install: () => [{ argv: ["sh", "-c", 'echo x >> "$1"', "sh", counter] }],
        artifacts: () => ({ base: `${pathToFileURL(served).href}/`, files: { [platformOf()]: { file: "widget.zip", sha256: createHash("sha256").update(archive).digest("hex"), into: ".", glibc: "2.38" } } }),
    };
    // This machine's glibc, as Node's own report gives it.
    const report = process.report.getReport;
    t.after(() => { process.report.getReport = report; });
    const glibc = (version: string) => { process.report.getReport = (() => ({ header: { glibcVersionRuntime: version } })) as typeof report; };
    glibc("2.35");
    await assert.rejects(pinnedToolHome(floored, signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.equal(error.message, `widget 1.2.3 isn't installed, and its build for ${platformOf()} needs glibc 2.38 or later, and this machine has glibc 2.35: check this unit on a Linux with glibc 2.38 or later.`);
        return true;
    });
    assert.equal(await readFile(counter, "utf8").catch(() => undefined), undefined, "nothing ran");
    glibc("2.38");
    assert.equal(await readFile(join(await pinnedToolHome(floored, signal()), "VERSION"), "utf8"), "1.2.3\n", "the glibc it needs, or later, installs it");
});

// A tool can come as several archives, each under the size a release file may have: every part goes into the same folder,
// a folder two parts both hold made of both, before the tool moves into place.
test("a tool in several parts installs every part into the one folder, merging the folders they share; a file two parts both hold stops it", async t => {
    const tools = await online(t);
    const served = await mkdtemp(join(tmpdir(), "pdd-kit-artifacts-"));
    t.after(() => rm(served, { recursive: true, force: true }));
    const parts = {
        "lake.part1.zip": zip([{ name: "LemmaScript/", mode: 0o40755 }, { name: "LemmaScript/A.olean", content: "a" }]),
        "lake.part2.zip": zip([{ name: "LemmaScript/B.olean", content: "b" }, { name: "VERSION", content: "1.2.3\n" }]),
        "again.zip": zip([{ name: "LemmaScript/A.olean", content: "other" }]),
    };
    for (const [file, bytes] of Object.entries(parts)) await writeFile(join(served, file), bytes);
    const row = (files: (keyof typeof parts)[]) => files.map(file => ({ file, sha256: createHash("sha256").update(parts[file]).digest("hex"), into: "." }));
    const parted = (files: (keyof typeof parts)[], version: string): PinnedTool => ({
        ...tool(join(tools, "installs.log")),
        version,
        relocatable: true,
        installed: async dir => (await readFile(join(dir, "VERSION"), "utf8").catch(() => "")).trim() === "1.2.3",
        install: () => [],
        artifacts: () => ({ base: `${pathToFileURL(served).href}/`, files: { [platformOf()]: row(files) } }),
    });
    const dir = await pinnedToolHome(parted(["lake.part1.zip", "lake.part2.zip"], "1.2.3"), signal());
    assert.deepEqual([await readFile(join(dir, "LemmaScript", "A.olean"), "utf8"), await readFile(join(dir, "LemmaScript", "B.olean"), "utf8")], ["a", "b"]);
    await assert.rejects(pinnedToolHome(parted(["lake.part1.zip", "again.zip", "lake.part2.zip"], "1.2.4"), signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.match(error.message, /exited 1: \S+A\.olean is in two of the tool's archives, so nothing was installed/);
        return true;
    });
});

// On a fresh machine, neither pdd-kit's tools folder nor the folder it is in is there yet.
test("a first install makes the tools folder and the folders on the way to it, the person's own, and installs there", async t => {
    const tools = await online(t);
    const home = join(tools, "fresh", "home", ".pdd-kit", "tools");
    process.env.PDD_KIT_TOOLS_HOME = home;
    const dir = await pinnedToolHome(tool(join(tools, "installs.log")), signal());
    assert.equal(dir, join(home, "widget", "1.2.3"));
    assert.equal((await readFile(join(dir, "tool"), "utf8")).trim(), "1.2.3");
    if (process.platform !== "win32") {
        for (const folder of [join(tools, "fresh"), home, join(home, "widget")]) assert.equal((await stat(folder)).mode & 0o777, 0o700, folder);
    }
});

test("an offline session installs nothing and says what is missing", async t => {
    await online(t);
    process.env.ATOMIC_OFFLINE = "1";
    await assert.rejects(pinnedToolHome(tool("/nonexistent"), signal()), /^ToolInstallStop: widget 1\.2\.3 isn't installed in .*, and this session is offline \(ATOMIC_OFFLINE or PI_OFFLINE is set\), so pdd-kit downloads nothing: install it with pdd-setup, or run online\.$/);
});

test("lsc is installed as the pinned lemmascript npm package in a folder of its own", () => {
    assert.deepEqual(lscTool.install("x").map(command => command.argv), [["npm", "install", "--prefix", ".", "--no-save", "--no-audit", "--no-fund", `lemmascript@${lscPin.version}`]]);
    assert.deepEqual(lscTool.hosts, ["registry.npmjs.org"]);
});

test("a failed install on Windows says the failure quoted may be the tool itself not installing on Windows, and to check the unit on Linux; elsewhere it says only what to allow", () => {
    const widget = { tool: "pal", version: "124d56f8", hosts: ["github.com", "apt.llvm.org"] };
    const linux = installRemedy(widget, "linux");
    assert.equal(linux, "Its install downloads from github.com, apt.llvm.org: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup. Then run this again.");
    const windows = installRemedy(widget, "win32");
    assert.ok(windows.startsWith("This is Windows, and its install ran here as it is: when what it said is pal 124d56f8 itself not installing on Windows, check this unit on Linux, such as in WSL. "), windows);
    assert.ok(windows.endsWith(linux), "and what to allow, when it was the network");
});

// Each session start puts pdd-kit's bin folder on the PATH again, in one process for as long as it runs.
test("a folder put on the PATH again stays there once, first, with every other entry kept in order", t => {
    const saved = process.env.PATH;
    t.after(() => { process.env.PATH = saved; });
    process.env.PATH = ["/usr/local/bin", "/opt/pdd-kit/bin", "", "/usr/bin"].join(delimiter);
    onPath("/opt/pdd-kit/bin");
    onPath("/opt/pdd-kit/bin");
    assert.equal(process.env.PATH, ["/opt/pdd-kit/bin", "/usr/local/bin", "/usr/bin"].join(delimiter));
});
