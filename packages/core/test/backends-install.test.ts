import "./support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile, spawn, spawnSync } from "node:child_process";
import { closeSync, openSync, promises } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { access, chmod, copyFile, lstat, mkdir, readdir, readFile, readlink, rm, stat, symlink, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { programAt } from "../src/program-launch.ts";
import { gatedCommand, installRemedy, isBuiltCheckout, onPath, pinnedCheckout, pinnedToolHome, platformOf, ToolInstallStop, toolsHome, type PinnedTool } from "../src/backends/install.ts";
import { lscTool } from "../src/backends/lemmascript/lsc.ts";
import { lscLockFile } from "../src/backends/lemmascript/lsc-lock.ts";
import { eventually } from "./support/eventually.ts";
import { temporary } from "./support/hermetic.ts";
import { zip } from "./support/zip.ts";

const signal = () => AbortSignal.timeout(60_000);
const execFileAsync = promisify(execFile);

/** An online session with a fresh tools folder, both restored after the test. */
async function online(t: TestContext): Promise<string> {
    const tools = temporary("pdd-kit-install-");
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

test("a Windows sharing delay during publication retries the rename without reinstalling", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const pin = tool(counter);
    const destination = join(toolsHome(), pin.tool, pin.version);
    const rename = promises.rename;
    let attempts = 0;
    promises.rename = async (from, to) => {
        if (to === destination && String(from).startsWith(destination + ".installing-")) {
            if (++attempts === 1) t.mock.property(process, "platform", "win32");
            if (attempts <= 2) throw Object.assign(new Error("sharing delay"), { code: "EPERM" });
            t.mock.restoreAll();
        }
        return rename(from, to);
    };
    syncBuiltinESMExports();
    try {
        assert.equal(await pinnedToolHome(pin, signal()), destination);
        assert.equal(attempts, 3);
        assert.equal((await readFile(counter, "utf8")).trim(), "x");
        assert.ok(await pin.installed(destination, signal()));
    } finally {
        t.mock.restoreAll();
        promises.rename = rename;
        syncBuiltinESMExports();
    }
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

// On Windows each command starts behind a gate that waits for the install's job. Git for Windows' sh as that gate globbed
// an argument such as git's sparse pattern /*, and rewrote one that looks like a POSIX path.
test("an install's command gets its arguments as written, also on Windows, where it starts behind a gate; a shell and npm by their bare names, and a program named like a shell by its path, start there as themselves", async t => {
    const tools = await online(t);
    const args = ["/*", "--pattern=/a/b", "-I/usr/include", "!/skip/"];
    // Node under a shell's name: replaced by Git for Windows' sh, it would read -e's script as a file and fail the install.
    // It's sh, not bash: the door starts bash only with --norc and --noprofile first.
    const shell = join(tools, process.platform === "win32" ? "sh.exe" : "sh");
    await copyFile(process.execPath, shell);
    await chmod(shell, 0o755);
    const named = process.platform === "win32" ? shell.replaceAll("\\", "/") : shell;
    const record = "require('node:fs').writeFileSync('args.json', JSON.stringify(process.argv.slice(1)))";
    const home = await pinnedToolHome({
        tool: "widget",
        version: "1.2.3",
        installed: async dir => (await readFile(join(dir, "tool"), "utf8").catch(() => "")).trim() === "1.2.3",
        install: () => [
            { argv: [process.execPath, "-e", record, ...args] },
            // A shell and npm by their bare names, which on Windows only Git for Windows' sh and its search find, and a
            // program named like a shell by its full path, with / on Windows too, which starts as that file.
            { argv: ["npm", "--version"] },
            // With a comment longer than the 8,191 characters Git for Windows' sh keeps of its command line before it: a script
            // cut short there would write no version, and the install would fail.
            { argv: ["sh", "-c", `# ${"x".repeat(9_000)}\necho 1.2.3 > tool`] },
            { argv: [named, "-e", "require('node:fs').writeFileSync('named.json', JSON.stringify(process.argv.slice(1)))", "x"] },
        ],
        hosts: ["widgets.example.org"],
        relocatable: true,
    }, signal());
    assert.deepEqual(JSON.parse(await readFile(join(home, "args.json"), "utf8")), args);
    assert.deepEqual(JSON.parse(await readFile(join(home, "named.json"), "utf8")), ["x"]);
});

// The gate starts the install's sh itself, so an sh -c script longer than Git for Windows' sh keeps from its command
// line, 8,191 characters, must reach it in its environment, as launchArgs gives it, never as an argument.
test("on Windows an install's sh -c script longer than 8,191 characters reaches the sh behind the job's gate whole, through its environment", () => {
    const gitSh = "C:\\Program Files\\Git\\bin\\sh.exe";
    const script = `# ${"x".repeat(9_000)}\necho 1.2.3 > tool`;
    const command = gatedCommand(["sh", "-c", script, "sh"], programAt(gitSh, "win32"), gitSh, { ProgramFiles: "C:\\Program Files", Path: "C:\\Windows\\System32" }, "win32", path => path === gitSh);
    assert.equal(command.argv.some(arg => arg.includes(script)), false, "the script is on no command line");
    assert.equal(command.env.PDD_KIT_SH_SCRIPT, script);
    assert.deepEqual(command.argv.slice(3), ["--", "0", gitSh, "-c", 'set -- "$PDD_KIT_SH_SCRIPT" "$0" "$@"; unset PDD_KIT_SH_SCRIPT; exec /bin/sh -c "$@"', "sh"], "the gate starts that sh, which runs the script");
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
    assert.deepEqual((await readdir(tools)).sort(), [".pdd-kit", "installs"], "nothing of the install is left, the tool's folder included, but its lock files in PDD Kit's own folder");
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
    const served = temporary("pdd-kit-artifacts-");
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
    const served = temporary("pdd-kit-artifacts-");
    const outside = temporary("pdd-kit-outside-");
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
    const folder = temporary("pdd-kit-linked-");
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
    const root = temporary("pdd-kit-gh-release-");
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
        'if [ "$1 $2" = "release download" ]; then shift 2; while [ $# -gt 0 ]; do case "$1" in -R) [ "$2" = github.com/githubnext/pdd-kit ] || exit 1; shift 2 ;; -p) p="$2"; shift 2 ;; -O) o="$2"; shift 2 ;; --) [ "$2" = tools-2000.01.01 ] || exit 1; shift 2 ;; *) exit 2 ;; esac; done; cp "$ASSETS/$p" "$o"; exit $?; fi',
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
        artifacts: () => ({ base: "https://github.com/githubnext/pdd-kit/releases/download/tools-2000.01.01/", signIn: "github", files: { [platformOf()]: { file: "widget-1.2.3-here.zip", sha256: createHash("sha256").update(archive).digest("hex"), into: "." } } }),
    };
    delete process.env.SIGNED_IN;
    await assert.rejects(pinnedToolHome(released, signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.match(error.message, /exited 1: widget-1\.2\.3-here\.zip is in release tools-2000\.01\.01 of githubnext\/pdd-kit, which needs your GitHub sign-in, and gh isn't signed in to github\.com here: sign in with gh auth login, then run this again\. /);
        return true;
    });
    process.env.SIGNED_IN = "1";
    assert.equal(await readFile(join(await pinnedToolHome(released, signal()), "VERSION"), "utf8"), "1.2.3\n");
    assert.match(await readFile(join(root, "gh.log"), "utf8"), /^auth status --hostname github\.com --active\nauth status --hostname github\.com --active\nrelease download -R github\.com\/githubnext\/pdd-kit -p widget-1\.2\.3-here\.zip -O \S+ -- tools-2000\.01\.01\n$/);

    // A URL whose parts could read as an option, a pattern, a path or another host is refused before gh runs.
    const installer = fileURLToPath(new URL("../scripts/artifact-install.mjs", import.meta.url));
    const sum = createHash("sha256").update(archive).digest("hex");
    for (const bad of ["owner/tools/releases/download/tools-2000.01.01/widget.zip", "githubnext/pdd-kit/releases/download/other/widget.zip", "githubnext/pdd-kit/releases/download/-R/widget.zip", "githubnext/pdd-kit/releases/download/tools-2000.01.01/*.zip", "githubnext/pdd-kit/releases/download/tools-2000.01.01/..", "../x/releases/download/tools-2000.01.01/widget.zip", "githubnext/pdd-kit/releases/download/tools-2000.01.01/w%2F.zip", "githubnext/pdd-kit/releases/download/tools-2000.01.01/w?x.zip"]) {
        await assert.rejects(promisify(execFile)("node", [installer, `https://github.com/${bad}`, sum, ".", join(root, "out"), "github"]), (error: { code?: number }) => error.code === 2, bad);
    }
    const file = "https://github.com/githubnext/pdd-kit/releases/download/tools-2000.01.01/widget.zip";
    const variants = [file.replace("github.com", "GITHUB.COM"), file.replace("github.com", "github.com:443"), file.replace("github.com", "github.com."), file.replace("/download/", "/download//")];
    for (const candidate of [file, ...variants]) for (const selector of [[], ["other"], ...candidate === file ? [] : [["github"]]]) {
        await assert.rejects(promisify(execFile)(process.execPath, [installer, candidate, sum, ".", join(root, "out"), ...selector], {
            env: { ...process.env, HTTPS_PROXY: "http://127.0.0.1:9", NO_PROXY: "" },
        }), (error: { code?: number }) => error.code === 2);
    }
    assert.equal((await readFile(join(root, "gh.log"), "utf8")).trim().split("\n").length, 3, "gh never ran for an invalid source or selector");
});

// A Linux build of a tool needs at least the glibc its binaries were linked against: on an older Linux it would fail to
// start, after a download of up to gigabytes.
test("on Linux, a tool's archive that needs a newer glibc than this machine's stops before anything is downloaded, naming the tool, its pin, the glibc it needs and this machine's", { skip: process.platform === "linux" ? false : "glibc is Linux's" }, async t => {
    const tools = await online(t);
    const served = temporary("pdd-kit-artifacts-");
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
    const served = temporary("pdd-kit-artifacts-");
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

/**
 * The widget's install: it appends a line to the file `$1` names, makes the folder `$2` while it runs (so two installs
 * running at once fail), makes `bin`, which must not be there yet (as elan-init's links must not), and writes the file
 * the widget's check reads; then, by `$3`, it pauses (`pause`), waits while the file `$4` is there (`wait`), or goes on
 * at once; and it writes `done` last. So a folder passes the widget's check before its install has finished.
 */
const widgetInstall = 'echo x >> "$1"; mkdir "$2" || exit 9; mkdir bin && echo 1.2.3 > bin/tool && case "$3" in pause) sleep 0.5 ;; wait) while [ -e "$4" ]; do sleep 0.1; done ;; esac && echo > done; status=$?; rmdir "$2"; exit $status';

/** The widget, installed with `widgetInstall` in `mode`, counting its installs in `counter`. */
const widget = (tools: string, counter: string, relocatable: boolean, mode = "pause", keep = ""): PinnedTool => ({
    tool: "widget",
    version: "1.2.3",
    installed: async dir => (await readFile(join(dir, "bin", "tool"), "utf8").catch(() => "")).trim() === "1.2.3",
    install: () => [{ argv: ["sh", "-c", widgetInstall, "sh", counter, join(tools, "overlap"), mode, keep] }],
    hosts: ["widgets.example.org"],
    relocatable,
});

/**
 * What a Node process of its own runs: `pinnedToolHome` for the widget, printing the folder and whether its install had
 * finished then, or the error. With WIDGET_CHECKS set, each check of the widget adds a line to that file.
 */
const installScript = `
    const { pinnedToolHome } = await import(process.env.WIDGET_INSTALL_TS);
    const { appendFileSync, existsSync } = await import("node:fs");
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const e = process.env;
    const tool = {
        tool: "widget", version: "1.2.3", hosts: ["widgets.example.org"], relocatable: e.WIDGET_RELOCATABLE === "true",
        installed: async dir => {
            if (e.WIDGET_CHECKS) appendFileSync(e.WIDGET_CHECKS, "checked\\n");
            return (await readFile(join(dir, "bin", "tool"), "utf8").catch(() => "")).trim() === "1.2.3";
        },
        install: () => [{ argv: ["sh", "-c", e.WIDGET_SCRIPT, "sh", e.WIDGET_COUNTER, e.WIDGET_OVERLAP, e.WIDGET_MODE, e.WIDGET_KEEP] }],
    };
    try {
        const dir = await pinnedToolHome(tool, AbortSignal.timeout(120_000));
        process.stdout.write(dir + (existsSync(join(dir, "done")) ? " finished" : " unfinished"));
    } catch (error) { process.stdout.write("FAILED " + error.message); }`;

/** Runs `pinnedToolHome` for the widget in a Node process of its own (see `installScript`), installing it with `script`. */
function installInProcess(tools: string, counter: string, relocatable: boolean, mode = "pause", keep = "", script = widgetInstall, checks = "") {
    const env: NodeJS.ProcessEnv = {
        ...process.env, PDD_KIT_TOOLS_HOME: tools,
        WIDGET_INSTALL_TS: pathToFileURL(fileURLToPath(new URL("../src/backends/install.ts", import.meta.url))).href,
        WIDGET_SCRIPT: script, WIDGET_COUNTER: counter, WIDGET_OVERLAP: join(tools, "overlap"), WIDGET_MODE: mode, WIDGET_KEEP: keep, WIDGET_RELOCATABLE: String(relocatable), WIDGET_CHECKS: checks,
    };
    delete env.ATOMIC_OFFLINE;
    return execFile(process.execPath, ["--input-type=module", "-e", installScript], { env, timeout: 180_000 });
}

/**
 * A job name of the form an install of the lock file `lock` records, `Local\\pdd-kit-install-<volume>-<file id>-<16 hex
 * digits>`, of no job there is; with no lock, one of a lock file that isn't there.
 */
const jobName = async (lock?: string) => {
    let id = "0-0";
    if (lock !== undefined) {
        await mkdir(dirname(lock), { recursive: true });
        await writeFile(lock, "", { flag: "a" });
        const { dev, ino } = await stat(lock, { bigint: true });
        id = `${dev.toString(16)}-${ino.toString(16)}`;
    }
    return `Local\\pdd-kit-install-${id}-${createHash("sha256").update(`${process.pid} ${Math.random()}`).digest("hex").slice(0, 16)}`;
};

/** What a process `installInProcess` started printed, once it ends. */
const printed = (child: ReturnType<typeof execFile>) => new Promise<string>((done, fail) => {
    let out = "";
    child.stdout!.on("data", (text: string) => { out += text; });
    child.on("error", fail);
    child.on("close", () => done(out));
});

const lines = async (file: string) => (await readFile(file, "utf8").catch(() => "")).split("\n").filter(Boolean).length;
const until = (condition: () => Promise<boolean> | boolean) => eventually(condition, { signal: AbortSignal.timeout(110_000) });
const runs = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Starts an install in a process of its own whose command waits while `keep` is there, and returns once that command runs. */
async function holding(tools: string, counter: string, relocatable: boolean) {
    const keep = join(tools, `keep-${Math.random()}`);
    await writeFile(keep, "");
    const before = await lines(counter);
    const child = installInProcess(tools, counter, relocatable, "wait", keep);
    const ended = new Promise(done => child.on("close", done));
    await until(async () => await lines(counter) > before);
    return { child, ended, keep };
}

/**
 * Kills the install `holding` started, and lets the command it ran end: elsewhere than Windows that command runs on
 * until `keep` goes, as a command whose install was killed does, and ends as it would; on Windows, it ends with the
 * install, and leaves its `overlap` folder behind, which is removed.
 */
async function killed(tools: string, holder: Awaited<ReturnType<typeof holding>>) {
    holder.child.kill("SIGKILL");
    await holder.ended;
    await rm(holder.keep, { force: true });
    if (process.platform !== "win32") await until(async () => !await access(join(tools, "overlap")).then(() => true, () => false));
    await rm(join(tools, "overlap"), { recursive: true, force: true });
}

test("eight installs of one tool at once, each in a process of its own, install it once, and every one ends with the same finished install, whether it is moved into place or installed in place; folders beside it pdd-kit didn't make stay", async t => {
    const tools = await online(t);
    for (const relocatable of [true, false]) {
        await rm(join(tools, "widget"), { recursive: true, force: true });
        for (const someones of ["1.2.3.lock-backup", "1.2.3.lock.old"]) {
            await mkdir(join(tools, "widget", someones), { recursive: true });
            await writeFile(join(tools, "widget", someones, "notes.md"), "mine\n");
        }
        const counter = join(tools, `installs-${relocatable}`);
        const results = await Promise.all(Array.from({ length: 8 }, () => printed(installInProcess(tools, counter, relocatable))));
        const dir = join(tools, "widget", "1.2.3");
        assert.deepEqual(results, Array(8).fill(`${dir} finished`), `every install returns the tool's folder, its install finished (relocatable: ${relocatable})`);
        assert.equal(await lines(counter), 1, `one install ran; the others reused it (relocatable: ${relocatable})`);
        const mark = JSON.parse(await readFile(join(dir, ".pdd-kit-tool.json"), "utf8")) as { tool: string; version: string };
        assert.deepEqual([mark.tool, mark.version], ["widget", "1.2.3"]);
        assert.deepEqual((await readdir(join(tools, "widget"))).sort(), ["1.2.3", "1.2.3.lock-backup", "1.2.3.lock.old"], "nothing is left beside it, and the folders someone else made stay");
        assert.deepEqual((await readdir(join(tools, ".pdd-kit", "widget"))).sort(), ["1.2.3.lock", process.platform === "win32" ? "1.2.3.job" : "1.2.3.running", ...relocatable ? [] : ["1.2.3.install.json"]].sort(), "its lock files, and the install record of a tool that builds in place, are in PDD Kit's own folder of the tools folder");
    }
});

test("an install waits while another holds the lock, and stops with what to do when its signal ends the wait; it never removes or moves the lock file", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const holder = await holding(tools, counter, false);
    t.after(async () => { holder.child.kill("SIGKILL"); await rm(holder.keep, { force: true }); });
    const lock = join(tools, ".pdd-kit", "widget", "1.2.3.lock");
    const before = await stat(lock);
    await assert.rejects(pinnedToolHome(widget(tools, counter, false), AbortSignal.timeout(2_000)), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.match(error.message, /^widget 1\.2\.3 isn't installed: another install of it holds its lock .*\.pdd-kit.widget.1\.2\.3\.lock, and this one stopped waiting for it\. Run this again once that install has finished\.$/);
        return true;
    });
    assert.equal((await stat(lock)).ino, before.ino, "the lock file is the same file");
    assert.equal(await lines(counter), 1);
    await rm(holder.keep);
    assert.equal(await printed(holder.child), `${join(tools, "widget", "1.2.3")} finished`, "the holder finishes");
});

test("a killed install's lock is held while a process its command started still runs, and given back once it ends; on Windows, that process ends with the install", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const keep = join(tools, "keep");
    await writeFile(keep, "");
    t.after(() => rm(keep, { force: true }));
    // The command starts a process that writes the folder while `keep` ($2) is there, names it in `builder` ($3), and
    // waits for it. installScript hands the script WIDGET_COUNTER, WIDGET_OVERLAP and WIDGET_MODE.
    const script = 'echo x >> "$1"; (while [ -e "$2" ]; do echo . >> building; sleep 0.1; done) > /dev/null 2>&1 & echo $! > "$3"; wait';
    const builder = join(tools, "builder");
    const env: NodeJS.ProcessEnv = {
        ...process.env, PDD_KIT_TOOLS_HOME: tools,
        WIDGET_INSTALL_TS: pathToFileURL(fileURLToPath(new URL("../src/backends/install.ts", import.meta.url))).href,
        WIDGET_SCRIPT: script, WIDGET_COUNTER: counter, WIDGET_OVERLAP: keep, WIDGET_MODE: builder, WIDGET_KEEP: "", WIDGET_RELOCATABLE: "false",
    };
    delete env.ATOMIC_OFFLINE;
    const holder = execFile(process.execPath, ["--input-type=module", "-e", installScript], { env });
    const ended = new Promise(done => holder.on("close", done));
    await until(async () => (await readFile(builder, "utf8").catch(() => "")).trim() !== "");
    const building = Number((await readFile(builder, "utf8")).trim());
    const writes = () => readFile(join(tools, "widget", "1.2.3", "building"), "utf8").then(text => text.length, () => 0);
    holder.kill("SIGKILL");
    await ended;
    if (process.platform === "win32") {
        // The process id `$!` names may be another process's by now: Windows uses ids again soon. What counts is that
        // nothing writes any more.
        const written = await writes();
        await new Promise(done => setTimeout(done, 500));
        assert.equal(await writes(), written, "nothing the killed install started writes its folder");
    } else {
        assert.ok(runs(building), "the process the command started runs on");
        await assert.rejects(pinnedToolHome(widget(tools, counter, false), AbortSignal.timeout(2_000)), /widget 1\.2\.3 isn't installed: a process an earlier install of it started still runs and holds .*\.pdd-kit.widget.1\.2\.3\.running, and this one stopped waiting for it to end\. Run this again once it has ended; `lsof .*1\.2\.3\.running` names it\.$/, "and the next install waits for it");
        await rm(keep);
        await until(() => !runs(building));
    }
    assert.match(await pinnedToolHome(widget(tools, counter, false), signal()), /1\.2\.3$/, "then the next install takes the lock and installs the tool");
    assert.equal(await lines(counter), 2);
});

test("an install is done only once every process its commands started has ended: a command that leaves a process behind to finish the tool ends with the tool finished, for the install that ran it and the installs that waited for it", async t => {
    const tools = await online(t);
    // The command makes the folder pass the widget's check and exits; the process it leaves behind writes `done` later.
    const script = 'echo x >> "$1"; mkdir bin && echo 1.2.3 > bin/tool && { (sleep 1; echo > done) > /dev/null 2>&1 & }; exit 0';
    for (const relocatable of [true, false]) {
        await rm(join(tools, "widget"), { recursive: true, force: true });
        const counter = join(tools, `installs-${relocatable}`);
        const results = await Promise.all(Array.from({ length: 4 }, () => printed(installInProcess(tools, counter, relocatable, "now", "", script))));
        assert.deepEqual(results, Array(4).fill(`${join(tools, "widget", "1.2.3")} finished`), `relocatable: ${relocatable}`);
        assert.equal(await lines(counter), 1);
    }
});

test("an install that waited while another was killed starts only once nothing the killed one started runs: elsewhere than Windows it waits for that to end, and on Windows it ends it", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const log = join(tools, "log");
    const checks = join(tools, "checks");
    // The killed install's command leaves a process behind that writes `a` lines to the log ($4) for three seconds, and
    // waits for it. The waiting install's command writes `b`, then installs the widget.
    const writing = 'echo x >> "$1"; (i=0; while [ $i -lt 60 ]; do echo a >> "$4"; sleep 0.05; i=$((i+1)); done) > /dev/null 2>&1 & wait';
    const holder = installInProcess(tools, counter, false, "now", log, writing);
    const ended = new Promise(done => holder.on("close", done));
    t.after(() => holder.kill("SIGKILL"));
    await until(async () => (await readFile(log, "utf8").catch(() => "")).includes("a\n"));
    const waiting = printed(installInProcess(tools, counter, false, "now", log, 'echo x >> "$1"; echo b >> "$4"; mkdir bin && echo 1.2.3 > bin/tool && echo > done', checks));
    // It checked the widget once before it tried the lock, and again while it waits for it.
    await until(async () => await lines(checks) >= 2);
    holder.kill("SIGKILL");
    await ended;
    assert.equal(await waiting, `${join(tools, "widget", "1.2.3")} finished`);
    await new Promise(done => setTimeout(done, 500));
    const written = await readFile(log, "utf8");
    assert.match(written, /^a\n(a\n)*b\n$/, "nothing the killed install started wrote once the waiting install's command began");
});

test("installs through a tools folder that a link names and through its own path take turns as one", async t => {
    const tools = await online(t);
    const link = `${tools}-link`;
    await symlink(tools, link, "junction");
    t.after(() => rm(link, { force: true }));
    const counter = join(tools, "installs");
    const results = await Promise.all(Array.from({ length: 6 }, (_, n) => printed(installInProcess(n % 2 ? link : tools, counter, false))));
    assert.deepEqual(results, Array.from({ length: 6 }, (_, n) => `${join(n % 2 ? link : tools, "widget", "1.2.3")} finished`));
    assert.equal(await lines(counter), 1, "one install ran; the others, through either path, used its copy");
});

test("an install that can't open the file its commands' processes hold again stops, and gives its lock back", { skip: process.platform === "win32" ? "that file is Linux's and macOS's" : process.getuid?.() === 0 ? "root opens a file its mode forbids" : false }, async t => {
    const tools = await online(t);
    const running = join(tools, ".pdd-kit", "widget", "1.2.3.running");
    const blocked: PinnedTool = { ...widget(tools, join(tools, "installs"), true), install: () => [{ argv: ["sh", "-c", 'chmod 000 "$1"', "sh", running] }] };
    await assert.rejects(pinnedToolHome(blocked, signal()), { code: "EACCES" });
    const native = await loadNativeBinding();
    const fd = openSync(join(tools, ".pdd-kit", "widget", "1.2.3.lock"), "r+");
    try {
        assert.equal(native.installLockTry(fd), true, "the lock is free");
    } finally {
        closeSync(fd);
    }
    await chmod(running, 0o600);
    assert.match(await pinnedToolHome(widget(tools, join(tools, "installs"), true), signal()), /1\.2\.3$/, "and the next install installs");
});

test("on Linux and macOS, an install signals no process group once a command has exited, while it waits for what that command left running, or after", { skip: process.platform === "win32" ? "process groups are POSIX's" : false }, async t => {
    const tools = await online(t);
    const signalled: number[] = [];
    const kill = process.kill;
    t.after(() => { process.kill = kill; });
    process.kill = ((pid: number, signal?: string | number) => {
        if (pid < 0) signalled.push(pid);
        return kill.call(process, pid, signal);
    }) as typeof process.kill;
    // One process the command leaves keeps descriptor 3 for a moment, the install's wait; another closes it.
    const leaving: PinnedTool = {
        ...widget(tools, join(tools, "installs"), false),
        install: () => [{ argv: ["sh", "-c", 'mkdir -p bin && echo 1.2.3 > bin/tool; (sleep 0.5) & (exec 3>&-; sleep 1) > /dev/null 2>&1 & exit 0'] }],
    };
    assert.match(await pinnedToolHome(leaving, signal()), /1\.2\.3$/);
    assert.deepEqual(signalled, [], "once its leader has exited, a group's id may be another's");
});

test("on Windows, once a killed install has exited, while no other install held its job, nothing its command started writes: a grandchild that writes all the time has stopped", { skip: process.platform === "win32" ? false : "job objects are Windows'" }, async t => {
    const tools = await online(t);
    const log = join(tools, "log");
    // The command leaves a process behind that adds a line to the log ($4) all the time, and waits for it.
    const writing = 'echo x >> "$1"; (while :; do echo a >> "$4"; done) > /dev/null 2>&1 & wait';
    for (let round = 0; round < 10; round++) {
        await rm(join(tools, "widget"), { recursive: true, force: true });
        await writeFile(log, "");
        const holder = installInProcess(tools, join(tools, "installs"), false, "now", log, writing);
        const exited = new Promise(done => holder.on("exit", done));
        t.after(() => holder.kill("SIGKILL"));
        await until(async () => (await stat(log)).size > 0);
        holder.kill("SIGKILL");
        await exited;
        const size = (await stat(log)).size;
        await new Promise(done => setTimeout(done, 300));
        assert.equal((await stat(log)).size, size, `round ${round}: no line was added once the killed install had exited`);
    }
});

test("on Windows, an install that finds a job recorded by an install in another session that is still there stops; one recorded in a session that is gone goes on, and a finished install leaves no job recorded", { skip: process.platform === "win32" ? false : "sessions are Windows'" }, async t => {
    const tools = await online(t);
    const native = await loadNativeBinding();
    const record = join(tools, ".pdd-kit", "widget", "1.2.3.job");
    const lock = join(tools, ".pdd-kit", "widget", "1.2.3.lock");
    await mkdir(dirname(record), { recursive: true });
    const own = native.installSession();
    const counter = join(tools, "installs");
    const other = [0, 1, 2, 3].find(id => id !== own && native.installSessionLive(id));
    if (other !== undefined) {
        await writeFile(record, `${other} ${await jobName(lock)}\n`);
        await assert.rejects(pinnedToolHome(widget(tools, counter, false, "now"), signal()), (error: unknown) => {
            assert.ok(error instanceof ToolInstallStop);
            assert.equal(error.message, `widget 1.2.3 isn't installed: an earlier install of it, in Windows session ${other}, stopped while processes it started could still run there, and an install in this session can't see them. Run this again in that session, or once that session has ended.`);
            return true;
        });
        assert.equal(await lines(counter), 0, "it ran nothing");
    } else {
        t.diagnostic(`no other Windows session is there besides ${own}`);
    }
    await writeFile(record, `4000000 ${await jobName(lock)}\n`);
    assert.match(await pinnedToolHome(widget(tools, counter, false, "now"), signal()), /1\.2\.3$/);
    assert.equal(await readFile(record, "utf8"), "", "an install that ended with nothing of it running leaves no job recorded");
});

test("on Windows, an install that finds a job recorded that some process still holds ends each process in it and waits until none runs; one that finds the recorded job gone, which Windows ended when its last handle closed, goes on; each says which", { skip: process.platform === "win32" ? false : "job objects are Windows'" }, async t => {
    const tools = await online(t);
    const native = await loadNativeBinding();
    const record = join(tools, ".pdd-kit", "widget", "1.2.3.job");
    await mkdir(dirname(record), { recursive: true });
    const said: string[] = [];
    const write = process.stderr.write;
    t.after(() => { process.stderr.write = write; });
    process.stderr.write = ((text: string) => { said.push(String(text)); return true; }) as typeof process.stderr.write;
    const counter = join(tools, "installs");
    // A killed install's job, which this process holds as a waiting install would, with a process still in it.
    const name = await jobName(join(tools, ".pdd-kit", "widget", "1.2.3.lock"));
    const left = native.installJobOpen(name);
    const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60_000)"]);
    const exited = new Promise(done => child.on("exit", done));
    t.after(() => { child.kill(); native.installJobClose(left.id); });
    native.installJobAssign(left.id, child.pid!);
    await writeFile(record, `${native.installSession()} ${name}\n`);
    assert.match(await pinnedToolHome(widget(tools, counter, false, "now"), signal()), /1\.2\.3$/);
    await exited;
    assert.equal(native.installJobActive(left.id), 0, "the process the killed install left is gone");
    assert.match(said.join(""), /^widget 1\.2\.3: an earlier install of it stopped while processes it started could still run; this install ended them, and waited until none ran\.$/m);
    said.length = 0;
    await rm(join(tools, "widget"), { recursive: true, force: true });
    await writeFile(record, `${native.installSession()} ${await jobName(join(tools, ".pdd-kit", "widget", "1.2.3.lock"))}\n`);
    assert.match(await pinnedToolHome(widget(tools, counter, false, "now"), signal()), /1\.2\.3$/);
    assert.match(said.join(""), /^widget 1\.2\.3: an earlier install of it stopped while processes it started could still run; no install had their job open any more, so Windows ended them when its last handle closed\.$/m);
    assert.equal(await readFile(record, "utf8"), "");
});

test("a tool that builds in place, whose install record can't be looked up, is never taken as ready: only a record that isn't there lets a folder no install touched be used", { skip: process.platform === "win32" ? "Windows says a path through a file isn't there" : false }, async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    // A built widget in its folder, and a file where PDD Kit's records of its installs would be: the record's lookup fails, not with ENOENT.
    await mkdir(join(tools, "widget", "1.2.3", "bin"), { recursive: true });
    await writeFile(join(tools, "widget", "1.2.3", "bin", "tool"), "1.2.3\n");
    await mkdir(join(tools, ".pdd-kit"), { recursive: true });
    await writeFile(join(tools, ".pdd-kit", "widget"), "");
    await assert.rejects(pinnedToolHome(widget(tools, counter, false, "now"), signal()), /ENOTDIR|EEXIST/);
    assert.equal(await lines(counter), 0, "and nothing was installed");
});

test("an install record that can't be read, or isn't one an install writes, stops the install before it touches the tool's folder", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const record = join(tools, ".pdd-kit", "widget", "1.2.3.install.json");
    const folder = join(tools, "widget", "1.2.3");
    await mkdir(join(folder, "bin"), { recursive: true });
    await writeFile(join(folder, "mine"), "someone's\n");
    const written = (fields: object) => `${JSON.stringify({ tool: "widget", version: "1.2.3", owned: true, finished: null, ...fields })}\n`;
    // A folder, a link to nothing and a FIFO no process writes (not on Windows: a link needs a privilege there, and
    // there are no FIFOs), and texts no install writes.
    const kinds = ["a folder", ...process.platform === "win32" ? [] : ["a link to nothing", "a FIFO"], "{", "null\n", "[]\n", "none", "unknown", written({ version: "1.2.4" }), written({ owned: "yes" }), written({ finished: "not a time" })];
    for (const text of kinds) {
        await rm(record, { recursive: true, force: true });
        if (text === "a folder") await mkdir(record, { recursive: true });
        else if (text === "a link to nothing") await symlink(join(tools, "nothing"), record);
        else if (text === "a FIFO") assert.equal(spawnSync("mkfifo", [record]).status, 0, "mkfifo makes the FIFO");
        else await writeFile(record, text);
        await assert.rejects(pinnedToolHome(widget(tools, counter, false, "now"), signal()), (error: unknown) => {
            assert.ok(error instanceof ToolInstallStop, String(text));
            assert.match(error.message, /^widget 1\.2\.3 isn't installed: its install record .*1\.2\.3\.install\.json can't be read or holds what no PDD Kit install writes, so this install can't tell whether .*1\.2\.3 is PDD Kit's, and it stopped\. Remove that file, and the folder too if PDD Kit made it, then run this again\.$/);
            return true;
        });
    }
    assert.equal(await readFile(join(folder, "mine"), "utf8"), "someone's\n", "the folder is as it was");
    assert.equal(await lines(counter), 0, "and nothing ran");
});

