import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { runUnderInstallLock, ToolInstallStop } from "../src/backends/install.ts";
import { backendSetupKnowledge } from "../src/backends/knowledge.ts";
import { fstarChecksums, fstarPin } from "../src/backends/pulse-c/toolchain.ts";
import { registry } from "../src/backends/registry.ts";
import { eventually, untilExit } from "./support/eventually.ts";
import { temporary } from "./support/hermetic.ts";

// pdd-setup runs each install command knowledge prints, in the project, as it is: two pdd-setup runs at once ran them
// side by side, with nothing to make them take turns (H-932).

/** The install commands `pdd-kit tool <backend> knowledge` prints for pdd-setup, in order, as shell lines. */
function installLines(backend: string): string[] {
    const text = backendSetupKnowledge(registry.find(entry => entry.id === backend)!);
    const from = text.indexOf("install, in order: `") + "install, in order: `".length;
    return text.slice(from, text.indexOf("`; then run the ready check again", from)).split("`; then `");
}

/** Writes `text` as an executable program `name` in `bin`. */
function program(bin: string, name: string, text: string): void {
    writeFileSync(join(bin, name), text);
    chmodSync(join(bin, name), 0o755);
}

/** Starts `line` in `sh` in `cwd` with `env`, as pdd-setup runs it. */
const start = (line: string, cwd: string, env: NodeJS.ProcessEnv) => spawn("sh", ["-c", line], { cwd, env, stdio: "ignore" });

/** Whether two of the `start`/`end` intervals `log` holds, one per line as `start|end <id> <seconds>`, overlap. */
function overlapping(log: string): boolean {
    const events = log.trim().split("\n").map(line => line.split(" ")).sort((a, b) => Number(a[2]) - Number(b[2]));
    let open = 0;
    for (const [kind] of events) {
        if (kind === "start" && open++ > 0) return true;
        if (kind === "end") open--;
    }
    return false;
}

const linuxX64 = process.platform === "linux" && process.arch === "x64" ? false : "pulse-c's F* install has its Linux build for x86_64 only";