test("on Windows, an install that can't read the record of an earlier install's job, or finds what no install writes there, stops before it runs anything", { skip: process.platform === "win32" ? false : "the job record is Windows'" }, async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const record = join(tools, ".pdd-kit", "widget", "1.2.3.job");
    await mkdir(record, { recursive: true });
    // A folder where the record goes, then text no install writes, a session no Windows has, a job of another name,
    // blank text, and a record with no newline.
    const lock = join(tools, ".pdd-kit", "widget", "1.2.3.lock");
    // ... and a job of another lock file than this tool's.
    const texts = ["not a record\n", `4294967296 ${await jobName(lock)}\n`, "1 Local\\someone-elses-job\n", " \n", `1 ${await jobName(lock)}`, "none", "unknown", `1 ${await jobName()}\n`];
    for (const kind of ["a folder", ...texts]) {
        if (kind !== "a folder") {
            await rm(record, { recursive: true, force: true });
            await writeFile(record, kind);
        }
        await assert.rejects(pinnedToolHome(widget(tools, counter, false, "now"), signal()), (error: unknown) => {
            assert.ok(error instanceof ToolInstallStop, kind);
            assert.match(error.message, /^widget 1\.2\.3 isn't installed: .*1\.2\.3\.job, the record of the job an earlier install of it ran its commands in, can't be read or holds what no PDD Kit install writes, so this install can't tell whether what that install started still runs, and it stopped\. Once nothing of it runs, remove that file, then run this again\.$/, kind);
            return true;
        });
    }
    assert.equal(await lines(counter), 0, "it ran nothing");
    await rm(record);
    assert.match(await pinnedToolHome(widget(tools, counter, false, "now"), signal()), /1\.2\.3$/, "and with the record gone, the install goes on");
});