test("pdd-setup's F* install, run four times at once into one home, takes turns: each run unpacks and moves F* in alone, and F* is there whole", { skip: linuxX64 }, async t => {
    const root = temporary("pdd-kit-fstar-race-");
    const home = join(root, "home");
    const bin = join(root, "bin");
    mkdirSync(home);
    mkdirSync(bin);
    // A stand-in for F*'s release archive: the files the install checks, and many more, so unpacking takes a while.
    const tree = join(root, "archive", "fstar", "fstar");
    for (const folder of ["bin", "lib/krml", `lib/fstar/z3-${fstarPin.z3}/bin`, "lib/fstar/more"]) mkdirSync(join(tree, folder), { recursive: true });
    for (const file of ["bin/fstar.exe", "bin/krml", "lib/krml/krmllib.h", `lib/fstar/z3-${fstarPin.z3}/bin/z3`]) writeFileSync(join(tree, file), file);
    for (let i = 0; i < 2000; i++) writeFileSync(join(tree, "lib/fstar/more", `module${i}.checked`), `module ${i}\n`);
    const archive = join(root, "fstar.tar.gz");
    assert.equal(spawnSync("tar", ["czf", archive, "-C", join(root, "archive"), "fstar"]).status, 0);
    // The download is the stand-in, logged; the checks answer F*'s pins for a file that is there, and fail as
    // sha256sum does for one that isn't.
    const log = join(root, "downloads.log");
    program(bin, "curl", `#!/bin/sh\nout=; while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2 ;; *) shift ;; esac; done\necho "start $$ $(date +%s.%N)" >> ${JSON.stringify(log)}\ncp ${JSON.stringify(archive)} "$out"\nsleep 1\necho "end $$ $(date +%s.%N)" >> ${JSON.stringify(log)}\n`);
    program(bin, "sha256sum", `#!/bin/sh\n[ -f "$1" ] || { echo "sha256sum: $1: No such file or directory" >&2; exit 1; }\ncase "$1" in *fstar.archive) h=${fstarChecksums.archive} ;; */bin/fstar.exe) h=${fstarChecksums["fstar.exe"]} ;; */bin/krml) h=${fstarChecksums.krml} ;; */z3) h=${fstarChecksums.z3} ;; *) h=0 ;; esac\necho "$h  $1"\n`);
    program(bin, "node", `#!/bin/sh\ncase "$1" in *sha256-tree.mjs) [ -d "$2" ] && echo ${fstarChecksums.krmllib} ;; *) exec ${JSON.stringify(process.execPath)} "$@" ;; esac\n`);
    const line = installLines("pulse-c").find(entry => entry.includes(".local/fstar"))!;
    assert.ok(line, "pulse-c's install has its F* step");
    const env = { ...process.env, HOME: home, PDD_KIT_TOOLS_HOME: join(root, "tools"), PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
    const runs = [1, 2, 3, 4].map(() => start(line, root, env));
    const statuses = await Promise.all(runs.map(async run => (await untilExit(run, { signal: t.signal })).code));
    assert.deepEqual(statuses, [0, 0, 0, 0], "every run installs F*");
    assert.equal(overlapping(readFileSync(log, "utf8")), false, `no run works while another does:\n${readFileSync(log, "utf8")}`);
    const installed = spawnSync("find", [join(home, ".local", "fstar"), "-type", "f"], { encoding: "utf8" }).stdout.trim().split("\n").filter(Boolean);
    assert.equal(installed.length, 2004, "F* is there whole, never emptied by another run's clean-up");
});

test("pdd-setup's PAL install, run again while it builds in the project, waits for that build: two builds never run in one checkout", { skip: process.platform === "win32" ? "the stand-ins are sh scripts" : false }, async t => {
    const root = temporary("pdd-kit-pal-race-");
    const project = join(root, "project");
    const bin = join(root, "bin");
    mkdirSync(project);
    mkdirSync(bin);
    // git, LLVM 23 and PAL's build are stand-ins: the clone makes the checkout's .git, and the build logs when it
    // starts and ends and writes its library a line at a time.
    const log = join(root, "builds.log");
    program(bin, "git", `#!/bin/sh\nif [ "$1" = clone ]; then mkdir -p "$3/.git"; fi\nexit 0\n`);
    for (const tool of ["clang-23", "clang++-23", "llvm-config-23"]) program(bin, tool, "#!/bin/sh\nexit 0\n");
    program(bin, "make", `#!/bin/sh\ndir=; while [ $# -gt 0 ]; do case "$1" in -C) dir="$2"; shift 2 ;; *) shift ;; esac; done\necho "start $$ $(date +%s.%N)" >> ${JSON.stringify(log)}\nmkdir -p "$dir/target/lib"; : > "$dir/target/lib/libpal.a"\nfor part in 1 2 3; do echo "build $$ part $part" >> "$dir/target/lib/libpal.a"; sleep 0.4; done\necho "end $$ $(date +%s.%N)" >> ${JSON.stringify(log)}\n`);
    const line = installLines("pulse-c").find(entry => entry.includes("vendor/pal"))!;
    assert.ok(line, "pulse-c's install has its PAL step");
    const env = { ...process.env, PDD_KIT_TOOLS_HOME: join(root, "tools"), PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
    // The second run starts once the first one's build has.
    const first = start(line, project, env);
    await eventually(() => existsSync(log) && readFileSync(log, "utf8").includes("start"), { signal: t.signal });
    const second = start(line, project, env);
    const statuses = [(await untilExit(first, { signal: t.signal })).code, (await untilExit(second, { signal: t.signal })).code];
    assert.deepEqual(statuses, [0, 0], "both runs install PAL");
    assert.equal(overlapping(readFileSync(log, "utf8")), false, `the second build starts only once the first has ended:\n${readFileSync(log, "utf8")}`);
    const builds = new Set(readFileSync(join(project, ".pdd-kit/vendor/pal/target/lib/libpal.a"), "utf8").trim().split("\n").map(entry => entry.split(" ")[1]));
    assert.equal(builds.size, 1, "the library is one build's");
});

/** A tools folder of its own for this test, as `PDD_KIT_TOOLS_HOME`, and the previous one again after. */
function toolsFolder(t: TestContext): string {
    const tools = temporary("pdd-kit-setup-tools-");
    const saved = process.env.PDD_KIT_TOOLS_HOME;
    process.env.PDD_KIT_TOOLS_HOME = tools;
    t.after(() => {
        if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
        else process.env.PDD_KIT_TOOLS_HOME = saved;
    });
    return tools;
}

test("an install command whose wait for a process it started is stopped ends in ToolInstallStop, though the command itself exited 0", { skip: process.platform === "win32" ? "on Windows the wait is the job's, which backends-install's tests cover" : false }, async t => {
    const root = toolsFolder(t);
    const done = join(root, "done");
    const pid = join(root, "pid");
    const stop = new AbortController();
    // The process it leaves running holds what the install waits for: the command's descriptor 3.
    const running = runUnderInstallLock("widget", "1.2.3", ["sh", "-c", `sleep 60 >/dev/null 2>&1 & echo $! > ${JSON.stringify(pid)}; : > ${JSON.stringify(done)}; exit 0`], stop.signal);
    t.after(() => {
        try {
            process.kill(Number(readFileSync(pid, "utf8")));
        } catch {
            // It has ended already.
        }
    });
    await eventually(() => existsSync(done), { signal: t.signal });
    stop.abort(new Error("stopped by the test"));
    await assert.rejects(running, ToolInstallStop);
});

test("an install command that removes its tool's lock file while it runs ends in ToolInstallStop, though it exited 0", { skip: process.platform === "win32" ? "Windows keeps a locked file in place" : false }, async t => {
    const tools = toolsFolder(t);
    const lockFile = join(tools, ".pdd-kit", "widget", "1.2.3.lock");
    await assert.rejects(runUnderInstallLock("widget", "1.2.3", ["sh", "-c", `rm -f ${JSON.stringify(lockFile)}; exit 0`], AbortSignal.timeout(60_000)), ToolInstallStop);
});

test("an install command's output is passed on with its lines, Windows line breaks included, and each other control it writes as \\u{…}, so it can't drive the terminal", t => {
    const tools = toolsFolder(t);
    const writes = "process.stdout.write('Installing\\u001b[2J F*\\r\\ndone\\n'); process.stderr.write('50%\\r100%\\u009b31m\\n')";
    const script = fileURLToPath(new URL("../scripts/install-lock.mjs", import.meta.url));
    const ran = spawnSync(process.execPath, [script, "widget", "1.2.3", "--", process.execPath, "-e", writes], { encoding: "utf8", env: { ...process.env, PDD_KIT_TOOLS_HOME: tools, NODE_NO_WARNINGS: "1" } });
    assert.equal(ran.status, 0, ran.stderr);
    assert.equal(ran.stdout, "Installing\\u{1b}[2J F*\r\ndone\n");
    assert.equal(ran.stderr, "50%\\u{d}100%\\u{9b}31m\n");
});

test("an install lock named by a path, an empty name or a dot is refused before any lock file is made", async t => {
    const tools = toolsFolder(t);
    for (const [tool, version] of [["../widget", "1"], ["widget", "../1"], ["a/b", "1"], ["a\\b", "1"], [".", "1"], ["..", "1"], ["widget", ""]] as const) {
        await assert.rejects(runUnderInstallLock(tool, version, [process.execPath, "-e", ""], AbortSignal.timeout(60_000)), ToolInstallStop, `${tool} ${version}`);
    }
    assert.equal(existsSync(join(tools, ".pdd-kit")), false, "no lock folder was made");
});

test("an install lock named by a Windows device name, with or without an extension, ending in a dot, which Windows drops, or holding a capital is refused before any lock file is made", async t => {
    const tools = toolsFolder(t);
    for (const [tool, version] of [["con", "1"], ["widget", "nul"], ["aux.txt", "1"], ["prn", "1"], ["com1", "1"], ["widget", "com9.log"], ["lpt0", "1"], ["lpt9.tar.gz", "1"], ["widget.", "1"], ["widget", "1.2."], ["Widget", "1"], ["widget", "1.2.3-RC1"]] as const) {
        await assert.rejects(runUnderInstallLock(tool, version, [process.execPath, "-e", ""], AbortSignal.timeout(60_000)), ToolInstallStop, `${tool} ${version}`);
    }
    assert.equal(existsSync(join(tools, ".pdd-kit")), false, "no lock folder was made");
    // A name that only starts like one is a plain name.
    assert.equal(await runUnderInstallLock("console", "com10.1", [process.execPath, "-e", ""], AbortSignal.timeout(60_000)), 0);
});