test("of eight installs that find a killed install's lock, one installs the tool once that install's command ends, and the others wait for it and use that copy", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const holder = await holding(tools, counter, false);
    t.after(() => rm(holder.keep, { force: true }));
    await killed(tools, holder);
    const results = await Promise.all(Array.from({ length: 8 }, () => printed(installInProcess(tools, counter, false))));
    assert.deepEqual(results, Array(8).fill(`${join(tools, "widget", "1.2.3")} finished`), "none ran an install while another did");
    assert.equal(await lines(counter), 2, "the killed install's and one more, from an emptied folder");
});

test("an install whose lock file is removed while it runs stops before its next step, since another install could then take a new lock beside it", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const lock = join(tools, ".pdd-kit", "widget", "1.2.3.lock");
    const removed: PinnedTool = {
        ...widget(tools, counter, false),
        install: () => [
            { argv: ["sh", "-c", 'echo x >> "$1"; rm "$2"', "sh", counter, lock] },
            { argv: ["sh", "-c", 'echo y >> "$1"', "sh", counter] },
        ],
    };
    await assert.rejects(pinnedToolHome(removed, signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.match(error.message, /^widget 1\.2\.3 isn't installed: its lock file .*1\.2\.3\.lock was removed or replaced while this install ran, so another install may run beside it, and this one stopped\. Run this again\.$/);
        return true;
    });
    assert.equal(await readFile(counter, "utf8"), "x\n", "its next command never ran");
});

test("installs that take turns many times over never run at once", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    // An install that always fails: every one takes the lock, finds the tool unfinished, runs, and gives the lock back.
    const failing = (n: number) => ({ ...widget(tools, counter, false, "now"), install: () => [{ argv: ["sh", "-c", 'echo x >> "$1"; mkdir "$2" || { echo overlap >> "$3"; exit 9; }; sleep 0.05; rmdir "$2"; exit 3', "sh", counter, join(tools, "overlap"), join(tools, `overlaps-${n}`)] }] });
    await Promise.all(Array.from({ length: 8 }, async (_, n) => {
        for (let round = 0; round < 4; round++) await assert.rejects(pinnedToolHome(failing(n), AbortSignal.timeout(60_000)), /exited 3/);
    }));
    assert.deepEqual((await readdir(tools)).filter(name => name.startsWith("overlaps-")), [], "no install found another running");
    assert.equal(await lines(counter), 8 * 4);
});

const dotnet = spawnSync("dotnet", ["--version"], { encoding: "utf8" });
test("a dotnet build run as pal-csharp's install runs it leaves no process holding the install's lock once the install is done", { skip: process.platform !== "linux" ? "this reads which processes hold a file from Linux's /proc" : dotnet.status !== 0 ? "dotnet isn't here" : false, timeout: 600_000 }, async t => {
    const tools = await online(t);
    const project = temporary("pdd-kit-dotnet-");
    t.after(() => rm(project, { recursive: true, force: true }));
    const framework = `net${dotnet.stdout.trim().split(".")[0]}.0`;
    await writeFile(join(project, "app.csproj"), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>${framework}</TargetFramework></PropertyGroup></Project>\n`);
    await writeFile(join(project, "Program.cs"), 'System.Console.WriteLine("built");\n');
    // pal-csharp's build line (see pulse-csharp-backend.test.ts), on this project.
    const build = 'export MSBUILDDISABLENODEREUSE=1 UseSharedCompilation=false DOTNET_CLI_TELEMETRY_OPTOUT=1 && dotnet build "$1" -o "$PWD/bin"';
    const built: PinnedTool = {
        tool: "built", version: "1", hosts: [], relocatable: false,
        installed: async dir => access(join(dir, "bin", "app.dll")).then(() => true, () => false),
        install: () => [{ argv: ["sh", "-c", build, "sh", join(project, "app.csproj")] }],
    };
    await pinnedToolHome(built, AbortSignal.timeout(540_000));
    const locks = [join(tools, ".pdd-kit", "built", "1.lock"), join(tools, ".pdd-kit", "built", "1.running")];
    const holders: string[] = [];
    for (const pid of await readdir("/proc")) {
        if (!/^\d+$/.test(pid)) continue;
        for (const fd of await readdir(join("/proc", pid, "fd")).catch(() => [] as string[])) {
            if (locks.includes(await readlink(join("/proc", pid, "fd", fd)).catch(() => ""))) holders.push(`${pid}: ${(await readFile(join("/proc", pid, "cmdline"), "utf8").catch(() => "")).replaceAll("\0", " ")}`);
        }
    }
    assert.deepEqual(holders, [], "no MSBuild node or compiler server keeps the lock");
});

test("on Windows, an install's job is the one every install of the tool opens by its name: a process in it runs on while another install holds it, and ends when one ends it; a process that can't be put in it is refused", { skip: process.platform === "win32" ? false : "job objects are Windows'" }, async () => {
    const native = await loadNativeBinding();
    const name = `Local\\pdd-kit-test-${process.pid}-${Date.now()}`;
    const made = native.installJobOpen(name);
    const opened = native.installJobOpen(name);
    assert.deepEqual([made.existed, opened.existed], [false, true], "the first opening makes the job, and the second finds it there");
    const [job, other] = [made.id, opened.id];
    const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60_000)"]);
    try {
        const exited = spawnSync(process.execPath, ["-e", ""]);
        assert.throws(() => native.installJobAssign(job, exited.pid!), /can't (open|put) process/);
        assert.throws(() => native.installJobAssign(job + 1_000_000, process.pid), /there is no install job/);
        native.installJobAssign(job, child.pid!);
        assert.equal(native.installJobActive(other), 1, "the other install sees the process in the job");
        native.installJobClose(job);
        await new Promise(done => setTimeout(done, 500));
        assert.equal(native.installJobActive(other), 1, "and holds the job, so it runs on");
        native.installJobTerminate(other);
        await until(() => native.installJobActive(other) === 0);
        // Ended so, the job still takes the next install's commands.
        const next = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60_000)"]);
        try {
            native.installJobAssign(other, next.pid!);
            assert.equal(native.installJobActive(other), 1, "a process put in the job after its processes were ended");
            native.installJobTerminate(other);
            await until(() => native.installJobActive(other) === 0);
        } finally {
            next.kill();
        }
        const found = native.installJobFind(name);
        assert.notEqual(found, null, "a job some process holds is found by its name");
        native.installJobClose(found!);
        assert.equal(native.installSessionLive(native.installSession()), true, "this session is there");
        assert.equal(native.installSessionLive(4_000_000), false, "and one no Windows has is not");
    } finally {
        child.kill();
        native.installJobClose(job);
        native.installJobClose(other);
    }
    assert.equal(native.installJobFind(name), null, "and none once no process holds it");
});

test("an install that fails gives its lock back even when its staging folder can't be removed", { skip: process.platform === "win32" || process.getuid?.() === 0 ? "a folder its owner can't write to is POSIX's, for a user other than root" : false }, async t => {
    const tools = await online(t);
    const stuck: PinnedTool = { ...widget(tools, join(tools, "installs"), true), install: () => [{ argv: ["sh", "-c", "mkdir ro && echo x > ro/file && chmod 555 ro && exit 3"] }] };
    try {
        await assert.rejects(pinnedToolHome(stuck, signal()), /installing it into .* failed: .* exited 3/);
        await assert.rejects(pinnedToolHome(stuck, AbortSignal.timeout(5_000)), /installing it into .* failed: .* exited 3/, "the next install takes the lock at once");
        assert.equal((await readdir(join(tools, "widget"))).filter(name => name.startsWith("1.2.3.installing-")).length, 2, "and each staging folder stays, as one a dead install left");
    } finally {
        await execFileAsync("chmod", ["-R", "u+w", tools]);
    }
});

test("pdd-kit's own checkout of a tool that builds in place is used only once its install finished, or when no install of this pdd-kit touched it; a project's own checkout is used when it is built", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    const commit = "0123456789abcdef0123456789abcdef01234567";
    const program = (home: string) => join(home, "bin", "pal");
    // It counts each install in the file `$1` names when there is one, and builds a checkout of the commit `$2`.
    const build = '[ -z "$1" ] || echo x >> "$1"; mkdir -p .git bin && echo "$2" > .git/HEAD && printf "#!/bin/sh\\n" > bin/pal && chmod +x bin/pal';
    const pal: PinnedTool = {
        tool: "pal", version: commit, hosts: ["github.com"], relocatable: false,
        installed: async dir => isBuiltCheckout(dir, commit, program(dir)),
        install: () => [{ argv: ["sh", "-c", build, "sh", counter, commit] }],
    };
    const saved = process.env.PDD_KIT_TEST_PAL_HOME;
    t.after(() => { if (saved === undefined) delete process.env.PDD_KIT_TEST_PAL_HOME; else process.env.PDD_KIT_TEST_PAL_HOME = saved; });
    const ours = join(tools, "pal", commit);
    await mkdir(ours, { recursive: true });
    await execFileAsync("sh", ["-c", build, "sh", "", commit], { cwd: ours });
    assert.equal(await pinnedCheckout(ours, "PDD_KIT_TEST_PAL_HOME", pal, program, signal()), ours);
    assert.equal(await lines(counter), 0, "a built checkout no install of this pdd-kit touched, as an earlier one left it, is used as it is");
    // As an install of this pdd-kit leaves it when it dies: built far enough to pass the check, its record unfinished.
    await mkdir(join(tools, ".pdd-kit", "pal"), { recursive: true });
    await writeFile(join(tools, ".pdd-kit", "pal", `${commit}.install.json`), `${JSON.stringify({ tool: "pal", version: commit, owned: true, finished: null })}\n`);
    await writeFile(join(ours, "half-built"), "");
    assert.equal(await isBuiltCheckout(ours, commit, program(ours)), true);
    assert.equal(await pinnedCheckout(ours, "PDD_KIT_TEST_PAL_HOME", pal, program, signal()), ours);
    assert.equal(await lines(counter), 1, "pdd-kit's own checkout, which its install didn't finish, is installed again");
    await assert.rejects(access(join(ours, "half-built")), { code: "ENOENT" }, "from an empty folder");
    assert.equal(await pinnedCheckout(ours, "PDD_KIT_TEST_PAL_HOME", pal, program, signal()), ours);
    assert.equal(await lines(counter), 1, "and used once it has");
    // A link to pdd-kit's own checkout is that checkout: through it too, the checkout is used only once its install finished.
    const alias = join(tools, "pal-link");
    await symlink(ours, alias, "junction");
    await writeFile(join(tools, ".pdd-kit", "pal", `${commit}.install.json`), `${JSON.stringify({ tool: "pal", version: commit, owned: true, finished: null })}\n`);
    await writeFile(join(ours, "half-built"), "");
    assert.equal(await pinnedCheckout(alias, "PDD_KIT_TEST_PAL_HOME", pal, program, signal()), ours);
    assert.equal(await lines(counter), 2, "named through a link, pdd-kit's own checkout that its install didn't finish is installed again");
    await rm(alias);
    assert.deepEqual((await readdir(join(tools, "pal"))).filter(name => name !== commit), [], "nothing is left beside it");
    const project = temporary("pdd-kit-project-pal-");
    t.after(() => rm(project, { recursive: true, force: true }));
    await execFileAsync("sh", ["-c", build, "sh", "", commit], { cwd: project });
    assert.equal(await pinnedCheckout(project, "PDD_KIT_TEST_PAL_HOME", pal, program, signal()), project, "a project's checkout that pdd-setup built is used as it is");
    assert.equal(await lines(counter), 2);
});

test("a tool that builds in place starts in an empty folder, as a git clone into it needs", async t => {
    await online(t);
    const repository = temporary("pdd-kit-repository-");
    t.after(() => rm(repository, { recursive: true, force: true }));
    const git = (args: string[], cwd: string) => execFileAsync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "init.defaultBranch=main", "-c", "commit.gpgsign=false", ...args], { cwd });
    await git(["init", "-q"], repository);
    await writeFile(join(repository, "tool"), "1.2.3\n");
    await git(["add", "tool"], repository);
    await git(["commit", "-q", "-m", "tool"], repository);
    const cloned: PinnedTool = {
        tool: "cloned", version: "1.2.3", hosts: ["example.org"], relocatable: false,
        installed: async dir => (await readFile(join(dir, "tool"), "utf8").catch(() => "")).trim() === "1.2.3",
        // As PAL's install does: a clone into the tool's folder unless one is there.
        install: () => [{ argv: ["sh", "-c", '[ -d .git ] || git clone -q "$1" "$PWD"', "sh", repository] }],
    };
    const dir = await pinnedToolHome(cloned, signal());
    assert.equal((await readFile(join(dir, "tool"), "utf8")).trim(), "1.2.3");
    assert.equal(await pinnedToolHome(cloned, signal()), dir, "and is used once it finished");
});

test("a tool whose name or version doesn't name one folder stops before any install step, and makes no folder", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs.log");
    for (const [name, version] of [["widget", ""], ["widget", "."], ["widget", ".."], ["widget", "1/2"], ["", "1.2.3"], ["..", "1.2.3"], ["a/b", "1.2.3"]] as const) {
        await assert.rejects(pinnedToolHome({ ...tool(counter), tool: name, version }, signal()), (error: unknown) => {
            assert.ok(error instanceof ToolInstallStop);
            assert.equal(error.message, `${JSON.stringify(name)} ${JSON.stringify(version)}: PDD Kit installs a tool only into <tools home>/<tool>/<version>, so its name and version must each name one folder: not empty, . or .., and without / or \\: nothing was installed.`);
            return true;
        }, JSON.stringify([name, version]));
    }
    assert.equal(await readFile(counter, "utf8").catch(() => undefined), undefined, "no install command ran");
    assert.deepEqual(await readdir(tools), [], "and nothing was made in the tools folder");
});

test("a tool whose name or version isn't of the portable-name syntax stops before any install step, and makes no folder", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs.log");
    for (const [name, version] of [["widget", "CON"], ["widget", "nul.txt"], ["widget", "1.2."], ["widget", "1.2 3"], ["widget", "1:2"], ["Com1", "1.2.3"], ["wid*get", "1.2.3"], ["Widget", "1.2.3"], ["widget", "1.2.3 "], ["widget", "NUL"]] as const) {
        await assert.rejects(pinnedToolHome({ ...tool(counter), tool: name, version }, signal()), (error: unknown) => {
            assert.ok(error instanceof ToolInstallStop);
            assert.equal(error.message, `${JSON.stringify(name)} ${JSON.stringify(version)}: PDD Kit installs a tool only under a name and version of lowercase ASCII letters, digits, . _ - and + only, not ending in ., and not a Windows device name such as con or nul, with or without an extension: nothing was installed.`);
            return true;
        }, JSON.stringify([name, version]));
    }
    assert.equal(await readFile(counter, "utf8").catch(() => undefined), undefined, "no install command ran");
    assert.deepEqual(await readdir(tools), [], "and nothing was made in the tools folder");
});

test("an offline session installs nothing and says what is missing", async t => {
    await online(t);
    process.env.ATOMIC_OFFLINE = "1";
    await assert.rejects(pinnedToolHome(tool("/nonexistent"), signal()), /^ToolInstallStop: widget 1\.2\.3 isn't installed in .*, and this session is offline \(ATOMIC_OFFLINE or PI_OFFLINE is set\), so pdd-kit downloads nothing: install it with pdd-setup, or run online\.$/);
});

test("lsc is installed as the pinned lemmascript npm package in a folder of its own, from the pinned lockfile", () => {
    const [lock, ci] = lscTool.install("x").map(command => command.argv);
    assert.deepEqual(lock!.slice(-3), ["--", lscLockFile, "."], "the lockfile is written into the folder first, checked against the pin");
    // On Windows npm is a .cmd file, which a program started without a shell can't run, so it's npm's own JavaScript beside this Node.js.
    const npm = process.platform === "win32" ? [process.execPath, join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js")] : ["npm"];
    assert.deepEqual(ci, [...npm, "ci", "--no-audit", "--no-fund"]);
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
